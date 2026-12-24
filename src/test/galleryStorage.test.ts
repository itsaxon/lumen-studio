// @vitest-environment node
import fs from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import sharp from "sharp";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import {
  buildPublicManifest,
  deleteItemForever,
  exportItemsToZip,
  importArchiveFromZip,
  readGalleryOrder,
  saveGalleryOrder,
  saveGeneratedMedia,
  scanGallery,
  updateItemMetadata,
} from "../../server/galleryStorage";

describe("galleryStorage local disk persistence & recovery", () => {
  let tmpDir: string;
  let samplePngBase64: string;

  beforeEach(async () => {
    tmpDir = await fs.mkdtemp(path.join(os.tmpdir(), "lumen-test-"));
    const pngBuf = await sharp({
      create: {
        width: 128,
        height: 96,
        channels: 3,
        background: { r: 80, g: 45, b: 140 },
      },
    })
      .png()
      .toBuffer();
    samplePngBase64 = pngBuf.toString("base64");
  });

  afterEach(async () => {
    await fs.rm(tmpDir, { recursive: true, force: true });
  });

  it("saves original image + WebP thumbnail + metadata and recovers on scan", async () => {
    const saved = await saveGeneratedMedia(
      {
        mediaType: "image",
        mode: "text-to-image",
        provider: "openai",
        model: "gpt-image-2.6-flare",
        prompt: "Minimal glass prism reflecting violet light",
        params: { size: "1024x1024" },
        sourceBase64: samplePngBase64,
        sourceMimeType: "image/png",
      },
      tmpDir,
    );

    expect(saved.width).toBe(128);
    expect(saved.height).toBe(96);
    expect(saved.thumbPath).toMatch(/\.thumb\.webp$/);
    expect(saved.filePath).toMatch(/^public\//);

    const scanned = await scanGallery(tmpDir);
    expect(scanned.items).toHaveLength(1);
    expect(scanned.items[0]?.prompt).toBe("Minimal glass prism reflecting violet light");
    expect(scanned.stats.publicItemCount).toBe(1);
  });

  it("moves files between public and private, and supports zip export/import", async () => {
    const saved = await saveGeneratedMedia(
      {
        mediaType: "image",
        mode: "text-to-image",
        provider: "volcengine-ark",
        model: "doubao-seedream-5-5-261028",
        prompt: "Serene architectural courtyard",
        params: { size: "2K" },
        sourceBase64: samplePngBase64,
        sourceMimeType: "image/png",
      },
      tmpDir,
    );

    // Toggle private -> physically moves to private/ and disappears from public manifest
    const priv = await updateItemMetadata(
      saved.id,
      { isPrivate: true, favorite: true, albums: ["Architecture"], tags: ["minimal"] },
      tmpDir,
    );
    expect(priv?.isPrivate).toBe(true);
    expect(priv?.filePath).toMatch(/^private\//);

    const manifestWhilePrivate = await buildPublicManifest(tmpDir);
    expect(manifestWhilePrivate.items).toHaveLength(0);

    // Toggle back to public
    const pub = await updateItemMetadata(saved.id, { isPrivate: false }, tmpDir);
    expect(pub?.filePath).toMatch(/^public\//);

    // Export to zip
    const zipBuf = await exportItemsToZip([saved.id], tmpDir);
    expect(zipBuf.byteLength).toBeGreaterThan(100);

    // Import zip into a brand new workspace directory
    const importDir = await fs.mkdtemp(path.join(os.tmpdir(), "lumen-import-"));
    try {
      const res = await importArchiveFromZip(zipBuf, importDir);
      expect(res.imported).toBe(1);
      const importedScan = await scanGallery(importDir);
      expect(importedScan.items).toHaveLength(1);
      expect(importedScan.items[0]?.albums).toEqual(["Architecture"]);
    } finally {
      await fs.rm(importDir, { recursive: true, force: true });
    }
  });

  it("keeps the local studio library separate from the gallery/public showcase", async () => {
    const baseInput = {
      mediaType: "image" as const,
      mode: "text-to-image" as const,
      provider: "openai" as const,
      model: "gpt-image-2.6-flare",
      params: { size: "1024x1024" },
      sourceBase64: samplePngBase64,
      sourceMimeType: "image/png",
    };
    const showcaseItem = await saveGeneratedMedia(
      { ...baseInput, prompt: "Showcase-only item", isPrivate: false },
      tmpDir,
    );
    const localItem = await saveGeneratedMedia(
      { ...baseInput, prompt: "Locally generated item", isPrivate: true },
      tmpDir,
    );

    const studio = await scanGallery(tmpDir, "studio");
    expect(studio.items.map((i) => i.id)).toEqual([localItem.id]);
    expect(studio.stats.itemCount).toBe(1);
    expect(studio.stats.publicBytes).toBe(0);

    const showcase = await scanGallery(tmpDir, "showcase");
    expect(showcase.items.map((i) => i.id)).toEqual([showcaseItem.id]);
    expect(showcase.stats.publicItemCount).toBe(1);

    // The Pages manifest still reads the public exhibition.
    const manifest = await buildPublicManifest(tmpDir);
    expect(manifest.items.map((i) => i.id)).toEqual([showcaseItem.id]);

    // Deleting a local item permanently removes it from the studio library.
    await deleteItemForever(localItem.id, tmpDir);
    const studioAfterDelete = await scanGallery(tmpDir, "studio");
    expect(studioAfterDelete.items).toHaveLength(0);
    expect(studioAfterDelete.stats.privateBytes).toBe(0);
  });

  it("persists custom drag-and-drop order, prepends newly generated items, and cleans deleted ids", async () => {
    const baseInput = {
      mediaType: "image" as const,
      mode: "text-to-image" as const,
      provider: "openai" as const,
      model: "gpt-image-2.6-flare",
      params: { size: "1024x1024" },
      sourceBase64: samplePngBase64,
      sourceMimeType: "image/png",
      isPrivate: true,
    };

    const first = await saveGeneratedMedia({ ...baseInput, id: "item_a", prompt: "A" }, tmpDir);
    const second = await saveGeneratedMedia({ ...baseInput, id: "item_b", prompt: "B" }, tmpDir);
    const third = await saveGeneratedMedia({ ...baseInput, id: "item_c", prompt: "C" }, tmpDir);

    await saveGalleryOrder([first.id, third.id, second.id], tmpDir);
    const orderedScan = await scanGallery(tmpDir, "studio");
    expect(orderedScan.items.map((i) => i.id)).toEqual(["item_a", "item_c", "item_b"]);

    // Newly generated media prepends to the top while preserving the custom order below.
    const fourth = await saveGeneratedMedia({ ...baseInput, id: "item_d", prompt: "D" }, tmpDir);
    const afterNew = await scanGallery(tmpDir, "studio");
    expect(afterNew.items.map((i) => i.id)).toEqual([fourth.id, "item_a", "item_c", "item_b"]);

    // Deleting an item removes its id from .order.json too.
    await deleteItemForever("item_c", tmpDir);
    expect(await readGalleryOrder(tmpDir)).toEqual(["item_d", "item_a", "item_b"]);
    const afterDelete = await scanGallery(tmpDir, "studio");
    expect(afterDelete.items.map((i) => i.id)).toEqual(["item_d", "item_a", "item_b"]);
  });
});

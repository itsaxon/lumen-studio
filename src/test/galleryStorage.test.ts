// @vitest-environment node
import fs from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import sharp from "sharp";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import {
  buildPublicManifest,
  exportItemsToZip,
  importArchiveFromZip,
  restoreItem,
  saveGeneratedMedia,
  scanGallery,
  trashItem,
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

  it("moves files between public and private, supports trash/restore and zip export/import", async () => {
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

    // Export to zip, then trash & verify restore
    const zipBuf = await exportItemsToZip([saved.id], tmpDir);
    expect(zipBuf.byteLength).toBeGreaterThan(100);

    await trashItem(saved.id, tmpDir);
    const afterTrash = await scanGallery(tmpDir);
    expect(afterTrash.items[0]?.trashed).toBe(true);

    await restoreItem(saved.id, tmpDir);
    const afterRestore = await scanGallery(tmpDir);
    expect(afterRestore.items[0]?.trashed).toBe(false);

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
});

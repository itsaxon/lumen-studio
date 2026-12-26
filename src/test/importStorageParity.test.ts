import fs from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import sharp from "sharp";
import { afterEach, describe, expect, it } from "vitest";
import {
  buildImportSavePayload,
  CUSTOM_MODEL_KEY,
  getImportableImageModels,
  type ImportEntryDraft,
  type ImportPhotoItem,
  resolveImportModel,
} from "@/components/import/importUtils";
import { BUILTIN_MODELS } from "@/config/models";
import {
  type SaveGeneratedMediaInput,
  saveGeneratedMedia,
  scanGallery,
} from "../../server/galleryStorage.ts";
import { mergeShowcaseItemsByPrompt } from "../../server/showcaseMerge.ts";

let tmpDir: string | null = null;

afterEach(async () => {
  if (tmpDir) {
    await fs.rm(tmpDir, { recursive: true, force: true });
    tmpDir = null;
  }
});

describe("Manual import disk storage parity", () => {
  it("writes gallery/private files identically to generated images and merges cleanly for showcase", async () => {
    tmpDir = await fs.mkdtemp(path.join(os.tmpdir(), "lumen-import-parity-"));

    const pngA = await sharp({
      create: { width: 320, height: 480, channels: 3, background: { r: 28, g: 42, b: 60 } },
    })
      .png()
      .toBuffer();
    const jpgB = await sharp({
      create: { width: 480, height: 320, channels: 3, background: { r: 90, g: 52, b: 38 } },
    })
      .jpeg({ quality: 90 })
      .toBuffer();

    const imageModels = getImportableImageModels(BUILTIN_MODELS);
    const resolvedModel = resolveImportModel(CUSTOM_MODEL_KEY, "Midjourney v7", imageModels);

    const photoA: ImportPhotoItem = {
      id: "pa",
      file: new File([new Uint8Array(pngA)], "a.png", { type: "image/png" }),
      name: "a.png",
      mimeType: "image/png",
      previewUrl: "",
      width: 320,
      height: 480,
    };
    const photoB: ImportPhotoItem = {
      id: "pb",
      file: new File([new Uint8Array(jpgB)], "b.jpg", { type: "image/jpeg" }),
      name: "b.jpg",
      mimeType: "image/jpeg",
      previewUrl: "",
      width: 480,
      height: 320,
    };
    const entry: ImportEntryDraft = {
      uid: "e1",
      prompt: "暮色雨后的城市高空天台",
      negativePrompt: "",
      showNegative: false,
      photos: [photoA, photoB],
    };

    const payloadA = buildImportSavePayload({
      entry,
      photo: photoA,
      resolvedModel,
      dataUrl: `data:image/png;base64,${pngA.toString("base64")}`,
      batchId: "batch_import_1",
    }) as unknown as SaveGeneratedMediaInput;
    const payloadB = buildImportSavePayload({
      entry,
      photo: photoB,
      resolvedModel,
      dataUrl: `data:image/jpeg;base64,${jpgB.toString("base64")}`,
      batchId: "batch_import_1",
    }) as unknown as SaveGeneratedMediaInput;

    const savedA = await saveGeneratedMedia(payloadA, tmpDir);
    const savedB = await saveGeneratedMedia(payloadB, tmpDir);

    // Exact on-disk parity: private/<YYYY-MM>/<id>.<ext> + .thumb.webp + .json
    expect(savedA.filePath).toMatch(/^private\/\d{4}-\d{2}\/.+\.png$/);
    expect(savedA.thumbPath).toMatch(/^private\/\d{4}-\d{2}\/.+\.thumb\.webp$/);
    expect(savedA.width).toBe(320);
    expect(savedA.height).toBe(480);
    expect(savedA.model).toBe("Midjourney v7");
    expect(savedA.modelName).toBe("Midjourney v7");
    expect(savedA.isPrivate).toBe(true);
    expect(savedA.batchId).toBe("batch_import_1");

    expect(savedB.filePath).toMatch(/^private\/\d{4}-\d{2}\/.+\.jpg$/);
    expect(savedB.thumbPath).toMatch(/^private\/\d{4}-\d{2}\/.+\.thumb\.webp$/);
    expect(savedB.width).toBe(480);
    expect(savedB.height).toBe(320);

    // Studio scan keeps each photo as its own separate card (AGENTS.md Rule 2)
    const studioScan = await scanGallery(tmpDir, "studio");
    expect(studioScan.items).toHaveLength(2);
    expect(studioScan.items.every((it) => !it.variants)).toBe(true);

    // Promoting same-prompt imports to showcase automatically merges them into 1 card with 2 variants
    const merged = mergeShowcaseItemsByPrompt(studioScan.items);
    expect(merged).toHaveLength(1);
    expect(merged[0]?.variants).toHaveLength(2);
  });
});

// @vitest-environment node
import fs from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import JSZip from "jszip";
import sharp from "sharp";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { importArchiveFromZip, saveGeneratedMedia } from "../../server/galleryStorage";
import { HttpError } from "../../server/security";

function meta(id: string, filePath: string): Record<string, unknown> {
  return {
    id,
    mediaType: "image",
    mode: "text-to-image",
    provider: "openai",
    model: "gpt-image-2.6-flare",
    prompt: "test",
    params: {},
    createdAt: "2026-01-01T00:00:00.000Z",
    filePath,
    fileSize: 100,
    favorite: false,
    isPrivate: false,
    albums: [],
    tags: [],
  };
}

describe("saveGeneratedMedia — strict id validation (P0)", () => {
  let tmpDir: string;
  let pngBase64: string;

  beforeEach(async () => {
    tmpDir = await fs.mkdtemp(path.join(os.tmpdir(), "lumen-sec-"));
    const png = await sharp({
      create: { width: 32, height: 32, channels: 3, background: { r: 1, g: 2, b: 3 } },
    })
      .png()
      .toBuffer();
    pngBase64 = png.toString("base64");
  });

  afterEach(async () => {
    await fs.rm(tmpDir, { recursive: true, force: true });
  });

  const baseInput = () => ({
    mediaType: "image" as const,
    mode: "text-to-image" as const,
    provider: "openai" as const,
    model: "gpt-image-2.6-flare",
    prompt: "p",
    params: {},
    sourceBase64: pngBase64,
    sourceMimeType: "image/png",
  });

  it("rejects traversal / separator / empty ids with HTTP 400", async () => {
    for (const id of ["../evil", "a/b", "a\\b", "..", ".hidden", "", "x".repeat(65)]) {
      await expect(saveGeneratedMedia({ ...baseInput(), id }, tmpDir)).rejects.toMatchObject({
        status: 400,
      });
    }
    // Nothing may be written outside the gallery tree.
    const stray = path.join(path.dirname(tmpDir), "evil.png");
    await expect(fs.access(stray)).rejects.toThrow();
  });

  it("accepts a valid explicit id and keeps it", async () => {
    const saved = await saveGeneratedMedia({ ...baseInput(), id: "my_item-1" }, tmpDir);
    expect(saved.id).toBe("my_item-1");
    expect(saved.filePath.startsWith("public/")).toBe(true);
  });
});

describe("importArchiveFromZip — ZIP hardening (P0)", () => {
  let tmpDir: string;
  let pngBuf: Buffer;

  beforeEach(async () => {
    tmpDir = await fs.mkdtemp(path.join(os.tmpdir(), "lumen-zip-"));
    pngBuf = await sharp({
      create: { width: 32, height: 32, channels: 3, background: { r: 9, g: 9, b: 9 } },
    })
      .png()
      .toBuffer();
  });

  afterEach(async () => {
    await fs.rm(tmpDir, { recursive: true, force: true });
  });

  async function zipWith(files: Record<string, string | Buffer>): Promise<Buffer> {
    const zip = new JSZip();
    for (const [name, content] of Object.entries(files)) zip.file(name, content);
    return zip.generateAsync({ type: "nodebuffer", compression: "STORE" });
  }

  it("imports a well-formed archive", async () => {
    const buf = await zipWith({
      "items/img1.json": JSON.stringify(meta("img1", "public/2026-01/img1.png")),
      "public/2026-01/img1.png": pngBuf,
    });
    const r = await importArchiveFromZip(buf, tmpDir);
    expect(r.imported).toBe(1);
    expect(r.skipped + r.duplicates + r.invalid).toBe(0);
  });

  it("ignores unsafe entry names (absolute paths / backslashes); JSZip itself normalizes ..", async () => {
    const buf = await zipWith({
      "/lumen-evil.json": JSON.stringify(meta("evil1", "public/2026-01/evil1.png")),
      "public/2026-01/evil1.png": pngBuf,
    });
    const r = await importArchiveFromZip(buf, tmpDir);
    expect(r.imported).toBe(0);
    await expect(fs.access(path.join(os.tmpdir(), "lumen-evil.json"))).rejects.toThrow();
  });

  it("skips items whose meta.filePath escapes the archive", async () => {
    const buf = await zipWith({
      "items/img2.json": JSON.stringify(meta("img2", "../../lumen-evil.png")),
    });
    const r = await importArchiveFromZip(buf, tmpDir);
    expect(r.imported).toBe(0);
    expect(r.skipped).toBe(1);
    await expect(fs.access(path.join(os.tmpdir(), "lumen-evil.png"))).rejects.toThrow();
  });

  it("counts invalid ids without importing them", async () => {
    const buf = await zipWith({
      "items/bad.json": JSON.stringify(meta("../evil", "public/2026-01/x.png")),
      "public/2026-01/x.png": pngBuf,
    });
    const r = await importArchiveFromZip(buf, tmpDir);
    expect(r.invalid).toBe(1);
    expect(r.imported).toBe(0);
  });

  it("never overwrites an existing item on re-import (duplicate, not silent overwrite)", async () => {
    const buf = await zipWith({
      "items/img1.json": JSON.stringify(meta("img1", "public/2026-01/img1.png")),
      "public/2026-01/img1.png": pngBuf,
    });
    const first = await importArchiveFromZip(buf, tmpDir);
    expect(first.imported).toBe(1);
    const second = await importArchiveFromZip(buf, tmpDir);
    expect(second.imported).toBe(0);
    expect(second.duplicates).toBe(1);
  });

  it("dedupes repeated ids inside a single archive", async () => {
    const buf = await zipWith({
      "items/a.json": JSON.stringify(meta("dup1", "public/2026-01/a.png")),
      "items/b.json": JSON.stringify(meta("dup1", "public/2026-01/b.png")),
      "public/2026-01/a.png": pngBuf,
      "public/2026-01/b.png": pngBuf,
    });
    const r = await importArchiveFromZip(buf, tmpDir);
    expect(r.imported).toBe(1);
    expect(r.duplicates).toBe(1);
  });

  it("rejects archives with more than 5000 entries (HTTP 413)", async () => {
    const files: Record<string, string> = {};
    for (let i = 0; i < 5001; i++) files[`f${i}.txt`] = "x";
    const buf = await zipWith(files);
    await expect(importArchiveFromZip(buf, tmpDir)).rejects.toMatchObject({ status: 413 });
  }, 30_000);

  it("rejects forged uncompressed sizes in the central directory before decompressing", async () => {
    const buf = await zipWith({
      "items/img1.json": JSON.stringify(meta("img1", "public/2026-01/img1.png")),
      "public/2026-01/img1.png": pngBuf,
    });
    // Patch the central-directory uncompressed-size field (offset +24) to 400 MB.
    const sig = Buffer.from([0x50, 0x4b, 0x01, 0x02]);
    let idx = buf.indexOf(sig);
    expect(idx).toBeGreaterThan(0);
    while (idx !== -1) {
      buf.writeUInt32LE(400 * 1024 * 1024, idx + 24);
      idx = buf.indexOf(sig, idx + 4);
    }
    await expect(importArchiveFromZip(buf, tmpDir)).rejects.toMatchObject({ status: 413 });
  });

  it("HttpError carries the HTTP status for the API layer", () => {
    const err = new HttpError(413, "too big");
    expect(err.status).toBe(413);
    expect(err.message).toBe("too big");
  });
});

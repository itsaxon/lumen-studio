// @vitest-environment node
import { execFileSync } from "node:child_process";
import fsp from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { afterEach, describe, expect, it } from "vitest";
import type { GalleryItem } from "@/types";
import { buildPublicManifest, scanGallery } from "../../server/galleryStorage";
import { mergeShowcaseItemsByPrompt } from "../../server/showcaseMerge";

interface PublishSummary {
  promoted: Array<{ id: string; filePath: string }>;
  skippedExisting: string[];
  mergedGroups: Array<{
    primaryId: string;
    variantIds: string[];
    removedJsonCount: number;
    promptPreview: string;
  }>;
  totalPublicWorks: number;
}

function runPublishScript(args: string[]): PublishSummary {
  const scriptPath = path.resolve(process.cwd(), "scripts/publish-showcase.mjs");
  const output = execFileSync(process.execPath, [scriptPath, ...args], {
    encoding: "utf-8",
  });
  return JSON.parse(output) as PublishSummary;
}

const tmpDirs: string[] = [];

async function makeTempDir() {
  const dir = await fsp.mkdtemp(path.join(os.tmpdir(), "lumen-merge-"));
  tmpDirs.push(dir);
  return dir;
}

afterEach(async () => {
  while (tmpDirs.length > 0) {
    const dir = tmpDirs.pop()!;
    await fsp.rm(dir, { recursive: true, force: true }).catch(() => {});
  }
});

function makeGalleryItem(overrides: Partial<GalleryItem> & { id: string }): GalleryItem {
  const isPrivate = overrides.isPrivate ?? false;
  const scope = isPrivate ? "private" : "public";
  return {
    mediaType: "image",
    mode: "text-to-image",
    provider: "volcengine-ark",
    model: "doubao-seedream-5-0-pro-260628",
    prompt: "default prompt",
    params: {},
    createdAt: "2026-12-04T10:01:30.000Z",
    filePath: `${scope}/2026-12/${overrides.id}.jpg`,
    thumbPath: `${scope}/2026-12/${overrides.id}.thumb.webp`,
    fileSize: 1024,
    width: 1584,
    height: 2816,
    favorite: false,
    isPrivate,
    albums: [],
    tags: [],
    ...overrides,
  };
}

async function writeDiskItem(
  root: string,
  scope: "public" | "private",
  item: GalleryItem,
  bytes = "img-data",
) {
  const monthDir = path.join(root, "gallery", scope, "2026-12");
  await fsp.mkdir(monthDir, { recursive: true });
  await fsp.writeFile(path.join(root, "gallery", item.filePath), bytes);
  if (item.thumbPath) {
    await fsp.writeFile(path.join(root, "gallery", item.thumbPath), "thumb-data");
  }
  await fsp.writeFile(
    path.join(monthDir, `${item.id}.json`),
    JSON.stringify(item, null, 2),
    "utf-8",
  );
}

describe("mergeShowcaseItemsByPrompt", () => {
  it("merges items with identical normalized prompts into one entry with variants and stays idempotent", () => {
    const first = makeGalleryItem({
      id: "rm-01-1",
      prompt: "法式卧室\r\n自拍  ",
      createdAt: "2026-12-04T10:01:30.000Z",
      albums: ["REAL MEDIA"],
    });
    const second = makeGalleryItem({
      id: "rm-01-2",
      prompt: "法式卧室\n自拍",
      createdAt: "2026-12-04T10:01:20.000Z",
      tags: ["Portrait"],
    });
    const unique = makeGalleryItem({
      id: "rm-03-1",
      prompt: "不同的提示词",
      createdAt: "2026-12-04T10:03:30.000Z",
    });

    const merged = mergeShowcaseItemsByPrompt([unique, first, second]);
    expect(merged).toHaveLength(2);
    expect(merged[0]?.id).toBe("rm-03-1");
    expect(merged[0]?.variants).toBeUndefined();

    expect(merged[1]?.id).toBe("rm-01-1");
    expect(merged[1]?.variants?.map((v) => v.id)).toEqual(["rm-01-1", "rm-01-2"]);
    expect(merged[1]?.albums).toEqual(["REAL MEDIA"]);
    expect(merged[1]?.tags).toEqual(["Portrait"]);

    // Running merge again is idempotent
    const mergedTwice = mergeShowcaseItemsByPrompt(merged);
    expect(mergedTwice).toHaveLength(2);
    expect(mergedTwice[1]?.variants?.map((v) => v.id)).toEqual(["rm-01-1", "rm-01-2"]);
  });

  it("never merges items with empty prompts", () => {
    const a = makeGalleryItem({ id: "empty-1", prompt: "   " });
    const b = makeGalleryItem({ id: "empty-2", prompt: "" });
    const merged = mergeShowcaseItemsByPrompt([a, b]);
    expect(merged).toHaveLength(2);
  });
});

describe("buildPublicManifest vs studio scanGallery", () => {
  it("merges duplicate prompts in showcase manifest while keeping studio private works unmerged", async () => {
    const dir = await makeTempDir();
    const samePrompt = "同一段测试提示词";

    await writeDiskItem(
      dir,
      "private",
      makeGalleryItem({
        id: "studio-1",
        isPrivate: true,
        prompt: samePrompt,
        createdAt: "2026-12-25T10:01:00.000Z",
      }),
    );
    await writeDiskItem(
      dir,
      "private",
      makeGalleryItem({
        id: "studio-2",
        isPrivate: true,
        prompt: samePrompt,
        createdAt: "2026-12-25T10:00:00.000Z",
      }),
    );

    await writeDiskItem(
      dir,
      "public",
      makeGalleryItem({
        id: "pub-1",
        isPrivate: false,
        prompt: samePrompt,
        createdAt: "2026-12-25T10:01:00.000Z",
      }),
      "bigger-file-1",
    );
    await writeDiskItem(
      dir,
      "public",
      makeGalleryItem({
        id: "pub-2",
        isPrivate: false,
        prompt: samePrompt,
        createdAt: "2026-12-25T10:00:00.000Z",
      }),
      "bigger-file-2222",
    );

    const studio = await scanGallery(dir, "studio");
    expect(studio.items).toHaveLength(2);
    expect(studio.items.every((i) => !i.variants)).toBe(true);

    const manifest = await buildPublicManifest(dir);
    expect(manifest.items).toHaveLength(1);
    expect(manifest.items[0]?.id).toBe("pub-1");
    expect(manifest.items[0]?.variants?.map((v) => v.id)).toEqual(["pub-1", "pub-2"]);
    expect(manifest.items[0]?.variants?.[1]?.fileSize).toBe("bigger-file-2222".length);
  });
});

describe("publishToShowcase script", () => {
  it("promotes local works, merges matching prompts with existing showcase items, and preserves all media files", async () => {
    const dir = await makeTempDir();
    const sharedPrompt = "地铁抓拍提示词";

    // Existing showcase work + duplicate pair already in public
    await writeDiskItem(
      dir,
      "public",
      makeGalleryItem({
        id: "rm-01-1",
        isPrivate: false,
        prompt: "法式卧室",
        createdAt: "2026-12-04T10:01:30.000Z",
      }),
    );
    await writeDiskItem(
      dir,
      "public",
      makeGalleryItem({
        id: "rm-01-2",
        isPrivate: false,
        prompt: "法式卧室",
        createdAt: "2026-12-04T10:01:20.000Z",
      }),
    );

    // Two private works with the same prompt + one unique private work
    await writeDiskItem(
      dir,
      "private",
      makeGalleryItem({
        id: "loc-1",
        isPrivate: true,
        prompt: sharedPrompt,
        createdAt: "2026-12-25T15:35:00.000Z",
      }),
    );
    await writeDiskItem(
      dir,
      "private",
      makeGalleryItem({
        id: "loc-2",
        isPrivate: true,
        prompt: sharedPrompt,
        createdAt: "2026-12-25T15:34:00.000Z",
      }),
    );
    await writeDiskItem(
      dir,
      "private",
      makeGalleryItem({
        id: "loc-3",
        isPrivate: true,
        prompt: "独立提示词",
        createdAt: "2026-12-25T15:36:00.000Z",
      }),
    );

    const summary = runPublishScript([
      "--private-dir",
      path.join(dir, "gallery/private"),
      "--public-dir",
      path.join(dir, "gallery/public"),
    ]);

    expect(summary.promoted.map((p) => p.id).sort()).toEqual(["loc-1", "loc-2", "loc-3"]);
    expect(summary.totalPublicWorks).toBe(3);
    expect(summary.mergedGroups).toHaveLength(2);

    // Verify both media files are still preserved on disk for merged groups
    await expect(
      fsp.stat(path.join(dir, "gallery/public/2026-12/rm-01-1.jpg")),
    ).resolves.toBeTruthy();
    await expect(
      fsp.stat(path.join(dir, "gallery/public/2026-12/rm-01-2.jpg")),
    ).resolves.toBeTruthy();
    await expect(
      fsp.stat(path.join(dir, "gallery/public/2026-12/loc-1.jpg")),
    ).resolves.toBeTruthy();
    await expect(
      fsp.stat(path.join(dir, "gallery/public/2026-12/loc-2.jpg")),
    ).resolves.toBeTruthy();

    // Redundant JSON files were merged away
    await expect(fsp.stat(path.join(dir, "gallery/public/2026-12/rm-01-2.json"))).rejects.toThrow();
    await expect(fsp.stat(path.join(dir, "gallery/public/2026-12/loc-2.json"))).rejects.toThrow();

    // Studio private directory remains untouched and unmerged
    const studio = await scanGallery(dir, "studio");
    expect(studio.items).toHaveLength(3);

    // Built showcase manifest reads merged variants accurately
    const manifest = await buildPublicManifest(dir);
    expect(manifest.items).toHaveLength(3);
    const mergedLoc = manifest.items.find((i) => i.id === "loc-1");
    expect(mergedLoc?.variants?.map((v) => v.id)).toEqual(["loc-1", "loc-2"]);
    const mergedRm = manifest.items.find((i) => i.id === "rm-01-1");
    expect(mergedRm?.variants?.map((v) => v.id)).toEqual(["rm-01-1", "rm-01-2"]);

    // Second run is a clean no-op
    const rerun = runPublishScript([
      "--private-dir",
      path.join(dir, "gallery/private"),
      "--public-dir",
      path.join(dir, "gallery/public"),
    ]);
    expect(rerun.promoted).toHaveLength(0);
    expect(rerun.mergedGroups).toHaveLength(0);
    expect(rerun.totalPublicWorks).toBe(3);
  });
});

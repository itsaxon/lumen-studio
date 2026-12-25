#!/usr/bin/env node
/**
 * Promote local Studio works (`gallery/private/`) into the online Showcase
 * (`gallery/public/`) and merge works that share an identical normalized prompt
 * into a single canonical JSON entry with `variants[]` (keeping all variant
 * media & thumbnail files on disk for the DetailModal thumbnail switcher).
 *
 * Studio mode (`gallery/private/`) is never modified or merged.
 *
 * Usage:
 *   node scripts/publish-showcase.mjs [--private-dir <dir>] [--public-dir <dir>] [--ids id1,id2] [--dedupe-only] [--dry-run]
 */
import fs from "node:fs/promises";
import path from "node:path";
import { pathToFileURL } from "node:url";

export function normalizeShowcasePrompt(prompt) {
  return String(prompt || "")
    .replace(/\r\n?/g, "\n")
    .trim();
}

function toPosixPath(p) {
  return p.split(path.sep).join("/");
}

function getMonthDir(isoDate) {
  const d = new Date(isoDate || Date.now());
  if (Number.isNaN(d.getTime())) {
    const now = new Date();
    return `${now.getUTCFullYear()}-${String(now.getUTCMonth() + 1).padStart(2, "0")}`;
  }
  return `${d.getUTCFullYear()}-${String(d.getUTCMonth() + 1).padStart(2, "0")}`;
}

async function walkJsonFiles(dir) {
  const out = [];
  let entries;
  try {
    entries = await fs.readdir(dir, { withFileTypes: true });
  } catch {
    return out;
  }
  for (const entry of entries) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      out.push(...(await walkJsonFiles(full)));
    } else if (entry.isFile() && entry.name.endsWith(".json") && !entry.name.startsWith(".")) {
      out.push(full);
    }
  }
  return out;
}

async function fileExists(filePath) {
  try {
    await fs.access(filePath);
    return true;
  } catch {
    return false;
  }
}

function itemToVariant(item) {
  return {
    id: item.id,
    mediaType: item.mediaType === "video" ? "video" : "image",
    ...(item.provider ? { provider: item.provider } : {}),
    ...(item.model ? { model: item.model } : {}),
    ...(item.modelName ? { modelName: item.modelName } : {}),
    ...(item.params ? { params: item.params } : {}),
    ...(item.createdAt ? { createdAt: item.createdAt } : {}),
    filePath: item.filePath,
    ...(item.thumbPath ? { thumbPath: item.thumbPath } : {}),
    fileSize: item.fileSize || 0,
    ...(item.width !== undefined ? { width: item.width } : {}),
    ...(item.height !== undefined ? { height: item.height } : {}),
    ...(item.videoDuration !== undefined ? { videoDuration: item.videoDuration } : {}),
  };
}

function expandItemVariants(item) {
  const raw =
    Array.isArray(item.variants) && item.variants.length > 0
      ? item.variants
      : [itemToVariant(item)];
  const primary = itemToVariant(item);
  const seen = new Set();
  const out = [];
  for (const v of [primary, ...raw]) {
    if (!v?.filePath || seen.has(v.filePath)) continue;
    seen.add(v.filePath);
    out.push(v);
  }
  return out;
}

/**
 * Promote private items to `publicDir` and merge identical-prompt items in `publicDir`.
 */
export async function publishToShowcase({
  privateDir,
  publicDir,
  ids,
  dedupeOnly = false,
  dryRun = false,
}) {
  const privateGalleryRoot = path.dirname(privateDir);
  const publicGalleryRoot = path.dirname(publicDir);
  const idFilter = ids && ids.length > 0 ? new Set(ids) : null;

  await fs.mkdir(publicDir, { recursive: true });

  // Index already-published IDs & filePaths (including inside merged variants[])
  const existingJsonFiles = await walkJsonFiles(publicDir);
  const existingIds = new Set();
  for (const jsonPath of existingJsonFiles) {
    try {
      const parsed = JSON.parse(await fs.readFile(jsonPath, "utf-8"));
      if (parsed.id) existingIds.add(parsed.id);
      if (Array.isArray(parsed.variants)) {
        for (const v of parsed.variants) {
          if (v?.id) existingIds.add(v.id);
        }
      }
    } catch {
      // Ignore malformed JSON
    }
  }

  const promoted = [];
  const skippedExisting = [];

  if (!dedupeOnly) {
    const privateJsonFiles = await walkJsonFiles(privateDir);
    for (const srcJsonPath of privateJsonFiles) {
      let item;
      try {
        item = JSON.parse(await fs.readFile(srcJsonPath, "utf-8"));
      } catch {
        continue;
      }
      if (!item?.id || typeof item.filePath !== "string") continue;
      if (idFilter && !idFilter.has(item.id)) continue;
      if (existingIds.has(item.id)) {
        skippedExisting.push(item.id);
        continue;
      }

      const srcMediaAbs = path.join(privateGalleryRoot, item.filePath);
      if (!(await fileExists(srcMediaAbs))) continue;

      const monthDir = getMonthDir(item.createdAt);
      const destMonthDir = path.join(publicDir, monthDir);
      const mediaFilename = path.basename(srcMediaAbs);
      const destMediaAbs = path.join(destMonthDir, mediaFilename);
      const destMediaRel = toPosixPath(path.relative(publicGalleryRoot, destMediaAbs));

      let destThumbRel;
      let srcThumbAbs;
      let destThumbAbs;
      if (item.thumbPath) {
        srcThumbAbs = path.join(privateGalleryRoot, item.thumbPath);
        if (await fileExists(srcThumbAbs)) {
          destThumbAbs = path.join(destMonthDir, path.basename(srcThumbAbs));
          destThumbRel = toPosixPath(path.relative(publicGalleryRoot, destThumbAbs));
        }
      }

      const stat = await fs.stat(srcMediaAbs);
      const { references: _privateRefs, ...rest } = item;
      const publicMeta = {
        ...rest,
        isPrivate: false,
        filePath: destMediaRel,
        ...(destThumbRel ? { thumbPath: destThumbRel } : { thumbPath: undefined }),
        fileSize: stat.size,
      };
      if (!destThumbRel) delete publicMeta.thumbPath;

      const destJsonPath = path.join(destMonthDir, `${item.id}.json`);
      if (!dryRun) {
        await fs.mkdir(destMonthDir, { recursive: true });
        await fs.copyFile(srcMediaAbs, destMediaAbs);
        if (srcThumbAbs && destThumbAbs) {
          await fs.copyFile(srcThumbAbs, destThumbAbs);
        }
        await fs.writeFile(destJsonPath, `${JSON.stringify(publicMeta, null, 2)}\n`, "utf-8");
      }

      existingIds.add(item.id);
      promoted.push({ id: item.id, filePath: destMediaRel });
    }
  }

  // Merge all public JSON items sharing an identical normalized prompt
  const publicJsonFiles = await walkJsonFiles(publicDir);
  const records = [];
  for (const jsonPath of publicJsonFiles) {
    try {
      const item = JSON.parse(await fs.readFile(jsonPath, "utf-8"));
      if (!item?.id || typeof item.filePath !== "string") continue;
      records.push({ jsonPath, item });
    } catch {
      // Ignore malformed JSON
    }
  }

  records.sort((a, b) => {
    const diff =
      new Date(b.item.createdAt || 0).getTime() - new Date(a.item.createdAt || 0).getTime();
    if (diff !== 0) return diff;
    return String(a.item.id).localeCompare(String(b.item.id));
  });

  const groupsByPrompt = new Map();
  for (const rec of records) {
    const key = normalizeShowcasePrompt(rec.item.prompt);
    if (!key) continue;
    const list = groupsByPrompt.get(key) || [];
    list.push(rec);
    groupsByPrompt.set(key, list);
  }

  const mergedGroups = [];
  for (const [promptKey, group] of groupsByPrompt.entries()) {
    if (group.length < 2) continue;

    const primaryRec = group[0];
    const allVariants = [];
    const seenPaths = new Set();
    const albumSet = new Set();
    const tagSet = new Set();
    let favorite = false;

    for (const rec of group) {
      favorite = favorite || Boolean(rec.item.favorite);
      for (const a of Array.isArray(rec.item.albums) ? rec.item.albums : []) albumSet.add(a);
      for (const t of Array.isArray(rec.item.tags) ? rec.item.tags : []) tagSet.add(t);
      for (const v of expandItemVariants(rec.item)) {
        if (seenPaths.has(v.filePath)) continue;
        seenPaths.add(v.filePath);
        allVariants.push(v);
      }
    }

    const mergedMeta = {
      ...primaryRec.item,
      favorite,
      albums: Array.from(albumSet),
      tags: Array.from(tagSet),
      variants: allVariants,
    };

    const removedJsonFiles = group.slice(1).map((r) => r.jsonPath);
    if (!dryRun) {
      await fs.writeFile(primaryRec.jsonPath, `${JSON.stringify(mergedMeta, null, 2)}\n`, "utf-8");
      for (const dupJson of removedJsonFiles) {
        await fs.unlink(dupJson).catch(() => {});
      }
    }

    mergedGroups.push({
      primaryId: primaryRec.item.id,
      variantIds: allVariants.map((v) => v.id),
      removedJsonCount: removedJsonFiles.length,
      promptPreview: promptKey.slice(0, 60),
    });
  }

  const finalJsonCount = dryRun
    ? records.length +
      promoted.length -
      mergedGroups.reduce((sum, g) => sum + g.removedJsonCount, 0)
    : (await walkJsonFiles(publicDir)).length;

  return {
    promoted,
    skippedExisting,
    mergedGroups,
    totalPublicWorks: finalJsonCount,
  };
}

function parseCliArgs(argv) {
  const opts = {
    privateDir: path.resolve(process.cwd(), "gallery/private"),
    publicDir: path.resolve(process.cwd(), "gallery/public"),
    ids: undefined,
    dedupeOnly: false,
    dryRun: false,
  };
  for (let i = 0; i < argv.length; i++) {
    const arg = argv[i];
    if (arg === "--private-dir" && argv[i + 1]) {
      opts.privateDir = path.resolve(argv[++i]);
    } else if (arg === "--public-dir" && argv[i + 1]) {
      opts.publicDir = path.resolve(argv[++i]);
    } else if (arg === "--ids" && argv[i + 1]) {
      opts.ids = argv[++i]
        .split(",")
        .map((s) => s.trim())
        .filter(Boolean);
    } else if (arg === "--dedupe-only") {
      opts.dedupeOnly = true;
    } else if (arg === "--dry-run") {
      opts.dryRun = true;
    }
  }
  return opts;
}

if (process.argv[1] && import.meta.url === pathToFileURL(path.resolve(process.argv[1])).href) {
  const opts = parseCliArgs(process.argv.slice(2));
  const summary = await publishToShowcase(opts);
  console.log(JSON.stringify(summary, null, 2));
}

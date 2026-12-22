import crypto from "node:crypto";
import fs from "node:fs/promises";
import path from "node:path";
import JSZip from "jszip";
import sharp from "sharp";
import type {
  GalleryItem,
  GalleryManifest,
  GenerationMode,
  MediaType,
  ProviderId,
  ReferenceAsset,
  StorageStats,
  UsageInfo,
} from "../src/types/index.ts";

const MB = 1024 * 1024;
const THUMB_MAX_EDGE = 1280;
const THUMB_QUALITY = 88;

function renderThumbnail(input: Buffer) {
  return sharp(input)
    .resize({
      width: THUMB_MAX_EDGE,
      height: THUMB_MAX_EDGE,
      fit: "inside",
      withoutEnlargement: true,
    })
    .webp({ quality: THUMB_QUALITY });
}

export function getGalleryRoot(projectRoot = process.cwd()): string {
  return path.resolve(projectRoot, "gallery");
}

export function toPosixPath(p: string): string {
  return p.split(path.sep).join("/");
}

function getMonthDir(isoDate: string): string {
  const d = new Date(isoDate);
  if (Number.isNaN(d.getTime())) {
    const now = new Date();
    return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, "0")}`;
  }
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}`;
}

export async function ensureGalleryDirs(projectRoot = process.cwd()): Promise<string> {
  const root = getGalleryRoot(projectRoot);
  await Promise.all([
    fs.mkdir(path.join(root, "public"), { recursive: true }),
    fs.mkdir(path.join(root, "private"), { recursive: true }),
    fs.mkdir(path.join(root, ".trash"), { recursive: true }),
    fs.mkdir(path.join(root, "refs"), { recursive: true }),
  ]);
  return root;
}

async function walkJsonFiles(dir: string): Promise<string[]> {
  const results: string[] = [];
  let entries: import("node:fs").Dirent[];
  try {
    entries = await fs.readdir(dir, { withFileTypes: true });
  } catch {
    return results;
  }
  for (const entry of entries) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      results.push(...(await walkJsonFiles(full)));
    } else if (entry.isFile() && entry.name.endsWith(".json") && !entry.name.startsWith(".")) {
      results.push(full);
    }
  }
  return results;
}

async function fileExists(p: string): Promise<boolean> {
  try {
    await fs.access(p);
    return true;
  } catch {
    return false;
  }
}

export async function scanGallery(projectRoot = process.cwd()): Promise<{
  items: GalleryItem[];
  albums: string[];
  tags: string[];
  stats: StorageStats;
}> {
  const root = await ensureGalleryDirs(projectRoot);
  const scopes: Array<{ dir: string; isPrivate: boolean; trashed: boolean }> = [
    { dir: path.join(root, "public"), isPrivate: false, trashed: false },
    { dir: path.join(root, "private"), isPrivate: true, trashed: false },
    { dir: path.join(root, ".trash"), isPrivate: true, trashed: true },
  ];

  const items: GalleryItem[] = [];
  const albumSet = new Set<string>();
  const tagSet = new Set<string>();

  let publicBytes = 0;
  let privateBytes = 0;
  let trashBytes = 0;
  let largestFileBytes = 0;
  let largestFilePath: string | undefined;

  for (const scope of scopes) {
    const jsonFiles = await walkJsonFiles(scope.dir);
    for (const jsonPath of jsonFiles) {
      try {
        const raw = await fs.readFile(jsonPath, "utf-8");
        const parsed = JSON.parse(raw) as GalleryItem & {
          rawRequest?: unknown;
          rawResponse?: unknown;
        };
        if (!parsed.id || !parsed.filePath) continue;

        // Raw provider payloads are no longer part of the product; strip legacy
        // fields lazily so existing gallery folders stay clean.
        if ("rawRequest" in parsed || "rawResponse" in parsed) {
          delete parsed.rawRequest;
          delete parsed.rawResponse;
          await fs.writeFile(jsonPath, JSON.stringify(parsed, null, 2), "utf-8").catch(() => {});
        }

        const absMedia = path.join(root, parsed.filePath);
        let size = parsed.fileSize || 0;
        try {
          const st = await fs.stat(absMedia);
          size = st.size;
        } catch {
          // Media file missing on disk -> skip broken entry
          continue;
        }

        // Also count thumb size if present
        let thumbBytes = 0;
        let thumbPath = parsed.thumbPath;
        if (thumbPath) {
          const absThumb = path.join(root, thumbPath);
          try {
            const st = await fs.stat(absThumb);
            thumbBytes = st.size;
          } catch {
            thumbPath = undefined;
          }
        }

        const normalized: GalleryItem = {
          ...parsed,
          fileSize: size,
          thumbPath,
          isPrivate: scope.isPrivate,
          trashed: scope.trashed,
          albums: Array.isArray(parsed.albums) ? parsed.albums : [],
          tags: Array.isArray(parsed.tags) ? parsed.tags : [],
          favorite: Boolean(parsed.favorite),
        };

        items.push(normalized);
        if (!scope.trashed) {
          for (const a of normalized.albums) albumSet.add(a);
          for (const t of normalized.tags) tagSet.add(t);
        }

        if (scope.trashed) {
          trashBytes += size + thumbBytes;
        } else if (scope.isPrivate) {
          privateBytes += size + thumbBytes;
        } else {
          publicBytes += size + thumbBytes;
          if (size > largestFileBytes) {
            largestFileBytes = size;
            largestFilePath = normalized.filePath;
          }
        }
      } catch {
        // Ignore unreadable JSON
      }
    }
  }

  items.sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime());

  const warnings: StorageStats["warnings"] = [];
  if (largestFileBytes > 80 * MB) {
    warnings.push({
      code: "FILE_NEAR_100MB",
      message: `公开画廊存在超大文件 (${(largestFileBytes / MB).toFixed(1)} MB)，接近 GitHub 单文件 100 MB 限制。`,
      messageEn: `A public gallery file is ${(largestFileBytes / MB).toFixed(1)} MB, approaching GitHub's 100 MB single-file limit.`,
    });
  }
  if (publicBytes > 750 * MB) {
    warnings.push({
      code: "PAGES_NEAR_1GB",
      message: `公开画廊已占 ${(publicBytes / MB).toFixed(0)} MB，接近 GitHub Pages / Git LFS 免费 1 GB 限额。`,
      messageEn: `Public gallery uses ${(publicBytes / MB).toFixed(0)} MB, approaching the 1 GB GitHub Pages / Git LFS free tier limit.`,
    });
  }

  const publicItemCount = items.filter((i) => !i.isPrivate && !i.trashed).length;

  return {
    items,
    albums: Array.from(albumSet).sort(),
    tags: Array.from(tagSet).sort(),
    stats: {
      publicBytes,
      privateBytes,
      trashBytes,
      totalBytes: publicBytes + privateBytes + trashBytes,
      itemCount: items.filter((i) => !i.trashed).length,
      publicItemCount,
      largestFileBytes,
      largestFilePath,
      warnings,
    },
  };
}

function guessExtension(mimeOrUrl: string, mediaType: MediaType): string {
  const lower = mimeOrUrl.toLowerCase();
  if (lower.includes("webp")) return "webp";
  if (lower.includes("jpeg") || lower.includes("jpg")) return "jpg";
  if (lower.includes("png")) return "png";
  if (lower.includes("gif")) return "gif";
  if (lower.includes("webm")) return "webm";
  if (lower.includes("quicktime") || lower.includes(".mov")) return "mov";
  if (lower.includes("mp4")) return "mp4";
  return mediaType === "video" ? "mp4" : "png";
}

function decodeDataUrl(dataUrl: string): { buffer: Buffer; mimeType: string } | null {
  const match = dataUrl.match(/^data:([^;]+);base64,(.+)$/);
  if (!match?.[1] || !match[2]) return null;
  return {
    mimeType: match[1],
    buffer: Buffer.from(match[2], "base64"),
  };
}

export interface SaveGeneratedMediaInput {
  id?: string;
  mediaType: MediaType;
  mode: GenerationMode;
  provider: ProviderId;
  model: string;
  modelName?: string;
  prompt: string;
  negativePrompt?: string;
  params: Record<string, unknown>;
  seed?: number;
  durationMs?: number;
  isPrivate?: boolean;
  albums?: string[];
  tags?: string[];
  references?: ReferenceAsset[];
  usage?: UsageInfo;
  batchId?: string;
  /** Either remote URL, data URL, or raw base64 + mimeType */
  sourceUrl?: string;
  sourceBase64?: string;
  sourceMimeType?: string;
}

async function persistReferences(
  refs: ReferenceAsset[] | undefined,
  monthDir: string,
  root: string,
): Promise<ReferenceAsset[] | undefined> {
  if (!refs || refs.length === 0) return undefined;
  const saved: ReferenceAsset[] = [];
  const refDir = path.join(root, "refs", monthDir);
  await fs.mkdir(refDir, { recursive: true });

  for (const ref of refs) {
    if (ref.savedPath) {
      saved.push(ref);
      continue;
    }
    const decoded = decodeDataUrl(ref.url);
    if (!decoded) {
      saved.push(ref);
      continue;
    }
    try {
      const refId = `ref_${Date.now()}_${crypto.randomBytes(3).toString("hex")}`;
      const ext = guessExtension(decoded.mimeType, "image");
      const filename = `${refId}.${ext}`;
      const absPath = path.join(refDir, filename);
      await fs.writeFile(absPath, decoded.buffer);
      const relPath = toPosixPath(path.relative(root, absPath));
      saved.push({
        role: ref.role,
        name: ref.name,
        mimeType: decoded.mimeType,
        url: relPath,
        savedPath: relPath,
      });
    } catch {
      saved.push({ ...ref, url: "" });
    }
  }
  return saved;
}

export async function saveGeneratedMedia(
  input: SaveGeneratedMediaInput,
  projectRoot = process.cwd(),
): Promise<GalleryItem> {
  const root = await ensureGalleryDirs(projectRoot);
  const id = input.id || `${Date.now().toString(36)}_${crypto.randomBytes(4).toString("hex")}`;
  const createdAt = new Date().toISOString();
  const monthDir = getMonthDir(createdAt);
  const visibilityDir = input.isPrivate ? "private" : "public";
  const targetDir = path.join(root, visibilityDir, monthDir);
  await fs.mkdir(targetDir, { recursive: true });

  let mediaBuffer: Buffer;
  let mimeType = input.sourceMimeType || "";

  if (input.sourceBase64) {
    const asData = decodeDataUrl(input.sourceBase64);
    if (asData) {
      mediaBuffer = asData.buffer;
      mimeType = asData.mimeType;
    } else {
      mediaBuffer = Buffer.from(input.sourceBase64, "base64");
    }
  } else if (input.sourceUrl) {
    const asData = decodeDataUrl(input.sourceUrl);
    if (asData) {
      mediaBuffer = asData.buffer;
      mimeType = asData.mimeType;
    } else {
      const resp = await fetch(input.sourceUrl);
      if (!resp.ok) {
        throw new Error(`Failed to download generated media (${resp.status}): ${resp.statusText}`);
      }
      mimeType = resp.headers.get("content-type") || mimeType;
      const arr = await resp.arrayBuffer();
      mediaBuffer = Buffer.from(arr);
    }
  } else {
    throw new Error("Either sourceUrl or sourceBase64 must be provided");
  }

  const ext = guessExtension(mimeType || input.sourceUrl || "", input.mediaType);
  const mediaFilename = `${id}.${ext}`;
  const absMediaPath = path.join(targetDir, mediaFilename);
  await fs.writeFile(absMediaPath, mediaBuffer);

  let width: number | undefined;
  let height: number | undefined;
  let thumbPath: string | undefined;

  if (input.mediaType === "image") {
    try {
      const meta = await sharp(mediaBuffer).metadata();
      width = meta.width;
      height = meta.height;

      const thumbFilename = `${id}.thumb.webp`;
      const absThumbPath = path.join(targetDir, thumbFilename);
      await renderThumbnail(mediaBuffer).toFile(absThumbPath);
      thumbPath = toPosixPath(path.relative(root, absThumbPath));
    } catch {
      // If sharp fails on an unusual image format, gracefully fall back to original
    }
  }

  const persistedRefs = await persistReferences(input.references, monthDir, root);

  const item: GalleryItem = {
    id,
    mediaType: input.mediaType,
    mode: input.mode,
    provider: input.provider,
    model: input.model,
    modelName: input.modelName,
    prompt: input.prompt,
    negativePrompt: input.negativePrompt,
    params: input.params,
    seed: input.seed,
    durationMs: input.durationMs,
    createdAt,
    filePath: toPosixPath(path.relative(root, absMediaPath)),
    thumbPath,
    fileSize: mediaBuffer.byteLength,
    width,
    height,
    favorite: false,
    isPrivate: Boolean(input.isPrivate),
    trashed: false,
    albums: input.albums ?? [],
    tags: input.tags ?? [],
    references: persistedRefs,
    usage: input.usage,
    batchId: input.batchId,
  };

  const jsonPath = path.join(targetDir, `${id}.json`);
  await fs.writeFile(jsonPath, JSON.stringify(item, null, 2), "utf-8");
  return item;
}

async function locateItemJson(
  id: string,
  projectRoot = process.cwd(),
): Promise<{ jsonPath: string; item: GalleryItem; root: string } | null> {
  const root = await ensureGalleryDirs(projectRoot);
  const dirs = [path.join(root, "public"), path.join(root, "private"), path.join(root, ".trash")];
  for (const dir of dirs) {
    const files = await walkJsonFiles(dir);
    for (const file of files) {
      if (path.basename(file) === `${id}.json`) {
        const item = JSON.parse(await fs.readFile(file, "utf-8")) as GalleryItem;
        return { jsonPath: file, item, root };
      }
    }
  }
  return null;
}

export async function saveVideoPoster(
  id: string,
  posterBuffer: Buffer,
  meta: { width?: number; height?: number; videoDuration?: number },
  projectRoot = process.cwd(),
): Promise<GalleryItem | null> {
  const located = await locateItemJson(id, projectRoot);
  if (!located) return null;
  const { jsonPath, item, root } = located;
  const dir = path.dirname(jsonPath);
  const absThumb = path.join(dir, `${id}.thumb.webp`);

  try {
    const webpBuf = await renderThumbnail(posterBuffer).toBuffer();
    await fs.writeFile(absThumb, webpBuf);
  } catch {
    await fs.writeFile(absThumb, posterBuffer);
  }

  const updated: GalleryItem = {
    ...item,
    thumbPath: toPosixPath(path.relative(root, absThumb)),
    width: meta.width ?? item.width,
    height: meta.height ?? item.height,
    videoDuration: meta.videoDuration ?? item.videoDuration,
  };
  await fs.writeFile(jsonPath, JSON.stringify(updated, null, 2), "utf-8");
  return updated;
}

async function moveFileSafe(src: string, dest: string): Promise<void> {
  await fs.mkdir(path.dirname(dest), { recursive: true });
  try {
    await fs.rename(src, dest);
  } catch {
    await fs.copyFile(src, dest);
    await fs.unlink(src);
  }
}

export async function updateItemMetadata(
  id: string,
  patch: Partial<Pick<GalleryItem, "favorite" | "albums" | "tags" | "isPrivate">>,
  projectRoot = process.cwd(),
): Promise<GalleryItem | null> {
  const located = await locateItemJson(id, projectRoot);
  if (!located) return null;
  const { jsonPath, item, root } = located;

  let nextItem: GalleryItem = {
    ...item,
    favorite: patch.favorite ?? item.favorite,
    albums: patch.albums ?? item.albums,
    tags: patch.tags ?? item.tags,
  };
  let nextJsonPath = jsonPath;

  // Handle public <-> private directory move
  if (typeof patch.isPrivate === "boolean" && patch.isPrivate !== item.isPrivate && !item.trashed) {
    const monthDir = getMonthDir(item.createdAt);
    const targetDir = path.join(root, patch.isPrivate ? "private" : "public", monthDir);
    await fs.mkdir(targetDir, { recursive: true });

    const oldMediaAbs = path.join(root, item.filePath);
    const newMediaAbs = path.join(targetDir, path.basename(oldMediaAbs));
    if (await fileExists(oldMediaAbs)) {
      await moveFileSafe(oldMediaAbs, newMediaAbs);
    }

    let newThumbRel = item.thumbPath;
    if (item.thumbPath) {
      const oldThumbAbs = path.join(root, item.thumbPath);
      const newThumbAbs = path.join(targetDir, path.basename(oldThumbAbs));
      if (await fileExists(oldThumbAbs)) {
        await moveFileSafe(oldThumbAbs, newThumbAbs);
        newThumbRel = toPosixPath(path.relative(root, newThumbAbs));
      }
    }

    nextJsonPath = path.join(targetDir, `${id}.json`);
    nextItem = {
      ...nextItem,
      isPrivate: patch.isPrivate,
      filePath: toPosixPath(path.relative(root, newMediaAbs)),
      thumbPath: newThumbRel,
    };
    await fs.unlink(jsonPath).catch(() => {});
  }

  await fs.writeFile(nextJsonPath, JSON.stringify(nextItem, null, 2), "utf-8");
  return nextItem;
}

export async function trashItem(id: string, projectRoot = process.cwd()): Promise<boolean> {
  const located = await locateItemJson(id, projectRoot);
  if (!located) return false;
  const { jsonPath, item, root } = located;
  const trashDir = path.join(root, ".trash");
  await fs.mkdir(trashDir, { recursive: true });

  const oldMedia = path.join(root, item.filePath);
  const newMedia = path.join(trashDir, path.basename(oldMedia));
  if (await fileExists(oldMedia)) await moveFileSafe(oldMedia, newMedia);

  let newThumb: string | undefined;
  if (item.thumbPath) {
    const oldThumb = path.join(root, item.thumbPath);
    const destThumb = path.join(trashDir, path.basename(oldThumb));
    if (await fileExists(oldThumb)) {
      await moveFileSafe(oldThumb, destThumb);
      newThumb = toPosixPath(path.relative(root, destThumb));
    }
  }

  const updated: GalleryItem = {
    ...item,
    trashed: true,
    filePath: toPosixPath(path.relative(root, newMedia)),
    thumbPath: newThumb,
  };
  await fs.writeFile(path.join(trashDir, `${id}.json`), JSON.stringify(updated, null, 2), "utf-8");
  await fs.unlink(jsonPath).catch(() => {});
  return true;
}

export async function restoreItem(
  id: string,
  projectRoot = process.cwd(),
): Promise<GalleryItem | null> {
  const located = await locateItemJson(id, projectRoot);
  if (!located) return null;
  const { jsonPath, item, root } = located;

  const monthDir = getMonthDir(item.createdAt);
  const targetDir = path.join(root, item.isPrivate ? "private" : "public", monthDir);
  await fs.mkdir(targetDir, { recursive: true });

  const oldMedia = path.join(root, item.filePath);
  const newMedia = path.join(targetDir, path.basename(oldMedia));
  if (await fileExists(oldMedia)) await moveFileSafe(oldMedia, newMedia);

  let newThumb: string | undefined;
  if (item.thumbPath) {
    const oldThumb = path.join(root, item.thumbPath);
    const destThumb = path.join(targetDir, path.basename(oldThumb));
    if (await fileExists(oldThumb)) {
      await moveFileSafe(oldThumb, destThumb);
      newThumb = toPosixPath(path.relative(root, destThumb));
    }
  }

  const updated: GalleryItem = {
    ...item,
    trashed: false,
    filePath: toPosixPath(path.relative(root, newMedia)),
    thumbPath: newThumb,
  };
  await fs.writeFile(path.join(targetDir, `${id}.json`), JSON.stringify(updated, null, 2), "utf-8");
  await fs.unlink(jsonPath).catch(() => {});
  return updated;
}

export async function deleteItemForever(id: string, projectRoot = process.cwd()): Promise<boolean> {
  const located = await locateItemJson(id, projectRoot);
  if (!located) return false;
  const { jsonPath, item, root } = located;
  await fs.unlink(path.join(root, item.filePath)).catch(() => {});
  if (item.thumbPath) {
    await fs.unlink(path.join(root, item.thumbPath)).catch(() => {});
  }
  await fs.unlink(jsonPath).catch(() => {});
  return true;
}

export async function emptyTrash(projectRoot = process.cwd()): Promise<number> {
  const root = await ensureGalleryDirs(projectRoot);
  const trashDir = path.join(root, ".trash");
  const files = await fs.readdir(trashDir).catch(() => []);
  let count = 0;
  for (const f of files) {
    if (f.endsWith(".json")) count++;
    await fs.rm(path.join(trashDir, f), { recursive: true, force: true }).catch(() => {});
  }
  return count;
}

export async function exportItemsToZip(
  ids: string[],
  projectRoot = process.cwd(),
): Promise<Buffer> {
  const root = await ensureGalleryDirs(projectRoot);
  const { items } = await scanGallery(projectRoot);
  const idSet = new Set(ids);
  const selected =
    ids.length > 0 ? items.filter((i) => idSet.has(i.id)) : items.filter((i) => !i.trashed);

  const zip = new JSZip();
  const manifestItems: GalleryItem[] = [];

  for (const item of selected) {
    const absMedia = path.join(root, item.filePath);
    try {
      const mediaBuf = await fs.readFile(absMedia);
      zip.file(item.filePath, mediaBuf);
      const jsonRel = item.filePath.replace(/\.[^.]+$/, ".json");
      zip.file(jsonRel, JSON.stringify(item, null, 2));
      if (item.thumbPath) {
        const thumbBuf = await fs.readFile(path.join(root, item.thumbPath)).catch(() => null);
        if (thumbBuf) zip.file(item.thumbPath, thumbBuf);
      }
      manifestItems.push(item);
    } catch {
      // Skip missing file
    }
  }

  zip.file(
    "lumen-export.json",
    JSON.stringify(
      { exportedAt: new Date().toISOString(), count: manifestItems.length, items: manifestItems },
      null,
      2,
    ),
  );

  return zip.generateAsync({
    type: "nodebuffer",
    compression: "DEFLATE",
    compressionOptions: { level: 6 },
  });
}

export async function importArchiveFromZip(
  zipBuffer: Buffer,
  projectRoot = process.cwd(),
): Promise<{ imported: number }> {
  const root = await ensureGalleryDirs(projectRoot);
  const zip = await JSZip.loadAsync(zipBuffer);
  let imported = 0;

  const jsonEntries = Object.values(zip.files).filter(
    (f) =>
      !f.dir &&
      f.name.endsWith(".json") &&
      path.basename(f.name) !== "lumen-export.json" &&
      path.basename(f.name) !== "manifest.json",
  );

  for (const entry of jsonEntries) {
    try {
      const text = await entry.async("string");
      const meta = JSON.parse(text) as GalleryItem;
      if (!meta.id || !meta.filePath) continue;

      const mediaZipFile =
        zip.file(meta.filePath) ||
        zip.file(entry.name.replace(/\.json$/, path.extname(meta.filePath)));
      if (!mediaZipFile) continue;

      const monthDir = getMonthDir(meta.createdAt);
      const scope = meta.isPrivate ? "private" : "public";
      const targetDir = path.join(root, scope, monthDir);
      await fs.mkdir(targetDir, { recursive: true });

      const ext = path.extname(meta.filePath) || (meta.mediaType === "video" ? ".mp4" : ".png");
      const absMedia = path.join(targetDir, `${meta.id}${ext}`);
      const mediaBuf = await mediaZipFile.async("nodebuffer");
      await fs.writeFile(absMedia, mediaBuf);

      let thumbRel: string | undefined;
      if (meta.thumbPath && zip.file(meta.thumbPath)) {
        const absThumb = path.join(targetDir, `${meta.id}.thumb.webp`);
        const thumbBuf = await zip.file(meta.thumbPath)!.async("nodebuffer");
        await fs.writeFile(absThumb, thumbBuf);
        thumbRel = toPosixPath(path.relative(root, absThumb));
      } else if (meta.mediaType === "image") {
        try {
          const absThumb = path.join(targetDir, `${meta.id}.thumb.webp`);
          await renderThumbnail(mediaBuf).toFile(absThumb);
          thumbRel = toPosixPath(path.relative(root, absThumb));
        } catch {
          // ignore
        }
      }

      const normalized: GalleryItem = {
        ...meta,
        trashed: false,
        filePath: toPosixPath(path.relative(root, absMedia)),
        thumbPath: thumbRel,
        fileSize: mediaBuf.byteLength,
      };
      await fs.writeFile(
        path.join(targetDir, `${meta.id}.json`),
        JSON.stringify(normalized, null, 2),
        "utf-8",
      );
      imported++;
    } catch {
      // skip malformed entry
    }
  }

  return { imported };
}

export async function buildPublicManifest(projectRoot = process.cwd()): Promise<GalleryManifest> {
  const { items, albums, tags } = await scanGallery(projectRoot);
  const publicItems = items.filter((i) => !i.isPrivate && !i.trashed);
  return {
    generatedAt: new Date().toISOString(),
    version: 1,
    items: publicItems,
    albums,
    tags,
  };
}

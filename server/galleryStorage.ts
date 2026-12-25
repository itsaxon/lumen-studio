import crypto from "node:crypto";
import fs from "node:fs/promises";
import path from "node:path";
import JSZip from "jszip";
import sharp from "sharp";
import type {
  GalleryItem,
  GalleryManifest,
  GalleryMediaVariant,
  GenerationMode,
  MediaType,
  ProviderId,
  ReferenceAsset,
  StorageStats,
  UsageInfo,
} from "../src/types/index.ts";
import {
  asFiniteNumber,
  asString,
  assertSafeRemoteUrl,
  HttpError,
  isSafeZipEntryName,
  isValidItemId,
  readCappedResponse,
  resolveContained,
  sanitizeStringArray,
} from "./security.ts";
import { mergeShowcaseItemsByPrompt } from "./showcaseMerge.ts";

const MB = 1024 * 1024;
const THUMB_MAX_EDGE = 1280;
const THUMB_QUALITY = 88;
const MAX_MEDIA_BYTES = 300 * MB;
const MAX_REFERENCE_BYTES = 10 * MB;
const MAX_REFERENCES = 8;
const MAX_ZIP_ENTRIES = 5000;
const MAX_ZIP_ENTRY_BYTES = 300 * MB;
const MAX_ZIP_TOTAL_BYTES = 1024 * MB;
const MAX_ORDER_IDS = 10000;

let orderQueue: Promise<unknown> = Promise.resolve();
let orderTmpSeq = 0;

function enqueueOrder<T>(fn: () => Promise<T>): Promise<T> {
  const run = orderQueue.then(fn, fn);
  orderQueue = run.then(
    () => undefined,
    () => undefined,
  );
  return run;
}

function getOrderFilePath(projectRoot = process.cwd()): string {
  return path.join(getGalleryRoot(projectRoot), ".order.json");
}

function sanitizeOrderIds(raw: unknown): string[] {
  if (!Array.isArray(raw)) return [];
  const seen = new Set<string>();
  const out: string[] = [];
  for (const entry of raw) {
    if (typeof entry !== "string" || !isValidItemId(entry) || seen.has(entry)) continue;
    seen.add(entry);
    out.push(entry);
    if (out.length >= MAX_ORDER_IDS) break;
  }
  return out;
}

async function readOrderUnsafe(projectRoot: string): Promise<{ exists: boolean; ids: string[] }> {
  const file = getOrderFilePath(projectRoot);
  let raw: string;
  try {
    raw = await fs.readFile(file, "utf-8");
  } catch {
    return { exists: false, ids: [] };
  }
  try {
    return { exists: true, ids: sanitizeOrderIds(JSON.parse(raw)) };
  } catch {
    return { exists: false, ids: [] };
  }
}

async function writeOrderUnsafe(ids: string[], projectRoot: string): Promise<void> {
  const file = getOrderFilePath(projectRoot);
  const tmpFile = `${file}.${process.pid}.${++orderTmpSeq}.tmp`;
  try {
    await fs.writeFile(tmpFile, JSON.stringify(ids, null, 2), "utf-8");
    await fs.rename(tmpFile, file);
  } catch (err) {
    await fs.unlink(tmpFile).catch(() => {});
    throw err;
  }
}

export async function readGalleryOrder(projectRoot = process.cwd()): Promise<string[]> {
  await ensureGalleryDirs(projectRoot);
  return enqueueOrder(async () => (await readOrderUnsafe(projectRoot)).ids);
}

export async function saveGalleryOrder(
  ids: unknown,
  projectRoot = process.cwd(),
): Promise<string[]> {
  if (!Array.isArray(ids)) {
    throw new HttpError(400, "`ids` must be an array of item ids");
  }
  const clean = sanitizeOrderIds(ids);
  await ensureGalleryDirs(projectRoot);
  return enqueueOrder(async () => {
    await writeOrderUnsafe(clean, projectRoot);
    return clean;
  });
}

async function prependItemToOrderIfPresent(id: string, projectRoot: string): Promise<void> {
  await enqueueOrder(async () => {
    const { exists, ids } = await readOrderUnsafe(projectRoot);
    if (!exists) return;
    const next = [id, ...ids.filter((existing) => existing !== id)].slice(0, MAX_ORDER_IDS);
    await writeOrderUnsafe(next, projectRoot);
  });
}

async function removeItemFromOrderIfPresent(id: string, projectRoot: string): Promise<void> {
  await enqueueOrder(async () => {
    const { exists, ids } = await readOrderUnsafe(projectRoot);
    if (!exists) return;
    const next = ids.filter((existing) => existing !== id);
    if (next.length !== ids.length) {
      await writeOrderUnsafe(next, projectRoot);
    }
  });
}
const VALID_MODES: GenerationMode[] = [
  "text-to-image",
  "image-to-image",
  "text-to-video",
  "image-to-video",
];
const VALID_PROVIDERS: ProviderId[] = [
  "openai",
  "volcengine-ark",
  "bailian",
  "bailian-tokenplan",
  "modelgo",
];
const VALID_REF_ROLES: ReferenceAsset["role"][] = [
  "reference",
  "first_frame",
  "last_frame",
  "mask",
];
const IMAGE_MIME_RE = /^image\/(png|jpeg|jpg|webp|gif)$/;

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

/**
 * Where a gallery scan looks:
 * - "all": every directory (used by the Pages manifest builder)
 * - "studio": the local library only — private/, never the Pages showcase
 * - "showcase": the public exhibition only — gallery/public/
 */
export type GalleryScanScope = "all" | "studio" | "showcase";

export async function scanGallery(
  projectRoot = process.cwd(),
  scope: GalleryScanScope = "all",
): Promise<{
  items: GalleryItem[];
  albums: string[];
  tags: string[];
  stats: StorageStats;
}> {
  const root = await ensureGalleryDirs(projectRoot);
  const scopeDirs: Array<{ key: "public" | "private"; dir: string; isPrivate: boolean }> = [
    { key: "public", dir: path.join(root, "public"), isPrivate: false },
    { key: "private", dir: path.join(root, "private"), isPrivate: true },
  ];
  const scopes = scopeDirs.filter((s) =>
    scope === "all" ? true : scope === "studio" ? s.key === "private" : s.key === "public",
  );

  const items: GalleryItem[] = [];
  const albumSet = new Set<string>();
  const tagSet = new Set<string>();

  let publicBytes = 0;
  let privateBytes = 0;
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
        if (!isValidItemId(parsed.id) || typeof parsed.filePath !== "string") continue;

        // Raw provider payloads are no longer part of the product; strip legacy
        // fields lazily so existing gallery folders stay clean.
        if ("rawRequest" in parsed || "rawResponse" in parsed) {
          delete parsed.rawRequest;
          delete parsed.rawResponse;
          await fs.writeFile(jsonPath, JSON.stringify(parsed, null, 2), "utf-8").catch(() => {});
        }

        const absMedia = resolveContained(root, parsed.filePath);
        if (!absMedia) continue; // path escapes gallery root -> refuse entry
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
          const absThumb = resolveContained(root, thumbPath);
          try {
            if (!absThumb) throw new Error("thumb path escapes gallery root");
            const st = await fs.stat(absThumb);
            thumbBytes = st.size;
          } catch {
            thumbPath = undefined;
          }
        }

        // Validate any merged variants on disk and include extra variant assets in storage stats.
        let validatedVariants: GalleryMediaVariant[] | undefined;
        let extraVariantBytes = 0;
        let maxVariantFileSize = size;
        let maxVariantFilePath = parsed.filePath;
        if (Array.isArray(parsed.variants) && parsed.variants.length > 0) {
          const countedPaths = new Set<string>([parsed.filePath]);
          if (thumbPath) countedPaths.add(thumbPath);
          const nextVariants: GalleryMediaVariant[] = [];
          const seenVariantPaths = new Set<string>();

          for (const rawVar of parsed.variants) {
            if (
              !rawVar ||
              typeof rawVar !== "object" ||
              !isValidItemId(rawVar.id) ||
              typeof rawVar.filePath !== "string" ||
              seenVariantPaths.has(rawVar.filePath)
            ) {
              continue;
            }
            const absVarMedia = resolveContained(root, rawVar.filePath);
            if (!absVarMedia) continue;
            let varSize = rawVar.fileSize || 0;
            try {
              const st = await fs.stat(absVarMedia);
              varSize = st.size;
            } catch {
              continue;
            }
            seenVariantPaths.add(rawVar.filePath);

            let varThumbPath = rawVar.thumbPath;
            let varThumbBytes = 0;
            if (varThumbPath) {
              const absVarThumb = resolveContained(root, varThumbPath);
              try {
                if (!absVarThumb) throw new Error("variant thumb path escapes gallery root");
                const st = await fs.stat(absVarThumb);
                varThumbBytes = st.size;
              } catch {
                varThumbPath = undefined;
              }
            }

            if (!countedPaths.has(rawVar.filePath)) {
              countedPaths.add(rawVar.filePath);
              extraVariantBytes += varSize;
              if (varSize > maxVariantFileSize) {
                maxVariantFileSize = varSize;
                maxVariantFilePath = rawVar.filePath;
              }
            }
            if (varThumbPath && !countedPaths.has(varThumbPath)) {
              countedPaths.add(varThumbPath);
              extraVariantBytes += varThumbBytes;
            }

            nextVariants.push({
              ...rawVar,
              mediaType: rawVar.mediaType === "video" ? "video" : "image",
              fileSize: varSize,
              thumbPath: varThumbPath,
            });
          }

          if (nextVariants.length > 1) {
            validatedVariants = nextVariants;
          }
        }

        const { variants: _rawVariants, ...parsedRest } = parsed;
        const normalized: GalleryItem = {
          ...parsedRest,
          fileSize: size,
          thumbPath,
          isPrivate: scope.isPrivate,
          albums: Array.isArray(parsed.albums) ? parsed.albums : [],
          tags: Array.isArray(parsed.tags) ? parsed.tags : [],
          favorite: Boolean(parsed.favorite),
          ...(validatedVariants ? { variants: validatedVariants } : {}),
        };

        items.push(normalized);
        for (const a of normalized.albums) albumSet.add(a);
        for (const t of normalized.tags) tagSet.add(t);

        if (scope.isPrivate) {
          privateBytes += size + thumbBytes + extraVariantBytes;
        } else {
          publicBytes += size + thumbBytes + extraVariantBytes;
          if (maxVariantFileSize > largestFileBytes) {
            largestFileBytes = maxVariantFileSize;
            largestFilePath = maxVariantFilePath;
          }
        }
      } catch {
        // Ignore unreadable JSON
      }
    }
  }

  const orderIds = await readGalleryOrder(projectRoot);
  if (orderIds.length > 0) {
    const rank = new Map<string, number>();
    orderIds.forEach((id, idx) => {
      rank.set(id, idx);
    });
    items.sort((a, b) => {
      const ra = rank.get(a.id);
      const rb = rank.get(b.id);
      if (ra !== undefined && rb !== undefined) return ra - rb;
      // Newly created items not yet listed in .order.json stay at the front (newest-first).
      if (ra === undefined && rb !== undefined) return -1;
      if (ra !== undefined && rb === undefined) return 1;
      return new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime();
    });
  } else {
    items.sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime());
  }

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

  const publicItemCount = items.filter((i) => !i.isPrivate).length;

  return {
    items,
    albums: Array.from(albumSet).sort(),
    tags: Array.from(tagSet).sort(),
    stats: {
      publicBytes,
      privateBytes,
      totalBytes: publicBytes + privateBytes,
      itemCount: items.length,
      publicItemCount,
      largestFileBytes,
      largestFilePath,
      warnings,
    },
  };
}

function guessExtension(mimeOrUrl: string, mediaType: MediaType): string {
  const lower = mimeOrUrl.toLowerCase();
  if (lower.includes("svg")) return "svg";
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

  for (const ref of refs.slice(0, MAX_REFERENCES)) {
    const role = VALID_REF_ROLES.includes(ref.role) ? ref.role : "reference";
    const name = asString(ref.name, "reference", 200);
    // An existing savedPath is only trusted when it stays inside gallery/refs.
    if (ref.savedPath) {
      const absSaved = resolveContained(
        path.join(root, "refs"),
        ref.savedPath.replace(/^refs\//, ""),
      );
      if (absSaved && (await fileExists(absSaved))) {
        const rel = toPosixPath(path.relative(root, absSaved));
        saved.push({
          role,
          name,
          mimeType: asString(ref.mimeType, "image/png", 100),
          url: rel,
          savedPath: rel,
        });
        continue;
      }
    }
    const decoded = decodeDataUrl(ref.url);
    if (!decoded || decoded.buffer.byteLength > MAX_REFERENCE_BYTES) {
      // Remote URL or oversized/invalid data: keep metadata only, never write.
      const remote = typeof ref.url === "string" && /^https?:\/\//.test(ref.url) ? ref.url : "";
      saved.push({ role, name, mimeType: asString(ref.mimeType, "image/png", 100), url: remote });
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
        role,
        name,
        mimeType: decoded.mimeType,
        url: relPath,
        savedPath: relPath,
      });
    } catch {
      saved.push({ role, name, mimeType: asString(ref.mimeType, "image/png", 100), url: "" });
    }
  }
  return saved;
}

/**
 * Persist an uploaded reference image immediately (gallery/refs/<month>/...) so
 * tasks/items only ever store a small relative path instead of megabytes of
 * base64. Returns the stored ReferenceAsset.
 */
export async function saveReferenceAsset(
  input: { dataUrl: string; name?: string; role?: string; mimeType?: string },
  projectRoot = process.cwd(),
): Promise<ReferenceAsset> {
  const root = await ensureGalleryDirs(projectRoot);
  const decoded = decodeDataUrl(input.dataUrl);
  if (!decoded) throw new HttpError(400, "Invalid reference dataUrl");
  if (!IMAGE_MIME_RE.test(decoded.mimeType)) {
    throw new HttpError(400, `Unsupported reference image type: ${decoded.mimeType}`);
  }
  if (decoded.buffer.byteLength > MAX_REFERENCE_BYTES) {
    throw new HttpError(413, "Reference image exceeds 10 MB");
  }
  const monthDir = getMonthDir(new Date().toISOString());
  const refDir = path.join(root, "refs", monthDir);
  await fs.mkdir(refDir, { recursive: true });
  const refId = `ref_${Date.now()}_${crypto.randomBytes(3).toString("hex")}`;
  const ext = guessExtension(decoded.mimeType, "image");
  const absPath = path.join(refDir, `${refId}.${ext}`);
  await fs.writeFile(absPath, decoded.buffer);
  const relPath = toPosixPath(path.relative(root, absPath));
  const role = VALID_REF_ROLES.includes(input.role as ReferenceAsset["role"])
    ? (input.role as ReferenceAsset["role"])
    : "reference";
  return {
    role,
    name: asString(input.name, `reference.${ext}`, 200),
    mimeType: decoded.mimeType,
    url: relPath,
    savedPath: relPath,
  };
}

export async function saveGeneratedMedia(
  input: SaveGeneratedMediaInput,
  projectRoot = process.cwd(),
): Promise<GalleryItem> {
  if (input.id !== undefined && !isValidItemId(input.id)) {
    throw new HttpError(
      400,
      "Invalid item id: must start alphanumeric and contain only letters, digits, '_' or '-' (max 64 chars)",
    );
  }
  if (
    (input.mediaType !== "image" && input.mediaType !== "video") ||
    !VALID_MODES.includes(input.mode) ||
    !VALID_PROVIDERS.includes(input.provider) ||
    typeof input.model !== "string" ||
    !input.model ||
    typeof input.prompt !== "string"
  ) {
    throw new HttpError(400, "Invalid save payload: mediaType/mode/provider/model/prompt required");
  }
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
      // SSRF guard: validate every redirect hop, cap download size.
      let current = assertSafeRemoteUrl(input.sourceUrl);
      let resp: Response | undefined;
      for (let hop = 0; hop < 5; hop++) {
        resp = await fetch(current, { redirect: "manual" });
        const location = resp.headers.get("location");
        if (resp.status >= 300 && resp.status < 400 && location) {
          current = assertSafeRemoteUrl(new URL(location, current).toString());
          continue;
        }
        break;
      }
      if (!resp?.ok) {
        throw new Error(
          `Failed to download generated media (${resp?.status ?? 0}): ${resp?.statusText ?? "no response"}`,
        );
      }
      mimeType = resp.headers.get("content-type") || mimeType;
      mediaBuffer = await readCappedResponse(resp, MAX_MEDIA_BYTES);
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
    albums: input.albums ?? [],
    tags: input.tags ?? [],
    references: persistedRefs,
    usage: input.usage,
    batchId: input.batchId,
  };

  const jsonPath = path.join(targetDir, `${id}.json`);
  await fs.writeFile(jsonPath, JSON.stringify(item, null, 2), "utf-8");
  await prependItemToOrderIfPresent(id, projectRoot);
  return item;
}

async function locateItemJson(
  id: string,
  projectRoot = process.cwd(),
): Promise<{ jsonPath: string; item: GalleryItem; root: string } | null> {
  if (!isValidItemId(id)) return null;
  const root = await ensureGalleryDirs(projectRoot);
  const dirs = [path.join(root, "public"), path.join(root, "private")];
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
    favorite: typeof patch.favorite === "boolean" ? patch.favorite : item.favorite,
    albums: patch.albums !== undefined ? sanitizeStringArray(patch.albums) : item.albums,
    tags: patch.tags !== undefined ? sanitizeStringArray(patch.tags) : item.tags,
  };
  let nextJsonPath = jsonPath;

  // Handle public <-> private directory move
  if (typeof patch.isPrivate === "boolean" && patch.isPrivate !== item.isPrivate) {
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

/** Collect every refs/ path still referenced by remaining gallery items or persisted tasks. */
async function collectReferencedRefPaths(projectRoot: string): Promise<Set<string>> {
  const referenced = new Set<string>();
  const { items } = await scanGallery(projectRoot);
  for (const item of items) {
    for (const ref of item.references ?? []) {
      if (ref.savedPath) referenced.add(ref.savedPath);
    }
  }
  try {
    const root = getGalleryRoot(projectRoot);
    const raw = await fs.readFile(path.join(root, ".tasks.json"), "utf-8");
    const tasks: unknown = JSON.parse(raw);
    if (Array.isArray(tasks)) {
      for (const t of tasks) {
        const refs = (t as { references?: ReferenceAsset[] } | null)?.references;
        if (Array.isArray(refs)) {
          for (const ref of refs) {
            if (ref?.savedPath) referenced.add(ref.savedPath);
          }
        }
      }
    }
  } catch {
    // no tasks file / unreadable -> ignore
  }
  return referenced;
}

/** Delete uploaded reference files that no remaining item/task references. */
async function cleanupOrphanedRefs(projectRoot: string, candidates: string[]): Promise<void> {
  const unique = Array.from(new Set(candidates.filter((c) => typeof c === "string" && c)));
  if (unique.length === 0) return;
  const root = getGalleryRoot(projectRoot);
  const referenced = await collectReferencedRefPaths(projectRoot);
  for (const rel of unique) {
    if (referenced.has(rel)) continue;
    const abs = resolveContained(path.join(root, "refs"), rel.replace(/^refs\//, ""));
    if (!abs) continue;
    await fs.unlink(abs).catch(() => {});
  }
}

export async function deleteItemForever(id: string, projectRoot = process.cwd()): Promise<boolean> {
  const located = await locateItemJson(id, projectRoot);
  if (!located) return false;
  const { jsonPath, item, root } = located;
  const orphanCandidates = (item.references ?? [])
    .map((r) => r.savedPath)
    .filter((p): p is string => Boolean(p));
  await fs.unlink(path.join(root, item.filePath)).catch(() => {});
  if (item.thumbPath) {
    await fs.unlink(path.join(root, item.thumbPath)).catch(() => {});
  }
  await fs.unlink(jsonPath).catch(() => {});
  await removeItemFromOrderIfPresent(id, projectRoot);
  await cleanupOrphanedRefs(projectRoot, orphanCandidates);
  return true;
}

export async function exportItemsToZip(
  ids: string[],
  projectRoot = process.cwd(),
): Promise<Buffer> {
  const root = await ensureGalleryDirs(projectRoot);
  const { items } = await scanGallery(projectRoot);
  const idSet = new Set(ids.filter((id) => isValidItemId(id)));
  const selected = ids.length > 0 ? items.filter((i) => idSet.has(i.id)) : items;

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

export interface ImportResult {
  imported: number;
  skipped: number;
  duplicates: number;
  invalid: number;
}

function sanitizeImportedReferences(
  refs: unknown,
  root: string,
  zip: JSZip,
): ReferenceAsset[] | undefined {
  if (!Array.isArray(refs) || refs.length === 0) return undefined;
  const out: ReferenceAsset[] = [];
  for (const raw of refs.slice(0, MAX_REFERENCES)) {
    if (typeof raw !== "object" || raw === null) continue;
    const r = raw as Partial<ReferenceAsset>;
    const role = VALID_REF_ROLES.includes(r.role as ReferenceAsset["role"])
      ? (r.role as ReferenceAsset["role"])
      : "reference";
    const name = asString(r.name, "reference", 200);
    const mimeType = asString(r.mimeType, "image/png", 100);
    // Only keep a savedPath when it is a safe refs/ path actually present in the ZIP.
    if (
      typeof r.savedPath === "string" &&
      isSafeZipEntryName(r.savedPath) &&
      r.savedPath.startsWith("refs/") &&
      resolveContained(path.join(root, "refs"), r.savedPath.slice("refs/".length)) &&
      zip.file(r.savedPath)
    ) {
      out.push({ role, name, mimeType, url: r.savedPath, savedPath: r.savedPath });
      continue;
    }
    const url = typeof r.url === "string" && /^(https?:\/\/|data:image\/)/.test(r.url) ? r.url : "";
    out.push({ role, name, mimeType, url });
  }
  return out.length > 0 ? out : undefined;
}

export async function importArchiveFromZip(
  zipBuffer: Buffer,
  projectRoot = process.cwd(),
): Promise<ImportResult> {
  const root = await ensureGalleryDirs(projectRoot);
  const zip = await JSZip.loadAsync(zipBuffer);
  const entries = Object.values(zip.files);
  if (entries.length > MAX_ZIP_ENTRIES) {
    throw new HttpError(413, `ZIP contains too many entries (limit ${MAX_ZIP_ENTRIES})`);
  }
  // Pre-flight: reject declared oversized entries / total before decompressing.
  let declaredTotal = 0;
  for (const e of entries) {
    const size = (e as unknown as { _data?: { uncompressedSize?: number } })._data
      ?.uncompressedSize;
    if (typeof size === "number") {
      if (size > MAX_ZIP_ENTRY_BYTES) {
        throw new HttpError(413, "ZIP entry exceeds the per-file size limit");
      }
      declaredTotal += size;
    }
  }
  if (declaredTotal > MAX_ZIP_TOTAL_BYTES) {
    throw new HttpError(413, "ZIP uncompressed content exceeds the total size limit");
  }

  const result: ImportResult = { imported: 0, skipped: 0, duplicates: 0, invalid: 0 };
  const seenIds = new Set<string>();
  let extractedTotal = 0;

  const jsonEntries = entries.filter(
    (f) =>
      !f.dir &&
      isSafeZipEntryName(f.name) &&
      f.name.endsWith(".json") &&
      path.basename(f.name) !== "lumen-export.json" &&
      path.basename(f.name) !== "manifest.json",
  );

  for (const entry of jsonEntries) {
    try {
      const text = await entry.async("string");
      const meta = JSON.parse(text) as Partial<GalleryItem>;
      if (!isValidItemId(meta.id) || typeof meta.filePath !== "string" || !meta.filePath) {
        result.invalid++;
        continue;
      }
      if (seenIds.has(meta.id)) {
        result.duplicates++;
        continue;
      }
      // Never silently overwrite an existing item with the same id.
      if (await locateItemJson(meta.id, projectRoot)) {
        result.duplicates++;
        continue;
      }

      const rawExt = path.extname(meta.filePath);
      const ext = /^\.[A-Za-z0-9]{1,8}$/.test(rawExt)
        ? rawExt.toLowerCase()
        : meta.mediaType === "video"
          ? ".mp4"
          : ".png";
      const mediaZipFile =
        (isSafeZipEntryName(meta.filePath) ? zip.file(meta.filePath) : null) ||
        zip.file(entry.name.replace(/\.json$/, ext));
      if (!mediaZipFile || !isSafeZipEntryName(mediaZipFile.name)) {
        result.skipped++;
        continue;
      }

      const mediaBuf = await mediaZipFile.async("nodebuffer");
      if (mediaBuf.byteLength > MAX_ZIP_ENTRY_BYTES) {
        result.skipped++;
        continue;
      }
      extractedTotal += mediaBuf.byteLength;
      if (extractedTotal > MAX_ZIP_TOTAL_BYTES) {
        throw new HttpError(413, "ZIP uncompressed content exceeds the total size limit");
      }

      const createdAt =
        typeof meta.createdAt === "string" && !Number.isNaN(Date.parse(meta.createdAt))
          ? meta.createdAt
          : new Date().toISOString();
      const monthDir = getMonthDir(createdAt);
      const scope = meta.isPrivate ? "private" : "public";
      const targetDir = path.join(root, scope, monthDir);
      await fs.mkdir(targetDir, { recursive: true });

      // id is strictly validated and ext whitelisted -> path stays in targetDir.
      const absMedia = path.join(targetDir, `${meta.id}${ext}`);
      await fs.writeFile(absMedia, mediaBuf);

      let thumbRel: string | undefined;
      const thumbZip =
        typeof meta.thumbPath === "string" && isSafeZipEntryName(meta.thumbPath)
          ? zip.file(meta.thumbPath)
          : null;
      if (thumbZip) {
        const thumbBuf = await thumbZip.async("nodebuffer");
        if (thumbBuf.byteLength <= MAX_ZIP_ENTRY_BYTES) {
          const absThumb = path.join(targetDir, `${meta.id}.thumb.webp`);
          await fs.writeFile(absThumb, thumbBuf);
          thumbRel = toPosixPath(path.relative(root, absThumb));
        }
      } else if (meta.mediaType !== "video") {
        try {
          const absThumb = path.join(targetDir, `${meta.id}.thumb.webp`);
          await renderThumbnail(mediaBuf).toFile(absThumb);
          thumbRel = toPosixPath(path.relative(root, absThumb));
        } catch {
          // sharp cannot decode -> keep original only
        }
      }

      // Field whitelist: never spread untrusted meta into the stored item.
      const mediaType: MediaType = meta.mediaType === "video" ? "video" : "image";
      const normalized: GalleryItem = {
        id: meta.id,
        mediaType,
        mode: VALID_MODES.includes(meta.mode as GenerationMode)
          ? (meta.mode as GenerationMode)
          : mediaType === "video"
            ? "text-to-video"
            : "text-to-image",
        provider: VALID_PROVIDERS.includes(meta.provider as ProviderId)
          ? (meta.provider as ProviderId)
          : "openai",
        model: asString(meta.model, "unknown", 128),
        ...(typeof meta.modelName === "string"
          ? { modelName: asString(meta.modelName, "", 128) }
          : {}),
        prompt: asString(meta.prompt, "", 20000),
        ...(typeof meta.negativePrompt === "string"
          ? { negativePrompt: asString(meta.negativePrompt, "", 8000) }
          : {}),
        params:
          typeof meta.params === "object" && meta.params !== null && !Array.isArray(meta.params)
            ? meta.params
            : {},
        seed: asFiniteNumber(meta.seed),
        durationMs: asFiniteNumber(meta.durationMs),
        createdAt,
        filePath: toPosixPath(path.relative(root, absMedia)),
        thumbPath: thumbRel,
        fileSize: mediaBuf.byteLength,
        width: asFiniteNumber(meta.width),
        height: asFiniteNumber(meta.height),
        videoDuration: asFiniteNumber(meta.videoDuration),
        favorite: Boolean(meta.favorite),
        isPrivate: Boolean(meta.isPrivate),
        albums: sanitizeStringArray(meta.albums),
        tags: sanitizeStringArray(meta.tags),
        references: sanitizeImportedReferences(meta.references, root, zip),
        ...(typeof meta.usage === "object" && meta.usage !== null
          ? { usage: meta.usage as UsageInfo }
          : {}),
        batchId: isValidItemId(meta.batchId) ? meta.batchId : undefined,
      };
      await fs.writeFile(
        path.join(targetDir, `${meta.id}.json`),
        JSON.stringify(normalized, null, 2),
        "utf-8",
      );
      seenIds.add(meta.id);
      result.imported++;
    } catch (err) {
      if (err instanceof HttpError) throw err;
      result.skipped++;
    }
  }

  return result;
}

export async function buildPublicManifest(projectRoot = process.cwd()): Promise<GalleryManifest> {
  const { items, albums, tags } = await scanGallery(projectRoot, "showcase");
  const publicItems = mergeShowcaseItemsByPrompt(items.filter((i) => !i.isPrivate));
  return {
    generatedAt: new Date().toISOString(),
    version: 1,
    items: publicItems,
    albums,
    tags,
  };
}

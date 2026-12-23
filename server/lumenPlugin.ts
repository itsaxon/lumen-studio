import fs from "node:fs";
import fsp from "node:fs/promises";
import type { IncomingMessage, ServerResponse } from "node:http";
import path from "node:path";
import { Readable } from "node:stream";
import type { Plugin } from "vite";
import { filterValidModels, validateModelConfig } from "../src/config/modelSchema.ts";
import type { GenerationTask, ModelConfig, ProviderId } from "../src/types/index.ts";
import { resolveProvidersFromEnv, updateEnvLocal } from "./envConfig.ts";
import {
  buildPublicManifest,
  deleteItemForever,
  emptyTrash,
  ensureGalleryDirs,
  exportItemsToZip,
  getGalleryRoot,
  importArchiveFromZip,
  restoreItem,
  type SaveGeneratedMediaInput,
  saveGeneratedMedia,
  saveReferenceAsset,
  saveVideoPoster,
  scanGallery,
  trashItem,
  updateItemMetadata,
} from "./galleryStorage.ts";
import {
  HttpError,
  isLocalHostname,
  isSafeZipEntryName,
  isValidItemId,
  resolveContained,
} from "./security.ts";
import { clearFinishedTasks, patchTask, readTasks, removeTask, upsertTask } from "./taskStore.ts";

const MIME_MAP: Record<string, string> = {
  ".png": "image/png",
  ".jpg": "image/jpeg",
  ".jpeg": "image/jpeg",
  ".webp": "image/webp",
  ".gif": "image/gif",
  ".mp4": "video/mp4",
  ".webm": "video/webm",
  ".mov": "video/quicktime",
};

/** Extensions servable from the gallery (media + thumbnails only; no JSON/SVG). */
const GALLERY_MEDIA_EXT = new Set(Object.keys(MIME_MAP));
const REF_IMAGE_EXT = new Set([".png", ".jpg", ".jpeg", ".webp", ".gif"]);

const VALID_PROVIDERS = new Set<ProviderId>([
  "openai",
  "volcengine-ark",
  "bailian",
  "bailian-tokenplan",
]);

const VALID_TASK_STATUSES = new Set([
  "queued",
  "submitting",
  "polling",
  "downloading",
  "succeeded",
  "failed",
  "cancelled",
]);

/**
 * Upstream proxy allowlist: method + anchored path pattern per provider.
 * Keeps the local proxy from becoming an open relay for arbitrary endpoints
 * (admin/file/fine-tune APIs etc.) using the user's keys.
 */
const PROXY_ALLOWLIST: Record<ProviderId, Array<{ method: string; pattern: RegExp }>> = {
  openai: [{ method: "POST", pattern: /^\/(images|chat|responses)\/[A-Za-z0-9._/-]+$/ }],
  "volcengine-ark": [
    { method: "POST", pattern: /^\/(images|contents)\/[A-Za-z0-9._/-]+$/ },
    { method: "GET", pattern: /^\/contents\/generations\/tasks\/[A-Za-z0-9_-]+$/ },
  ],
  bailian: [
    { method: "POST", pattern: /^\/api\/v1\/services\/[A-Za-z0-9._/-]+$/ },
    { method: "GET", pattern: /^\/api\/v1\/tasks\/[A-Za-z0-9_-]+$/ },
  ],
  "bailian-tokenplan": [
    { method: "POST", pattern: /^\/api\/v1\/services\/[A-Za-z0-9._/-]+$/ },
    { method: "GET", pattern: /^\/api\/v1\/tasks\/[A-Za-z0-9_-]+$/ },
  ],
};

function sendJson(res: ServerResponse, status: number, data: unknown): void {
  if (res.writableEnded || res.destroyed) return;
  res.statusCode = status;
  res.setHeader("Content-Type", "application/json; charset=utf-8");
  res.end(JSON.stringify(data));
}

async function readBodyBuffer(req: IncomingMessage, maxBytes = 80 * 1024 * 1024): Promise<Buffer> {
  const chunks: Buffer[] = [];
  let total = 0;
  for await (const chunk of req) {
    const buf = Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk);
    total += buf.length;
    if (total > maxBytes) {
      throw new HttpError(413, `Request body exceeds maximum allowed size (${maxBytes} bytes)`);
    }
    chunks.push(buf);
  }
  return Buffer.concat(chunks);
}

async function readJsonBody<T = Record<string, unknown>>(
  req: IncomingMessage,
  maxBytes?: number,
): Promise<T> {
  const buf = await readBodyBuffer(req, maxBytes);
  if (buf.length === 0) return {} as T;
  try {
    return JSON.parse(buf.toString("utf-8")) as T;
  } catch {
    throw new HttpError(400, "Invalid JSON body");
  }
}

/** Host header must be a local name (blocks DNS-rebinding to this server). */
function hostIsLocal(req: IncomingMessage): boolean {
  const host = req.headers.host;
  if (typeof host !== "string") return false;
  const hostname = host.replace(/:\d+$/, "").toLowerCase();
  return isLocalHostname(hostname);
}

/** Writes and proxy calls must come from our own origin (blocks cross-site CSRF). */
function requestIsSameOrigin(req: IncomingMessage): boolean {
  const site = req.headers["sec-fetch-site"];
  if (site === "same-origin" || site === "none") return true;
  const origin = req.headers.origin;
  if (typeof origin === "string") {
    try {
      return isLocalHostname(new URL(origin).hostname);
    } catch {
      return false;
    }
  }
  // Non-browser clients (curl/node) send no Origin; the Host check already passed.
  return true;
}

function streamFile(
  req: IncomingMessage,
  res: ServerResponse,
  resolved: string,
  stat: fs.Stats,
): void {
  const ext = path.extname(resolved).toLowerCase();
  const contentType = MIME_MAP[ext] || "application/octet-stream";
  res.setHeader("Content-Type", contentType);
  res.setHeader("Accept-Ranges", "bytes");
  res.setHeader("Cache-Control", "public, max-age=3600");
  res.setHeader("X-Content-Type-Options", "nosniff");

  const range = req.headers.range;
  if (range) {
    const match = range.match(/bytes=(\d*)-(\d*)/);
    if (match) {
      const start = match[1] ? Number.parseInt(match[1], 10) : 0;
      const end = match[2] ? Math.min(Number.parseInt(match[2], 10), stat.size - 1) : stat.size - 1;
      if (start >= stat.size || start > end) {
        res.statusCode = 416;
        res.setHeader("Content-Range", `bytes */${stat.size}`);
        res.end();
        return;
      }
      res.statusCode = 206;
      res.setHeader("Content-Range", `bytes ${start}-${end}/${stat.size}`);
      res.setHeader("Content-Length", String(end - start + 1));
      fs.createReadStream(resolved, { start, end }).pipe(res);
      return;
    }
  }

  res.statusCode = 200;
  res.setHeader("Content-Length", String(stat.size));
  fs.createReadStream(resolved).pipe(res);
}

/**
 * Serve gallery media. public/ originals and thumbnails are always exposed;
 * .trash/ is additionally served in studio mode only (the trash view needs to
 * render trashed items) and never in the showcase/Pages build. private/ and raw
 * refs/ are refused here (refs of public works are served via the guarded
 * /api/gallery/refs route in studio, or copied into the showcase build).
 * Containment is checked against each base dir itself, so sibling directories
 * like `gallery-evil` and `..` traversal cannot escape.
 */
async function serveGalleryFile(
  req: IncomingMessage,
  res: ServerResponse,
  relPath: string,
  projectRoot: string,
  showcaseMode: boolean,
): Promise<void> {
  const root = getGalleryRoot(projectRoot);
  let decoded: string;
  try {
    decoded = decodeURIComponent(relPath.replace(/^\/+/, ""));
  } catch {
    res.statusCode = 400;
    res.end("Bad path");
    return;
  }

  let baseDir: string;
  let rest: string;
  let allowedExt: Set<string>;
  if (decoded.startsWith("public/")) {
    baseDir = path.join(root, "public");
    rest = decoded.slice("public/".length);
    allowedExt = GALLERY_MEDIA_EXT;
  } else if (!showcaseMode && decoded.startsWith("private/")) {
    // Studio mode renders local private items (never exposed in showcase/Pages).
    baseDir = path.join(root, "private");
    rest = decoded.slice("private/".length);
    allowedExt = GALLERY_MEDIA_EXT;
  } else if (!showcaseMode && decoded.startsWith(".trash/")) {
    // Studio trash view renders trashed items; never exposed in showcase mode.
    baseDir = path.join(root, ".trash");
    rest = decoded.slice(".trash/".length);
    allowedExt = GALLERY_MEDIA_EXT;
  } else if (showcaseMode && decoded.startsWith("refs/")) {
    // Showcase dev server mirrors the static Pages build (public refs only).
    baseDir = path.join(root, "refs");
    rest = decoded.slice("refs/".length);
    allowedExt = REF_IMAGE_EXT;
  } else {
    res.statusCode = 403;
    res.end("Forbidden");
    return;
  }

  const resolved = resolveContained(baseDir, rest);
  if (!resolved || !allowedExt.has(path.extname(resolved).toLowerCase())) {
    res.statusCode = 403;
    res.end("Forbidden");
    return;
  }

  let stat: fs.Stats;
  try {
    stat = await fsp.stat(resolved);
    if (!stat.isFile()) {
      res.statusCode = 404;
      res.end("Not found");
      return;
    }
  } catch {
    res.statusCode = 404;
    res.end("Not found");
    return;
  }
  streamFile(req, res, resolved, stat);
}

/** Guarded serving of uploaded reference images (studio detail/composer). */
async function serveReferenceFile(
  req: IncomingMessage,
  res: ServerResponse,
  relPath: string,
  projectRoot: string,
): Promise<void> {
  const refsRoot = path.join(getGalleryRoot(projectRoot), "refs");
  let decoded: string;
  try {
    decoded = decodeURIComponent(relPath.replace(/^\/+/, ""));
  } catch {
    res.statusCode = 400;
    res.end("Bad path");
    return;
  }
  const resolved = resolveContained(refsRoot, decoded);
  if (!resolved || !REF_IMAGE_EXT.has(path.extname(resolved).toLowerCase())) {
    res.statusCode = 403;
    res.end("Forbidden");
    return;
  }
  try {
    const stat = await fsp.stat(resolved);
    if (!stat.isFile()) {
      res.statusCode = 404;
      res.end("Not found");
      return;
    }
    streamFile(req, res, resolved, stat);
  } catch {
    res.statusCode = 404;
    res.end("Not found");
  }
}

async function copyDirRecursive(src: string, dest: string): Promise<void> {
  let entries: fs.Dirent[];
  try {
    entries = await fsp.readdir(src, { withFileTypes: true });
  } catch {
    return;
  }
  await fsp.mkdir(dest, { recursive: true });
  for (const entry of entries) {
    const srcPath = path.join(src, entry.name);
    const destPath = path.join(dest, entry.name);
    if (entry.isDirectory()) {
      await copyDirRecursive(srcPath, destPath);
    } else if (entry.isFile()) {
      await fsp.copyFile(srcPath, destPath);
    }
  }
}

export function lumenStudioPlugin(options?: { showcaseMode?: boolean }): Plugin {
  let projectRoot = process.cwd();
  let outDir = "dist";
  let basePrefix = "";
  const showcaseMode = Boolean(options?.showcaseMode);

  return {
    name: "lumen-studio-server",
    configResolved(config) {
      projectRoot = config.root;
      outDir = config.build.outDir || "dist";
      basePrefix = (config.base || "/").replace(/\/+$/, "");
    },
    configureServer(server) {
      void ensureGalleryDirs(projectRoot);

      server.middlewares.use(async (req, res, next) => {
        const rawUrl = req.url || "/";
        const urlObj = new URL(rawUrl, "http://localhost");
        const pathname = urlObj.pathname;
        const method = (req.method || "GET").toUpperCase();

        // 1. Static gallery assets & live showcase manifest (handles Vite `base` prefix)
        const isShowcase = showcaseMode || process.env.VITE_SHOWCASE_MODE === "true";
        const galleryRel = pathname.startsWith("/gallery/")
          ? pathname.slice("/gallery/".length)
          : basePrefix && pathname.startsWith(`${basePrefix}/gallery/`)
            ? pathname.slice(`${basePrefix}/gallery/`.length)
            : null;
        if (galleryRel !== null) {
          if (isShowcase && galleryRel === "manifest.json" && method === "GET") {
            const manifest = await buildPublicManifest(projectRoot);
            sendJson(res, 200, manifest);
            return;
          }
          await serveGalleryFile(req, res, galleryRel, projectRoot, isShowcase);
          return;
        }

        // Only handle /api/* routes below
        if (!pathname.startsWith("/api/")) {
          next();
          return;
        }

        // Local-only API: reject DNS-rebinding hosts and cross-site writes/proxy.
        if (!hostIsLocal(req)) {
          sendJson(res, 403, { error: "Forbidden: API is local-only" });
          return;
        }
        const isWrite = method !== "GET" && method !== "HEAD" && method !== "OPTIONS";
        if ((isWrite || pathname.startsWith("/api/proxy/")) && !requestIsSameOrigin(req)) {
          sendJson(res, 403, { error: "Forbidden: cross-origin API request" });
          return;
        }

        try {
          // 2. Provider config status & studio flags (never returns API keys!)
          if (pathname === "/api/providers" && method === "GET") {
            const { statuses, authorMode } = resolveProvidersFromEnv(projectRoot);
            sendJson(res, 200, { providers: statuses, authorMode });
            return;
          }

          if (pathname === "/api/providers/config" && method === "PUT") {
            if (isShowcase) {
              sendJson(res, 403, { error: "Forbidden in showcase mode" });
              return;
            }
            const body = await readJsonBody<{ values?: Record<string, string | null> }>(req);
            if (!body.values || typeof body.values !== "object" || Array.isArray(body.values)) {
              sendJson(res, 400, { error: "`values` must be an object" });
              return;
            }
            await updateEnvLocal(body.values, projectRoot);
            const { statuses, authorMode } = resolveProvidersFromEnv(projectRoot);
            sendJson(res, 200, { ok: true, providers: statuses, authorMode });
            return;
          }

          // 3. Custom model overrides (`lumen.models.json`)
          const customModelsFile = path.join(projectRoot, "lumen.models.json");
          if (pathname === "/api/models/custom" && method === "GET") {
            try {
              const text = await fsp.readFile(customModelsFile, "utf-8");
              const parsed = JSON.parse(text) as { models?: unknown };
              sendJson(res, 200, { models: filterValidModels(parsed.models) });
            } catch {
              sendJson(res, 200, { models: [] });
            }
            return;
          }
          if (pathname === "/api/models/custom" && method === "PUT") {
            const body = await readJsonBody<{ models?: unknown }>(req);
            if (!Array.isArray(body.models)) {
              sendJson(res, 400, { error: "`models` must be an array" });
              return;
            }
            const errors: string[] = [];
            const valid: ModelConfig[] = [];
            body.models.forEach((raw, i) => {
              const result = validateModelConfig(raw);
              if (result.ok) valid.push(result.value);
              else errors.push(`模型 #${i + 1}: ${result.errors.join("；")}`);
            });
            if (errors.length > 0) {
              sendJson(res, 400, { error: errors.join("\n") });
              return;
            }
            await fsp.writeFile(
              customModelsFile,
              JSON.stringify(
                {
                  $comment:
                    "Custom model overrides/additions for Lumen Studio. Entries matching provider+id override built-in definitions.",
                  models: valid,
                },
                null,
                2,
              ),
              "utf-8",
            );
            sendJson(res, 200, { ok: true, count: valid.length });
            return;
          }

          // 4. Secure API Proxy: /api/proxy/:provider/<upstream-path>
          if (pathname.startsWith("/api/proxy/")) {
            const rest = pathname.slice("/api/proxy/".length);
            const slashIdx = rest.indexOf("/");
            const providerId = (slashIdx === -1 ? rest : rest.slice(0, slashIdx)) as ProviderId;
            const rawUpstream = slashIdx === -1 ? "" : rest.slice(slashIdx);

            if (!VALID_PROVIDERS.has(providerId)) {
              sendJson(res, 400, { error: `Unknown provider: ${providerId}` });
              return;
            }
            let upstreamPath: string;
            try {
              upstreamPath = decodeURIComponent(rawUpstream);
            } catch {
              sendJson(res, 400, { error: "Bad upstream path encoding" });
              return;
            }
            const allowed = PROXY_ALLOWLIST[providerId].some(
              (rule) => rule.method === method && rule.pattern.test(upstreamPath),
            );
            if (!allowed) {
              sendJson(res, 403, {
                error: `Upstream path not allowed for ${providerId}: ${method} ${upstreamPath}`,
              });
              return;
            }

            const { configs } = resolveProvidersFromEnv(projectRoot);
            const cfg = configs[providerId];
            if (!cfg.configured) {
              sendJson(res, 401, {
                error: `Provider "${providerId}" is not configured. Please add its API key to .env.local and restart or retry.`,
              });
              return;
            }

            const targetUrl = `${cfg.baseUrl}${upstreamPath}${urlObj.search}`;
            const forwardHeaders: Record<string, string> = {
              Authorization: `Bearer ${cfg.apiKey}`,
            };

            // Preserve selected safe headers from client (e.g. Content-Type, X-DashScope-Async)
            const passHeaders = [
              "content-type",
              "x-dashscope-async",
              "x-dashscope-ossresourceresolve",
              "accept",
            ];
            for (const h of passHeaders) {
              const val = req.headers[h];
              if (typeof val === "string" && val) {
                forwardHeaders[h] = val;
              }
            }

            // Multi-reference edits can carry several base64 images.
            const bodyBuf =
              method === "GET" || method === "HEAD"
                ? undefined
                : await readBodyBuffer(req, 160 * 1024 * 1024);

            const controller = new AbortController();
            const timeout = setTimeout(() => controller.abort(), 10 * 60 * 1000); // 10 min for large sync image gens

            try {
              const upstreamResp = await fetch(targetUrl, {
                method,
                headers: forwardHeaders,
                body: bodyBuf ? new Uint8Array(bodyBuf) : undefined,
                signal: controller.signal,
                redirect: "error",
              });

              res.statusCode = upstreamResp.status;
              const respContentType = upstreamResp.headers.get("content-type");
              if (respContentType) {
                res.setHeader("Content-Type", respContentType);
              }
              const respLength = upstreamResp.headers.get("content-length");
              if (respLength) {
                res.setHeader("Content-Length", respLength);
              }
              const reqId = upstreamResp.headers.get("x-request-id");
              if (reqId) {
                res.setHeader("x-request-id", reqId);
              }
              // Stream the response instead of buffering whole videos in memory.
              if (!upstreamResp.body) {
                res.end();
              } else {
                const stream = Readable.fromWeb(
                  upstreamResp.body as import("node:stream/web").ReadableStream,
                );
                stream.on("error", () => {
                  if (!res.writableEnded) res.destroy();
                });
                res.on("close", () => {
                  if (!res.writableFinished) {
                    controller.abort();
                    stream.destroy();
                  }
                });
                stream.pipe(res);
              }
            } finally {
              clearTimeout(timeout);
            }
            return;
          }

          // 5. Gallery APIs
          if (pathname === "/api/gallery" && method === "GET") {
            const data = await scanGallery(projectRoot);
            sendJson(res, 200, data);
            return;
          }

          if (pathname === "/api/gallery/rescan" && method === "POST") {
            const data = await scanGallery(projectRoot);
            sendJson(res, 200, data);
            return;
          }

          if (pathname === "/api/gallery/save" && method === "POST") {
            const payload = await readJsonBody<SaveGeneratedMediaInput>(req);
            const saved = await saveGeneratedMedia(payload, projectRoot);
            sendJson(res, 201, { item: saved });
            return;
          }

          // Upload a reference image once; tasks/items then store only its path.
          if (pathname === "/api/gallery/references" && method === "POST") {
            const body = await readJsonBody<{
              dataUrl?: string;
              name?: string;
              role?: string;
            }>(req);
            if (typeof body.dataUrl !== "string" || !body.dataUrl.startsWith("data:")) {
              sendJson(res, 400, { error: "`dataUrl` must be a base64 data URL" });
              return;
            }
            const reference = await saveReferenceAsset(
              { ...body, dataUrl: body.dataUrl },
              projectRoot,
            );
            sendJson(res, 201, { reference });
            return;
          }

          // Guarded reference-image serving (studio mode).
          if (pathname.startsWith("/api/gallery/refs/") && method === "GET") {
            await serveReferenceFile(
              req,
              res,
              pathname.slice("/api/gallery/refs/".length),
              projectRoot,
            );
            return;
          }

          if (pathname === "/api/gallery/export" && method === "POST") {
            const body = await readJsonBody<{ ids?: string[] }>(req);
            const zipBuf = await exportItemsToZip(body.ids ?? [], projectRoot);
            res.statusCode = 200;
            res.setHeader("Content-Type", "application/zip");
            res.setHeader(
              "Content-Disposition",
              `attachment; filename="lumen-archive-${Date.now()}.zip"`,
            );
            res.end(zipBuf);
            return;
          }

          if (pathname === "/api/gallery/import" && method === "POST") {
            const zipBuf = await readBodyBuffer(req, 500 * 1024 * 1024);
            const result = await importArchiveFromZip(zipBuf, projectRoot);
            sendJson(res, 200, result);
            return;
          }

          if (pathname === "/api/gallery/trash/empty" && method === "POST") {
            const deleted = await emptyTrash(projectRoot);
            sendJson(res, 200, { deleted });
            return;
          }

          // /api/gallery/:id/...
          const galleryItemMatch = pathname.match(/^\/api\/gallery\/([^/]+)(?:\/(.+))?$/);
          if (galleryItemMatch?.[1]) {
            const itemId = decodeURIComponent(galleryItemMatch[1]);
            const subAction = galleryItemMatch[2];

            if (!subAction && method === "PATCH") {
              const patch = await readJsonBody<{
                favorite?: boolean;
                albums?: string[];
                tags?: string[];
                isPrivate?: boolean;
              }>(req);
              const updated = await updateItemMetadata(itemId, patch, projectRoot);
              if (!updated) {
                sendJson(res, 404, { error: "Item not found" });
                return;
              }
              sendJson(res, 200, { item: updated });
              return;
            }

            if (!subAction && method === "DELETE") {
              const permanent = urlObj.searchParams.get("permanent") === "true";
              const ok = permanent
                ? await deleteItemForever(itemId, projectRoot)
                : await trashItem(itemId, projectRoot);
              sendJson(res, ok ? 200 : 404, { ok });
              return;
            }

            if (subAction === "restore" && method === "POST") {
              const restored = await restoreItem(itemId, projectRoot);
              sendJson(res, restored ? 200 : 404, { item: restored });
              return;
            }

            if (subAction === "poster" && method === "POST") {
              const body = await readJsonBody<{
                dataUrl: string;
                width?: number;
                height?: number;
                videoDuration?: number;
              }>(req);
              const match = body.dataUrl?.match(/^data:[^;]+;base64,(.+)$/);
              if (!match?.[1]) {
                sendJson(res, 400, { error: "Invalid poster dataUrl" });
                return;
              }
              const buf = Buffer.from(match[1], "base64");
              const updated = await saveVideoPoster(
                itemId,
                buf,
                { width: body.width, height: body.height, videoDuration: body.videoDuration },
                projectRoot,
              );
              sendJson(res, updated ? 200 : 404, { item: updated });
              return;
            }
          }

          // 6. Persistent Task Queue APIs (`./gallery/.tasks.json`)
          if (pathname === "/api/tasks" && method === "GET") {
            const tasks = await readTasks(projectRoot);
            sendJson(res, 200, { tasks });
            return;
          }

          if (pathname === "/api/tasks" && method === "POST") {
            const task = await readJsonBody<GenerationTask>(req);
            if (
              !isValidItemId(task.id) ||
              !VALID_TASK_STATUSES.has(task.status) ||
              !VALID_PROVIDERS.has(task.provider) ||
              typeof task.prompt !== "string"
            ) {
              sendJson(res, 400, { error: "Invalid task payload (id/status/provider/prompt)" });
              return;
            }
            // Defense against .tasks.json bloat: huge inline base64 without a
            // saved path must go through /api/gallery/references first.
            for (const ref of Array.isArray(task.references) ? task.references : []) {
              if (
                ref &&
                typeof ref.url === "string" &&
                ref.url.startsWith("data:") &&
                !ref.savedPath &&
                ref.url.length > 2_000_000
              ) {
                sendJson(res, 413, {
                  error:
                    "Reference too large to persist inline; upload via /api/gallery/references",
                });
                return;
              }
            }
            const tasks = await upsertTask(task, projectRoot);
            sendJson(res, 200, { tasks });
            return;
          }

          if (pathname === "/api/tasks/clear-done" && method === "POST") {
            const tasks = await clearFinishedTasks(projectRoot);
            sendJson(res, 200, { tasks });
            return;
          }

          const taskMatch = pathname.match(/^\/api\/tasks\/([^/]+)$/);
          if (taskMatch?.[1] && method === "DELETE") {
            const tasks = await removeTask(decodeURIComponent(taskMatch[1]), projectRoot);
            sendJson(res, 200, { tasks });
            return;
          }
          if (taskMatch?.[1] && method === "PATCH") {
            const patch = await readJsonBody<Partial<GenerationTask>>(req);
            const updated = await patchTask(decodeURIComponent(taskMatch[1]), patch, projectRoot);
            if (!updated) {
              sendJson(res, 404, { error: "Task not found" });
              return;
            }
            const tasks = await readTasks(projectRoot);
            sendJson(res, 200, { tasks });
            return;
          }

          sendJson(res, 404, { error: `Unknown API route: ${method} ${pathname}` });
        } catch (err) {
          if (err instanceof HttpError) {
            sendJson(res, err.status, { error: err.message });
            return;
          }
          const message = err instanceof Error ? err.message : String(err);
          const cause =
            err instanceof Error && err.cause instanceof Error
              ? err.cause.message
              : err instanceof Error && err.cause && typeof err.cause === "object" && "code" in err.cause
                ? String((err.cause as { code?: unknown }).code)
                : "";
          sendJson(res, 500, { error: cause ? `${message} (${cause})` : message });
        }
      });
    },
    async closeBundle() {
      // During build (especially GitHub Pages showcase build), package ./gallery/public + manifest.json
      const showcase = options?.showcaseMode || process.env.VITE_SHOWCASE_MODE === "true";
      if (!showcase) return;

      const galleryRoot = getGalleryRoot(projectRoot);
      const distGalleryDir = path.resolve(projectRoot, outDir, "gallery");
      await fsp.mkdir(distGalleryDir, { recursive: true });

      const manifest = await buildPublicManifest(projectRoot);
      await fsp.writeFile(
        path.join(distGalleryDir, "manifest.json"),
        JSON.stringify(manifest, null, 2),
        "utf-8",
      );

      // Copy public/ original assets & thumbnails into dist/gallery/public/
      await copyDirRecursive(path.join(galleryRoot, "public"), path.join(distGalleryDir, "public"));

      // Copy any referenced images used by public works so detail drawer can display them
      for (const item of manifest.items) {
        if (!item.references) continue;
        for (const ref of item.references) {
          if (!ref.savedPath || !isSafeZipEntryName(ref.savedPath)) continue;
          if (!ref.savedPath.startsWith("refs/")) continue;
          const srcRef = resolveContained(path.join(galleryRoot, "refs"), ref.savedPath.slice(5));
          const destRef = resolveContained(distGalleryDir, ref.savedPath);
          if (!srcRef || !destRef) continue;
          await fsp.mkdir(path.dirname(destRef), { recursive: true });
          await fsp.copyFile(srcRef, destRef).catch(() => {});
        }
      }
    },
  };
}

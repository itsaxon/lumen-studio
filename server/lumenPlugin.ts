import fs from "node:fs";
import fsp from "node:fs/promises";
import type { IncomingMessage, ServerResponse } from "node:http";
import path from "node:path";
import type { Plugin } from "vite";
import type { GenerationTask, ModelConfig, ProviderId } from "../src/types/index.ts";
import { resolveProvidersFromEnv } from "./envConfig.ts";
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
  saveVideoPoster,
  scanGallery,
  trashItem,
  updateItemMetadata,
} from "./galleryStorage.ts";
import { clearFinishedTasks, readTasks, removeTask, upsertTask } from "./taskStore.ts";

const MIME_MAP: Record<string, string> = {
  ".png": "image/png",
  ".jpg": "image/jpeg",
  ".jpeg": "image/jpeg",
  ".webp": "image/webp",
  ".gif": "image/gif",
  ".svg": "image/svg+xml",
  ".mp4": "video/mp4",
  ".webm": "video/webm",
  ".mov": "video/quicktime",
  ".json": "application/json; charset=utf-8",
};

const VALID_PROVIDERS = new Set<ProviderId>([
  "openai",
  "volcengine-ark",
  "bailian",
  "bailian-tokenplan",
]);

function sendJson(res: ServerResponse, status: number, data: unknown): void {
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
      throw new Error("Request body exceeds maximum allowed size (80 MB)");
    }
    chunks.push(buf);
  }
  return Buffer.concat(chunks);
}

async function readJsonBody<T = Record<string, unknown>>(req: IncomingMessage): Promise<T> {
  const buf = await readBodyBuffer(req);
  if (buf.length === 0) return {} as T;
  return JSON.parse(buf.toString("utf-8")) as T;
}

async function serveGalleryFile(
  req: IncomingMessage,
  res: ServerResponse,
  relPath: string,
  projectRoot: string,
): Promise<void> {
  const root = getGalleryRoot(projectRoot);
  const decoded = decodeURIComponent(relPath.replace(/^\/+/, ""));
  const resolved = path.resolve(root, decoded);

  // Prevent directory traversal outside ./gallery
  if (!resolved.startsWith(root)) {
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

  const ext = path.extname(resolved).toLowerCase();
  const contentType = MIME_MAP[ext] || "application/octet-stream";
  res.setHeader("Content-Type", contentType);
  res.setHeader("Accept-Ranges", "bytes");
  res.setHeader("Cache-Control", "public, max-age=3600");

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

  return {
    name: "lumen-studio-server",
    configResolved(config) {
      projectRoot = config.root;
      outDir = config.build.outDir || "dist";
    },
    configureServer(server) {
      void ensureGalleryDirs(projectRoot);

      server.middlewares.use(async (req, res, next) => {
        const rawUrl = req.url || "/";
        const urlObj = new URL(rawUrl, "http://localhost");
        const pathname = urlObj.pathname;
        const method = (req.method || "GET").toUpperCase();

        // 1. Static gallery assets (with byte-range support for video)
        if (pathname.startsWith("/gallery/")) {
          await serveGalleryFile(req, res, pathname.slice("/gallery/".length), projectRoot);
          return;
        }

        // Only handle /api/* routes below
        if (!pathname.startsWith("/api/")) {
          next();
          return;
        }

        try {
          // 2. Provider config status (never returns API keys!)
          if (pathname === "/api/providers" && method === "GET") {
            const { statuses } = resolveProvidersFromEnv(projectRoot);
            sendJson(res, 200, { providers: statuses });
            return;
          }

          // 3. Custom model overrides (`lumen.models.json`)
          const customModelsFile = path.join(projectRoot, "lumen.models.json");
          if (pathname === "/api/models/custom" && method === "GET") {
            try {
              const text = await fsp.readFile(customModelsFile, "utf-8");
              const parsed = JSON.parse(text) as { models?: ModelConfig[] };
              sendJson(res, 200, { models: Array.isArray(parsed.models) ? parsed.models : [] });
            } catch {
              sendJson(res, 200, { models: [] });
            }
            return;
          }
          if (pathname === "/api/models/custom" && method === "PUT") {
            const body = await readJsonBody<{ models?: ModelConfig[] }>(req);
            if (!Array.isArray(body.models)) {
              sendJson(res, 400, { error: "`models` must be an array" });
              return;
            }
            await fsp.writeFile(
              customModelsFile,
              JSON.stringify(
                {
                  $comment:
                    "Custom model overrides/additions for Lumen Studio. Entries matching provider+id override built-in definitions.",
                  models: body.models,
                },
                null,
                2,
              ),
              "utf-8",
            );
            sendJson(res, 200, { ok: true, count: body.models.length });
            return;
          }

          // 4. Secure API Proxy: /api/proxy/:provider/<upstream-path>
          if (pathname.startsWith("/api/proxy/")) {
            const rest = pathname.slice("/api/proxy/".length);
            const slashIdx = rest.indexOf("/");
            const providerId = (slashIdx === -1 ? rest : rest.slice(0, slashIdx)) as ProviderId;
            const upstreamPath = slashIdx === -1 ? "" : rest.slice(slashIdx);

            if (!VALID_PROVIDERS.has(providerId)) {
              sendJson(res, 400, { error: `Unknown provider: ${providerId}` });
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

            const bodyBuf =
              method === "GET" || method === "HEAD" ? undefined : await readBodyBuffer(req);

            const controller = new AbortController();
            const timeout = setTimeout(() => controller.abort(), 10 * 60 * 1000); // 10 min for large sync image gens

            try {
              const upstreamResp = await fetch(targetUrl, {
                method,
                headers: forwardHeaders,
                body: bodyBuf ? new Uint8Array(bodyBuf) : undefined,
                signal: controller.signal,
              });

              res.statusCode = upstreamResp.status;
              const respContentType = upstreamResp.headers.get("content-type");
              if (respContentType) {
                res.setHeader("Content-Type", respContentType);
              }
              const reqId = upstreamResp.headers.get("x-request-id");
              if (reqId) {
                res.setHeader("x-request-id", reqId);
              }
              const arrayBuf = await upstreamResp.arrayBuffer();
              res.end(Buffer.from(arrayBuf));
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

          sendJson(res, 404, { error: `Unknown API route: ${method} ${pathname}` });
        } catch (err) {
          const message = err instanceof Error ? err.message : String(err);
          sendJson(res, 500, { error: message });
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
          if (ref.savedPath) {
            const srcRef = path.join(galleryRoot, ref.savedPath);
            const destRef = path.join(distGalleryDir, ref.savedPath);
            await fsp.mkdir(path.dirname(destRef), { recursive: true });
            await fsp.copyFile(srcRef, destRef).catch(() => {});
          }
        }
      }
    },
  };
}

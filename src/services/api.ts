import type {
  GalleryItem,
  GalleryManifest,
  GenerationTask,
  ModelConfig,
  ProviderStatus,
  ReferenceAsset,
  StorageStats,
} from "@/types";

export const IS_SHOWCASE_MODE = typeof __SHOWCASE_MODE__ !== "undefined" && __SHOWCASE_MODE__;

const BASE_URL = (import.meta.env.BASE_URL || "/").replace(/\/+$/, "");

export function resolveGalleryAssetUrl(relPath: string | undefined): string {
  if (!relPath) return "";
  if (
    relPath.startsWith("http://") ||
    relPath.startsWith("https://") ||
    relPath.startsWith("data:")
  ) {
    return relPath;
  }
  const clean = relPath.replace(/^\/+/, "");
  // Reference images are NOT served from the public /gallery/ route in studio
  // mode; they go through the guarded API. Showcase builds copy public refs
  // into dist/gallery/refs so the static path works there.
  if (!IS_SHOWCASE_MODE && clean.startsWith("refs/")) {
    return `/api/gallery/refs/${clean.slice("refs/".length)}`;
  }
  return `${BASE_URL}/gallery/${clean}`;
}

async function errorFromResponse(resp: Response, fallback: string): Promise<Error> {
  const data = (await resp.json().catch(() => null)) as { error?: string } | null;
  return new Error(data?.error || `${fallback} (HTTP ${resp.status})`);
}

export interface GalleryResponse {
  items: GalleryItem[];
  albums: string[];
  tags: string[];
  stats: StorageStats;
}

export async function fetchGallery(): Promise<GalleryResponse> {
  if (IS_SHOWCASE_MODE) {
    const resp = await fetch(`${BASE_URL}/gallery/manifest.json`);
    if (!resp.ok) {
      // Never fake an empty gallery on load failure — surface a retryable error.
      throw new Error(`Failed to load showcase manifest (HTTP ${resp.status})`);
    }
    const manifest = (await resp.json()) as GalleryManifest;
    const totalBytes = manifest.items.reduce((sum, i) => sum + (i.fileSize || 0), 0);
    return {
      items: manifest.items,
      albums: manifest.albums || [],
      tags: manifest.tags || [],
      stats: {
        publicBytes: totalBytes,
        privateBytes: 0,
        trashBytes: 0,
        totalBytes,
        itemCount: manifest.items.length,
        publicItemCount: manifest.items.length,
        largestFileBytes: manifest.items.reduce((m, i) => Math.max(m, i.fileSize || 0), 0),
        warnings: [],
      },
    };
  }

  const resp = await fetch("/api/gallery");
  if (!resp.ok) throw await errorFromResponse(resp, "Failed to load local gallery");
  return (await resp.json()) as GalleryResponse;
}

export async function rescanGallery(): Promise<GalleryResponse> {
  const resp = await fetch("/api/gallery/rescan", { method: "POST" });
  if (!resp.ok) throw new Error("Failed to rescan gallery");
  return (await resp.json()) as GalleryResponse;
}

export interface StudioProvidersResponse {
  providers: ProviderStatus[];
  authorMode: boolean;
}

export async function fetchStudioProviders(): Promise<StudioProvidersResponse> {
  if (IS_SHOWCASE_MODE) return { providers: [], authorMode: false };
  const resp = await fetch("/api/providers");
  if (!resp.ok) throw await errorFromResponse(resp, "Failed to load provider status");
  const data = (await resp.json()) as { providers: ProviderStatus[]; authorMode?: boolean };
  return { providers: data.providers, authorMode: Boolean(data.authorMode) };
}

export async function fetchProviders(): Promise<ProviderStatus[]> {
  const { providers } = await fetchStudioProviders();
  return providers;
}

export async function saveProviderConfig(
  values: Record<string, string | null>,
): Promise<StudioProvidersResponse> {
  const resp = await fetch("/api/providers/config", {
    method: "PUT",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ values }),
  });
  if (!resp.ok) throw await errorFromResponse(resp, "保存密钥配置失败");
  const data = (await resp.json()) as { providers: ProviderStatus[]; authorMode?: boolean };
  return { providers: data.providers, authorMode: Boolean(data.authorMode) };
}

export async function fetchCustomModels(): Promise<ModelConfig[]> {
  if (IS_SHOWCASE_MODE) return [];
  const resp = await fetch("/api/models/custom");
  if (!resp.ok) throw await errorFromResponse(resp, "Failed to load custom models");
  const data = (await resp.json()) as { models: ModelConfig[] };
  return data.models || [];
}

export async function saveCustomModels(models: ModelConfig[]): Promise<void> {
  const resp = await fetch("/api/models/custom", {
    method: "PUT",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ models }),
  });
  if (!resp.ok) {
    const err = await resp.json().catch(() => ({ error: "Failed to save models" }));
    throw new Error(err.error || "Failed to save models");
  }
}

export async function saveMediaToDisk(payload: Record<string, unknown>): Promise<GalleryItem> {
  const resp = await fetch("/api/gallery/save", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(payload),
  });
  if (!resp.ok) {
    const err = await resp.json().catch(() => ({ error: "Failed to save media" }));
    throw new Error(err.error || "Failed to save media");
  }
  const data = (await resp.json()) as { item: GalleryItem };
  return data.item;
}

export async function uploadVideoPoster(
  id: string,
  payload: { dataUrl: string; width?: number; height?: number; videoDuration?: number },
): Promise<GalleryItem | null> {
  const resp = await fetch(`/api/gallery/${encodeURIComponent(id)}/poster`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(payload),
  });
  if (!resp.ok) return null;
  const data = (await resp.json()) as { item: GalleryItem };
  return data.item;
}

export async function updateGalleryItem(
  id: string,
  patch: Partial<Pick<GalleryItem, "favorite" | "albums" | "tags" | "isPrivate">>,
): Promise<GalleryItem> {
  const resp = await fetch(`/api/gallery/${encodeURIComponent(id)}`, {
    method: "PATCH",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(patch),
  });
  if (!resp.ok) throw new Error("Failed to update item");
  const data = (await resp.json()) as { item: GalleryItem };
  return data.item;
}

export async function deleteGalleryItem(id: string, permanent = false): Promise<void> {
  const resp = await fetch(
    `/api/gallery/${encodeURIComponent(id)}${permanent ? "?permanent=true" : ""}`,
    { method: "DELETE" },
  );
  if (!resp.ok) throw new Error("Failed to delete item");
}

export async function restoreGalleryItem(id: string): Promise<GalleryItem> {
  const resp = await fetch(`/api/gallery/${encodeURIComponent(id)}/restore`, { method: "POST" });
  if (!resp.ok) throw new Error("Failed to restore item");
  const data = (await resp.json()) as { item: GalleryItem };
  return data.item;
}

export async function emptyGalleryTrash(): Promise<number> {
  const resp = await fetch("/api/gallery/trash/empty", { method: "POST" });
  if (!resp.ok) throw new Error("Failed to empty trash");
  const data = (await resp.json()) as { deleted: number };
  return data.deleted;
}

export async function exportGalleryZip(ids: string[]): Promise<Blob> {
  const resp = await fetch("/api/gallery/export", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ ids }),
  });
  if (!resp.ok) throw new Error("Failed to export archive");
  return resp.blob();
}

export interface ImportZipResult {
  imported: number;
  skipped: number;
  duplicates: number;
  invalid: number;
}

export async function importGalleryZip(file: File): Promise<ImportZipResult> {
  const buf = await file.arrayBuffer();
  const resp = await fetch("/api/gallery/import", {
    method: "POST",
    headers: { "Content-Type": "application/zip" },
    body: buf,
  });
  if (!resp.ok) throw await errorFromResponse(resp, "Failed to import archive");
  return (await resp.json()) as ImportZipResult;
}

/** Upload a reference image once; later payloads only carry its saved path. */
export async function uploadReferenceAsset(input: {
  dataUrl: string;
  name: string;
  role?: ReferenceAsset["role"];
  mimeType?: string;
}): Promise<ReferenceAsset> {
  const resp = await fetch("/api/gallery/references", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(input),
  });
  if (!resp.ok) throw await errorFromResponse(resp, "Failed to upload reference image");
  const data = (await resp.json()) as { reference: ReferenceAsset };
  return data.reference;
}

export async function fetchTasks(): Promise<GenerationTask[]> {
  if (IS_SHOWCASE_MODE) return [];
  const resp = await fetch("/api/tasks");
  if (!resp.ok) throw await errorFromResponse(resp, "Failed to load tasks");
  const data = (await resp.json()) as { tasks: GenerationTask[] };
  return data.tasks || [];
}

export async function persistTask(task: GenerationTask): Promise<GenerationTask[]> {
  const resp = await fetch("/api/tasks", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(task),
  });
  if (!resp.ok) throw await errorFromResponse(resp, "Failed to persist task");
  const data = (await resp.json()) as { tasks: GenerationTask[] };
  return data.tasks || [];
}

/** Atomic partial update (e.g. persisting resultIds for idempotent finalize). */
export async function patchPersistedTask(
  id: string,
  patch: Partial<GenerationTask>,
): Promise<GenerationTask[]> {
  const resp = await fetch(`/api/tasks/${encodeURIComponent(id)}`, {
    method: "PATCH",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(patch),
  });
  if (!resp.ok) throw await errorFromResponse(resp, "Failed to update task");
  const data = (await resp.json()) as { tasks: GenerationTask[] };
  return data.tasks || [];
}

export async function deletePersistedTask(id: string): Promise<GenerationTask[]> {
  const resp = await fetch(`/api/tasks/${encodeURIComponent(id)}`, { method: "DELETE" });
  if (!resp.ok) throw await errorFromResponse(resp, "Failed to delete task");
  const data = (await resp.json()) as { tasks: GenerationTask[] };
  return data.tasks || [];
}

export async function clearPersistedFinishedTasks(): Promise<GenerationTask[]> {
  const resp = await fetch("/api/tasks/clear-done", { method: "POST" });
  if (!resp.ok) throw await errorFromResponse(resp, "Failed to clear finished tasks");
  const data = (await resp.json()) as { tasks: GenerationTask[] };
  return data.tasks || [];
}

import type {
  GalleryItem,
  GalleryManifest,
  GenerationTask,
  ModelConfig,
  ProviderStatus,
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
  return `${BASE_URL}/gallery/${clean}`;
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
      return {
        items: [],
        albums: [],
        tags: [],
        stats: {
          publicBytes: 0,
          privateBytes: 0,
          trashBytes: 0,
          totalBytes: 0,
          itemCount: 0,
          publicItemCount: 0,
          largestFileBytes: 0,
          warnings: [],
        },
      };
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
  if (!resp.ok) throw new Error("Failed to load local gallery");
  return (await resp.json()) as GalleryResponse;
}

export async function rescanGallery(): Promise<GalleryResponse> {
  const resp = await fetch("/api/gallery/rescan", { method: "POST" });
  if (!resp.ok) throw new Error("Failed to rescan gallery");
  return (await resp.json()) as GalleryResponse;
}

export async function fetchProviders(): Promise<ProviderStatus[]> {
  if (IS_SHOWCASE_MODE) return [];
  const resp = await fetch("/api/providers");
  if (!resp.ok) return [];
  const data = (await resp.json()) as { providers: ProviderStatus[] };
  return data.providers;
}

export async function fetchCustomModels(): Promise<ModelConfig[]> {
  if (IS_SHOWCASE_MODE) return [];
  const resp = await fetch("/api/models/custom");
  if (!resp.ok) return [];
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

export async function importGalleryZip(file: File): Promise<{ imported: number }> {
  const buf = await file.arrayBuffer();
  const resp = await fetch("/api/gallery/import", {
    method: "POST",
    headers: { "Content-Type": "application/zip" },
    body: buf,
  });
  if (!resp.ok) throw new Error("Failed to import archive");
  return (await resp.json()) as { imported: number };
}

export async function fetchTasks(): Promise<GenerationTask[]> {
  if (IS_SHOWCASE_MODE) return [];
  const resp = await fetch("/api/tasks");
  if (!resp.ok) return [];
  const data = (await resp.json()) as { tasks: GenerationTask[] };
  return data.tasks || [];
}

export async function persistTask(task: GenerationTask): Promise<GenerationTask[]> {
  const resp = await fetch("/api/tasks", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(task),
  });
  if (!resp.ok) return [];
  const data = (await resp.json()) as { tasks: GenerationTask[] };
  return data.tasks || [];
}

export async function deletePersistedTask(id: string): Promise<GenerationTask[]> {
  const resp = await fetch(`/api/tasks/${encodeURIComponent(id)}`, { method: "DELETE" });
  if (!resp.ok) return [];
  const data = (await resp.json()) as { tasks: GenerationTask[] };
  return data.tasks || [];
}

export async function clearPersistedFinishedTasks(): Promise<GenerationTask[]> {
  const resp = await fetch("/api/tasks/clear-done", { method: "POST" });
  if (!resp.ok) return [];
  const data = (await resp.json()) as { tasks: GenerationTask[] };
  return data.tasks || [];
}

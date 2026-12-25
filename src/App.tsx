import { useQuery, useQueryClient } from "@tanstack/react-query";
import { MotionConfig } from "motion/react";
import { lazy, Suspense, useCallback, useEffect, useMemo, useState } from "react";
import { Toaster, toast } from "sonner";
import { DetailModal } from "@/components/gallery/DetailModal";
import { GalleryGrid } from "@/components/gallery/GalleryGrid";
import { TopBar } from "@/components/layout/TopBar";
import { SmoothScrollProvider } from "@/components/motion/SmoothScrollProvider";
import { ConfirmDialog } from "@/components/ui/ConfirmDialog";
import { TooltipProvider } from "@/components/ui/tooltip";
import { BUILTIN_MODELS, getDefaultParams } from "@/config/models";
import { resolveDetailSelection } from "@/lib/detailSelection";
import { formatBytes, formatModelDisplayName } from "@/lib/utils";
import {
  deleteGalleryItem,
  fetchGallery,
  fetchStudioProviders,
  type GalleryResponse,
  IS_SHOWCASE_MODE,
  reorderGalleryItems,
  updateGalleryItem,
} from "@/services/api";
import { useStudioStore } from "@/store/useStudioStore";
import { isTerminalTaskStatus, useTaskStore } from "@/store/useTaskStore";
import type { GalleryItem } from "@/types";

// Mode-exclusive layers are lazy so the showcase bundle never ships studio
// generation code, and the studio bundle never ships the WebGL hero.
const ShowcaseHero = lazy(() =>
  import("@/components/showcase/ShowcaseHero").then((m) => ({ default: m.ShowcaseHero })),
);
const StudioLayer = lazy(() => import("@/components/StudioLayer"));

const EMPTY_ITEMS: GalleryItem[] = [];

type ConfirmState = { item: GalleryItem } | null;

function mergeReorderedItems(all: GalleryItem[], orderedVisibleIds: string[]): GalleryItem[] {
  const byId = new Map(all.map((item) => [item.id, item]));
  const orderedSet = new Set(orderedVisibleIds);
  const orderedVisible = orderedVisibleIds
    .map((id) => byId.get(id))
    .filter((item): item is GalleryItem => Boolean(item));
  if (orderedVisible.length === 0) return all;

  let cursor = 0;
  return all.map((item) => (orderedSet.has(item.id) ? orderedVisible[cursor++]! : item));
}

export function App() {
  const queryClient = useQueryClient();
  const theme = useStudioStore((s) => s.theme);
  const gridDensity = useStudioStore((s) => s.gridDensity);
  const setGridDensity = useStudioStore((s) => s.setGridDensity);
  const activeView = useStudioStore((s) => s.activeView);
  const searchQuery = useStudioStore((s) => s.searchQuery);
  const filterProvider = useStudioStore((s) => s.filterProvider);
  const filterModel = useStudioStore((s) => s.filterModel);
  const setFilterModel = useStudioStore((s) => s.setFilterModel);
  const filterDate = useStudioStore((s) => s.filterDate);
  const sortOrder = useStudioStore((s) => s.sortOrder);
  const selectedItemId = useStudioStore((s) => s.selectedItemId);
  const setSelectedItemId = useStudioStore((s) => s.setSelectedItemId);
  const loadRemix = useStudioStore((s) => s.loadRemix);

  const [confirmState, setConfirmState] = useState<ConfirmState>(null);
  const [confirmBusy, setConfirmBusy] = useState(false);
  const [draggingCard, setDraggingCard] = useState(false);

  useEffect(() => {
    const root = document.documentElement;
    root.classList.toggle("dark", theme === "dark");
    root.classList.toggle("light", theme === "light");
    root.lang = "zh-CN";
  }, [theme]);

  // Expose the real visible viewport so fixed UI (composer, modals) stays above
  // the iOS Safari virtual keyboard instead of hiding underneath it.
  useEffect(() => {
    const vv = window.visualViewport;
    if (!vv) return;
    const root = document.documentElement;
    const update = () => {
      const height = vv.height;
      const bottom = Math.max(0, window.innerHeight - vv.height - vv.offsetTop);
      root.style.setProperty("--vv-height", `${height}px`);
      root.style.setProperty("--vv-bottom", `${bottom}px`);
    };
    update();
    vv.addEventListener("resize", update);
    vv.addEventListener("scroll", update);
    window.addEventListener("orientationchange", update);
    return () => {
      vv.removeEventListener("resize", update);
      vv.removeEventListener("scroll", update);
      window.removeEventListener("orientationchange", update);
    };
  }, []);

  const galleryQuery = useQuery({
    queryKey: ["gallery", "studio"],
    queryFn: fetchGallery,
    refetchOnWindowFocus: false,
  });

  const providersQuery = useQuery({
    queryKey: ["providers"],
    queryFn: fetchStudioProviders,
    enabled: !IS_SHOWCASE_MODE,
    refetchOnWindowFocus: true,
  });

  const providers = providersQuery.data?.providers ?? [];

  const models = BUILTIN_MODELS;

  const allItems = galleryQuery.data?.items ?? EMPTY_ITEMS;

  // A brand-new local library (nothing generated yet) unlocks the first-run
  // dot-matrix empty state.
  const isLibraryEmpty = !IS_SHOWCASE_MODE && galleryQuery.isSuccess && allItems.length === 0;
  const hasActiveTasks = useTaskStore((s) =>
    s.tasks.some((tk) => !isTerminalTaskStatus(tk.status)),
  );

  // Keep empty Studio sessions at the default "m" density so a prior "s"/"l"
  // choice never surprises the user when generating their first work.
  useEffect(() => {
    if (isLibraryEmpty && !hasActiveTasks && gridDensity !== "m") {
      setGridDensity("m");
    }
  }, [isLibraryEmpty, hasActiveTasks, gridDensity, setGridDensity]);

  const modelOptions = useMemo(() => {
    const set = new Set<string>();
    for (const item of allItems) {
      if (activeView === "images" && item.mediaType !== "image") continue;
      if (activeView === "videos" && item.mediaType !== "video") continue;
      if (activeView === "favorites" && !item.favorite) continue;
      if (activeView === "showcase" && item.isPrivate) continue;
      if (filterProvider === "all" || item.provider === filterProvider) {
        set.add(formatModelDisplayName(item.model));
      }
    }
    return Array.from(set).sort();
  }, [allItems, activeView, filterProvider]);

  useEffect(() => {
    if (filterModel !== "all" && !modelOptions.includes(filterModel)) {
      setFilterModel("all");
    }
  }, [filterModel, modelOptions, setFilterModel]);

  const filteredItems = useMemo(() => {
    const now = Date.now();
    const q = searchQuery.trim().toLowerCase();

    const list = allItems.filter((item) => {
      if (activeView === "images" && item.mediaType !== "image") return false;
      if (activeView === "videos" && item.mediaType !== "video") return false;
      if (activeView === "favorites" && !item.favorite) return false;
      if (activeView === "showcase" && item.isPrivate) return false;

      if (filterProvider !== "all" && item.provider !== filterProvider) return false;
      if (filterModel !== "all" && formatModelDisplayName(item.model) !== filterModel) return false;

      if (filterDate !== "all") {
        const diffMs = now - new Date(item.createdAt).getTime();
        if (filterDate === "today" && diffMs > 24 * 60 * 60 * 1000) return false;
        if (filterDate === "week" && diffMs > 7 * 24 * 60 * 60 * 1000) return false;
        if (filterDate === "month" && diffMs > 30 * 24 * 60 * 60 * 1000) return false;
      }

      if (q) {
        const hay = [
          item.prompt,
          item.negativePrompt || "",
          item.model,
          item.modelName || "",
          item.provider,
        ]
          .join(" ")
          .toLowerCase();
        if (!hay.includes(q)) return false;
      }

      return true;
    });

    if (sortOrder === "oldest") {
      return [...list].reverse();
    }
    return list;
  }, [allItems, activeView, filterProvider, filterModel, filterDate, searchQuery, sortOrder]);

  // Selection stays consistent with filters/deletes: resolve against the
  // filtered list first, then all items (hero can open any item).
  const detail = useMemo(
    () => resolveDetailSelection(selectedItemId, filteredItems, allItems),
    [selectedItemId, filteredItems, allItems],
  );

  // A dangling id (item deleted/filtered away everywhere) must never keep the
  // modal-less scroll lock engaged — clear it so Lenis resumes.
  useEffect(() => {
    if (selectedItemId && !galleryQuery.isLoading && !detail.item) {
      setSelectedItemId(null);
    }
  }, [selectedItemId, detail.item, galleryQuery.isLoading, setSelectedItemId]);

  const invalidateGallery = useCallback(
    () => queryClient.invalidateQueries({ queryKey: ["gallery"] }),
    [queryClient],
  );

  const runGuarded = useCallback(async (fn: () => Promise<void>, fallbackMsg: string) => {
    try {
      await fn();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : fallbackMsg);
    }
  }, []);

  const handleOpenItem = useCallback(
    (id: string) => {
      if (!allItems.some((i) => i.id === id)) {
        toast.error("作品不存在或已被删除");
        setSelectedItemId(null);
        return;
      }
      setSelectedItemId(id);
    },
    [allItems, setSelectedItemId],
  );

  const handleToggleFavorite = useCallback(
    (item: GalleryItem) => {
      void runGuarded(async () => {
        // Use the freshest favorite flag, not a possibly stale card snapshot.
        const latest = allItems.find((i) => i.id === item.id) ?? item;
        await updateGalleryItem(latest.id, { favorite: !latest.favorite });
        await invalidateGallery();
      }, "收藏操作失败");
    },
    [allItems, invalidateGallery, runGuarded],
  );

  // Deleting from the detail modal goes through a confirmation dialog.
  const handleDelete = useCallback((item: GalleryItem) => {
    setConfirmState({ item });
  }, []);

  // Dragging a card into the bottom-right wastebasket deletes it directly.
  const handleDropDelete = useCallback(
    (item: GalleryItem) => {
      if (IS_SHOWCASE_MODE) return;
      const queryKey = ["gallery", "studio"] as const;
      const previous = queryClient.getQueryData<GalleryResponse>(queryKey);

      if (previous) {
        queryClient.setQueryData<GalleryResponse>(queryKey, {
          ...previous,
          items: previous.items.filter((i) => i.id !== item.id),
        });
      }
      if (selectedItemId === item.id) setSelectedItemId(null);

      void deleteGalleryItem(item.id)
        .then(async () => {
          await invalidateGallery();
          toast.success("已删除作品");
        })
        .catch((err) => {
          if (previous) {
            queryClient.setQueryData(queryKey, previous);
          }
          toast.error(err instanceof Error ? err.message : "删除作品失败");
        });
    },
    [invalidateGallery, queryClient, selectedItemId, setSelectedItemId],
  );

  const handleReorderItems = useCallback(
    (orderedVisibleIds: string[]) => {
      if (IS_SHOWCASE_MODE || orderedVisibleIds.length < 2) return;
      const canonicalVisible =
        sortOrder === "oldest" ? [...orderedVisibleIds].reverse() : orderedVisibleIds;
      const queryKey = ["gallery", "studio"] as const;
      const previous = queryClient.getQueryData<GalleryResponse>(queryKey);
      const baseItems = previous?.items ?? allItems;
      const nextItems = mergeReorderedItems(baseItems, canonicalVisible);
      const unchanged =
        nextItems.length === baseItems.length &&
        nextItems.every((item, idx) => item.id === baseItems[idx]?.id);
      if (unchanged) return;

      if (previous) {
        queryClient.setQueryData<GalleryResponse>(queryKey, {
          ...previous,
          items: nextItems,
        });
      }

      void reorderGalleryItems(nextItems.map((i) => i.id)).catch((err) => {
        if (previous) {
          queryClient.setQueryData(queryKey, previous);
        }
        toast.error(err instanceof Error ? err.message : "保存排序失败");
      });
    },
    [allItems, queryClient, sortOrder],
  );

  const runConfirm = useCallback(async () => {
    if (!confirmState) return;
    setConfirmBusy(true);
    try {
      await deleteGalleryItem(confirmState.item.id);
      if (selectedItemId === confirmState.item.id) setSelectedItemId(null);
      await invalidateGallery();
      setConfirmState(null);
      toast.success("已永久删除");
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "删除作品失败");
    } finally {
      setConfirmBusy(false);
    }
  }, [confirmState, invalidateGallery, selectedItemId, setSelectedItemId]);

  const handleRemix = useCallback(
    (item: GalleryItem) => {
      loadRemix({
        mode: item.mode,
        provider: item.provider,
        modelId: item.model,
        prompt: item.prompt,
        negativePrompt: item.negativePrompt,
        params: item.params,
        references: item.references,
      });
      toast.success("已载入提示词与参数至创作坞");
    },
    [loadRemix],
  );

  const handleAnimateAsFirstFrame = useCallback(
    (item: GalleryItem) => {
      const providerList = providersQuery.data?.providers ?? [];
      const configuredSet = new Set(providerList.filter((p) => p.configured).map((p) => p.id));
      const i2vModels = models.filter((m) => m.modes.includes("image-to-video"));
      const preferred = i2vModels.find((m) => configuredSet.has(m.provider)) || i2vModels[0];

      if (!preferred) return;
      loadRemix({
        mode: "image-to-video",
        provider: preferred.provider,
        modelId: preferred.id,
        prompt: item.prompt,
        params: getDefaultParams(preferred),
        references: [
          {
            role: "first_frame",
            name: item.filePath.split("/").pop() || "first_frame.png",
            mimeType: "image/png",
            url: item.filePath,
            savedPath: item.filePath,
          },
        ],
      });
      toast.success("已设为图生视频首帧，补充运镜即可生成");
    },
    [loadRemix, models, providersQuery.data],
  );

  const handleCloseDetail = useCallback(() => setSelectedItemId(null), [setSelectedItemId]);

  const handlePrev = useCallback(() => {
    if (detail.index > 0) setSelectedItemId(detail.navList[detail.index - 1]!.id);
  }, [detail, setSelectedItemId]);

  const handleNext = useCallback(() => {
    if (detail.index >= 0 && detail.index < detail.navList.length - 1) {
      setSelectedItemId(detail.navList[detail.index + 1]!.id);
    }
  }, [detail, setSelectedItemId]);

  const galleryError = galleryQuery.isError
    ? galleryQuery.error instanceof Error
      ? galleryQuery.error.message
      : "无法加载画廊数据"
    : null;

  return (
    <MotionConfig reducedMotion="user">
      <TooltipProvider delayDuration={200}>
        <SmoothScrollProvider extraLocked={confirmState !== null || draggingCard}>
          {/* isolate: negative-z mist and dot-grid layers must paint above this shell's background. */}
          <div className="relative isolate min-h-dvh bg-background text-foreground">
            <a
              href="#lumen-gallery"
              className="frost-pill sr-only rounded-full px-4 py-2 text-sm text-foreground focus:not-sr-only focus:fixed focus:left-4 focus:top-4 focus:z-[70]"
            >
              跳到作品集
            </a>

            {/* Subtle Translucent Pearl-White Top Mist (shared by studio and showcase) */}
            <div
              aria-hidden="true"
              className="pointer-events-none fixed inset-x-0 top-0 -z-10 h-72"
              style={{
                background:
                  "radial-gradient(60% 100% at 50% 0%, rgba(218,218,219,0.12) 0%, transparent 80%)",
              }}
            />

            <TopBar hasItems={allItems.length > 0} />

            {IS_SHOWCASE_MODE && (
              <Suspense fallback={null}>
                <ShowcaseHero items={allItems} onOpenItem={handleOpenItem} />
              </Suspense>
            )}

            <main>
              <GalleryGrid
                items={filteredItems}
                modelOptions={modelOptions}
                isLoading={galleryQuery.isLoading}
                error={galleryError}
                isLibraryEmpty={isLibraryEmpty}
                onRetry={() => void galleryQuery.refetch()}
                onOpenItem={handleOpenItem}
                onToggleFavorite={handleToggleFavorite}
                onReorderItems={IS_SHOWCASE_MODE ? undefined : handleReorderItems}
                onDropDelete={IS_SHOWCASE_MODE ? undefined : handleDropDelete}
                onDragActiveChange={setDraggingCard}
              />
            </main>

            {!IS_SHOWCASE_MODE && (
              <Suspense fallback={null}>
                <StudioLayer models={models} providers={providers} onOpenItem={handleOpenItem} />
              </Suspense>
            )}

            <DetailModal
              item={detail.item}
              currentIndex={detail.index}
              totalCount={detail.totalCount}
              hasPrev={detail.index > 0}
              hasNext={detail.index >= 0 && detail.index < detail.navList.length - 1}
              onClose={handleCloseDetail}
              onPrev={handlePrev}
              onNext={handleNext}
              onToggleFavorite={handleToggleFavorite}
              onRemix={handleRemix}
              onAnimateAsFirstFrame={handleAnimateAsFirstFrame}
              onDelete={handleDelete}
            />

            <ConfirmDialog
              open={confirmState !== null}
              danger
              busy={confirmBusy}
              title="删除这件作品？"
              description={
                confirmState ? (
                  <>
                    <p>
                      <strong className="text-foreground">此操作无法撤销，删除后无法恢复。</strong>{" "}
                      文件将从本地磁盘永久移除：
                    </p>
                    <p className="frost-track rounded-lg p-2.5 text-foreground/90">
                      {confirmState.item.prompt.slice(0, 80) || "（无提示词）"}
                      {confirmState.item.fileSize > 0 &&
                        ` · ${formatBytes(confirmState.item.fileSize)}`}
                    </p>
                  </>
                ) : null
              }
              confirmLabel="永久删除"
              onCancel={() => {
                if (!confirmBusy) setConfirmState(null);
              }}
              onConfirm={() => void runConfirm()}
            />

            <Toaster
              theme={theme}
              position="top-center"
              offset="calc(var(--topbar-h, 76px) + 12px)"
              mobileOffset={{ top: "calc(var(--topbar-h, 116px) + 8px)" }}
              toastOptions={{
                className: "frost-panel text-foreground rounded-2xl",
              }}
            />
          </div>
        </SmoothScrollProvider>
      </TooltipProvider>
    </MotionConfig>
  );
}

export default App;

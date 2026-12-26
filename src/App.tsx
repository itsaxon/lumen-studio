import { useQuery, useQueryClient } from "@tanstack/react-query";
import { MotionConfig } from "motion/react";
import { lazy, Suspense, useCallback, useEffect, useMemo, useState } from "react";
import { Toaster, toast } from "sonner";
import { DetailModal } from "@/components/gallery/DetailModal";
import { GalleryGrid } from "@/components/gallery/GalleryGrid";
import { TopBar } from "@/components/layout/TopBar";
import { SmoothScrollProvider } from "@/components/motion/SmoothScrollProvider";
import { TooltipProvider } from "@/components/ui/tooltip";
import { BUILTIN_MODELS } from "@/config/models";
import { resolveDetailSelection } from "@/lib/detailSelection";
import { formatShortModelBadge } from "@/lib/utils";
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
  const selectMode = useStudioStore((s) => s.selectMode);
  const selectedIds = useStudioStore((s) => s.selectedIds);
  const setSelectedIds = useStudioStore((s) => s.setSelectedIds);
  const clearSelection = useStudioStore((s) => s.clearSelection);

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
        set.add(formatShortModelBadge(item.model));
      }
      if (item.variants) {
        for (const variant of item.variants) {
          if (
            variant.model &&
            (filterProvider === "all" || (variant.provider ?? item.provider) === filterProvider)
          ) {
            set.add(formatShortModelBadge(variant.model));
          }
        }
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

      if (filterProvider !== "all") {
        const matchesProvider =
          item.provider === filterProvider ||
          Boolean(item.variants?.some((v) => (v.provider ?? item.provider) === filterProvider));
        if (!matchesProvider) return false;
      }
      if (filterModel !== "all") {
        const matchesModel =
          formatShortModelBadge(item.model) === filterModel ||
          Boolean(
            item.variants?.some((v) => v.model && formatShortModelBadge(v.model) === filterModel),
          );
        if (!matchesModel) return false;
      }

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

  const visibleItemIds = useMemo(() => filteredItems.map((i) => i.id), [filteredItems]);

  // Prune selection to currently visible items so filtered-out works can never be deleted blindly,
  // and automatically exit multi-select mode if the library becomes empty.
  useEffect(() => {
    if (!selectMode) return;
    if (galleryQuery.isSuccess && allItems.length === 0) {
      clearSelection();
      return;
    }
    if (selectedIds.length === 0) return;
    const visibleSet = new Set(visibleItemIds);
    const pruned = selectedIds.filter((id) => visibleSet.has(id));
    if (pruned.length !== selectedIds.length) {
      setSelectedIds(pruned);
    }
  }, [
    allItems.length,
    clearSelection,
    galleryQuery.isSuccess,
    selectMode,
    selectedIds,
    setSelectedIds,
    visibleItemIds,
  ]);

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

  const handleBatchDelete = useCallback(
    async (ids: string[]) => {
      if (IS_SHOWCASE_MODE || ids.length === 0) return;
      const queryKey = ["gallery", "studio"] as const;
      const targetIds = Array.from(new Set(ids));
      const succeeded: string[] = [];
      const failed: string[] = [];
      let firstError: string | null = null;

      // Delete sequentially so .order.json updates and orphaned ref cleanup never race.
      for (const id of targetIds) {
        try {
          await deleteGalleryItem(id);
          succeeded.push(id);
        } catch (err) {
          failed.push(id);
          if (!firstError) {
            firstError = err instanceof Error ? err.message : "删除作品失败";
          }
        }
      }

      if (succeeded.length > 0) {
        const deletedSet = new Set(succeeded);
        const previous = queryClient.getQueryData<GalleryResponse>(queryKey);
        if (previous) {
          queryClient.setQueryData<GalleryResponse>(queryKey, {
            ...previous,
            items: previous.items.filter((i) => !deletedSet.has(i.id)),
          });
        }
        if (selectedItemId && deletedSet.has(selectedItemId)) {
          setSelectedItemId(null);
        }
        await invalidateGallery();
      }

      if (failed.length === 0) {
        clearSelection();
        toast.success(`已删除 ${succeeded.length} 张作品`);
      } else {
        setSelectedIds(failed);
        toast.error(
          succeeded.length > 0
            ? `已删除 ${succeeded.length} 张，${failed.length} 张失败`
            : "批量删除失败",
          firstError ? { description: firstError } : undefined,
        );
      }
    },
    [
      clearSelection,
      invalidateGallery,
      queryClient,
      selectedItemId,
      setSelectedIds,
      setSelectedItemId,
    ],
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
        <SmoothScrollProvider extraLocked={draggingCard}>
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
                <StudioLayer
                  models={models}
                  providers={providers}
                  visibleItemIds={visibleItemIds}
                  onOpenItem={handleOpenItem}
                  onBatchDelete={handleBatchDelete}
                />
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
            />
          </div>

          {/* Render Toaster outside the `isolate` shell so Sonner's top z-index
              always paints above Radix Dialog/Popover/Tooltip portals and TasksDrawer. */}
          <Toaster
            theme={theme}
            position="top-center"
            duration={3000}
            offset="calc(var(--topbar-h, 76px) + 12px)"
            mobileOffset={{ top: "calc(var(--topbar-h, 116px) + 8px)" }}
            toastOptions={{
              duration: 3000,
              className: "frost-panel text-foreground rounded-2xl",
            }}
          />
        </SmoothScrollProvider>
      </TooltipProvider>
    </MotionConfig>
  );
}

export default App;

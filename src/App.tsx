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
import { getDefaultParams, mergeModelConfigs } from "@/config/models";
import { resolveDetailSelection } from "@/lib/detailSelection";
import { formatBytes } from "@/lib/utils";
import {
  deleteGalleryItem,
  emptyGalleryTrash,
  exportGalleryZip,
  fetchCustomModels,
  fetchGallery,
  fetchStudioProviders,
  IS_SHOWCASE_MODE,
  importGalleryZip,
  rescanGallery,
  restoreGalleryItem,
  saveCustomModels,
  updateGalleryItem,
} from "@/services/api";
import { useStudioStore } from "@/store/useStudioStore";
import type { GalleryItem, ModelConfig } from "@/types";

// Mode-exclusive layers are lazy so the showcase bundle never ships studio
// generation code, and the studio bundle never ships the WebGL hero.
const ShowcaseHero = lazy(() =>
  import("@/components/showcase/ShowcaseHero").then((m) => ({ default: m.ShowcaseHero })),
);
const StudioLayer = lazy(() => import("@/components/StudioLayer"));

const EMPTY_ITEMS: GalleryItem[] = [];

type ConfirmState =
  | { kind: "deleteForever"; item: GalleryItem }
  | { kind: "emptyTrash"; count: number; bytes: number }
  | null;

export function App() {
  const queryClient = useQueryClient();
  const theme = useStudioStore((s) => s.theme);
  const activeView = useStudioStore((s) => s.activeView);
  const searchQuery = useStudioStore((s) => s.searchQuery);
  const filterProvider = useStudioStore((s) => s.filterProvider);
  const filterModel = useStudioStore((s) => s.filterModel);
  const filterDate = useStudioStore((s) => s.filterDate);
  const sortOrder = useStudioStore((s) => s.sortOrder);
  const selectedItemId = useStudioStore((s) => s.selectedItemId);
  const setSelectedItemId = useStudioStore((s) => s.setSelectedItemId);
  const selectedIds = useStudioStore((s) => s.selectedIds);
  const clearSelection = useStudioStore((s) => s.clearSelection);
  const loadRemix = useStudioStore((s) => s.loadRemix);

  const [confirmState, setConfirmState] = useState<ConfirmState>(null);
  const [confirmBusy, setConfirmBusy] = useState(false);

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
    queryKey: ["gallery"],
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
  const authorMode = !IS_SHOWCASE_MODE && Boolean(providersQuery.data?.authorMode);

  const customModelsQuery = useQuery({
    queryKey: ["custom-models"],
    queryFn: fetchCustomModels,
    enabled: !IS_SHOWCASE_MODE,
  });

  const models = useMemo(
    () => mergeModelConfigs(customModelsQuery.data ?? []),
    [customModelsQuery.data],
  );

  const allItems = galleryQuery.data?.items ?? EMPTY_ITEMS;

  const showcaseItems = useMemo(() => allItems.filter((i) => !i.trashed), [allItems]);

  const modelOptions = useMemo(() => {
    const set = new Set<string>();
    for (const item of allItems) {
      if (item.trashed) continue;
      if (filterProvider === "all" || item.provider === filterProvider) {
        set.add(item.model);
      }
    }
    return Array.from(set).sort();
  }, [allItems, filterProvider]);

  const filteredItems = useMemo(() => {
    const now = Date.now();
    const q = searchQuery.trim().toLowerCase();

    const list = allItems.filter((item) => {
      if (activeView === "trash") {
        if (!item.trashed) return false;
      } else {
        if (item.trashed) return false;
        if (activeView === "images" && item.mediaType !== "image") return false;
        if (activeView === "videos" && item.mediaType !== "video") return false;
        if (activeView === "favorites" && !item.favorite) return false;
        if (activeView === "showcase" && item.isPrivate) return false;
      }

      if (filterProvider !== "all" && item.provider !== filterProvider) return false;
      if (filterModel !== "all" && item.model !== filterModel) return false;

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

    return [...list].sort((a, b) => {
      const ta = new Date(a.createdAt).getTime() || 0;
      const tb = new Date(b.createdAt).getTime() || 0;
      return sortOrder === "oldest" ? ta - tb : tb - ta;
    });
  }, [allItems, activeView, filterProvider, filterModel, filterDate, searchQuery, sortOrder]);

  // Selection stays consistent with filters/deletes: resolve against the
  // filtered list first, then all non-trashed items (hero can open any item).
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

  const handleToggleShowcase = useCallback(
    (item: GalleryItem) => {
      void runGuarded(async () => {
        const latest = allItems.find((i) => i.id === item.id) ?? item;
        const nextPrivate = !latest.isPrivate;
        await updateGalleryItem(latest.id, { isPrivate: nextPrivate });
        await invalidateGallery();
        toast.success(
          nextPrivate ? "已移出展厅（移回 gallery/private）" : "已入选展厅（移入 gallery/public）",
        );
      }, "更新展厅状态失败");
    },
    [allItems, invalidateGallery, runGuarded],
  );

  const handleTrash = useCallback(
    (item: GalleryItem) => {
      void runGuarded(async () => {
        await deleteGalleryItem(item.id, false);
        if (selectedItemId === item.id) setSelectedItemId(null);
        await invalidateGallery();
        toast.success("已移入回收站");
      }, "移入回收站失败");
    },
    [invalidateGallery, runGuarded, selectedItemId, setSelectedItemId],
  );

  const handleRestore = useCallback(
    (item: GalleryItem) => {
      void runGuarded(async () => {
        await restoreGalleryItem(item.id);
        if (selectedItemId === item.id) setSelectedItemId(null);
        await invalidateGallery();
        toast.success("已恢复作品");
      }, "恢复作品失败");
    },
    [invalidateGallery, runGuarded, selectedItemId, setSelectedItemId],
  );

  // Irreversible actions always go through an accessible confirmation dialog.
  const handleDeleteForever = useCallback((item: GalleryItem) => {
    setConfirmState({ kind: "deleteForever", item });
  }, []);

  const handleEmptyTrash = useCallback(() => {
    const count = allItems.filter((i) => i.trashed).length;
    if (count === 0) {
      toast.info("回收站已经是空的");
      return;
    }
    setConfirmState({
      kind: "emptyTrash",
      count,
      bytes: galleryQuery.data?.stats?.trashBytes ?? 0,
    });
  }, [allItems, galleryQuery.data?.stats?.trashBytes]);

  const runConfirm = useCallback(async () => {
    if (!confirmState) return;
    setConfirmBusy(true);
    try {
      if (confirmState.kind === "deleteForever") {
        await deleteGalleryItem(confirmState.item.id, true);
        if (selectedItemId === confirmState.item.id) setSelectedItemId(null);
        await invalidateGallery();
        toast.success("已永久删除");
      } else {
        const count = await emptyGalleryTrash();
        await invalidateGallery();
        toast.success(`已清空回收站（${count} 件）`);
      }
      setConfirmState(null);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "操作失败，请重试");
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

  const handleRescan = useCallback(async () => {
    const res = await rescanGallery();
    queryClient.setQueryData(["gallery"], res);
    toast.success(`已扫描本地目录并重建索引（共 ${res.stats.itemCount} 件）`);
  }, [queryClient]);

  const triggerZipDownload = useCallback(async (ids: string[], label: string) => {
    try {
      const blob = await exportGalleryZip(ids);
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = `lumen-archive-${new Date().toISOString().slice(0, 10)}.zip`;
      a.click();
      URL.revokeObjectURL(url);
      toast.success(label);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "导出失败");
    }
  }, []);

  const handleExportSelected = useCallback(async () => {
    await triggerZipDownload(selectedIds, `已导出 ${selectedIds.length} 件作品为 ZIP`);
    clearSelection();
  }, [clearSelection, selectedIds, triggerZipDownload]);

  const handleExportAllZip = useCallback(async () => {
    await triggerZipDownload([], "已导出全部本地作品为 ZIP");
  }, [triggerZipDownload]);

  const handleImportZip = useCallback(
    async (file: File) => {
      const res = await importGalleryZip(file);
      await invalidateGallery();
      toast.success(`成功导入 ${res.imported} 件作品`);
    },
    [invalidateGallery],
  );

  const handleSaveCustomModels = useCallback(
    async (next: ModelConfig[]) => {
      await saveCustomModels(next);
      await queryClient.invalidateQueries({ queryKey: ["custom-models"] });
    },
    [queryClient],
  );

  const handleExplore = useCallback(() => {
    document.getElementById("lumen-gallery")?.scrollIntoView({ behavior: "smooth" });
  }, []);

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
        <SmoothScrollProvider extraLocked={confirmState !== null}>
          <div className="relative min-h-dvh bg-background text-foreground">
            <a
              href="#lumen-gallery"
              className="frost-pill sr-only rounded-full px-4 py-2 text-sm text-foreground focus:not-sr-only focus:fixed focus:left-4 focus:top-4 focus:z-[70]"
            >
              跳到作品集
            </a>

            {/* Subtle Translucent Pearl-White Top Mist (Studio Mode) */}
            {!IS_SHOWCASE_MODE && (
              <div
                aria-hidden="true"
                className="pointer-events-none fixed inset-x-0 top-0 -z-10 h-72"
                style={{
                  background:
                    "radial-gradient(60% 100% at 50% 0%, rgba(218,218,219,0.12) 0%, transparent 80%)",
                }}
              />
            )}

            <TopBar
              modelOptions={modelOptions}
              totalFiltered={filteredItems.length}
              authorMode={authorMode}
              onExportSelected={handleExportSelected}
            />

            {IS_SHOWCASE_MODE && (
              <Suspense fallback={null}>
                <ShowcaseHero
                  items={showcaseItems}
                  onExplore={handleExplore}
                  onOpenItem={handleOpenItem}
                />
              </Suspense>
            )}

            <main>
              <GalleryGrid
                items={filteredItems}
                modelOptions={modelOptions}
                isLoading={galleryQuery.isLoading}
                error={galleryError}
                authorMode={authorMode}
                onRetry={() => void galleryQuery.refetch()}
                onOpenItem={handleOpenItem}
                onToggleFavorite={handleToggleFavorite}
                onToggleShowcase={authorMode ? handleToggleShowcase : undefined}
                onRestore={handleRestore}
                onDeleteForever={handleDeleteForever}
                onEmptyTrash={handleEmptyTrash}
              />
            </main>

            {!IS_SHOWCASE_MODE && (
              <Suspense fallback={null}>
                <StudioLayer
                  models={models}
                  providers={providers}
                  authorMode={authorMode}
                  stats={galleryQuery.data?.stats}
                  customModels={customModelsQuery.data ?? []}
                  onSaveCustomModels={handleSaveCustomModels}
                  onRescan={handleRescan}
                  onImportZip={handleImportZip}
                  onExportAllZip={handleExportAllZip}
                  onOpenItem={handleOpenItem}
                />
              </Suspense>
            )}

            <DetailModal
              item={detail.item}
              currentIndex={detail.index}
              totalCount={detail.totalCount}
              hasPrev={detail.index > 0}
              hasNext={detail.index >= 0 && detail.index < detail.navList.length - 1}
              authorMode={authorMode}
              onClose={handleCloseDetail}
              onPrev={handlePrev}
              onNext={handleNext}
              onToggleFavorite={handleToggleFavorite}
              onToggleShowcase={authorMode ? handleToggleShowcase : undefined}
              onRemix={handleRemix}
              onAnimateAsFirstFrame={handleAnimateAsFirstFrame}
              onTrash={handleTrash}
              onRestore={handleRestore}
              onDeleteForever={handleDeleteForever}
            />

            <ConfirmDialog
              open={confirmState !== null}
              danger
              busy={confirmBusy}
              title={confirmState?.kind === "emptyTrash" ? "清空回收站？" : "永久删除这件作品？"}
              description={
                confirmState?.kind === "emptyTrash" ? (
                  <>
                    <p>
                      将永久删除回收站中的全部{" "}
                      <strong className="text-foreground">{confirmState.count} 件</strong> 作品
                      {confirmState.bytes > 0 && `（约 ${formatBytes(confirmState.bytes)}）`}
                      ，文件会从本地磁盘移除，此操作不可撤销。
                    </p>
                    <p>如仍需保留，请先恢复相关作品。</p>
                  </>
                ) : confirmState?.kind === "deleteForever" ? (
                  <>
                    <p>此操作不可撤销，文件将从本地磁盘永久移除：</p>
                    <p className="frost-track rounded-lg p-2.5 text-foreground/90">
                      {confirmState.item.prompt.slice(0, 80) || "（无提示词）"}
                      {confirmState.item.fileSize > 0 &&
                        ` · ${formatBytes(confirmState.item.fileSize)}`}
                    </p>
                  </>
                ) : null
              }
              confirmLabel={
                confirmState?.kind === "emptyTrash"
                  ? `永久删除 ${confirmState.count} 件`
                  : "永久删除"
              }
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

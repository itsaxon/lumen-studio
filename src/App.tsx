import { useQuery, useQueryClient } from "@tanstack/react-query";
import { MotionConfig } from "motion/react";
import { useCallback, useEffect, useMemo } from "react";
import { Toaster, toast } from "sonner";
import { PromptComposer } from "@/components/composer/PromptComposer";
import { DetailModal } from "@/components/gallery/DetailModal";
import { GalleryGrid } from "@/components/gallery/GalleryGrid";
import { TopBar } from "@/components/layout/TopBar";
import { SmoothScrollProvider } from "@/components/motion/SmoothScrollProvider";
import { SettingsModal } from "@/components/settings/SettingsModal";
import { ShowcaseHero } from "@/components/showcase/ShowcaseHero";
import { TasksDrawer } from "@/components/tasks/TasksDrawer";
import { TooltipProvider } from "@/components/ui/tooltip";
import { getDefaultParams, mergeModelConfigs } from "@/config/models";
import {
  deleteGalleryItem,
  emptyGalleryTrash,
  exportGalleryZip,
  fetchCustomModels,
  fetchGallery,
  fetchProviders,
  IS_SHOWCASE_MODE,
  importGalleryZip,
  rescanGallery,
  restoreGalleryItem,
  saveCustomModels,
  updateGalleryItem,
} from "@/services/api";
import { useTaskRunner } from "@/services/taskRunner";
import { useStudioStore } from "@/store/useStudioStore";
import type { GalleryItem, ModelConfig } from "@/types";

const EMPTY_ITEMS: GalleryItem[] = [];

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
    queryFn: fetchProviders,
    enabled: !IS_SHOWCASE_MODE,
    refetchOnWindowFocus: true,
  });

  const customModelsQuery = useQuery({
    queryKey: ["custom-models"],
    queryFn: fetchCustomModels,
    enabled: !IS_SHOWCASE_MODE,
  });

  const models = useMemo(
    () => mergeModelConfigs(customModelsQuery.data ?? []),
    [customModelsQuery.data],
  );

  const { enqueueTasks, retryTask, dismissTask, clearDone } = useTaskRunner(models);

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

    if (sortOrder === "oldest") {
      return [...list].reverse();
    }
    return list;
  }, [allItems, activeView, filterProvider, filterModel, filterDate, searchQuery, sortOrder]);

  const selectedIndex = useMemo(
    () => (selectedItemId ? filteredItems.findIndex((i) => i.id === selectedItemId) : -1),
    [filteredItems, selectedItemId],
  );
  const selectedItem = selectedIndex >= 0 ? (filteredItems[selectedIndex] ?? null) : null;

  const invalidateGallery = useCallback(
    () => queryClient.invalidateQueries({ queryKey: ["gallery"] }),
    [queryClient],
  );

  const handleToggleFavorite = useCallback(
    async (item: GalleryItem) => {
      await updateGalleryItem(item.id, { favorite: !item.favorite });
      await invalidateGallery();
    },
    [invalidateGallery],
  );

  const handleTrash = useCallback(
    async (item: GalleryItem) => {
      await deleteGalleryItem(item.id, false);
      if (selectedItemId === item.id) setSelectedItemId(null);
      await invalidateGallery();
      toast.success("已移入回收站");
    },
    [invalidateGallery, selectedItemId, setSelectedItemId],
  );

  const handleRestore = useCallback(
    async (item: GalleryItem) => {
      await restoreGalleryItem(item.id);
      if (selectedItemId === item.id) setSelectedItemId(null);
      await invalidateGallery();
      toast.success("已恢复作品");
    },
    [invalidateGallery, selectedItemId, setSelectedItemId],
  );

  const handleDeleteForever = useCallback(
    async (item: GalleryItem) => {
      await deleteGalleryItem(item.id, true);
      if (selectedItemId === item.id) setSelectedItemId(null);
      await invalidateGallery();
      toast.success("已永久删除");
    },
    [invalidateGallery, selectedItemId, setSelectedItemId],
  );

  const handleEmptyTrash = useCallback(async () => {
    const count = await emptyGalleryTrash();
    await invalidateGallery();
    toast.success(`已清空回收站（${count} 件）`);
  }, [invalidateGallery]);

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
      const providers = providersQuery.data ?? [];
      const configuredSet = new Set(providers.filter((p) => p.configured).map((p) => p.id));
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
      try {
        const res = await importGalleryZip(file);
        await invalidateGallery();
        toast.success(`成功导入 ${res.imported} 件作品`);
      } catch (err) {
        toast.error(err instanceof Error ? err.message : "导入失败");
      }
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
    if (selectedIndex > 0) setSelectedItemId(filteredItems[selectedIndex - 1]!.id);
  }, [filteredItems, selectedIndex, setSelectedItemId]);

  const handleNext = useCallback(() => {
    if (selectedIndex >= 0 && selectedIndex < filteredItems.length - 1) {
      setSelectedItemId(filteredItems[selectedIndex + 1]!.id);
    }
  }, [filteredItems, selectedIndex, setSelectedItemId]);

  return (
    <MotionConfig reducedMotion="user">
      <TooltipProvider delayDuration={200}>
        <SmoothScrollProvider>
          <div className="relative min-h-dvh bg-background text-foreground">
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
              onExportSelected={handleExportSelected}
            />

            {IS_SHOWCASE_MODE && (
              <ShowcaseHero
                items={showcaseItems}
                onExplore={handleExplore}
                onOpenItem={setSelectedItemId}
              />
            )}

            <main>
              <GalleryGrid
                items={filteredItems}
                modelOptions={modelOptions}
                isLoading={galleryQuery.isLoading}
                onOpenItem={setSelectedItemId}
                onToggleFavorite={handleToggleFavorite}
                onRestore={handleRestore}
                onDeleteForever={handleDeleteForever}
                onEmptyTrash={handleEmptyTrash}
              />
            </main>

            {!IS_SHOWCASE_MODE && (
              <>
                <PromptComposer
                  models={models}
                  providers={providersQuery.data ?? []}
                  onSubmitTasks={enqueueTasks}
                />

                <TasksDrawer
                  onRetry={(tk) => void retryTask(tk)}
                  onDismiss={(id) => void dismissTask(id)}
                  onClearDone={() => void clearDone()}
                  onOpenItem={(id) => setSelectedItemId(id)}
                />

                <SettingsModal
                  providers={providersQuery.data ?? []}
                  stats={galleryQuery.data?.stats}
                  customModels={customModelsQuery.data ?? []}
                  onSaveCustomModels={handleSaveCustomModels}
                  onRescan={handleRescan}
                  onImportZip={handleImportZip}
                  onExportAllZip={handleExportAllZip}
                />
              </>
            )}

            <DetailModal
              item={selectedItem}
              currentIndex={selectedIndex}
              totalCount={filteredItems.length}
              hasPrev={selectedIndex > 0}
              hasNext={selectedIndex >= 0 && selectedIndex < filteredItems.length - 1}
              onClose={handleCloseDetail}
              onPrev={handlePrev}
              onNext={handleNext}
              onToggleFavorite={handleToggleFavorite}
              onRemix={handleRemix}
              onAnimateAsFirstFrame={handleAnimateAsFirstFrame}
              onTrash={handleTrash}
              onRestore={handleRestore}
              onDeleteForever={handleDeleteForever}
            />

            <Toaster
              theme={theme}
              position="top-center"
              offset={84}
              mobileOffset={{ top: 76 }}
              toastOptions={{
                className: "!frost-panel !text-foreground !rounded-2xl",
              }}
            />
          </div>
        </SmoothScrollProvider>
      </TooltipProvider>
    </MotionConfig>
  );
}

export default App;

import { useQuery, useQueryClient } from "@tanstack/react-query";
import { MotionConfig } from "motion/react";
import { useEffect, useMemo } from "react";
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
import { useTaskRunner, useTaskStore } from "@/services/taskRunner";
import { useStudioStore } from "@/store/useStudioStore";
import type { GalleryItem, ModelConfig } from "@/types";

export function App() {
  const queryClient = useQueryClient();
  const {
    theme,
    activeView,
    searchQuery,
    filterProvider,
    filterModel,
    filterDate,
    sortOrder,
    selectedItemId,
    setSelectedItemId,
    selectedIds,
    clearSelection,
    loadRemix,
  } = useStudioStore();

  useEffect(() => {
    const root = document.documentElement;
    root.classList.toggle("dark", theme === "dark");
    root.classList.toggle("light", theme === "light");
    root.lang = "zh-CN";
  }, [theme]);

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
  const allTasks = useTaskStore((s) => s.tasks);

  const activeTasks = useMemo(
    () =>
      allTasks.filter(
        (tk) =>
          tk.status === "queued" ||
          tk.status === "submitting" ||
          tk.status === "polling" ||
          tk.status === "downloading",
      ),
    [allTasks],
  );

  const allItems = galleryQuery.data?.items ?? [];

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

  const invalidateGallery = () => queryClient.invalidateQueries({ queryKey: ["gallery"] });

  const handleToggleFavorite = async (item: GalleryItem) => {
    await updateGalleryItem(item.id, { favorite: !item.favorite });
    await invalidateGallery();
  };

  const handleTrash = async (item: GalleryItem) => {
    await deleteGalleryItem(item.id, false);
    if (selectedItemId === item.id) setSelectedItemId(null);
    await invalidateGallery();
    toast.success("已移入回收站");
  };

  const handleRestore = async (item: GalleryItem) => {
    await restoreGalleryItem(item.id);
    if (selectedItemId === item.id) setSelectedItemId(null);
    await invalidateGallery();
    toast.success("已恢复作品");
  };

  const handleDeleteForever = async (item: GalleryItem) => {
    await deleteGalleryItem(item.id, true);
    if (selectedItemId === item.id) setSelectedItemId(null);
    await invalidateGallery();
    toast.success("已永久删除");
  };

  const handleEmptyTrash = async () => {
    const count = await emptyGalleryTrash();
    await invalidateGallery();
    toast.success(`已清空回收站（${count} 件）`);
  };

  const handleRemix = (item: GalleryItem) => {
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
  };

  const handleAnimateAsFirstFrame = (item: GalleryItem) => {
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
  };

  const handleRescan = async () => {
    const res = await rescanGallery();
    queryClient.setQueryData(["gallery"], res);
    toast.success(`已扫描本地目录并重建索引（共 ${res.stats.itemCount} 件）`);
  };

  const triggerZipDownload = async (ids: string[], label: string) => {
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
  };

  const handleExportSelected = async () => {
    await triggerZipDownload(selectedIds, `已导出 ${selectedIds.length} 件作品为 ZIP`);
    clearSelection();
  };

  const handleExportAllZip = async () => {
    await triggerZipDownload([], "已导出全部本地作品为 ZIP");
  };

  const handleImportZip = async (file: File) => {
    try {
      const res = await importGalleryZip(file);
      await invalidateGallery();
      toast.success(`成功导入 ${res.imported} 件作品`);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "导入失败");
    }
  };

  const handleSaveCustomModels = async (next: ModelConfig[]) => {
    await saveCustomModels(next);
    await queryClient.invalidateQueries({ queryKey: ["custom-models"] });
  };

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
              onExportSelected={() => void handleExportSelected()}
            />

            {IS_SHOWCASE_MODE && (
              <ShowcaseHero
                items={allItems.filter((i) => !i.trashed)}
                onExplore={() => {
                  document.getElementById("lumen-gallery")?.scrollIntoView({ behavior: "smooth" });
                }}
                onOpenItem={(id) => setSelectedItemId(id)}
              />
            )}

            <main>
              <GalleryGrid
                items={filteredItems}
                activeTasks={activeTasks}
                modelOptions={modelOptions}
                isLoading={galleryQuery.isLoading}
                onOpenItem={(id) => setSelectedItemId(id)}
                onToggleFavorite={(item) => void handleToggleFavorite(item)}
                onRestore={(item) => void handleRestore(item)}
                onDeleteForever={(item) => void handleDeleteForever(item)}
                onEmptyTrash={() => void handleEmptyTrash()}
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
              onClose={() => setSelectedItemId(null)}
              onPrev={() => {
                if (selectedIndex > 0) setSelectedItemId(filteredItems[selectedIndex - 1]!.id);
              }}
              onNext={() => {
                if (selectedIndex < filteredItems.length - 1) {
                  setSelectedItemId(filteredItems[selectedIndex + 1]!.id);
                }
              }}
              onToggleFavorite={(item) => void handleToggleFavorite(item)}
              onRemix={handleRemix}
              onAnimateAsFirstFrame={handleAnimateAsFirstFrame}
              onTrash={(item) => void handleTrash(item)}
              onRestore={(item) => void handleRestore(item)}
              onDeleteForever={(item) => void handleDeleteForever(item)}
            />

            <Toaster
              theme={theme}
              position="top-right"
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

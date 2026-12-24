import { AlertTriangle, ArrowUpRight, RefreshCw, SearchX, Sparkles } from "lucide-react";
import { motion } from "motion/react";
import { memo, type ReactNode, useEffect, useMemo, useState } from "react";
import { GalleryCard } from "@/components/gallery/GalleryCard";
import { DotMatrixWordmark } from "@/components/motion/DotMatrixWordmark";
import { Button } from "@/components/ui/button";
import { cn, formatModelDisplayName } from "@/lib/utils";
import { IS_SHOWCASE_MODE } from "@/services/api";
import { useTaskStore } from "@/store/useTaskStore";
import { type GridDensity, useStudioStore } from "@/store/useStudioStore";
import type { GalleryItem, GenerationTask } from "@/types";

interface GalleryGridProps {
  items: GalleryItem[];
  modelOptions: string[];
  isLoading: boolean;
  error?: string | null;
  authorMode?: boolean;
  isLibraryEmpty?: boolean;
  onRetry?: () => void;
  onOpenItem: (id: string) => void;
  onToggleFavorite: (item: GalleryItem) => void;
  onToggleShowcase?: (item: GalleryItem) => void;
}

function getColumnCount(width: number, density: GridDensity): number {
  if (density === "s") {
    if (width >= 1536) return 7;
    if (width >= 1280) return 6;
    if (width >= 1024) return 5;
    if (width >= 640) return 3;
    return 2;
  }
  if (density === "m") {
    if (width >= 1280) return 5;
    if (width >= 1024) return 4;
    if (width >= 640) return 3;
    return 2;
  }
  // "l": large immersive cards
  if (width >= 1280) return 4;
  if (width >= 1024) return 3;
  if (width >= 640) return 2;
  return 1;
}

function useColumnCount(density: GridDensity): number {
  const [width, setWidth] = useState(() =>
    typeof window !== "undefined" ? window.innerWidth : 1440,
  );
  useEffect(() => {
    const onResize = () => setWidth(window.innerWidth);
    window.addEventListener("resize", onResize, { passive: true });
    return () => window.removeEventListener("resize", onResize);
  }, []);
  return getColumnCount(width, density);
}

/**
 * Match an in-flight card to the frame it will become, so the masonry never
 * jumps from a squat status tile to a tall portrait result.
 */
function getTaskAspectRatio(task: GenerationTask): number {
  if (task.params?.size === "custom") {
    const w = Number(task.params.custom_width);
    const h = Number(task.params.custom_height);
    if (Number.isFinite(w) && Number.isFinite(h) && w > 0 && h > 0) {
      const ratio = w / h;
      if (ratio >= 0.45 && ratio <= 2.2) return ratio;
    }
  }
  const candidates = [
    task.params?.aspect_ratio,
    task.params?.ratio,
    task.params?.size,
  ];
  for (const value of candidates) {
    if (typeof value !== "string") continue;
    const match = value.match(/^(\d+(?:\.\d+)?)\s*[:xX×*]\s*(\d+(?:\.\d+)?)$/);
    if (!match) continue;
    const ratio = Number(match[1]) / Number(match[2]);
    if (Number.isFinite(ratio) && ratio >= 0.45 && ratio <= 2.2) return ratio;
  }
  return task.mediaType === "video" ? 16 / 9 : 4 / 5;
}

export const GalleryGrid = memo(function GalleryGrid({
  items,
  modelOptions,
  isLoading,
  error,
  authorMode = false,
  isLibraryEmpty = false,
  onRetry,
  onOpenItem,
  onToggleFavorite,
  onToggleShowcase,
}: GalleryGridProps) {
  const activeView = useStudioStore((s) => s.activeView);
  const filterModel = useStudioStore((s) => s.filterModel);
  const setFilterModel = useStudioStore((s) => s.setFilterModel);
  const searchQuery = useStudioStore((s) => s.searchQuery);
  const filterProvider = useStudioStore((s) => s.filterProvider);
  const filterDate = useStudioStore((s) => s.filterDate);
  const setSearchQuery = useStudioStore((s) => s.setSearchQuery);
  const setFilterProvider = useStudioStore((s) => s.setFilterProvider);
  const setFilterDate = useStudioStore((s) => s.setFilterDate);
  const setTasksDrawerOpen = useStudioStore((s) => s.setTasksDrawerOpen);
  const gridDensity = useStudioStore((s) => s.gridDensity);
  const tasks = useTaskStore((s) => s.tasks);
  const activeTasks = useMemo(
    () =>
      tasks.filter(
        (tk) =>
          tk.status === "queued" ||
          tk.status === "submitting" ||
          tk.status === "polling" ||
          tk.status === "downloading",
      ),
    [tasks],
  );

  const hasActiveFilters =
    searchQuery.trim() !== "" ||
    filterProvider !== "all" ||
    filterModel !== "all" ||
    filterDate !== "all";

  const clearFilters = () => {
    setSearchQuery("");
    setFilterProvider("all");
    setFilterModel("all");
    setFilterDate("all");
  };

  const columnCount = useColumnCount(gridDensity);
  const isCompact = gridDensity === "s";
  const isShowcaseView = IS_SHOWCASE_MODE || activeView === "showcase";

  const showActiveCards =
    !IS_SHOWCASE_MODE &&
    activeView !== "favorites" &&
    activeView !== "showcase" &&
    activeTasks.length > 0;
  // The pointer-reactive wordmark fills the first-run empty canvas and
  // filtered-empty results; the showcase empty state stays neutral.
  const showEmptyWordmark =
    activeView !== "showcase" && (isLibraryEmpty || hasActiveFilters);
  const isShowcaseTitleOnly = IS_SHOWCASE_MODE && !hasActiveFilters;
  // Show the full-screen dot-grid canvas behind Studio whenever at least one
  // card (generating or finished) is displayed; keep the empty LUMEN wordmark clean.
  const showDotGrid =
    !IS_SHOWCASE_MODE && !error && !isLoading && (items.length > 0 || showActiveCards);

  return (
    <section
      id="lumen-gallery"
      className={cn(
        "mx-auto w-full max-w-[1680px] px-3 sm:px-6",
        IS_SHOWCASE_MODE ? "pt-6 pb-20" : "pb-48 sm:pb-52",
      )}
      style={
        IS_SHOWCASE_MODE
          ? undefined
          : { paddingTop: "calc(var(--topbar-h, 76px) + 12px)" }
      }
    >
      {showDotGrid && (
        <div
          aria-hidden="true"
          data-testid="gallery-dot-grid"
          className="pointer-events-none fixed inset-0 -z-10 text-foreground opacity-[0.18]"
          style={{
            backgroundImage: "radial-gradient(circle, currentColor 1.15px, transparent 1.45px)",
            backgroundSize: "18px 18px",
          }}
        />
      )}
      {/* Showcase Model Filter Strip (exact match to 05) */}
      {IS_SHOWCASE_MODE && (
        <div className="mb-5 flex flex-wrap items-center gap-3 px-1">
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => setFilterModel("all")}
              className={cn(
                "h-7.5 rounded-full px-3.5 text-xs transition-all cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring",
                filterModel === "all"
                  ? "bg-[#DADADB] font-semibold text-[#080808]"
                  : "frost-pill text-foreground/75",
              )}
            >
              全部模型
            </button>
            {modelOptions.map((m) => {
              const active = filterModel === m;
              return (
                <button
                  key={m}
                  type="button"
                  onClick={() => setFilterModel(active ? "all" : m)}
                  className={cn(
                    "h-7.5 rounded-full px-3.5 font-mono text-[11px] tracking-[0.04em] transition-all cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring",
                    active
                      ? "bg-[#DADADB] font-semibold text-[#080808]"
                      : "frost-pill text-foreground/75",
                  )}
                >
                  {formatModelDisplayName(m)}
                </button>
              );
            })}
          </div>
        </div>
      )}

      {error ? (
        <div
          role="alert"
          className="flex min-h-[54vh] flex-col items-center justify-center px-6 text-center"
        >
          <div className="frost-pill mb-5 flex h-14 w-14 items-center justify-center rounded-2xl">
            <AlertTriangle className="h-6 w-6 text-amber-400" aria-hidden="true" />
          </div>
          <h3 className="font-display text-2xl font-medium tracking-tight text-foreground">
            画廊加载失败
          </h3>
          <p className="mt-2 max-w-md break-all text-sm text-muted-foreground">{error}</p>
          {onRetry && (
            <Button variant="frost" size="sm" className="mt-5" onClick={onRetry}>
              <RefreshCw className="h-3.5 w-3.5" />
              重试
            </Button>
          )}
        </div>
      ) : isLoading ? (
        <div className="columns-1 gap-3 sm:columns-2 sm:gap-4 lg:columns-3 xl:columns-4">
          {Array.from({ length: 8 }).map((_, idx) => (
            <div
              key={idx}
              className="mb-4 break-inside-avoid overflow-hidden rounded-[18px] border border-border bg-[#DADADB]/8 animate-pulse"
              style={{ height: `${280 + (idx % 3) * 85}px` }}
            />
          ))}
        </div>
      ) : items.length === 0 && !showActiveCards ? (
        <div
          className={cn(
            "flex min-h-[54vh] flex-col items-center justify-center px-6 text-center",
            showEmptyWordmark &&
              (IS_SHOWCASE_MODE
                ? "min-h-[58vh] select-none px-0"
                : "min-h-[calc(100dvh-var(--topbar-h,76px)-12.75rem)] select-none px-0 pb-3 sm:min-h-[calc(100dvh-var(--topbar-h,76px)-13.75rem)]"),
          )}
          onMouseDown={(e) => {
            // Multi-clicking the empty canvas otherwise escalates into a text
            // selection that highlights unrelated UI (e.g. the composer rail).
            if (e.detail > 1) e.preventDefault();
          }}
        >
          {showEmptyWordmark && (
            <DotMatrixWordmark
              text="LUMEN"
              className="pointer-events-none w-full select-none text-foreground opacity-[0.3]"
            />
          )}
          <div className={cn("flex flex-col items-center", showEmptyWordmark && "px-6")}>
            {showEmptyWordmark ? (
              <h3 className="sr-only">
                {hasActiveFilters ? "没有匹配的作品" : "画布静候光影"}
              </h3>
            ) : (
              <>
                {!isShowcaseTitleOnly && (
                  <div className="frost-pill mb-5 flex h-14 w-14 items-center justify-center rounded-2xl">
                    {hasActiveFilters ? (
                      <SearchX className="h-6 w-6 text-foreground/70" aria-hidden="true" />
                    ) : (
                      <Sparkles className="h-6 w-6 text-foreground/70" aria-hidden="true" />
                    )}
                  </div>
                )}
                <h3 className="font-display text-2xl font-medium tracking-tight text-foreground">
                  {hasActiveFilters
                    ? "没有匹配的作品"
                    : isShowcaseView
                      ? "展厅暂无作品"
                      : "画布静候光影"}
                </h3>
              </>
            )}
            {!showEmptyWordmark && !isShowcaseTitleOnly && (hasActiveFilters || isShowcaseView) && (
              <p className="mt-2 max-w-sm text-sm text-muted-foreground">
                {hasActiveFilters
                  ? "试试调整搜索关键词或筛选条件。"
                  : "在本地创作并推送 ./gallery 目录后，作品将以无损原画呈现于此。"}
              </p>
            )}
            {hasActiveFilters && !showEmptyWordmark && (
              <Button variant="frost" size="sm" className="mt-5" onClick={clearFilters}>
                清除搜索与筛选
              </Button>
            )}
          </div>
        </div>
      ) : (
        (() => {
          // Distribute cards left-to-right across columns so chronological order
          // reads naturally row by row (unlike CSS `columns-*` which fills down col 1 first).
          const cards: ReactNode[] = [];

          if (showActiveCards) {
            for (const task of activeTasks) {
              const statusLabel =
                task.status === "submitting"
                  ? "提交中"
                  : task.status === "downloading"
                    ? "落盘中"
                    : task.status === "polling"
                      ? "生成中"
                      : "排队中";

              const specTag =
                task.mediaType === "video"
                  ? `${String(task.params?.resolution || "1080P").toUpperCase()} · ${
                      Number(task.params?.duration) > 0 ? `${task.params.duration}S` : "AUTO"
                    }`
                  : task.params?.size === "custom" &&
                      task.params?.custom_width &&
                      task.params?.custom_height
                    ? `${task.params.custom_width}X${task.params.custom_height}`
                    : String(task.params?.size || task.params?.resolution || "2K").toUpperCase();
              const progress = Math.round(task.progress);
              const taskAspectRatio = getTaskAspectRatio(task);

              cards.push(
                <motion.div
                  key={task.id}
                  initial={{ opacity: 0, scale: 0.97 }}
                  animate={{ opacity: 1, scale: 1 }}
                  transition={{ duration: 0.35, ease: [0.22, 1, 0.36, 1] }}
                  role="button"
                  tabIndex={0}
                  aria-label={`${statusLabel}，进度 ${progress}%，打开任务抽屉`}
                  onClick={() => setTasksDrawerOpen(true)}
                  onKeyDown={(e) => {
                    if (e.key === "Enter" || e.key === " ") {
                      e.preventDefault();
                      setTasksDrawerOpen(true);
                    }
                  }}
                  className={cn(
                    "generation-card group relative w-full cursor-pointer overflow-hidden rounded-[18px] border border-[#DADADB]/16 text-white transition-colors duration-300 hover:border-[#DADADB]/40 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white/70",
                    isCompact ? "mb-2.5" : "mb-3.5 sm:mb-4",
                  )}
                  style={{
                    aspectRatio: taskAspectRatio,
                    minHeight: taskAspectRatio >= 1 ? 260 : 328,
                  }}
                >
                  <div className="generation-card__atmosphere" aria-hidden="true" />
                  <div className="generation-card__grain" aria-hidden="true" />
                  <div className="generation-card__scrim" aria-hidden="true" />

                  <div className="relative z-10 flex h-full flex-col justify-between p-4 sm:p-4.5 lg:p-5">
                    <div className="flex items-start justify-between gap-3">
                      <div className="inline-flex items-center gap-2 text-[13px] font-medium leading-none tracking-[0.02em] text-white/90">
                        <span
                          className="generation-card__beacon relative flex h-1.5 w-1.5"
                          aria-hidden="true"
                        >
                          <span className="generation-card__beacon-ring absolute inset-0 rounded-full bg-[#A4E1B4]" />
                          <span className="relative h-1.5 w-1.5 rounded-full bg-[#A4E1B4] shadow-[0_0_9px_rgba(130,218,153,0.56)]" />
                        </span>
                        <span aria-live="polite">{statusLabel}</span>
                      </div>
                      <ArrowUpRight
                        className="h-4 w-4 text-white/65 transition-[color,transform] duration-300 group-hover:-translate-y-0.5 group-hover:translate-x-0.5 group-hover:text-white"
                        aria-hidden="true"
                      />
                    </div>

                    <div>
                      <div className="flex items-center gap-3">
                        <span className="font-brand text-[34px] font-light leading-[0.85] tracking-[-0.04em] tabular-nums text-white sm:text-[36px]">
                          {progress}
                          <span className="ml-0.5 align-baseline text-[17px] font-normal tracking-normal text-white/55">
                            %
                          </span>
                        </span>
                        <div
                          role="progressbar"
                          aria-label="生成进度"
                          aria-valuemin={0}
                          aria-valuemax={100}
                          aria-valuenow={progress}
                          className="h-[3px] min-w-0 flex-1 overflow-hidden rounded-full bg-white/14"
                        >
                          <motion.div
                            className="h-full rounded-full bg-[linear-gradient(90deg,#6AB783_0%,#ADDDB8_100%)] shadow-[0_0_12px_rgba(113,193,136,0.35)]"
                            initial={{ width: "10%" }}
                            animate={{ width: `${Math.max(10, task.progress)}%` }}
                            transition={{ duration: 0.5, ease: "easeOut" }}
                          />
                        </div>
                      </div>

                      <p className="mt-3 line-clamp-2 text-xs leading-[1.7] text-white/74">
                        {task.prompt}
                      </p>

                      <div className="mt-3 flex items-center justify-between gap-2">
                        <span className="inline-flex min-w-0 items-center truncate rounded-full border border-white/14 bg-black/25 px-2.5 py-1 font-mono text-[10px] font-medium uppercase tracking-[0.08em] text-white/80 backdrop-blur-md">
                          {formatModelDisplayName(task.model)}
                        </span>
                        <span className="shrink-0 font-mono text-[10px] font-medium tracking-[0.08em] text-white/58">
                          {specTag}
                        </span>
                      </div>
                    </div>
                  </div>
                </motion.div>,
              );
            }
          }

          items.forEach((item, index) => {
            cards.push(
              <GalleryCard
                key={item.id}
                item={item}
                number={items.length - index}
                authorMode={authorMode}
                compact={isCompact}
                onOpen={onOpenItem}
                onToggleFavorite={onToggleFavorite}
                onToggleShowcase={onToggleShowcase}
              />,
            );
          });

          const columns: ReactNode[][] = Array.from({ length: columnCount }, () => []);
          cards.forEach((card, idx) => {
            columns[idx % columnCount]!.push(card);
          });

          return (
            <div
              className={cn(
                "grid items-start",
                gridDensity === "s"
                  ? "gap-2.5"
                  : gridDensity === "m"
                    ? "gap-3 sm:gap-3.5"
                    : "gap-3 sm:gap-4",
              )}
              style={{ gridTemplateColumns: `repeat(${columnCount}, minmax(0, 1fr))` }}
            >
              {columns.map((col, colIdx) => (
                <div key={colIdx} className="min-w-0">
                  {col}
                </div>
              ))}
            </div>
          );
        })()
      )}
    </section>
  );
});

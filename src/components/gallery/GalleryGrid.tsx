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
import type { GalleryItem } from "@/types";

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
  // Keep the dot-matrix backdrop for the sparse first-run gallery, where the
  // first row is not filled yet, so the canvas does not fall back to black.
  const showSparseWordmark =
    !IS_SHOWCASE_MODE &&
    !showActiveCards &&
    !hasActiveFilters &&
    items.length > 0 &&
    items.length <= columnCount;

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
            showEmptyWordmark && "min-h-[58vh] select-none px-0",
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
                  : String(task.params?.size || task.params?.resolution || "2K").toUpperCase();

              cards.push(
                <motion.div
                  key={task.id}
                  initial={{ opacity: 0, scale: 0.96 }}
                  animate={{ opacity: 1, scale: 1 }}
                  role="button"
                  tabIndex={0}
                  aria-label={`${statusLabel}，打开任务抽屉`}
                  onClick={() => setTasksDrawerOpen(true)}
                  onKeyDown={(e) => {
                    if (e.key === "Enter" || e.key === " ") {
                      e.preventDefault();
                      setTasksDrawerOpen(true);
                    }
                  }}
                  className="frost-gen-card relative mb-4 h-[312px] overflow-hidden rounded-[18px] p-4.5 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white/70"
                >
                  {/* Localized Breathing #47C86D Green Focal Glow Orb */}
                  <div
                    aria-hidden="true"
                    className="animate-orb-breathe pointer-events-none absolute -right-4 top-20 h-40 w-40 rounded-full"
                    style={{
                      background:
                        "radial-gradient(circle, rgba(71,200,109,0.72) 0%, rgba(71,200,109,0.22) 48%, rgba(71,200,109,0) 76%)",
                      filter: "blur(16px)",
                    }}
                  />

                  <div className="relative z-10 flex h-full flex-col justify-between">
                    <div className="flex items-start justify-between gap-2">
                      <div>
                        <div className="text-[15px] font-semibold text-foreground" aria-live="polite">
                          {statusLabel}
                        </div>
                        <div className="mt-0.5 font-mono text-[10px] tracking-[0.06em] text-foreground/75">
                          {formatModelDisplayName(task.model)} · {specTag}
                        </div>
                      </div>
                      <ArrowUpRight className="h-4 w-4 text-foreground/80" />
                    </div>

                    <div className="flex items-center justify-between">
                      <span className="font-brand text-[48px] font-light leading-none tracking-[-0.03em] text-foreground">
                        {Math.round(task.progress)}%
                      </span>
                      <span className="flex h-9 w-9 items-center justify-center rounded-full border border-[#47C86D]/75 bg-[#47C86D]/30 shadow-[0_0_24px_rgba(71,200,109,0.4)]">
                        <span className="h-2 w-2 rounded-full bg-[#080808]" />
                      </span>
                    </div>

                    <div className="space-y-2.5">
                      <p className="line-clamp-2 text-xs leading-relaxed text-foreground/85">
                        {task.prompt}
                      </p>
                      <div className="h-[3px] w-full overflow-hidden rounded-full bg-[#DADADB]/24">
                        <motion.div
                          className="h-full rounded-full bg-[#47C86D]"
                          initial={{ width: "8%" }}
                          animate={{ width: `${Math.max(10, task.progress)}%` }}
                          transition={{ duration: 0.5, ease: "easeOut" }}
                        />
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
            <div className="relative">
              {showSparseWordmark && (
                <div
                  aria-hidden="true"
                  className="pointer-events-none absolute inset-x-0 top-0 select-none"
                >
                  <DotMatrixWordmark
                    text="LUMEN"
                    className="w-full text-foreground opacity-[0.16]"
                  />
                </div>
              )}
              <div
                className={cn(
                  "relative grid items-start",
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
            </div>
          );
        })()
      )}
    </section>
  );
});

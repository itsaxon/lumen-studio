import { AlertTriangle, RefreshCw, SearchX, Sparkles } from "lucide-react";
import { motion, useMotionValue } from "motion/react";
import {
  memo,
  type PointerEvent as ReactPointerEvent,
  type ReactNode,
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import { createPortal } from "react-dom";
import { GalleryCard } from "@/components/gallery/GalleryCard";
import { DotMatrixWordmark } from "@/components/motion/DotMatrixWordmark";
import { Grainient } from "@/components/motion/Grainient";
import { Button } from "@/components/ui/button";
import {
  cn,
  formatElapsedClock,
  formatModelDisplayName,
  formatShortModelBadge,
} from "@/lib/utils";
import { IS_SHOWCASE_MODE, resolveGalleryAssetUrl } from "@/services/api";
import { type GridDensity, useStudioStore } from "@/store/useStudioStore";
import { useTaskStore } from "@/store/useTaskStore";
import type { GalleryItem, GenerationTask } from "@/types";

const LONG_PRESS_MS = 140;
const HOLD_MOVE_TOLERANCE_PX = 8;

interface DragSession {
  item: GalleryItem;
  pointerId: number;
  width: number;
  height: number;
  offsetX: number;
  offsetY: number;
}

interface PendingPress {
  timerId: number;
  item: GalleryItem;
  pointerId: number;
  pointerType: string;
  startX: number;
  startY: number;
  cardRect: { left: number; top: number; width: number; height: number };
}

function moveArrayItem<T>(list: T[], fromIndex: number, toIndex: number): T[] {
  if (fromIndex === toIndex || fromIndex < 0 || toIndex < 0) return list;
  const next = [...list];
  const [moved] = next.splice(fromIndex, 1);
  if (moved === undefined) return list;
  next.splice(toIndex, 0, moved);
  return next;
}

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
  onReorderItems?: (orderedIds: string[]) => void;
  onDropDelete?: (item: GalleryItem) => void;
  onDragActiveChange?: (active: boolean) => void;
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

const GENERATION_GRAINIENT_COLORS = ["#070a08", "#0f2419", "#255d3d", "#5aa879"];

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
  onReorderItems,
  onDropDelete,
  onDragActiveChange,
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
  const selectMode = useStudioStore((s) => s.selectMode);
  const toggleItemSelected = useStudioStore((s) => s.toggleItemSelected);
  const setSelectedIds = useStudioStore((s) => s.setSelectedIds);
  const tasks = useTaskStore((s) => s.tasks);

  const canDrag = !IS_SHOWCASE_MODE && !selectMode && Boolean(onReorderItems || onDropDelete);

  const [dragSession, setDragSession] = useState<DragSession | null>(null);
  const [previewOrderIds, setPreviewOrderIds] = useState<string[] | null>(null);
  const [overTrash, setOverTrash] = useState(false);

  const ghostX = useMotionValue(0);
  const ghostY = useMotionValue(0);

  const itemsRef = useRef(items);
  itemsRef.current = items;
  const onReorderRef = useRef(onReorderItems);
  onReorderRef.current = onReorderItems;
  const onDropDeleteRef = useRef(onDropDelete);
  onDropDeleteRef.current = onDropDelete;
  const onDragActiveChangeRef = useRef(onDragActiveChange);
  onDragActiveChangeRef.current = onDragActiveChange;

  const cardElementsRef = useRef<Map<string, HTMLDivElement>>(new Map());
  const cardRefCallbacksRef = useRef<Map<string, (el: HTMLDivElement | null) => void>>(new Map());
  const trashZoneRef = useRef<HTMLDivElement | null>(null);
  const pendingPressRef = useRef<PendingPress | null>(null);
  const activeDragRef = useRef<DragSession | null>(null);
  const previewOrderRef = useRef<string[] | null>(null);
  const initialOrderRef = useRef<string[]>([]);
  const overTrashRef = useRef(false);
  const lastSwappedTargetIdRef = useRef<string | null>(null);
  const suppressClickRef = useRef<{ itemId: string; expiresAt: number } | null>(null);
  const pointerPosRef = useRef<{ x: number; y: number }>({ x: 0, y: 0 });
  const autoScrollRafRef = useRef(0);
  const detachListenersRef = useRef<(() => void) | null>(null);
  const lastSelectedIdRef = useRef<string | null>(null);

  useEffect(() => {
    if (!selectMode) lastSelectedIdRef.current = null;
  }, [selectMode]);

  const handleSelectToggle = useCallback(
    (id: string, shiftKey: boolean) => {
      const currentItems = itemsRef.current;
      const anchorId = lastSelectedIdRef.current;
      if (shiftKey && anchorId && anchorId !== id) {
        const anchorIdx = currentItems.findIndex((i) => i.id === anchorId);
        const targetIdx = currentItems.findIndex((i) => i.id === id);
        if (anchorIdx !== -1 && targetIdx !== -1) {
          const [start, end] = anchorIdx < targetIdx ? [anchorIdx, targetIdx] : [targetIdx, anchorIdx];
          const rangeIds = currentItems.slice(start, end + 1).map((i) => i.id);
          const existing = useStudioStore.getState().selectedIds;
          setSelectedIds([...existing, ...rangeIds]);
          lastSelectedIdRef.current = id;
          return;
        }
      }
      toggleItemSelected(id);
      lastSelectedIdRef.current = id;
    },
    [setSelectedIds, toggleItemSelected],
  );

  const registerCardRef = useCallback((id: string) => {
    let cb = cardRefCallbacksRef.current.get(id);
    if (!cb) {
      cb = (el: HTMLDivElement | null) => {
        if (el) {
          cardElementsRef.current.set(id, el);
        } else {
          cardElementsRef.current.delete(id);
          cardRefCallbacksRef.current.delete(id);
        }
      };
      cardRefCallbacksRef.current.set(id, cb);
    }
    return cb;
  }, []);

  const shouldSuppressClick = useCallback((itemId: string) => {
    const suppressed = suppressClickRef.current;
    if (!suppressed) return false;
    if (suppressed.itemId === itemId && performance.now() <= suppressed.expiresAt) {
      suppressClickRef.current = null;
      return true;
    }
    return false;
  }, []);

  const checkOverTrash = useCallback((clientX: number, clientY: number) => {
    if (!onDropDeleteRef.current) return false;
    const el = trashZoneRef.current;
    if (!el) return false;
    const rect = el.getBoundingClientRect();
    if (rect.width <= 0 || rect.height <= 0) return false;
    return clientX >= rect.left - 24 && clientY >= rect.top - 24;
  }, []);

  const stopAutoScroll = useCallback(() => {
    if (autoScrollRafRef.current) {
      cancelAnimationFrame(autoScrollRafRef.current);
      autoScrollRafRef.current = 0;
    }
  }, []);

  const startAutoScroll = useCallback(() => {
    stopAutoScroll();
    const tick = () => {
      if (!activeDragRef.current) {
        autoScrollRafRef.current = 0;
        return;
      }
      if (!overTrashRef.current) {
        const y = pointerPosRef.current.y;
        const topZone = 92;
        const bottomZone = window.innerHeight - 130;
        if (y < topZone) {
          const factor = Math.max(0, (topZone - y) / topZone);
          window.scrollBy(0, -Math.ceil(4 + factor * 12));
        } else if (y > bottomZone) {
          const factor = Math.max(0, (y - bottomZone) / 130);
          window.scrollBy(0, Math.ceil(4 + factor * 12));
        }
      }
      autoScrollRafRef.current = requestAnimationFrame(tick);
    };
    autoScrollRafRef.current = requestAnimationFrame(tick);
  }, [stopAutoScroll]);

  const cleanupDragState = useCallback(
    (wasActive: boolean) => {
      if (pendingPressRef.current) {
        window.clearTimeout(pendingPressRef.current.timerId);
        pendingPressRef.current = null;
      }
      detachListenersRef.current?.();
      detachListenersRef.current = null;
      stopAutoScroll();
      activeDragRef.current = null;
      previewOrderRef.current = null;
      overTrashRef.current = false;
      lastSwappedTargetIdRef.current = null;
      document.body.style.userSelect = "";
      document.body.style.cursor = "";
      setDragSession(null);
      setPreviewOrderIds(null);
      setOverTrash(false);
      if (wasActive) {
        onDragActiveChangeRef.current?.(false);
      }
    },
    [stopAutoScroll],
  );

  useEffect(() => () => cleanupDragState(Boolean(activeDragRef.current)), [cleanupDragState]);

  const handleCardPointerDown = useCallback(
    (item: GalleryItem, event: ReactPointerEvent<HTMLDivElement>) => {
      if (!canDrag) return;
      if (event.pointerType === "mouse" && event.button !== 0) return;
      if ((event.target as HTMLElement | null)?.closest("button")) return;

      // Clear any leftover press before starting a fresh one.
      cleanupDragState(Boolean(activeDragRef.current));

      const cardEl = cardElementsRef.current.get(item.id) ?? event.currentTarget;
      const rawRect = cardEl.getBoundingClientRect();
      const cardRect = {
        left: rawRect.left,
        top: rawRect.top,
        width: rawRect.width > 0 ? rawRect.width : 220,
        height: rawRect.height > 0 ? rawRect.height : 280,
      };
      const pointerId = event.pointerId;
      const pointerType = event.pointerType;
      const startX = event.clientX;
      const startY = event.clientY;
      pointerPosRef.current = { x: startX, y: startY };

      const activateDrag = () => {
        const pending = pendingPressRef.current;
        if (!pending || pending.pointerId !== pointerId) return;
        window.clearTimeout(pending.timerId);
        pendingPressRef.current = null;

        const ghostWidth = Math.min(pending.cardRect.width, 260);
        const ratio = pending.cardRect.height / Math.max(pending.cardRect.width, 1);
        const ghostHeight = Math.min(Math.max(ghostWidth * ratio, 120), 380);
        const scaleX = ghostWidth / Math.max(pending.cardRect.width, 1);
        const scaleY = ghostHeight / Math.max(pending.cardRect.height, 1);
        const offsetX = Math.max(
          20,
          Math.min(ghostWidth - 20, (pointerPosRef.current.x - pending.cardRect.left) * scaleX),
        );
        const offsetY = Math.max(
          20,
          Math.min(ghostHeight - 20, (pointerPosRef.current.y - pending.cardRect.top) * scaleY),
        );

        const session: DragSession = {
          item: pending.item,
          pointerId,
          width: ghostWidth,
          height: ghostHeight,
          offsetX,
          offsetY,
        };
        const currentIds = itemsRef.current.map((it) => it.id);
        initialOrderRef.current = currentIds;
        previewOrderRef.current = currentIds;
        activeDragRef.current = session;
        overTrashRef.current = false;
        suppressClickRef.current = {
          itemId: pending.item.id,
          expiresAt: performance.now() + 30000,
        };

        ghostX.set(pointerPosRef.current.x - offsetX);
        ghostY.set(pointerPosRef.current.y - offsetY);

        document.body.style.userSelect = "none";
        document.body.style.cursor = "grabbing";
        try {
          navigator.vibrate?.(10);
        } catch {
          // ignore unsupported vibration
        }

        setPreviewOrderIds(currentIds);
        setDragSession(session);
        onDragActiveChangeRef.current?.(true);
        startAutoScroll();
      };

      const updateSwapTarget = (clientX: number, clientY: number) => {
        const drag = activeDragRef.current;
        const currentOrder = previewOrderRef.current;
        if (!drag || !currentOrder || !onReorderRef.current) return;

        let hoveredId: string | null = null;
        for (const candidateId of currentOrder) {
          if (candidateId === drag.item.id) continue;
          const el = cardElementsRef.current.get(candidateId);
          if (!el) continue;
          const rect = el.getBoundingClientRect();
          if (rect.width <= 0 || rect.height <= 0) continue;
          if (
            clientX >= rect.left &&
            clientX <= rect.right &&
            clientY >= rect.top &&
            clientY <= rect.bottom
          ) {
            hoveredId = candidateId;
            break;
          }
        }

        // Release the swap lock once the pointer leaves the card we just swapped with.
        if (lastSwappedTargetIdRef.current && hoveredId !== lastSwappedTargetIdRef.current) {
          lastSwappedTargetIdRef.current = null;
        }
        if (!hoveredId || hoveredId === lastSwappedTargetIdRef.current) return;

        const fromIdx = currentOrder.indexOf(drag.item.id);
        const toIdx = currentOrder.indexOf(hoveredId);
        if (fromIdx >= 0 && toIdx >= 0 && fromIdx !== toIdx) {
          const nextOrder = moveArrayItem(currentOrder, fromIdx, toIdx);
          previewOrderRef.current = nextOrder;
          setPreviewOrderIds(nextOrder);
          lastSwappedTargetIdRef.current = hoveredId;
        }
      };

      const onWindowPointerMove = (e: PointerEvent) => {
        if (e.pointerId !== pointerId) return;
        pointerPosRef.current = { x: e.clientX, y: e.clientY };

        const pending = pendingPressRef.current;
        if (pending) {
          if (
            Math.hypot(e.clientX - pending.startX, e.clientY - pending.startY) >
            HOLD_MOVE_TOLERANCE_PX
          ) {
            if (pending.pointerType === "mouse") {
              // Desktop mouse press-and-drag lifts immediately without waiting out the timer.
              activateDrag();
            } else {
              // Touch movement before the hold threshold belongs to native scrolling.
              cleanupDragState(false);
              return;
            }
          } else {
            return;
          }
        }

        const drag = activeDragRef.current;
        if (!drag) return;

        ghostX.set(e.clientX - drag.offsetX);
        ghostY.set(e.clientY - drag.offsetY);

        const nextOverTrash = checkOverTrash(e.clientX, e.clientY);
        if (nextOverTrash !== overTrashRef.current) {
          overTrashRef.current = nextOverTrash;
          setOverTrash(nextOverTrash);
        }

        if (!nextOverTrash) {
          updateSwapTarget(e.clientX, e.clientY);
        }
      };

      const onWindowTouchMove = (e: TouchEvent) => {
        if (activeDragRef.current) {
          e.preventDefault();
        }
      };

      const finishDrag = (e: PointerEvent, cancelled: boolean) => {
        if (e.pointerId !== pointerId) return;

        if (pendingPressRef.current) {
          cleanupDragState(false);
          return;
        }

        const drag = activeDragRef.current;
        if (!drag) {
          cleanupDragState(false);
          return;
        }

        suppressClickRef.current = {
          itemId: drag.item.id,
          expiresAt: performance.now() + 450,
        };

        const droppedInTrash = !cancelled && (overTrashRef.current || checkOverTrash(e.clientX, e.clientY));
        const finalOrder = previewOrderRef.current;
        const initialOrder = initialOrderRef.current;
        const orderChanged =
          !cancelled &&
          !droppedInTrash &&
          finalOrder !== null &&
          (finalOrder.length !== initialOrder.length ||
            finalOrder.some((id, idx) => id !== initialOrder[idx]));

        cleanupDragState(true);

        if (droppedInTrash) {
          onDropDeleteRef.current?.(drag.item);
        } else if (orderChanged && finalOrder) {
          onReorderRef.current?.(finalOrder);
        }
      };

      const onWindowPointerUp = (e: PointerEvent) => finishDrag(e, false);
      const onWindowPointerCancel = (e: PointerEvent) => finishDrag(e, true);

      const onWindowKeyDown = (e: KeyboardEvent) => {
        if (e.key === "Escape") {
          cleanupDragState(Boolean(activeDragRef.current));
        }
      };

      window.addEventListener("pointermove", onWindowPointerMove);
      window.addEventListener("pointerup", onWindowPointerUp);
      window.addEventListener("pointercancel", onWindowPointerCancel);
      window.addEventListener("keydown", onWindowKeyDown);
      window.addEventListener("touchmove", onWindowTouchMove, { passive: false });

      detachListenersRef.current = () => {
        window.removeEventListener("pointermove", onWindowPointerMove);
        window.removeEventListener("pointerup", onWindowPointerUp);
        window.removeEventListener("pointercancel", onWindowPointerCancel);
        window.removeEventListener("keydown", onWindowKeyDown);
        window.removeEventListener("touchmove", onWindowTouchMove);
      };

      const timerId = window.setTimeout(activateDrag, LONG_PRESS_MS);

      pendingPressRef.current = {
        timerId,
        item,
        pointerId,
        pointerType,
        startX,
        startY,
        cardRect,
      };
    },
    [canDrag, checkOverTrash, cleanupDragState, ghostX, ghostY, startAutoScroll],
  );

  const displayItems = useMemo(() => {
    if (!previewOrderIds) return items;
    const byId = new Map(items.map((it) => [it.id, it]));
    const ordered: GalleryItem[] = [];
    const seen = new Set<string>();
    for (const id of previewOrderIds) {
      const found = byId.get(id);
      if (found) {
        ordered.push(found);
        seen.add(id);
      }
    }
    for (const it of items) {
      if (!seen.has(it.id)) ordered.unshift(it);
    }
    return ordered;
  }, [items, previewOrderIds]);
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

  const visibleActiveTasks = useMemo(() => {
    if (IS_SHOWCASE_MODE || activeView === "favorites" || activeView === "showcase") return [];
    if (activeView === "images") return activeTasks.filter((tk) => tk.mediaType === "image");
    if (activeView === "videos") return activeTasks.filter((tk) => tk.mediaType === "video");
    return activeTasks;
  }, [activeTasks, activeView]);

  const showActiveCards = visibleActiveTasks.length > 0;

  const [nowMs, setNowMs] = useState(() => Date.now());
  useEffect(() => {
    if (!showActiveCards) return;
    setNowMs(Date.now());
    const id = window.setInterval(() => setNowMs(Date.now()), 1000);
    return () => window.clearInterval(id);
  }, [showActiveCards]);
  // The pointer-reactive wordmark fills the first-run empty canvas, filtered-empty
  // results, and empty Studio category tabs (images / videos / favorites); the
  // showcase empty state stays neutral.
  const showEmptyWordmark =
    activeView !== "showcase" &&
    (isLibraryEmpty ||
      hasActiveFilters ||
      (!IS_SHOWCASE_MODE &&
        (activeView === "images" || activeView === "videos" || activeView === "favorites")));
  const isShowcaseTitleOnly = IS_SHOWCASE_MODE && !hasActiveFilters;
  // Show the full-screen dot-grid canvas behind Studio whenever at least one
  // card (generating or finished) is displayed; keep the empty LUMEN wordmark clean.
  const showDotGrid =
    !IS_SHOWCASE_MODE && !error && !isLoading && (items.length > 0 || showActiveCards);
  // In Showcase mode, scope the identical dot-grid backdrop strictly to the
  // full-width gallery section (seamlessly bridged upward into the hero marquee).
  const showShowcaseDotGrid =
    IS_SHOWCASE_MODE && !error && !isLoading && (items.length > 0 || !showEmptyWordmark);

  return (
    <section
      id="lumen-gallery"
      className={cn(
        IS_SHOWCASE_MODE
          ? "relative isolate min-h-[60vh] w-full pb-20"
          : "mx-auto w-full max-w-[1680px] px-3 pb-48 sm:px-6 sm:pb-52",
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
      {showShowcaseDotGrid && (
        <div
          aria-hidden="true"
          data-testid="showcase-gallery-dot-grid"
          className="pointer-events-none absolute inset-0 -z-10 text-foreground opacity-[0.18]"
          style={{
            backgroundImage: "radial-gradient(circle, currentColor 1.15px, transparent 1.45px)",
            backgroundSize: "18px 18px",
            backgroundPosition: "0 0",
          }}
        />
      )}
      <div className={IS_SHOWCASE_MODE ? "mx-auto w-full max-w-[1680px] px-3 sm:px-6" : "contents"}>
      {/* Showcase Model Filter Strip (symmetrically centered between marquee & gallery) */}
      {IS_SHOWCASE_MODE && (
        <div
          data-testid="showcase-model-filter"
          className="flex flex-wrap items-center gap-3 px-1 py-7"
        >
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
                  {formatShortModelBadge(m)}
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
            visibleActiveTasks.forEach((task, taskIdx) => {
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
              const startMs = Date.parse(task.startedAt || task.createdAt);
              const elapsedSec = Number.isFinite(startMs)
                ? Math.max(0, Math.floor((nowMs - startMs) / 1000))
                : 0;
              const elapsedClock = formatElapsedClock(elapsedSec);
              const taskAspectRatio = getTaskAspectRatio(task);

              cards.push(
                <motion.div
                  key={task.id}
                  initial={{ opacity: 0, scale: 0.97 }}
                  animate={{ opacity: 1, scale: 1 }}
                  transition={{ duration: 0.35, ease: [0.22, 1, 0.36, 1] }}
                  role="button"
                  tabIndex={0}
                  aria-label={`生成中，已耗时 ${elapsedClock}，打开任务抽屉`}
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
                  <Grainient
                    aria-hidden="true"
                    data-testid="generation-grainient"
                    className="pointer-events-none absolute inset-0"
                    type="radial"
                    colors={GENERATION_GRAINIENT_COLORS}
                    speed={1.8}
                    flow={0.85}
                    scale={1}
                    softness={1}
                    silk={0.35}
                    breathe={0.9}
                    variation={taskIdx * 1.37}
                    grainAmount={0.05}
                    grainSize={1.15}
                    grainAnimated
                    interactive
                    stir={0.55}
                    clickSwirl={false}
                    intro
                  />
                  <div className="generation-card__scrim" aria-hidden="true" />

                  <div className="relative z-10 flex h-full flex-col justify-between p-4 sm:p-4.5 lg:p-5">
                    <div className="flex items-center">
                      <div className="inline-flex items-center gap-2 text-[13px] font-medium leading-none tracking-[0.02em] text-white/90">
                        <span
                          className="generation-card__beacon relative flex h-1.5 w-1.5"
                          aria-hidden="true"
                        >
                          <span className="generation-card__beacon-ring absolute inset-0 rounded-full bg-[#A4E1B4]" />
                          <span className="relative h-1.5 w-1.5 rounded-full bg-[#A4E1B4] shadow-[0_0_9px_rgba(130,218,153,0.56)]" />
                        </span>
                        <span aria-live="polite">生成中</span>
                      </div>
                    </div>

                    <div>
                      <div
                        data-testid="generation-elapsed"
                        className={cn(
                          "font-brand font-light leading-none tracking-[-0.03em] tabular-nums text-white",
                          isCompact ? "text-[26px]" : "text-[32px] sm:text-[34px]",
                        )}
                      >
                        {elapsedClock}
                      </div>

                      <p className="mt-3 line-clamp-2 border-t border-white/10 pt-2.5 text-xs leading-[1.7] text-white/74">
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
            });
          }

          displayItems.forEach((item, index) => {
            cards.push(
              <GalleryCard
                key={item.id}
                item={item}
                number={displayItems.length - index}
                authorMode={authorMode}
                compact={isCompact}
                canDrag={canDrag}
                isDragging={dragSession?.item.id === item.id}
                isAnyDragging={dragSession !== null}
                cardRef={registerCardRef(item.id)}
                onCardPointerDown={handleCardPointerDown}
                shouldSuppressClick={shouldSuppressClick}
                onSelectToggle={handleSelectToggle}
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

      {typeof document !== "undefined" &&
        createPortal(
          <>
            {/* Icon-free bottom-right wastebasket: appears only while dragging a card */}
            {dragSession && onDropDelete && (
              <motion.div
                ref={trashZoneRef}
                data-testid="gallery-trash-zone"
                data-active={overTrash ? "true" : "false"}
                role="region"
                aria-label="废纸篓，拖至此处删除作品"
                initial={{ opacity: 0, scale: 0.94, y: 10 }}
                animate={{ opacity: 1, scale: overTrash ? 1.03 : 1, y: 0 }}
                transition={{ duration: 0.18, ease: [0.22, 1, 0.36, 1] }}
                style={{ bottom: "calc(var(--vv-bottom, 0px) + 1.5rem)" }}
                className={cn(
                  "pointer-events-none fixed right-3 z-40 flex h-[126px] w-[164px] select-none items-center justify-center overflow-hidden rounded-[22px] border border-dashed backdrop-blur-xl transition-colors duration-200 sm:right-6 sm:h-[136px] sm:w-[216px]",
                  overTrash
                    ? "border-rose-500/70 bg-rose-500/14 text-rose-600 shadow-[0_0_48px_rgba(244,63,94,0.22)] dark:border-rose-400/75 dark:bg-rose-950/65 dark:text-rose-200 dark:shadow-[0_0_52px_rgba(244,63,94,0.28)]"
                    : "border-foreground/18 bg-surface/80 text-foreground/60 shadow-[0_18px_48px_rgba(0,0,0,0.22)] dark:bg-[#0d0d10]/76 dark:text-white/55 dark:shadow-[0_18px_48px_rgba(0,0,0,0.48)]",
                )}
              >
                {overTrash && (
                  <div
                    aria-hidden="true"
                    className="pointer-events-none absolute inset-0"
                    style={{
                      background:
                        "radial-gradient(70% 70% at 50% 50%, rgba(244,63,94,0.22) 0%, transparent 78%)",
                    }}
                  />
                )}
                <span className="relative z-10 text-xs font-medium tracking-[0.08em]">
                  {overTrash ? "松手删除" : "拖至此删除"}
                </span>
              </motion.div>
            )}

            {/* Floating lifted card preview */}
            {dragSession && (
              <motion.div
                data-testid="gallery-drag-ghost"
                aria-hidden="true"
                initial={{ opacity: 0.9, scale: 1 }}
                animate={
                  overTrash
                    ? { opacity: 0.72, scale: 0.58, rotate: -3 }
                    : { opacity: 0.96, scale: 1.03, rotate: 0 }
                }
                transition={{ type: "spring", stiffness: 420, damping: 32 }}
                style={{
                  x: ghostX,
                  y: ghostY,
                  width: dragSession.width,
                  height: dragSession.height,
                  transformOrigin: "center center",
                }}
                className={cn(
                  "pointer-events-none fixed left-0 top-0 z-50 overflow-hidden rounded-[18px] border bg-[#121214] shadow-[0_28px_72px_rgba(0,0,0,0.68)]",
                  overTrash ? "border-rose-400/75" : "border-white/30",
                )}
              >
                <img
                  src={resolveGalleryAssetUrl(
                    dragSession.item.thumbPath || dragSession.item.filePath,
                  )}
                  alt=""
                  draggable={false}
                  className="h-full w-full object-cover"
                />
              </motion.div>
            )}
          </>,
          document.body,
        )}
      </div>
    </section>
  );
});

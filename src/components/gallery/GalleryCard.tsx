import { Check, Globe, Heart, ImageOff, Play } from "lucide-react";
import { motion } from "motion/react";
import { memo, type PointerEvent as ReactPointerEvent, useEffect, useRef, useState } from "react";
import { TiltCard } from "@/components/motion/TiltCard";
import { cn, formatShortModelBadge, formatVideoClock } from "@/lib/utils";
import { IS_SHOWCASE_MODE, resolveGalleryAssetUrl } from "@/services/api";
import { useStudioStore } from "@/store/useStudioStore";
import type { GalleryItem } from "@/types";

// Evaluated once: hover-preview video must never mount/stream on touch devices.
const FINE_POINTER =
  typeof window !== "undefined" &&
  Boolean(window.matchMedia?.("(hover: hover) and (pointer: fine)").matches);

interface GalleryCardProps {
  item: GalleryItem;
  number: number;
  authorMode?: boolean;
  compact?: boolean;
  canDrag?: boolean;
  isDragging?: boolean;
  isAnyDragging?: boolean;
  cardRef?: (el: HTMLDivElement | null) => void;
  onCardPointerDown?: (item: GalleryItem, event: ReactPointerEvent<HTMLDivElement>) => void;
  shouldSuppressClick?: (itemId: string) => boolean;
  onOpen: (id: string) => void;
  onToggleFavorite: (item: GalleryItem) => void;
  onToggleShowcase?: (item: GalleryItem) => void;
}

function GalleryCardImpl({
  item,
  number,
  authorMode = false,
  compact = false,
  canDrag = false,
  isDragging = false,
  isAnyDragging = false,
  cardRef,
  onCardPointerDown,
  shouldSuppressClick,
  onOpen,
  onToggleFavorite,
  onToggleShowcase,
}: GalleryCardProps) {
  const selectMode = useStudioStore((s) => s.selectMode);
  const isSelected = useStudioStore((s) => s.selectedIds.includes(item.id));
  const toggleItemSelected = useStudioStore((s) => s.toggleItemSelected);
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const playTimerRef = useRef(0);
  const [loaded, setLoaded] = useState(false);
  const [failed, setFailed] = useState(false);
  const [hoveringVideo, setHoveringVideo] = useState(false);

  useEffect(() => () => window.clearTimeout(playTimerRef.current), []);

  const thumbUrl = resolveGalleryAssetUrl(item.thumbPath || item.filePath);
  const originalUrl = resolveGalleryAssetUrl(item.filePath);
  const uppercaseModel = formatShortModelBadge(item.model);

  const videoDurationLabel = formatVideoClock(
    item.videoDuration ??
      (typeof item.params?.duration === "number" && item.params.duration > 0
        ? item.params.duration
        : undefined),
  );
  const handleMouseEnter = () => {
    if (isAnyDragging || item.mediaType !== "video" || !FINE_POINTER || failed) return;
    setHoveringVideo(true);
    playTimerRef.current = window.setTimeout(() => {
      void videoRef.current?.play().catch(() => {});
    }, 0);
  };

  const handleMouseLeave = () => {
    window.clearTimeout(playTimerRef.current);
    if (item.mediaType === "video") {
      setHoveringVideo(false);
      if (videoRef.current) {
        videoRef.current.pause();
        videoRef.current.currentTime = 0;
      }
    }
  };

  const handleClick = () => {
    if (shouldSuppressClick?.(item.id)) return;
    if (selectMode) {
      toggleItemSelected(item.id);
      return;
    }
    onOpen(item.id);
  };

  const handlePointerDown = (e: ReactPointerEvent<HTMLDivElement>) => {
    if (!canDrag || selectMode) return;
    onCardPointerDown?.(item, e);
  };

  const altText = item.prompt.slice(0, 100);

  const aspectRatio =
    item.width && item.height
      ? `${item.width} / ${item.height}`
      : item.mediaType === "video"
        ? "16 / 9"
        : undefined;

  const formattedNumber = String(number).padStart(2, "0");

  return (
    <motion.div
      ref={cardRef}
      layout="position"
      transition={{ layout: { type: "spring", stiffness: 420, damping: 34 } }}
      data-gallery-card-id={item.id}
      data-dragging={isDragging ? "true" : undefined}
      className={cn(
        "break-inside-avoid",
        !isAnyDragging && "[content-visibility:auto] [contain-intrinsic-size:auto_260px]",
        canDrag && "select-none [-webkit-touch-callout:none]",
        compact ? "mb-2.5" : "mb-3.5 sm:mb-4",
      )}
      onPointerDown={handlePointerDown}
      onContextMenu={(e) => {
        if (canDrag && isAnyDragging) e.preventDefault();
      }}
      onMouseEnter={handleMouseEnter}
      onMouseLeave={handleMouseLeave}
    >
      <TiltCard
        onClick={handleClick}
        disableTilt={isAnyDragging}
        aria-label={`${altText || "作品"}，打开详情`}
        aria-pressed={selectMode ? isSelected : undefined}
        className={cn(
          "group relative overflow-hidden rounded-[18px] border bg-surface transition-colors duration-300",
          isAnyDragging ? "cursor-grabbing" : "cursor-pointer",
          isDragging
            ? "border-dashed border-foreground/30 bg-foreground/[0.04]"
            : isSelected && !IS_SHOWCASE_MODE
              ? "border-[#47C86D] ring-2 ring-[#47C86D]/50"
              : "border-[#DADADB]/16 hover:border-[#DADADB]/40",
        )}
      >
        <div
          className="relative w-full overflow-hidden bg-[#121214]"
          style={aspectRatio ? { aspectRatio } : { minHeight: "220px" }}
        >
          {failed ? (
            <div className="flex h-full w-full flex-col items-center justify-center gap-2 bg-gradient-to-br from-[#1A1A1E] to-[#101013] text-[#8A8A92]">
              <ImageOff className="h-6 w-6" aria-hidden="true" />
              <span className="px-3 text-center font-mono text-[10px] tracking-wide">
                {item.mediaType === "video" ? "视频预览不可用" : "图片加载失败"}
              </span>
            </div>
          ) : item.mediaType === "video" ? (
            <>
              <img
                src={thumbUrl}
                alt={altText}
                draggable={false}
                loading="lazy"
                decoding="async"
                onLoad={() => setLoaded(true)}
                onError={() => setFailed(true)}
                className={cn(
                  "h-full w-full object-cover transition-opacity duration-300",
                  isDragging ? "opacity-20" : loaded ? "opacity-100" : "opacity-0",
                  hoveringVideo && !isDragging && "opacity-0",
                )}
              />
              {hoveringVideo && !isDragging && (
                <video
                  ref={videoRef}
                  src={originalUrl}
                  poster={thumbUrl}
                  muted
                  loop
                  playsInline
                  preload="metadata"
                  onLoadedData={() => setLoaded(true)}
                  className="absolute inset-0 h-full w-full object-cover"
                />
              )}
            </>
          ) : (
            <img
              src={thumbUrl}
              alt={altText}
              draggable={false}
              loading="lazy"
              decoding="async"
              onLoad={() => setLoaded(true)}
              onError={() => setFailed(true)}
              className={cn(
                "block h-full w-full object-cover transition-[opacity,transform] duration-500 ease-out",
                !isAnyDragging && "group-hover:scale-[1.035]",
                isDragging ? "opacity-20" : loaded ? "opacity-100" : "opacity-0",
              )}
            />
          )}

          {/* Floating video button (play + duration) — dark transparent glass matching 07/08 */}
          {item.mediaType === "video" && !isDragging && (
            <div className="pointer-events-none absolute left-3.5 top-3.5 z-10 flex h-[26px] items-center gap-1.5 rounded-full border border-[#DADADB]/27 bg-[#080808]/20 px-2.5 text-[10px] font-medium tracking-[0.04em] text-[#F4F4F5] backdrop-blur-[18px]">
              <Play className="h-2.5 w-2.5 fill-current" />
              <span className="font-mono">{videoDurationLabel}</span>
            </div>
          )}

          {/* Selection Checkbox */}
          {selectMode && (
            <div
              aria-hidden="true"
              className={cn(
                "absolute right-3.5 top-3.5 z-20 flex h-6 w-6 items-center justify-center rounded-full border transition-colors",
                isSelected
                  ? "border-[#47C86D] bg-[#47C86D] text-[#080808]"
                  : "border-[#DADADB]/45 bg-[#DADADB]/18 text-transparent",
              )}
            >
              <Check className="h-3.5 w-3.5 stroke-[2.5]" />
            </div>
          )}

          {/* Quick Action (favorite): hover on desktop, always visible on touch */}
          {!selectMode && !IS_SHOWCASE_MODE && !isAnyDragging && (
            <div className="hover-reveal absolute right-3.5 top-3.5 z-20 flex items-center gap-1.5">
              {authorMode && onToggleShowcase && (
                <button
                  type="button"
                  aria-label={item.isPrivate ? "入选展厅" : "移出展厅"}
                  title={item.isPrivate ? "入选展厅（公开到 Pages）" : "已入选展厅，点击移出"}
                  onClick={(e) => {
                    e.stopPropagation();
                    onToggleShowcase(item);
                  }}
                  className={cn(
                    "flex h-8 w-8 items-center justify-center rounded-full border transition-colors cursor-pointer",
                    !item.isPrivate
                      ? "border-[#47C86D]/55 bg-[#47C86D]/24 text-[#47C86D]"
                      : "border-[#DADADB]/36 bg-[#DADADB]/22 text-[#F4F4F5] hover:bg-[#DADADB]/34",
                  )}
                >
                  <Globe className="h-3.5 w-3.5" />
                </button>
              )}
              <button
                type="button"
                aria-label={item.favorite ? "取消收藏" : "收藏"}
                title={item.favorite ? "取消收藏" : "收藏"}
                onClick={(e) => {
                  e.stopPropagation();
                  onToggleFavorite(item);
                }}
                className={cn(
                  "flex h-8 w-8 items-center justify-center rounded-full border transition-colors cursor-pointer",
                  item.favorite
                    ? "border-[#47C86D]/55 bg-[#47C86D]/24 text-[#47C86D]"
                    : "border-[#DADADB]/36 bg-[#DADADB]/22 text-[#F4F4F5] hover:bg-[#DADADB]/34",
                )}
              >
                <Heart className={cn("h-3.5 w-3.5", item.favorite && "fill-current")} />
              </button>
            </div>
          )}

          {/* Bottom Scrim + Model Capsule: hover on desktop, live-visible while reordering */}
          <div
            style={isAnyDragging ? { opacity: 1, transform: "none" } : undefined}
            className={cn(
              "hover-reveal pointer-events-none absolute inset-x-0 bottom-0 hidden items-end justify-between gap-3 bg-gradient-to-t from-[#080808]/88 via-[#080808]/32 to-transparent p-3.5 pt-16 lg:flex",
              isAnyDragging && "flex",
            )}
          >
            <span className="inline-flex items-center rounded-full border border-[#DADADB]/34 bg-[#DADADB]/20 px-2.5 py-0.5 font-mono text-[10px] font-medium tracking-[0.07em] text-[#F4F4F5] shadow-[inset_0_1px_0_rgba(255,255,255,0.24)]">
              {uppercaseModel}
            </span>
            <span
              data-testid={`card-number-${item.id}`}
              className="font-mono text-[10px] font-medium tracking-[0.08em] text-[#F4F4F5]/75"
            >
              {formattedNumber}
            </span>
          </div>
        </div>
      </TiltCard>
    </motion.div>
  );
}

export const GalleryCard = memo(GalleryCardImpl);

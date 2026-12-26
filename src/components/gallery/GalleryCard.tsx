import { Check, Copy, Globe, Heart, ImageOff, Play } from "lucide-react";
import { motion } from "motion/react";
import {
  memo,
  type MouseEvent as ReactMouseEvent,
  type PointerEvent as ReactPointerEvent,
  useEffect,
  useRef,
  useState,
} from "react";
import { toast } from "sonner";
import { TiltCard } from "@/components/motion/TiltCard";
import {
  cn,
  formatAspectRatioLabel,
  formatShortModelBadge,
  formatVideoClock,
} from "@/lib/utils";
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
  onSelectToggle?: (id: string, shiftKey: boolean) => void;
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
  onSelectToggle,
  onOpen,
  onToggleFavorite,
  onToggleShowcase,
}: GalleryCardProps) {
  const selectMode = useStudioStore((s) => s.selectMode);
  const isSelected = useStudioStore((s) => s.selectedIds.includes(item.id));
  const toggleItemSelected = useStudioStore((s) => s.toggleItemSelected);
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const playTimerRef = useRef(0);
  const copyTimerRef = useRef(0);
  const [loaded, setLoaded] = useState(false);
  const [failed, setFailed] = useState(false);
  const [hoveringVideo, setHoveringVideo] = useState(false);
  const [copied, setCopied] = useState(false);

  useEffect(
    () => () => {
      window.clearTimeout(playTimerRef.current);
      window.clearTimeout(copyTimerRef.current);
    },
    [],
  );

  const thumbUrl = resolveGalleryAssetUrl(item.thumbPath || item.filePath);
  const originalUrl = resolveGalleryAssetUrl(item.filePath);
  const uppercaseModel = formatShortModelBadge(item.model);
  const ratioLabel = formatAspectRatioLabel(item.width, item.height, item.params);
  const canCopyPrompt = !isAnyDragging && !selectMode;

  const handleCopyPrompt = (e: ReactMouseEvent<HTMLButtonElement>) => {
    e.stopPropagation();
    e.preventDefault();
    void (async () => {
      try {
        await navigator.clipboard.writeText(item.prompt);
        setCopied(true);
        window.clearTimeout(copyTimerRef.current);
        copyTimerRef.current = window.setTimeout(() => setCopied(false), 1600);
        toast.success("已复制提示词");
      } catch {
        toast.error("复制失败");
      }
    })();
  };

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

  const handleClick = (e?: ReactMouseEvent<HTMLDivElement>) => {
    if (shouldSuppressClick?.(item.id)) return;
    if (selectMode) {
      if (onSelectToggle) {
        onSelectToggle(item.id, Boolean(e?.shiftKey));
      } else {
        toggleItemSelected(item.id);
      }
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
        disableTilt={isAnyDragging || selectMode}
        aria-label={
          selectMode
            ? `${isSelected ? "取消选择" : "选择"} ${altText || "作品"}`
            : `${altText || "作品"}，打开详情`
        }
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
                !isAnyDragging && !selectMode && "group-hover:scale-[1.035]",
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
                "absolute right-3.5 top-3.5 z-20 flex h-6 w-6 items-center justify-center rounded-full border backdrop-blur-md transition-colors",
                isSelected
                  ? "border-[#47C86D] bg-[#47C86D] text-[#080808]"
                  : "border-[#DADADB]/60 bg-[#080808]/35 text-transparent",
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

          {/* Bottom Hover Scrim: fades in smoothly on hover or while dragging */}
          <div
            aria-hidden="true"
            style={isAnyDragging ? { opacity: 1 } : undefined}
            className="pointer-events-none absolute inset-x-0 bottom-0 h-24 bg-gradient-to-t from-[#080808]/88 via-[#080808]/36 to-transparent opacity-0 transition-opacity duration-200 ease-out group-hover:opacity-100 group-focus-visible:opacity-100 group-has-[:focus-visible]:opacity-100"
          />

          {/* Bottom Bar:
              - Index number at bottom-right is visible by default.
              - On hover (when not dragging/selecting), model+ratio pill reveals at bottom-left
                and the index number smoothly transitions into the circular copy-prompt button. */}
          <div className="pointer-events-none absolute inset-x-0 bottom-0 z-20 flex items-center justify-between gap-2 p-3">
            <span
              style={isAnyDragging ? { opacity: 1, transform: "none" } : undefined}
              className="hover-reveal inline-flex h-7 max-w-[calc(100%-2.5rem)] items-center gap-2 rounded-full border border-[#DADADB]/28 bg-[#080808]/45 px-2.5 font-mono text-[10px] tracking-[0.06em] text-[#F4F4F5] shadow-[inset_0_1px_0_rgba(255,255,255,0.14)] backdrop-blur-md"
            >
              <span className="truncate font-semibold">{uppercaseModel}</span>
              {ratioLabel && (
                <>
                  <span aria-hidden="true" className="h-2.5 w-px shrink-0 bg-[#DADADB]/30" />
                  <span className="shrink-0 font-medium text-[#F4F4F5]/72">{ratioLabel}</span>
                </>
              )}
            </span>

            <div className="relative flex h-7 w-7 shrink-0 items-center justify-center">
              <span
                data-testid={`card-number-${item.id}`}
                className={cn(
                  "pointer-events-none font-mono text-[11px] font-medium tracking-[0.06em] text-[#F4F4F5]/85 drop-shadow-[0_1px_4px_rgba(0,0,0,0.85)] transition-all duration-200 ease-out",
                  canCopyPrompt &&
                    "group-hover:scale-75 group-hover:opacity-0 group-focus-visible:scale-75 group-focus-visible:opacity-0 group-has-[:focus-visible]:scale-75 group-has-[:focus-visible]:opacity-0",
                )}
              >
                {formattedNumber}
              </span>
              {canCopyPrompt && (
                <button
                  type="button"
                  aria-label="复制提示词"
                  title="复制提示词"
                  onPointerDown={(e) => e.stopPropagation()}
                  onKeyDown={(e) => e.stopPropagation()}
                  onClick={handleCopyPrompt}
                  className={cn(
                    "pointer-events-none absolute inset-0 flex items-center justify-center rounded-full border border-[#DADADB]/28 bg-[#080808]/45 text-[#F4F4F5] opacity-0 scale-75 shadow-[inset_0_1px_0_rgba(255,255,255,0.14)] backdrop-blur-md transition-all duration-200 ease-out cursor-pointer hover:border-[#DADADB]/55 hover:bg-[#080808]/70 group-hover:pointer-events-auto group-hover:scale-100 group-hover:opacity-100 group-focus-visible:pointer-events-auto group-focus-visible:scale-100 group-focus-visible:opacity-100 group-has-[:focus-visible]:pointer-events-auto group-has-[:focus-visible]:scale-100 group-has-[:focus-visible]:opacity-100",
                    copied && "border-[#47C86D]/60 text-[#47C86D]",
                  )}
                >
                  {copied ? <Check className="h-3.5 w-3.5" /> : <Copy className="h-3.5 w-3.5" />}
                </button>
              )}
            </div>
          </div>
        </div>
      </TiltCard>
    </motion.div>
  );
}

export const GalleryCard = memo(GalleryCardImpl);

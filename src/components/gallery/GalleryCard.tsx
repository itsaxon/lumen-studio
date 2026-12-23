import { Check, Globe, Heart, ImageOff, Play, RotateCcw, Trash2 } from "lucide-react";
import { memo, useEffect, useRef, useState } from "react";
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
  authorMode?: boolean;
  compact?: boolean;
  onOpen: (id: string) => void;
  onToggleFavorite: (item: GalleryItem) => void;
  onToggleShowcase?: (item: GalleryItem) => void;
  onRestore?: (item: GalleryItem) => void;
  onDeleteForever?: (item: GalleryItem) => void;
}

function GalleryCardImpl({
  item,
  authorMode = false,
  compact = false,
  onOpen,
  onToggleFavorite,
  onToggleShowcase,
  onRestore,
  onDeleteForever,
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
    if (item.mediaType !== "video" || !FINE_POINTER || failed) return;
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
    if (selectMode) {
      toggleItemSelected(item.id);
      return;
    }
    onOpen(item.id);
  };

  const altText = item.prompt.slice(0, 100);

  const aspectRatio =
    item.width && item.height
      ? `${item.width} / ${item.height}`
      : item.mediaType === "video"
        ? "16 / 9"
        : undefined;

  return (
    <div
      className={cn(
        "break-inside-avoid [content-visibility:auto] [contain-intrinsic-size:auto_260px]",
        compact ? "mb-2.5" : "mb-3.5 sm:mb-4",
      )}
      onMouseEnter={handleMouseEnter}
      onMouseLeave={handleMouseLeave}
    >
      <TiltCard
        onClick={handleClick}
        aria-label={`${altText || "作品"}，打开详情`}
        aria-pressed={selectMode ? isSelected : undefined}
        className={cn(
          "group relative overflow-hidden rounded-[18px] border bg-surface cursor-pointer transition-colors duration-300",
          isSelected && !IS_SHOWCASE_MODE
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
                loading="lazy"
                decoding="async"
                onLoad={() => setLoaded(true)}
                onError={() => setFailed(true)}
                className={cn(
                  "h-full w-full object-cover transition-opacity duration-300",
                  loaded ? "opacity-100" : "opacity-0",
                  hoveringVideo && "opacity-0",
                )}
              />
              {hoveringVideo && (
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
              loading="lazy"
              decoding="async"
              onLoad={() => setLoaded(true)}
              onError={() => setFailed(true)}
              className={cn(
                "block h-full w-full object-cover transition-[opacity,transform] duration-500 ease-out group-hover:scale-[1.035]",
                loaded ? "opacity-100" : "opacity-0",
              )}
            />
          )}

          {/* Floating video button (play + duration) — dark transparent glass matching 07/08 */}
          {item.mediaType === "video" && (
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

          {/* Quick Action (favorite / restore / delete): hover on desktop, always visible on touch */}
          {!selectMode && !IS_SHOWCASE_MODE && (
            <div className="hover-reveal absolute right-3.5 top-3.5 z-20 flex items-center gap-1.5">
              {item.trashed ? (
                <>
                  <button
                    type="button"
                    aria-label="恢复作品"
                    title="恢复作品"
                    onClick={(e) => {
                      e.stopPropagation();
                      onRestore?.(item);
                    }}
                    className="flex h-8 w-8 items-center justify-center rounded-full border border-[#DADADB]/38 bg-[#DADADB]/24 text-[#F4F4F5] transition-colors hover:bg-[#DADADB]/38 cursor-pointer"
                  >
                    <RotateCcw className="h-3.5 w-3.5" />
                  </button>
                  <button
                    type="button"
                    aria-label="彻底删除"
                    title="彻底删除"
                    onClick={(e) => {
                      e.stopPropagation();
                      onDeleteForever?.(item);
                    }}
                    className="flex h-8 w-8 items-center justify-center rounded-full border border-rose-400/40 bg-rose-500/28 text-rose-200 transition-colors hover:bg-rose-500/45 cursor-pointer"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </button>
                </>
              ) : (
                <>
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
                </>
              )}
            </div>
          )}

          {/* Bottom Scrim + Model Capsule: hover on desktop, subtle always-on on touch */}
          <div className="hover-reveal pointer-events-none absolute inset-x-0 bottom-0 flex items-end bg-gradient-to-t from-[#080808]/88 via-[#080808]/32 to-transparent p-3.5 pt-16">
            <span className="inline-flex items-center rounded-full border border-[#DADADB]/34 bg-[#DADADB]/20 px-3 py-1 font-mono text-[11px] font-medium tracking-[0.08em] text-[#F4F4F5] shadow-[inset_0_1px_0_rgba(255,255,255,0.24)]">
              {uppercaseModel}
            </span>
          </div>
        </div>
      </TiltCard>
    </div>
  );
}

export const GalleryCard = memo(GalleryCardImpl);

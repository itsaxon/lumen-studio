import { Check, Heart, Play, RotateCcw, Trash2 } from "lucide-react";
import { useRef, useState } from "react";
import { TiltCard } from "@/components/motion/TiltCard";
import {
  cn,
  formatResolutionBadge,
  formatShortModelBadge,
  formatVideoClock,
} from "@/lib/utils";
import { IS_SHOWCASE_MODE, resolveGalleryAssetUrl } from "@/services/api";
import { useStudioStore } from "@/store/useStudioStore";
import type { GalleryItem } from "@/types";

interface GalleryCardProps {
  item: GalleryItem;
  onOpen: (id: string) => void;
  onToggleFavorite: (item: GalleryItem) => void;
  onRestore?: (item: GalleryItem) => void;
  onDeleteForever?: (item: GalleryItem) => void;
}

export function GalleryCard({
  item,
  onOpen,
  onToggleFavorite,
  onRestore,
  onDeleteForever,
}: GalleryCardProps) {
  const { selectMode, selectedIds, toggleItemSelected } = useStudioStore();
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const [loaded, setLoaded] = useState(false);
  const [hoveringVideo, setHoveringVideo] = useState(false);

  const isSelected = selectedIds.includes(item.id);
  const thumbUrl = resolveGalleryAssetUrl(item.thumbPath || item.filePath);
  const originalUrl = resolveGalleryAssetUrl(item.filePath);
  const uppercaseModel = formatShortModelBadge(item.model);

  const videoDurationLabel = formatVideoClock(
    item.videoDuration ??
      (typeof item.params?.duration === "number" && item.params.duration > 0
        ? item.params.duration
        : undefined),
  );
  const videoResLabel = formatResolutionBadge(item.width, item.height, item.params);

  const handleMouseEnter = () => {
    if (item.mediaType === "video") {
      setHoveringVideo(true);
      void videoRef.current?.play().catch(() => {});
    }
  };

  const handleMouseLeave = () => {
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

  const aspectRatio =
    item.width && item.height
      ? `${item.width} / ${item.height}`
      : item.mediaType === "video"
        ? "16 / 9"
        : undefined;

  return (
    <div
      className="mb-4 break-inside-avoid"
      onMouseEnter={handleMouseEnter}
      onMouseLeave={handleMouseLeave}
    >
      <TiltCard
        layoutId={`media-${item.id}`}
        onClick={handleClick}
        className={cn(
          "group relative overflow-hidden rounded-[18px] border bg-surface cursor-pointer transition-all duration-300",
          isSelected
            ? "border-[#47C86D] ring-2 ring-[#47C86D]/50"
            : "border-[#DADADB]/16 hover:border-[#DADADB]/48 hover:shadow-[0_18px_46px_rgba(0,0,0,0.55)]",
        )}
      >
        <div
          className="relative w-full overflow-hidden bg-[#121214]"
          style={aspectRatio ? { aspectRatio } : { minHeight: "220px" }}
        >
          {item.mediaType === "video" ? (
            <>
              {item.thumbPath && (
                <img
                  src={thumbUrl}
                  alt={item.prompt}
                  loading="lazy"
                  onLoad={() => setLoaded(true)}
                  className={cn(
                    "h-full w-full object-cover transition-opacity duration-500",
                    loaded ? "animate-media-reveal" : "opacity-0",
                    hoveringVideo && "opacity-0",
                  )}
                />
              )}
              <video
                ref={videoRef}
                src={originalUrl}
                poster={item.thumbPath ? thumbUrl : undefined}
                muted
                loop
                playsInline
                preload="metadata"
                onLoadedData={() => setLoaded(true)}
                className={cn(
                  "h-full w-full object-cover",
                  item.thumbPath && "absolute inset-0 transition-opacity duration-300",
                  item.thumbPath && !hoveringVideo && "opacity-0",
                )}
              />
            </>
          ) : (
            <img
              src={thumbUrl}
              alt={item.prompt}
              loading="lazy"
              onLoad={() => setLoaded(true)}
              className={cn(
                "block h-full w-full object-cover transition-transform duration-700 ease-out group-hover:scale-[1.035]",
                loaded ? "animate-media-reveal" : "opacity-0",
              )}
            />
          )}

          {/* Unified Floating Video Button (Play + Duration + Resolution) — ALWAYS visible on videos */}
          {item.mediaType === "video" && (
            <div className="pointer-events-none absolute left-3.5 top-3.5 z-10 flex h-[26px] items-center gap-1.5 rounded-full border border-[#DADADB]/34 bg-gradient-to-br from-[#DADADB]/30 to-[#141416]/75 px-2.5 text-[10px] font-medium tracking-[0.04em] text-[#F4F4F5] backdrop-blur-xl shadow-[inset_0_1px_0_rgba(255,255,255,0.28)]">
              <Play className="h-2.5 w-2.5 fill-current" />
              <span className="font-mono">
                {videoDurationLabel} · {videoResLabel}
              </span>
            </div>
          )}

          {/* Selection Checkbox */}
          {selectMode && (
            <div
              className={cn(
                "absolute right-3.5 top-3.5 z-20 flex h-6 w-6 items-center justify-center rounded-full border transition-colors",
                isSelected
                  ? "border-[#47C86D] bg-[#47C86D] text-[#080808]"
                  : "border-[#DADADB]/45 bg-[#DADADB]/18 text-transparent backdrop-blur-md",
              )}
            >
              <Check className="h-3.5 w-3.5 stroke-[2.5]" />
            </div>
          )}

          {/* Hover-ONLY Top-Right Quick Action (Favorite in Studio, Restore/Delete in Trash) */}
          {!selectMode && !IS_SHOWCASE_MODE && (
            <div className="absolute right-3.5 top-3.5 z-20 flex items-center gap-1.5 opacity-0 transition-all duration-200 group-hover:opacity-100">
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
                    className="flex h-8 w-8 items-center justify-center rounded-full border border-[#DADADB]/38 bg-[#DADADB]/24 text-[#F4F4F5] backdrop-blur-xl transition-colors hover:bg-[#DADADB]/38 cursor-pointer"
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
                    className="flex h-8 w-8 items-center justify-center rounded-full border border-rose-400/40 bg-rose-500/28 text-rose-200 backdrop-blur-xl transition-colors hover:bg-rose-500/45 cursor-pointer"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </button>
                </>
              ) : (
                <button
                  type="button"
                  aria-label={item.favorite ? "取消收藏" : "收藏"}
                  title={item.favorite ? "取消收藏" : "收藏"}
                  onClick={(e) => {
                    e.stopPropagation();
                    onToggleFavorite(item);
                  }}
                  className={cn(
                    "flex h-8 w-8 items-center justify-center rounded-full border backdrop-blur-xl transition-all cursor-pointer",
                    item.favorite
                      ? "border-[#47C86D]/55 bg-[#47C86D]/24 text-[#47C86D]"
                      : "border-[#DADADB]/36 bg-[#DADADB]/22 text-[#F4F4F5] hover:bg-[#DADADB]/34",
                  )}
                >
                  <Heart className={cn("h-3.5 w-3.5", item.favorite && "fill-current")} />
                </button>
              )}
            </div>
          )}

          {/* Hover-ONLY Bottom Scrim + ALL-CAPS English Model Capsule */}
          <div className="pointer-events-none absolute inset-x-0 bottom-0 flex items-end bg-gradient-to-t from-[#080808]/88 via-[#080808]/32 to-transparent p-3.5 pt-16 opacity-0 transition-opacity duration-250 group-hover:opacity-100">
            <span className="inline-flex items-center rounded-full border border-[#DADADB]/34 bg-[#DADADB]/20 px-3 py-1 font-mono text-[11px] font-medium tracking-[0.08em] text-[#F4F4F5] backdrop-blur-xl shadow-[inset_0_1px_0_rgba(255,255,255,0.24)]">
              {uppercaseModel}
            </span>
          </div>
        </div>
      </TiltCard>
    </div>
  );
}

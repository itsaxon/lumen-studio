import * as DialogPrimitive from "@radix-ui/react-dialog";
import {
  ChevronLeft,
  ChevronRight,
  Copy,
  Download,
  Globe,
  Heart,
  ImageOff,
  X,
  ZoomIn,
  ZoomOut,
} from "lucide-react";
import { motion } from "motion/react";
import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import {
  cn,
  formatAspectRatioLabel,
  formatBytes,
  formatModelDisplayName,
} from "@/lib/utils";
import { IS_SHOWCASE_MODE, resolveGalleryAssetUrl } from "@/services/api";
import type { GalleryItem, GalleryMediaVariant } from "@/types";

interface DetailModalProps {
  item: GalleryItem | null;
  currentIndex: number;
  totalCount: number;
  hasPrev: boolean;
  hasNext: boolean;
  authorMode?: boolean;
  onClose: () => void;
  onPrev: () => void;
  onNext: () => void;
  onToggleFavorite: (item: GalleryItem) => void;
  onToggleShowcase?: (item: GalleryItem) => void;
}

/**
 * Fullscreen lightbox built on Radix Dialog: real role=dialog/aria-modal,
 * focus trap, Esc close, focus returned to the opener, body scroll locked.
 * Arrow keys navigate; videos start muted; broken media shows a fallback.
 */
export function DetailModal({
  item,
  currentIndex,
  totalCount,
  hasPrev,
  hasNext,
  authorMode = false,
  onClose,
  onPrev,
  onNext,
  onToggleFavorite,
  onToggleShowcase,
}: DetailModalProps) {
  const [zoomed, setZoomed] = useState(false);
  const [fullscreen, setFullscreen] = useState(false);
  const [activeVariantIndex, setActiveVariantIndex] = useState(0);
  // Radix Dialog's default close-focus targets its <Trigger>, but this lightbox
  // opens programmatically (no Trigger), so the default would drop focus to
  // <body>. Capture the opener element on the open transition and restore it.
  const openerRef = useRef<HTMLElement | null>(null);
  const openerWasKeyboardRef = useRef(false);
  const wasOpenRef = useRef(false);
  useLayoutEffect(() => {
    const isOpen = Boolean(item);
    if (isOpen && !wasOpenRef.current) {
      const active =
        document.activeElement instanceof HTMLElement ? document.activeElement : null;
      openerRef.current = active;
      let isKeyboard = false;
      try {
        isKeyboard = Boolean(active?.matches(":focus-visible"));
      } catch {
        isKeyboard = false;
      }
      openerWasKeyboardRef.current = isKeyboard;
    }
    wasOpenRef.current = isOpen;
  }, [item]);
  const [mediaFailed, setMediaFailed] = useState(false);
  const [retryNonce, setRetryNonce] = useState(0);

  useEffect(() => {
    setActiveVariantIndex(0);
    setZoomed(false);
    setMediaFailed(false);
    setFullscreen(false);
  }, [item?.id]);

  useEffect(() => {
    setZoomed(false);
    setMediaFailed(false);
  }, [activeVariantIndex]);

  // Esc is handled by Radix; arrows navigate between works.
  useEffect(() => {
    if (!item || fullscreen) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "ArrowLeft" && hasPrev) onPrev();
      if (e.key === "ArrowRight" && hasNext) onNext();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [item, fullscreen, hasPrev, hasNext, onPrev, onNext]);

  // Escape should leave fullscreen without closing the detail dialog.
  useEffect(() => {
    if (!fullscreen) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== "Escape") return;
      e.preventDefault();
      e.stopPropagation();
      setFullscreen(false);
    };
    window.addEventListener("keydown", onKey, true);
    return () => window.removeEventListener("keydown", onKey, true);
  }, [fullscreen]);

  const copyText = async (text: string) => {
    try {
      await navigator.clipboard.writeText(text);
      toast.success("已复制到剪贴板");
    } catch {
      toast.error("复制失败");
    }
  };

  const variants: GalleryMediaVariant[] = item
    ? item.variants && item.variants.length > 1
      ? item.variants
      : [
          {
            id: item.id,
            mediaType: item.mediaType,
            provider: item.provider,
            model: item.model,
            modelName: item.modelName,
            params: item.params,
            createdAt: item.createdAt,
            filePath: item.filePath,
            thumbPath: item.thumbPath,
            fileSize: item.fileSize,
            width: item.width,
            height: item.height,
            videoDuration: item.videoDuration,
          },
        ]
    : [];
  const hasVariants = variants.length > 1;
  const safeVariantIndex =
    activeVariantIndex >= 0 && activeVariantIndex < variants.length ? activeVariantIndex : 0;
  const activeVariant = variants[safeVariantIndex] ?? null;

  const activeMediaType = activeVariant?.mediaType ?? item?.mediaType ?? "image";
  const activeFilePath = activeVariant?.filePath ?? item?.filePath ?? "";
  const activeThumbPath = activeVariant?.thumbPath ?? item?.thumbPath;
  const activeWidth = activeVariant?.width ?? item?.width;
  const activeHeight = activeVariant?.height ?? item?.height;
  const activeFileSize = activeVariant?.fileSize ?? item?.fileSize ?? 0;
  const activeParams = activeVariant?.params ?? item?.params;
  const activeModel = activeVariant?.model ?? item?.model ?? "";

  const fileExt = activeFilePath.split(".").pop()?.toUpperCase() || "";
  const altText = item ? item.prompt.slice(0, 100) : "";
  const ratioLabel = item
    ? formatAspectRatioLabel(activeWidth, activeHeight, activeParams)
    : null;
  const specParts = item
    ? [
        ratioLabel,
        activeWidth && activeHeight ? `${activeWidth} × ${activeHeight}` : null,
        activeFileSize > 0 ? formatBytes(activeFileSize) : null,
        fileExt || null,
      ].filter((part): part is string => Boolean(part))
    : [];

  return (
    <DialogPrimitive.Root
      open={Boolean(item)}
      onOpenChange={(open) => {
        if (!open) onClose();
      }}
    >
      <DialogPrimitive.Portal>
        <DialogPrimitive.Overlay className="fixed inset-0 z-50 bg-[#050507]/96" />
        <DialogPrimitive.Content
          data-lenis-prevent
          aria-label={item ? `作品详情：${altText}` : "作品详情"}
          aria-describedby={undefined}
          onClick={onClose}
          onCloseAutoFocus={(event) => {
            event.preventDefault();
            const opener = openerRef.current;
            if (openerWasKeyboardRef.current && opener?.isConnected) {
              opener.focus({ preventScroll: true });
            }
          }}
          className="fixed inset-0 z-50 h-[100dvh] w-screen overflow-hidden outline-none"
        >
          {item && (
            <motion.div
              initial={{ opacity: 0, scale: 0.985 }}
              animate={{ opacity: 1, scale: 1 }}
              transition={{ duration: 0.2, ease: [0.16, 1, 0.3, 1] }}
              className="flex h-full w-full flex-col lg:flex-row"
            >
              {/* Left Darkroom Stage: Always Displays 100% ORIGINAL Full-Resolution Asset */}
              <div
                onClick={(e) => e.stopPropagation()}
                data-lenis-prevent
                className={cn(
                  "relative flex min-h-0 flex-1 items-center justify-center overflow-auto overscroll-contain p-4 pt-14 sm:p-10",
                  hasVariants && "lg:pr-24",
                )}
              >
                {/* Top-Left Spec Pill (aspect ratio + dimensions + file size + format) */}
                {specParts.length > 0 && (
                  <div
                    data-testid="detail-spec-pill"
                    className="frost-pill pointer-events-none absolute left-3 top-3 z-10 hidden max-w-[60vw] truncate items-center gap-2 rounded-full px-3 py-1.5 font-mono text-[11px] text-[#F4F4F5] sm:left-6 sm:top-5 sm:flex sm:px-3.5"
                  >
                    {specParts.map((part, idx) => (
                      <span key={`${idx}-${part}`}>{idx === 0 ? part : `· ${part}`}</span>
                    ))}
                  </div>
                )}

                {/* Top-Right Stage Controls */}
                <div className="absolute right-3 top-3 z-10 flex items-center gap-2 sm:right-6 sm:top-5">
                  {activeMediaType === "image" && !mediaFailed && (
                    <button
                      type="button"
                      onClick={() => setZoomed((z) => !z)}
                      className="frost-pill hidden h-8.5 items-center gap-1.5 rounded-full px-3 font-mono text-[11px] text-[#F4F4F5] cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white/70 sm:flex"
                    >
                      {zoomed ? <ZoomOut className="h-3.5 w-3.5" /> : <ZoomIn className="h-3.5 w-3.5" />}
                      <span>{zoomed ? "适应" : "100%"}</span>
                    </button>
                  )}
                  <button
                    type="button"
                    aria-label="关闭原画灯箱"
                    onClick={onClose}
                    className="frost-pill flex h-8.5 w-8.5 items-center justify-center rounded-full text-[#F4F4F5] cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white/70"
                  >
                    <X className="h-4 w-4" />
                  </button>
                </div>

                {/* Full-Resolution Media */}
                <div className="flex flex-col items-center">
                  <motion.div
                    key={`${item.id}-${activeVariant?.id ?? safeVariantIndex}`}
                    initial={{ opacity: 0, scale: 0.98 }}
                    animate={{ opacity: 1, scale: 1 }}
                    transition={{ duration: 0.22, ease: [0.16, 1, 0.3, 1] }}
                    className={cn(
                      "flex items-center justify-center",
                      zoomed ? "min-w-max cursor-zoom-out" : "max-h-full max-w-full",
                    )}
                    onClick={
                      activeMediaType === "image" && !mediaFailed
                        ? () => setFullscreen(true)
                        : undefined
                    }
                  >
                  {mediaFailed ? (
                    <div className="flex flex-col items-center gap-3 rounded-2xl border border-[#DADADB]/20 bg-[#121214] px-10 py-12 text-[#8A8A92]">
                      <ImageOff className="h-8 w-8" aria-hidden="true" />
                      <span className="text-sm">
                        {activeMediaType === "video" ? "视频加载失败" : "图片加载失败"}
                      </span>
                      <Button
                        variant="frost"
                        size="sm"
                        onClick={() => {
                          setMediaFailed(false);
                          setRetryNonce((n) => n + 1);
                        }}
                      >
                        重试
                      </Button>
                    </div>
                  ) : activeMediaType === "video" ? (
                    <video
                      key={`${activeVariant?.id ?? item.id}-${retryNonce}`}
                      src={resolveGalleryAssetUrl(activeFilePath)}
                      poster={activeThumbPath ? resolveGalleryAssetUrl(activeThumbPath) : undefined}
                      controls
                      autoPlay
                      muted
                      loop
                      playsInline
                      onError={() => setMediaFailed(true)}
                      className="max-h-[60dvh] max-w-full rounded-2xl shadow-[0_28px_72px_rgba(0,0,0,0.85)] sm:max-h-[52dvh] lg:max-h-[84vh]"
                    />
                  ) : (
                    <img
                      key={`${activeVariant?.id ?? item.id}-${retryNonce}`}
                      src={resolveGalleryAssetUrl(activeFilePath)}
                      alt={altText}
                      width={activeWidth}
                      height={activeHeight}
                      onError={() => setMediaFailed(true)}
                      className={cn(
                        "rounded-2xl shadow-[0_28px_72px_rgba(0,0,0,0.85)] transition-opacity duration-300",
                        zoomed
                          ? "max-h-none max-w-none"
                          : "max-h-[60dvh] max-w-full object-contain cursor-zoom-in sm:max-h-[52dvh] lg:max-h-[84vh]",
                      )}
                    />
                  )}
                  </motion.div>

                  {/* Variant Thumbnail Switcher (vertical right edge on desktop, horizontal strip on mobile) */}
                  {hasVariants && (
                    <div
                      role="tablist"
                      aria-label="切换同提示词作品"
                      data-testid="detail-variant-rail"
                      data-lenis-prevent
                      onClick={(e) => e.stopPropagation()}
                      className="frost-panel mt-3 flex max-w-full items-center gap-1.5 overflow-x-auto overscroll-contain rounded-2xl p-1.5 lg:absolute lg:right-4 lg:top-1/2 lg:z-10 lg:mt-0 lg:max-h-[62vh] lg:-translate-y-1/2 lg:flex-col lg:overflow-x-visible lg:overflow-y-auto"
                    >
                      {variants.map((variant, idx) => {
                        const isActive = idx === safeVariantIndex;
                        return (
                          <button
                            key={variant.id}
                            type="button"
                            role="tab"
                            aria-selected={isActive}
                            aria-label={`切换到第 ${idx + 1} 张`}
                            onClick={() => setActiveVariantIndex(idx)}
                            className={cn(
                              "relative h-14 w-11 shrink-0 overflow-hidden rounded-xl transition-all duration-200 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white/80 lg:h-[68px] lg:w-[50px]",
                              isActive
                                ? "opacity-100 ring-2 ring-white/95 shadow-[0_6px_18px_rgba(0,0,0,0.45)]"
                                : "opacity-55 ring-1 ring-white/15 hover:opacity-90 hover:ring-white/45",
                            )}
                          >
                            <img
                              src={resolveGalleryAssetUrl(variant.thumbPath || variant.filePath)}
                              alt={`第 ${idx + 1} 张缩略图`}
                              loading="lazy"
                              className="h-full w-full object-cover"
                            />
                          </button>
                        );
                      })}
                    </div>
                  )}

                  <div className="mt-3 flex items-center gap-2">
                    <button
                      type="button"
                      aria-label="上一件作品"
                      onClick={onPrev}
                      disabled={!hasPrev}
                      className="flex h-10 w-10 items-center justify-center text-[#F4F4F5]/80 transition-colors hover:text-[#F4F4F5] cursor-pointer disabled:pointer-events-none disabled:opacity-25"
                    >
                      <ChevronLeft className="h-5 w-5" />
                    </button>
                    <button
                      type="button"
                      aria-label="下一件作品"
                      onClick={onNext}
                      disabled={!hasNext}
                      className="flex h-10 w-10 items-center justify-center text-[#F4F4F5]/80 transition-colors hover:text-[#F4F4F5] cursor-pointer disabled:pointer-events-none disabled:opacity-25"
                    >
                      <ChevronRight className="h-5 w-5" />
                    </button>
                  </div>
                </div>
              </div>

              {/* Right Detached Floating Frosted Glass HUD Panel */}
              <aside
                onClick={(e) => e.stopPropagation()}
                className="shrink-0 p-2 pb-[max(0.5rem,env(safe-area-inset-bottom))] sm:p-3 lg:w-[416px] lg:p-4 lg:pl-0"
              >
                <div className="frost-panel flex h-full max-h-[36dvh] flex-col overflow-hidden rounded-[20px] sm:max-h-[44dvh] lg:max-h-full">
                  {/* HUD Header */}
                  <div className="flex items-center justify-between gap-3 border-b border-border px-5 py-4">
                    <div className="min-w-0">
                      <div className="truncate font-mono text-[15px] font-semibold tracking-[0.04em] text-foreground">
                        {formatModelDisplayName(activeModel)}
                      </div>
                    </div>
                    <div className="-my-2 flex shrink-0 items-center gap-2">
                      {/* Compact counter for mobile */}
                      <span className="font-mono text-[11px] text-muted-foreground sm:hidden">
                        {currentIndex + 1} / {totalCount}
                      </span>
                      {!IS_SHOWCASE_MODE && (
                        <>
                          {authorMode && onToggleShowcase && (
                            <button
                              type="button"
                              aria-label={item.isPrivate ? "入选展厅" : "移出展厅"}
                              title={
                                item.isPrivate
                                  ? "入选展厅（公开到 Pages）"
                                  : "已入选展厅，点击移出"
                              }
                              onClick={() => onToggleShowcase(item)}
                              className={cn(
                                "frost-pill flex h-8.5 items-center gap-1.5 rounded-full px-2.5 text-xs font-medium cursor-pointer",
                                !item.isPrivate && "border-[#47C86D]/60 text-[#47C86D]",
                              )}
                            >
                              <Globe className="h-3.5 w-3.5" />
                              <span>{item.isPrivate ? "入选展厅" : "展厅中"}</span>
                            </button>
                          )}
                          <button
                            type="button"
                            aria-label={item.favorite ? "取消收藏" : "收藏"}
                            onClick={() => onToggleFavorite(item)}
                            className={cn(
                              "frost-pill flex h-8.5 w-8.5 shrink-0 items-center justify-center rounded-full cursor-pointer",
                              item.favorite && "border-[#47C86D]/60 text-[#47C86D]",
                            )}
                          >
                            <Heart className={cn("h-4 w-4", item.favorite && "fill-current")} />
                          </button>
                        </>
                      )}
                    </div>
                  </div>

                  {/* Scrollable Inspector Body */}
                  <div className="flex-1 space-y-5 overflow-y-auto overscroll-contain px-4 py-4 sm:px-5" data-lenis-prevent>
                    {/* Action Row */}
                    <div className="flex flex-wrap items-center gap-2">
                      <Button
                        variant="default"
                        size="sm"
                        className="flex-1"
                        onClick={() => void copyText(item.prompt)}
                      >
                        <Copy className="h-3.5 w-3.5" />
                        复制提示词
                      </Button>
                      <Button variant="frost" size="sm" asChild>
                        <a
                          href={resolveGalleryAssetUrl(activeFilePath)}
                          download={activeFilePath.split("/").pop()}
                        >
                          <Download className="h-3.5 w-3.5" />
                          下载
                        </a>
                      </Button>
                    </div>

                    {/* Prompt Section */}
                    <p className="frost-track rounded-xl p-3.5 text-[13px] leading-relaxed text-foreground whitespace-pre-wrap">
                      {item.prompt}
                    </p>

                    {item.negativePrompt && (
                      <div className="space-y-1.5">
                        <div className="text-xs font-medium text-muted-foreground">反向提示词</div>
                        <p className="frost-track rounded-xl p-3 text-xs leading-relaxed text-muted-foreground">
                          {item.negativePrompt}
                        </p>
                      </div>
                    )}

                    {/* References (studio only — showcase builds must not request private refs) */}
                    {!IS_SHOWCASE_MODE && item.references && item.references.length > 0 && (
                      <div className="space-y-2">
                        <div className="text-xs font-medium text-muted-foreground">参考素材</div>
                        <div className="grid grid-cols-3 gap-2">
                          {item.references.map((ref, idx) => (
                            <div
                              key={`${ref.name}-${idx}`}
                              className="overflow-hidden rounded-xl border border-border bg-[#DADADB]/8"
                            >
                              {(ref.savedPath || ref.url) && (
                                <img
                                  src={resolveGalleryAssetUrl(ref.savedPath || ref.url)}
                                  alt={ref.name}
                                  loading="lazy"
                                  className="h-20 w-full object-cover"
                                />
                              )}
                              <div className="truncate px-2 py-1 font-mono text-[10px] text-muted-foreground">
                                {ref.role}
                              </div>
                            </div>
                          ))}
                        </div>
                      </div>
                    )}
                  </div>
                </div>
              </aside>
            </motion.div>
          )}
          {item && fullscreen && (
            <div
              role="dialog"
              aria-modal="true"
              aria-label="全屏查看作品"
              className="fixed inset-0 z-[100] flex items-center justify-center bg-[#050507]"
              onClick={(e) => e.stopPropagation()}
            >
              <button
                type="button"
                aria-label="关闭全屏"
                title="关闭全屏"
                onClick={() => setFullscreen(false)}
                className="frost-pill absolute right-3 top-3 z-10 flex h-8 w-8 items-center justify-center rounded-full text-[#F4F4F5] cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white/70 sm:right-6 sm:top-6 sm:h-10 sm:w-10"
              >
                <X className="h-4 w-4 sm:h-5 sm:w-5" />
              </button>
              <img
                src={resolveGalleryAssetUrl(activeFilePath)}
                alt={altText}
                width={activeWidth}
                height={activeHeight}
                className="h-full w-full object-contain p-2 pt-12 sm:p-8"
              />
            </div>
          )}
        </DialogPrimitive.Content>
      </DialogPrimitive.Portal>
    </DialogPrimitive.Root>
  );
}

import * as DialogPrimitive from "@radix-ui/react-dialog";
import {
  ChevronLeft,
  ChevronRight,
  Copy,
  Download,
  Film,
  Globe,
  Heart,
  ImageOff,
  Sparkles,
  Trash2,
  X,
  ZoomIn,
  ZoomOut,
} from "lucide-react";
import { motion } from "motion/react";
import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { cn, formatBytes, formatModelDisplayName } from "@/lib/utils";
import { IS_SHOWCASE_MODE, resolveGalleryAssetUrl } from "@/services/api";
import type { GalleryItem } from "@/types";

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
  onRemix: (item: GalleryItem) => void;
  onAnimateAsFirstFrame: (item: GalleryItem) => void;
  onDelete: (item: GalleryItem) => void;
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
  onRemix,
  onAnimateAsFirstFrame,
  onDelete,
}: DetailModalProps) {
  const [zoomed, setZoomed] = useState(false);
  const [fullscreen, setFullscreen] = useState(false);
  // Radix Dialog's default close-focus targets its <Trigger>, but this lightbox
  // opens programmatically (no Trigger), so the default would drop focus to
  // <body>. Capture the opener element on the open transition and restore it.
  const openerRef = useRef<HTMLElement | null>(null);
  const wasOpenRef = useRef(false);
  useLayoutEffect(() => {
    const isOpen = Boolean(item);
    if (isOpen && !wasOpenRef.current) {
      openerRef.current =
        document.activeElement instanceof HTMLElement ? document.activeElement : null;
    }
    wasOpenRef.current = isOpen;
  }, [item]);
  const [mediaFailed, setMediaFailed] = useState(false);
  const [retryNonce, setRetryNonce] = useState(0);

  useEffect(() => {
    setZoomed(false);
    setMediaFailed(false);
    setFullscreen(false);
  }, [item?.id]);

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

  const fileExt = item?.filePath.split(".").pop()?.toUpperCase() || "";
  const altText = item ? item.prompt.slice(0, 100) : "";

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
            if (opener?.isConnected) opener.focus({ preventScroll: true });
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
                className="relative flex min-h-0 flex-1 items-center justify-center overflow-auto overscroll-contain p-4 pt-16 sm:p-10"
              >
                {/* Top-Left Original Spec Pill */}
                <div className="frost-pill pointer-events-none absolute left-3 top-3 z-10 flex max-w-[60vw] truncate items-center gap-2 rounded-full px-3 py-1.5 font-mono text-[11px] text-[#F4F4F5] sm:left-6 sm:top-5 sm:px-3.5">
                  <span>原图</span>
                  {item.width && item.height && (
                    <span>
                      · {item.width} × {item.height}
                    </span>
                  )}
                  {item.fileSize > 0 && <span>· {formatBytes(item.fileSize)}</span>}
                  {fileExt && <span>· {fileExt}</span>}
                </div>

                {/* Top-Right Stage Controls */}
                <div className="absolute right-3 top-3 z-10 flex items-center gap-2 sm:right-6 sm:top-5">
                  {item.mediaType === "image" && !mediaFailed && (
                    <button
                      type="button"
                      onClick={() => setZoomed((z) => !z)}
                      className="frost-pill flex h-8.5 items-center gap-1.5 rounded-full px-3 font-mono text-[11px] text-[#F4F4F5] cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white/70"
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
                    key={item.id}
                    initial={{ opacity: 0, scale: 0.98 }}
                    animate={{ opacity: 1, scale: 1 }}
                    transition={{ duration: 0.22, ease: [0.16, 1, 0.3, 1] }}
                    className={cn(
                      "flex items-center justify-center",
                      zoomed ? "min-w-max cursor-zoom-out" : "max-h-full max-w-full",
                    )}
                    onClick={
                      item.mediaType === "image" && !mediaFailed
                        ? () => setFullscreen(true)
                        : undefined
                    }
                  >
                  {mediaFailed ? (
                    <div className="flex flex-col items-center gap-3 rounded-2xl border border-[#DADADB]/20 bg-[#121214] px-10 py-12 text-[#8A8A92]">
                      <ImageOff className="h-8 w-8" aria-hidden="true" />
                      <span className="text-sm">
                        {item.mediaType === "video" ? "视频加载失败" : "图片加载失败"}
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
                  ) : item.mediaType === "video" ? (
                    <video
                      key={`${item.id}-${retryNonce}`}
                      src={resolveGalleryAssetUrl(item.filePath)}
                      poster={item.thumbPath ? resolveGalleryAssetUrl(item.thumbPath) : undefined}
                      controls
                      autoPlay
                      muted
                      loop
                      playsInline
                      onError={() => setMediaFailed(true)}
                      className="max-h-[52dvh] max-w-full rounded-2xl border border-[#DADADB]/20 shadow-[0_28px_72px_rgba(0,0,0,0.85)] lg:max-h-[84vh]"
                    />
                  ) : (
                    <img
                      key={`${item.id}-${retryNonce}`}
                      src={resolveGalleryAssetUrl(item.filePath)}
                      alt={altText}
                      onError={() => setMediaFailed(true)}
                      className={cn(
                        "rounded-2xl border border-[#DADADB]/20 shadow-[0_28px_72px_rgba(0,0,0,0.85)] transition-opacity duration-300",
                        zoomed
                          ? "max-h-none max-w-none"
                          : "max-h-[52dvh] max-w-full object-contain cursor-zoom-in lg:max-h-[84vh]",
                      )}
                    />
                  )}
                  </motion.div>
                  <div className="mt-3 flex items-center gap-2">
                    <button
                      type="button"
                      aria-label="上一件作品"
                      onClick={onPrev}
                      disabled={!hasPrev}
                      className="frost-pill flex h-10 w-10 items-center justify-center rounded-full text-[#F4F4F5] transition-transform hover:scale-105 cursor-pointer disabled:pointer-events-none disabled:opacity-25"
                    >
                      <ChevronLeft className="h-5 w-5" />
                    </button>
                    <button
                      type="button"
                      aria-label="下一件作品"
                      onClick={onNext}
                      disabled={!hasNext}
                      className="frost-pill flex h-10 w-10 items-center justify-center rounded-full text-[#F4F4F5] transition-transform hover:scale-105 cursor-pointer disabled:pointer-events-none disabled:opacity-25"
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
                <div className="frost-panel flex h-full max-h-[44dvh] flex-col overflow-hidden rounded-[20px] lg:max-h-full">
                  {/* HUD Header */}
                  <div className="flex items-center justify-between border-b border-border px-5 py-4">
                    <div className="min-w-0">
                      <div className="truncate font-mono text-[15px] font-semibold tracking-[0.04em] text-foreground">
                        {formatModelDisplayName(item.model)}
                      </div>
                    </div>
                    <div className="flex shrink-0 items-center gap-2">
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
                      {!IS_SHOWCASE_MODE ? (
                        <>
                          <Button variant="default" size="sm" className="flex-1" onClick={() => onRemix(item)}>
                            <Sparkles className="h-3.5 w-3.5" />
                            再创作
                          </Button>
                          {item.mediaType === "image" && (
                            <Button
                              variant="frost"
                              size="sm"
                              className="flex-1"
                              onClick={() => onAnimateAsFirstFrame(item)}
                            >
                              <Film className="h-3.5 w-3.5" />
                              图生视频
                            </Button>
                          )}
                          <Button variant="frost" size="icon-sm" asChild title="下载原文件">
                            <a
                              href={resolveGalleryAssetUrl(item.filePath)}
                              download={item.filePath.split("/").pop()}
                            >
                              <Download className="h-3.5 w-3.5" />
                            </a>
                          </Button>
                          <Button
                            variant="frost"
                            size="icon-sm"
                            aria-label="删除作品"
                            title="删除作品"
                            onClick={() => onDelete(item)}
                            className="hover:text-rose-300"
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                          </Button>
                        </>
                      ) : (
                        <>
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
                              href={resolveGalleryAssetUrl(item.filePath)}
                              download={item.filePath.split("/").pop()}
                            >
                              <Download className="h-3.5 w-3.5" />
                              下载
                            </a>
                          </Button>
                        </>
                      )}
                    </div>

                    {/* Prompt Section */}
                    <div className="space-y-2">
                      <div className="text-xs font-medium text-muted-foreground">提示词</div>
                      <p className="frost-track rounded-xl p-3.5 text-[13px] leading-relaxed text-foreground whitespace-pre-wrap">
                        {item.prompt}
                      </p>
                    </div>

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
                className="frost-pill absolute right-4 top-4 z-10 flex h-10 w-10 items-center justify-center rounded-full text-[#F4F4F5] cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white/70 sm:right-6 sm:top-6"
              >
                <X className="h-5 w-5" />
              </button>
              <img
                src={resolveGalleryAssetUrl(item.filePath)}
                alt={altText}
                className="h-full w-full object-contain p-2 sm:p-8"
              />
            </div>
          )}
        </DialogPrimitive.Content>
      </DialogPrimitive.Portal>
    </DialogPrimitive.Root>
  );
}

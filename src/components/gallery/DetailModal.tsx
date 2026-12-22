import {
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  Copy,
  Download,
  Film,
  Heart,
  RotateCcw,
  Sparkles,
  Trash2,
  X,
  ZoomIn,
  ZoomOut,
} from "lucide-react";
import { AnimatePresence, motion } from "motion/react";
import { useEffect, useState } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { PROVIDER_META } from "@/config/models";
import {
  cn,
  formatBytes,
  formatDate,
  formatDuration,
  formatModelDisplayName,
} from "@/lib/utils";
import { IS_SHOWCASE_MODE, resolveGalleryAssetUrl } from "@/services/api";
import type { GalleryItem } from "@/types";

interface DetailModalProps {
  item: GalleryItem | null;
  currentIndex: number;
  totalCount: number;
  hasPrev: boolean;
  hasNext: boolean;
  onClose: () => void;
  onPrev: () => void;
  onNext: () => void;
  onToggleFavorite: (item: GalleryItem) => void;
  onRemix: (item: GalleryItem) => void;
  onAnimateAsFirstFrame: (item: GalleryItem) => void;
  onTrash: (item: GalleryItem) => void;
  onRestore: (item: GalleryItem) => void;
  onDeleteForever: (item: GalleryItem) => void;
}

const MODE_LABELS: Record<GalleryItem["mode"], string> = {
  "text-to-image": "文生图",
  "image-to-image": "图生图",
  "text-to-video": "文生视频",
  "image-to-video": "图生视频",
};

export function DetailModal({
  item,
  currentIndex,
  totalCount,
  hasPrev,
  hasNext,
  onClose,
  onPrev,
  onNext,
  onToggleFavorite,
  onRemix,
  onAnimateAsFirstFrame,
  onTrash,
  onRestore,
  onDeleteForever,
}: DetailModalProps) {
  const [zoomed, setZoomed] = useState(false);
  const [showRaw, setShowRaw] = useState(false);

  useEffect(() => {
    setZoomed(false);
    setShowRaw(false);
  }, [item?.id]);

  useEffect(() => {
    if (!item) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
      if (e.key === "ArrowLeft" && hasPrev) onPrev();
      if (e.key === "ArrowRight" && hasNext) onNext();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [item, hasPrev, hasNext, onClose, onPrev, onNext]);

  const copyText = async (text: string) => {
    try {
      await navigator.clipboard.writeText(text);
      toast.success("已复制到剪贴板");
    } catch {
      toast.error("复制失败");
    }
  };

  const fileExt = item?.filePath.split(".").pop()?.toUpperCase() || "";

  return (
    <AnimatePresence>
      {item && (
        <motion.div
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: 0.22 }}
          className="fixed inset-0 z-50 flex flex-col bg-[#050507]/96 backdrop-blur-2xl lg:flex-row"
          onClick={onClose}
        >
          {/* Left Darkroom Stage: Always Displays 100% ORIGINAL Full-Resolution Asset */}
          <div
            onClick={(e) => e.stopPropagation()}
            className="relative flex min-h-[46vh] flex-1 items-center justify-center overflow-auto p-6 sm:p-10"
          >
            {/* Top-Left Original Spec Pill */}
            <div className="frost-pill pointer-events-none absolute left-6 top-5 z-10 flex items-center gap-2 rounded-full px-3.5 py-1.5 font-mono text-[11px] text-[#F4F4F5]">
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
            <div className="absolute right-6 top-5 z-10 flex items-center gap-2">
              {item.mediaType === "image" && (
                <button
                  type="button"
                  onClick={() => setZoomed((z) => !z)}
                  className="frost-pill flex h-8.5 items-center gap-1.5 rounded-full px-3 font-mono text-[11px] text-[#F4F4F5] cursor-pointer"
                >
                  {zoomed ? <ZoomOut className="h-3.5 w-3.5" /> : <ZoomIn className="h-3.5 w-3.5" />}
                  <span>{zoomed ? "适应" : "100%"}</span>
                </button>
              )}
              <button
                type="button"
                aria-label="关闭原画灯箱"
                onClick={onClose}
                className="frost-pill flex h-8.5 w-8.5 items-center justify-center rounded-full text-[#F4F4F5] cursor-pointer"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            {/* Prev / Next Floating Circular Arrows */}
            {hasPrev && (
              <button
                type="button"
                aria-label="上一件作品"
                onClick={onPrev}
                className="frost-pill absolute left-6 top-1/2 z-10 flex h-10 w-10 -translate-y-1/2 items-center justify-center rounded-full text-[#F4F4F5] transition-transform hover:scale-105 cursor-pointer"
              >
                <ChevronLeft className="h-5 w-5" />
              </button>
            )}
            {hasNext && (
              <button
                type="button"
                aria-label="下一件作品"
                onClick={onNext}
                className="frost-pill absolute right-6 top-1/2 z-10 flex h-10 w-10 -translate-y-1/2 items-center justify-center rounded-full text-[#F4F4F5] transition-transform hover:scale-105 cursor-pointer"
              >
                <ChevronRight className="h-5 w-5" />
              </button>
            )}

            {/* Shared-Element Full-Resolution Media */}
            <motion.div
              layoutId={`media-${item.id}`}
              className={cn(
                "flex items-center justify-center",
                zoomed ? "min-w-max cursor-zoom-out" : "max-h-full max-w-full",
              )}
              onClick={item.mediaType === "image" ? () => setZoomed((z) => !z) : undefined}
            >
              {item.mediaType === "video" ? (
                <video
                  key={item.id}
                  src={resolveGalleryAssetUrl(item.filePath)}
                  poster={item.thumbPath ? resolveGalleryAssetUrl(item.thumbPath) : undefined}
                  controls
                  autoPlay
                  loop
                  playsInline
                  className="max-h-[84vh] max-w-full rounded-2xl border border-[#DADADB]/20 shadow-[0_28px_72px_rgba(0,0,0,0.85)]"
                />
              ) : (
                <img
                  src={resolveGalleryAssetUrl(item.filePath)}
                  alt={item.prompt}
                  className={cn(
                    "rounded-2xl border border-[#DADADB]/20 shadow-[0_28px_72px_rgba(0,0,0,0.85)] transition-all duration-300",
                    zoomed
                      ? "max-h-none max-w-none"
                      : "max-h-[84vh] max-w-full object-contain cursor-zoom-in",
                  )}
                />
              )}
            </motion.div>

            {/* Bottom Keyboard Counter Pill */}
            <div className="frost-pill pointer-events-none absolute bottom-5 left-1/2 hidden -translate-x-1/2 rounded-full px-3.5 py-1.5 text-[11px] text-[#DADADB]/85 sm:block">
              {currentIndex + 1} / {totalCount} · ← → 切换作品 · Esc 关闭
            </div>
          </div>

          {/* Right Detached Floating Frosted Glass HUD Panel */}
          <aside
            onClick={(e) => e.stopPropagation()}
            className="p-3 lg:w-[416px] lg:p-4 lg:pl-0"
          >
            <div className="frost-panel flex h-full max-h-[50vh] flex-col overflow-hidden rounded-[20px] lg:max-h-full">
              {/* HUD Header */}
              <div className="flex items-center justify-between border-b border-border px-5 py-4">
                <div className="min-w-0">
                  <div className="truncate font-mono text-[15px] font-semibold tracking-[0.04em] text-foreground">
                    {formatModelDisplayName(item.model)}
                  </div>
                  <div className="mt-0.5 truncate text-[11px] text-muted-foreground">
                    {PROVIDER_META[item.provider]?.name ?? item.provider} · {item.model}
                  </div>
                </div>
                {!IS_SHOWCASE_MODE && !item.trashed && (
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
                )}
              </div>

              {/* Scrollable Inspector Body */}
              <div className="flex-1 space-y-5 overflow-y-auto px-5 py-4">
                {/* Action Row */}
                <div className="flex flex-wrap items-center gap-2">
                  {!IS_SHOWCASE_MODE && !item.trashed ? (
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
                        title="移入回收站"
                        onClick={() => onTrash(item)}
                        className="hover:text-rose-300"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </Button>
                    </>
                  ) : !IS_SHOWCASE_MODE && item.trashed ? (
                    <>
                      <Button variant="default" size="sm" className="flex-1" onClick={() => onRestore(item)}>
                        <RotateCcw className="h-3.5 w-3.5" />
                        恢复作品
                      </Button>
                      <Button variant="danger" size="sm" onClick={() => onDeleteForever(item)}>
                        <Trash2 className="h-3.5 w-3.5" />
                        彻底删除
                      </Button>
                    </>
                  ) : (
                    <>
                      <Button variant="default" size="sm" className="flex-1" asChild>
                        <a
                          href={resolveGalleryAssetUrl(item.filePath)}
                          download={item.filePath.split("/").pop()}
                        >
                          <Download className="h-3.5 w-3.5" />
                          下载无损原文件
                        </a>
                      </Button>
                      <Button variant="frost" size="sm" onClick={() => void copyText(item.prompt)}>
                        <Copy className="h-3.5 w-3.5" />
                        复制提示词
                      </Button>
                    </>
                  )}
                </div>

                {/* Prompt Section */}
                <div className="space-y-2">
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-medium text-muted-foreground">提示词</span>
                    <button
                      type="button"
                      onClick={() => void copyText(item.prompt)}
                      className="flex items-center gap-1 rounded-full px-2 py-0.5 text-[11px] text-muted-foreground transition-colors hover:bg-[#DADADB]/12 hover:text-foreground cursor-pointer"
                    >
                      <Copy className="h-3 w-3" />
                      复制
                    </button>
                  </div>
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

                {/* Structured Spec Table */}
                <div className="space-y-2">
                  <div className="text-xs font-medium text-muted-foreground">生成信息</div>
                  <div className="frost-track divide-y divide-border overflow-hidden rounded-xl text-xs">
                    <div className="flex items-center justify-between px-3.5 py-2.5">
                      <span className="text-muted-foreground">创作模式</span>
                      <span className="font-medium text-foreground">{MODE_LABELS[item.mode]}</span>
                    </div>
                    <div className="flex items-center justify-between px-3.5 py-2.5">
                      <span className="text-muted-foreground">分辨率</span>
                      <span className="font-mono text-[11px] text-foreground">
                        {item.width && item.height ? `${item.width} × ${item.height}` : "—"}
                      </span>
                    </div>
                    <div className="flex items-center justify-between px-3.5 py-2.5">
                      <span className="text-muted-foreground">生成耗时</span>
                      <span className="font-mono text-[11px] text-foreground">
                        {formatDuration(item.durationMs)}
                      </span>
                    </div>
                    {item.usage && (
                      <div className="flex items-center justify-between px-3.5 py-2.5">
                        <span className="text-muted-foreground">用量记录</span>
                        <span className="font-mono text-[11px] text-foreground">
                          {[
                            item.usage.totalTokens ? `${item.usage.totalTokens} tokens` : null,
                            item.usage.imageCount ? `${item.usage.imageCount} 张` : null,
                            item.usage.videoDurationSec ? `${item.usage.videoDurationSec}s` : null,
                          ]
                            .filter(Boolean)
                            .join(" · ") || "—"}
                        </span>
                      </div>
                    )}
                    {item.seed !== undefined && (
                      <div className="flex items-center justify-between px-3.5 py-2.5">
                        <span className="text-muted-foreground">随机种子</span>
                        <span className="font-mono text-[11px] text-foreground">{item.seed}</span>
                      </div>
                    )}
                    <div className="flex items-center justify-between px-3.5 py-2.5">
                      <span className="text-muted-foreground">创建时间</span>
                      <span className="font-mono text-[11px] text-foreground">
                        {formatDate(item.createdAt)}
                      </span>
                    </div>
                  </div>
                </div>

                {/* Parameters Pills */}
                {item.params && Object.keys(item.params).length > 0 && (
                  <div className="space-y-2">
                    <div className="text-xs font-medium text-muted-foreground">生成参数</div>
                    <div className="flex flex-wrap gap-1.5">
                      {Object.entries(item.params).map(([k, v]) => (
                        <span
                          key={k}
                          className="frost-track rounded-full px-2.5 py-1 font-mono text-[11px] text-foreground/90"
                        >
                          <span className="text-muted-foreground">{k}:</span> {String(v)}
                        </span>
                      ))}
                    </div>
                  </div>
                )}

                {/* References */}
                {item.references && item.references.length > 0 && (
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

                {/* Collapsible Raw Request / Response */}
                {(item.rawRequest || item.rawResponse) && (
                  <div className="border-t border-border pt-2">
                    <button
                      type="button"
                      onClick={() => setShowRaw((s) => !s)}
                      className="flex w-full items-center justify-between py-2 text-xs font-medium text-foreground/85 hover:text-foreground cursor-pointer"
                    >
                      <span>原始请求与响应数据</span>
                      <ChevronDown
                        className={cn("h-4 w-4 transition-transform", showRaw && "rotate-180")}
                      />
                    </button>
                    {showRaw && (
                      <div className="space-y-3 pb-2">
                        {item.rawRequest && (
                          <pre className="max-h-44 overflow-auto rounded-xl border border-border bg-[#080808]/65 p-3 font-mono text-[10px] leading-relaxed text-foreground/80">
                            {JSON.stringify(item.rawRequest, null, 2)}
                          </pre>
                        )}
                        {item.rawResponse && (
                          <pre className="max-h-44 overflow-auto rounded-xl border border-border bg-[#080808]/65 p-3 font-mono text-[10px] leading-relaxed text-foreground/80">
                            {JSON.stringify(item.rawResponse, null, 2)}
                          </pre>
                        )}
                      </div>
                    )}
                  </div>
                )}
              </div>
            </div>
          </aside>
        </motion.div>
      )}
    </AnimatePresence>
  );
}

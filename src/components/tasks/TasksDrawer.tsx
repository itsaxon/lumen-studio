import { AlertTriangle, CheckCircle2, Clock, Loader2, RotateCcw, Trash2, X } from "lucide-react";
import { AnimatePresence, motion } from "motion/react";
import { useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { useShallow } from "zustand/react/shallow";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { formatDate, formatElapsedClock, formatModelDisplayName } from "@/lib/utils";
import { useStudioStore } from "@/store/useStudioStore";
import { useTaskStore } from "@/store/useTaskStore";
import type { GenerationTask } from "@/types";

interface TasksDrawerProps {
  onRetry: (task: GenerationTask) => void;
  onDismiss: (id: string) => void;
  onClearDone: () => void;
  onOpenItem: (id: string) => void;
}

const STATUS_LABELS: Record<GenerationTask["status"], string> = {
  queued: "生成中",
  submitting: "生成中",
  polling: "生成中",
  downloading: "生成中",
  succeeded: "已完成",
  failed: "失败",
  cancelled: "已取消",
};

export function TasksDrawer({ onRetry, onDismiss, onClearDone, onOpenItem }: TasksDrawerProps) {
  const { tasksDrawerOpen, setTasksDrawerOpen } = useStudioStore(
    useShallow((s) => ({
      tasksDrawerOpen: s.tasksDrawerOpen,
      setTasksDrawerOpen: s.setTasksDrawerOpen,
    })),
  );
  const tasks = useTaskStore((s) => s.tasks);
  const asideRef = useRef<HTMLElement | null>(null);
  const hasActiveTasks = tasks.some(
    (tk) =>
      tk.status === "queued" ||
      tk.status === "submitting" ||
      tk.status === "polling" ||
      tk.status === "downloading",
  );
  const [nowMs, setNowMs] = useState(() => Date.now());

  useEffect(() => {
    if (!tasksDrawerOpen || !hasActiveTasks) return;
    setNowMs(Date.now());
    const id = window.setInterval(() => setNowMs(Date.now()), 1000);
    return () => window.clearInterval(id);
  }, [tasksDrawerOpen, hasActiveTasks]);

  // Dialog semantics for the custom drawer: Esc closes, Tab is trapped inside,
  // focus moves in on open and returns to the trigger on close.
  useEffect(() => {
    if (!tasksDrawerOpen) return;
    const aside = asideRef.current;
    const previous = document.activeElement instanceof HTMLElement ? document.activeElement : null;

    const focusables = () =>
      Array.from(
        aside?.querySelectorAll<HTMLElement>(
          'button, [href], input, select, textarea, [tabindex]:not([tabindex="-1"])',
        ) ?? [],
      ).filter((el) => !el.hasAttribute("disabled"));

    (focusables()[0] ?? aside)?.focus();

    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        e.stopPropagation();
        setTasksDrawerOpen(false);
        return;
      }
      if (e.key !== "Tab" || !aside) return;
      const list = focusables();
      if (list.length === 0) return;
      const first = list[0]!;
      const last = list[list.length - 1]!;
      const active = document.activeElement;
      if (e.shiftKey && (active === first || !aside.contains(active))) {
        e.preventDefault();
        last.focus();
      } else if (!e.shiftKey && (active === last || !aside.contains(active))) {
        e.preventDefault();
        first.focus();
      }
    };

    document.addEventListener("keydown", onKeyDown);
    return () => {
      document.removeEventListener("keydown", onKeyDown);
      const active = document.activeElement;
      if (aside && (active === document.body || aside.contains(active))) {
        previous?.focus();
      }
    };
  }, [tasksDrawerOpen, setTasksDrawerOpen]);

  const drawer = (
    <AnimatePresence>
      {tasksDrawerOpen && (
        <motion.div
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          data-lenis-prevent
          className="fixed inset-0 z-50 flex justify-end bg-[#050507]/70 p-2 pt-[max(0.5rem,env(safe-area-inset-top))] pb-[max(0.5rem,env(safe-area-inset-bottom))] backdrop-blur-md sm:p-4"
          onClick={() => setTasksDrawerOpen(false)}
        >
          <motion.aside
            ref={asideRef}
            role="dialog"
            aria-modal="true"
            aria-label="任务队列"
            tabIndex={-1}
            initial={{ x: "100%" }}
            animate={{ x: 0 }}
            exit={{ x: "100%" }}
            transition={{ type: "spring", stiffness: 360, damping: 34 }}
            onClick={(e) => e.stopPropagation()}
            className="frost-panel flex h-full w-full max-w-md flex-col overflow-hidden rounded-[18px] sm:rounded-[22px]"
          >
            <div className="flex items-center justify-between gap-3 border-b border-border px-5 py-4">
              <h2 className="min-w-0 truncate font-brand text-sm font-semibold text-foreground">
                任务队列
              </h2>
              <div className="flex shrink-0 items-center gap-1.5">
                {tasks.some((tk) => tk.status === "succeeded" || tk.status === "failed") && (
                  <Button variant="ghost" size="sm" onClick={onClearDone}>
                    清理已完成
                  </Button>
                )}
                <button
                  type="button"
                  aria-label="关闭任务队列"
                  onClick={() => setTasksDrawerOpen(false)}
                  className="frost-pill flex h-8 w-8 items-center justify-center rounded-full text-foreground/80 cursor-pointer"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>
            </div>

            <div
              data-lenis-prevent
              className="flex-1 space-y-2.5 overflow-y-auto overscroll-contain p-4"
            >
              {tasks.length === 0 ? (
                <div className="flex h-52 flex-col items-center justify-center text-center text-xs text-muted-foreground">
                  <Clock className="mb-2.5 h-6 w-6 opacity-50" />
                  <span>当前没有进行中或历史任务</span>
                </div>
              ) : (
                tasks.map((task) => {
                  const isActive =
                    task.status === "queued" ||
                    task.status === "submitting" ||
                    task.status === "polling" ||
                    task.status === "downloading";

                  return (
                    <div key={task.id} className="frost-track space-y-2.5 rounded-2xl p-3.5">
                      <div className="flex items-start justify-between gap-2">
                        <div className="flex flex-wrap items-center gap-1.5">
                          {isActive && (
                            <Loader2 className="h-3.5 w-3.5 animate-spin text-[#47C86D]" />
                          )}
                          {task.status === "succeeded" && (
                            <CheckCircle2 className="h-3.5 w-3.5 text-[#47C86D]" />
                          )}
                          {task.status === "failed" && (
                            <AlertTriangle className="h-3.5 w-3.5 text-rose-400" />
                          )}
                          <Badge
                            variant={
                              task.status === "succeeded"
                                ? "success"
                                : task.status === "failed"
                                  ? "danger"
                                  : "default"
                            }
                          >
                            {STATUS_LABELS[task.status]}
                          </Badge>
                          <span className="font-mono text-[10px] tracking-[0.04em] text-muted-foreground">
                            {formatModelDisplayName(task.model)}
                          </span>
                        </div>
                        <button
                          type="button"
                          aria-label="删除任务记录"
                          onClick={() => onDismiss(task.id)}
                          className="text-muted-foreground hover:text-foreground cursor-pointer"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      </div>

                      <p className="line-clamp-2 text-xs leading-relaxed text-foreground/90">
                        {task.prompt}
                      </p>

                      {task.error && (
                        <div className="rounded-xl border border-rose-400/25 bg-rose-500/12 p-2.5 font-mono text-[11px] text-rose-200">
                          {task.error}
                        </div>
                      )}

                      <div className="flex items-center justify-between text-[10px] text-muted-foreground">
                        <span className="font-mono">{formatDate(task.createdAt)}</span>
                        <div className="flex items-center gap-1.5">
                          {isActive && (
                            <span className="font-mono tabular-nums text-foreground/70">
                              已耗时{" "}
                              {formatElapsedClock(
                                Math.max(
                                  0,
                                  Math.floor(
                                    (nowMs - Date.parse(task.startedAt || task.createdAt)) / 1000,
                                  ),
                                ),
                              )}
                            </span>
                          )}
                          {task.status === "failed" && (
                            <Button
                              variant="frost"
                              size="sm"
                              className="h-6.5 px-2.5 text-[11px]"
                              onClick={() => onRetry(task)}
                            >
                              <RotateCcw className="h-3 w-3" />
                              重试
                            </Button>
                          )}
                          {task.status === "succeeded" && task.resultIds?.[0] && (
                            <Button
                              variant="default"
                              size="sm"
                              className="h-6.5 px-3 text-[11px]"
                              onClick={() => {
                                onOpenItem(task.resultIds![0]!);
                                setTasksDrawerOpen(false);
                              }}
                            >
                              查看原画
                            </Button>
                          )}
                        </div>
                      </div>
                    </div>
                  );
                })
              )}
            </div>
          </motion.aside>
        </motion.div>
      )}
    </AnimatePresence>
  );

  if (typeof document === "undefined") return drawer;
  return createPortal(drawer, document.body);
}

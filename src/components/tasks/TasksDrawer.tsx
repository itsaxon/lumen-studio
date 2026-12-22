import { AlertTriangle, CheckCircle2, Clock, Loader2, RotateCcw, Trash2, X } from "lucide-react";
import { AnimatePresence, motion } from "motion/react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { formatDate, formatModelDisplayName } from "@/lib/utils";
import { useTaskStore } from "@/services/taskRunner";
import { useStudioStore } from "@/store/useStudioStore";
import type { GenerationTask } from "@/types";

interface TasksDrawerProps {
  onRetry: (task: GenerationTask) => void;
  onDismiss: (id: string) => void;
  onClearDone: () => void;
  onOpenItem: (id: string) => void;
}

const STATUS_LABELS: Record<GenerationTask["status"], string> = {
  queued: "排队中",
  submitting: "提交中",
  polling: "云端生成中",
  downloading: "下载落盘中",
  succeeded: "已完成",
  failed: "失败",
};

export function TasksDrawer({ onRetry, onDismiss, onClearDone, onOpenItem }: TasksDrawerProps) {
  const { tasksDrawerOpen, setTasksDrawerOpen } = useStudioStore();
  const tasks = useTaskStore((s) => s.tasks);

  return (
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
            initial={{ x: "100%" }}
            animate={{ x: 0 }}
            exit={{ x: "100%" }}
            transition={{ type: "spring", stiffness: 360, damping: 34 }}
            onClick={(e) => e.stopPropagation()}
            className="frost-panel flex h-full w-full max-w-md flex-col overflow-hidden rounded-[18px] sm:rounded-[22px]"
          >
            <div className="flex items-center justify-between border-b border-border px-5 py-4">
              <div>
                <h2 className="font-brand text-sm font-semibold text-foreground">任务队列</h2>
                <p className="font-mono text-[11px] text-muted-foreground">
                  ./gallery/.tasks.json · 刷新自动续传
                </p>
              </div>
              <div className="flex items-center gap-1.5">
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

            <div data-lenis-prevent className="flex-1 space-y-2.5 overflow-y-auto overscroll-contain p-4">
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

                      {isActive && (
                        <div className="h-1 w-full overflow-hidden rounded-full bg-[#DADADB]/18">
                          <div
                            className="h-full rounded-full bg-[#47C86D] transition-all duration-500"
                            style={{ width: `${Math.max(8, task.progress)}%` }}
                          />
                        </div>
                      )}

                      {task.error && (
                        <div className="rounded-xl border border-rose-400/25 bg-rose-500/12 p-2.5 font-mono text-[11px] text-rose-200">
                          {task.error}
                        </div>
                      )}

                      <div className="flex items-center justify-between text-[10px] text-muted-foreground">
                        <span className="font-mono">{formatDate(task.createdAt)}</span>
                        <div className="flex items-center gap-1.5">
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
}

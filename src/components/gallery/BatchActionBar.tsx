import { Trash2 } from "lucide-react";
import { useEffect, useState } from "react";
import { cn } from "@/lib/utils";
import { useStudioStore } from "@/store/useStudioStore";

interface BatchActionBarProps {
  visibleIds: string[];
  onBatchDelete: (ids: string[]) => Promise<void>;
}

/**
 * Floating frosted capsule bar that replaces the bottom PromptComposer while
 * multi-select mode is active in local Studio mode.
 */
export function BatchActionBar({ visibleIds, onBatchDelete }: BatchActionBarProps) {
  const selectedIds = useStudioStore((s) => s.selectedIds);
  const setSelectedIds = useStudioStore((s) => s.setSelectedIds);
  const clearSelection = useStudioStore((s) => s.clearSelection);

  const [confirming, setConfirming] = useState(false);
  const [deleting, setDeleting] = useState(false);

  const selectedCount = selectedIds.length;
  const allSelected = visibleIds.length > 0 && selectedCount >= visibleIds.length;

  // Any change in selection count resets the two-step delete confirmation.
  useEffect(() => {
    setConfirming(false);
  }, [selectedCount]);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (deleting) return;
      const target = e.target as HTMLElement | null;
      const isEditable =
        target &&
        (target.tagName === "INPUT" ||
          target.tagName === "TEXTAREA" ||
          target.isContentEditable);

      if (e.key === "Escape") {
        if (confirming) {
          e.preventDefault();
          setConfirming(false);
        } else {
          e.preventDefault();
          clearSelection();
        }
        return;
      }

      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "a" && !isEditable) {
        if (visibleIds.length === 0) return;
        e.preventDefault();
        setSelectedIds(visibleIds);
      }
    };

    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [clearSelection, confirming, deleting, setSelectedIds, visibleIds]);

  const handleToggleSelectAll = () => {
    if (deleting || visibleIds.length === 0) return;
    setConfirming(false);
    setSelectedIds(allSelected ? [] : visibleIds);
  };

  const handleDeleteClick = async () => {
    if (deleting || selectedCount === 0) return;
    if (!confirming) {
      setConfirming(true);
      return;
    }
    setDeleting(true);
    try {
      await onBatchDelete(selectedIds);
    } finally {
      setDeleting(false);
      setConfirming(false);
    }
  };

  return (
    <div
      data-testid="batch-action-bar"
      className="pointer-events-none fixed inset-x-0 bottom-0 z-30 flex justify-center bg-gradient-to-t from-background via-background/82 to-transparent px-3 pt-10 pb-[max(1.25rem,env(safe-area-inset-bottom))] sm:px-6 sm:pb-6"
      style={{ bottom: "var(--vv-bottom, 0px)" }}
    >
      <div
        role="toolbar"
        aria-label="批量操作栏"
        className="frost-bar pointer-events-auto flex max-w-full flex-wrap items-center justify-center gap-1.5 rounded-full px-3 py-2 sm:gap-2 sm:px-4"
      >
        <span className="px-1.5 text-xs text-foreground/90 whitespace-nowrap">
          已选 <strong className="font-mono font-semibold tabular-nums">{selectedCount}</strong> 项
        </span>

        <span aria-hidden="true" className="h-4 w-px bg-border" />

        <button
          type="button"
          disabled={deleting || visibleIds.length === 0}
          onClick={handleToggleSelectAll}
          className="frost-pill h-8 rounded-full px-3 text-xs font-medium text-foreground/85 transition-colors hover:text-foreground cursor-pointer disabled:opacity-45 disabled:cursor-not-allowed"
        >
          {allSelected ? "取消全选" : "全选"}
        </button>

        <button
          type="button"
          disabled={deleting || selectedCount === 0}
          onClick={() => void handleDeleteClick()}
          className={cn(
            "inline-flex h-8 items-center gap-1.5 rounded-full px-3.5 text-xs transition-colors cursor-pointer disabled:opacity-45 disabled:cursor-not-allowed",
            confirming
              ? "bg-rose-500 font-semibold text-white shadow-[0_6px_18px_rgba(244,63,94,0.35)] hover:bg-rose-600"
              : "border border-rose-500/35 bg-rose-500/14 font-medium text-rose-500 hover:bg-rose-500 hover:text-white dark:text-rose-400 dark:hover:text-white",
          )}
        >
          <Trash2 className="h-3.5 w-3.5" />
          <span>
            {deleting
              ? "删除中…"
              : confirming
                ? `确认删除 ${selectedCount} 项`
                : selectedCount > 0
                  ? `删除 (${selectedCount})`
                  : "删除"}
          </span>
        </button>

        <button
          type="button"
          disabled={deleting}
          onClick={clearSelection}
          className="frost-pill h-8 rounded-full px-3 text-xs text-muted-foreground transition-colors hover:text-foreground cursor-pointer disabled:opacity-45 disabled:cursor-not-allowed"
        >
          取消
        </button>
      </div>
    </div>
  );
}

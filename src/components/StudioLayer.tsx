import { PromptComposer } from "@/components/composer/PromptComposer";
import { BatchActionBar } from "@/components/gallery/BatchActionBar";
import { ImportModal } from "@/components/import/ImportModal";
import { SettingsModal } from "@/components/settings/SettingsModal";
import { TasksDrawer } from "@/components/tasks/TasksDrawer";
import { useTaskRunner } from "@/services/taskRunner";
import { useStudioStore } from "@/store/useStudioStore";
import type { ModelConfig, ProviderStatus } from "@/types";

interface StudioLayerProps {
  models: ModelConfig[];
  providers: ProviderStatus[];
  visibleItemIds: string[];
  onOpenItem: (id: string) => void;
  onBatchDelete: (ids: string[]) => Promise<void>;
}

/**
 * Studio-only layer (composer + task runner + drawers), lazy-loaded so the
 * public showcase bundle never ships generation code or starts task polling.
 */
export default function StudioLayer({
  models,
  providers,
  visibleItemIds,
  onOpenItem,
  onBatchDelete,
}: StudioLayerProps) {
  const selectMode = useStudioStore((s) => s.selectMode);
  const { enqueueTasks, retryTask, dismissTask, clearDone } = useTaskRunner(models);

  return (
    <>
      {selectMode ? (
        <BatchActionBar visibleIds={visibleItemIds} onBatchDelete={onBatchDelete} />
      ) : (
        <PromptComposer models={models} providers={providers} onSubmitTasks={enqueueTasks} />
      )}

      <TasksDrawer
        onRetry={(tk) => void retryTask(tk)}
        onDismiss={(id) => void dismissTask(id)}
        onClearDone={() => void clearDone()}
        onOpenItem={onOpenItem}
      />

      <ImportModal models={models} />

      <SettingsModal providers={providers} />
    </>
  );
}

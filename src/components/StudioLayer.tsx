import { PromptComposer } from "@/components/composer/PromptComposer";
import { ImportModal } from "@/components/import/ImportModal";
import { SettingsModal } from "@/components/settings/SettingsModal";
import { TasksDrawer } from "@/components/tasks/TasksDrawer";
import { useTaskRunner } from "@/services/taskRunner";
import type { ModelConfig, ProviderStatus } from "@/types";

interface StudioLayerProps {
  models: ModelConfig[];
  providers: ProviderStatus[];
  onOpenItem: (id: string) => void;
}

/**
 * Studio-only layer (composer + task runner + drawers), lazy-loaded so the
 * public showcase bundle never ships generation code or starts task polling.
 */
export default function StudioLayer({ models, providers, onOpenItem }: StudioLayerProps) {
  const { enqueueTasks, retryTask, dismissTask, clearDone } = useTaskRunner(models);

  return (
    <>
      <PromptComposer models={models} providers={providers} onSubmitTasks={enqueueTasks} />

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

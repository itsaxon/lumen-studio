import { PromptComposer } from "@/components/composer/PromptComposer";
import { SettingsModal } from "@/components/settings/SettingsModal";
import { TasksDrawer } from "@/components/tasks/TasksDrawer";
import { useTaskRunner } from "@/services/taskRunner";
import type { ModelConfig, ProviderStatus, StorageStats } from "@/types";

interface StudioLayerProps {
  models: ModelConfig[];
  providers: ProviderStatus[];
  authorMode?: boolean;
  stats?: StorageStats;
  customModels: ModelConfig[];
  onSaveCustomModels: (models: ModelConfig[]) => Promise<void>;
  onRescan: () => Promise<void>;
  onImportZip: (file: File) => Promise<void>;
  onExportAllZip: () => Promise<void>;
  onOpenItem: (id: string) => void;
}

/**
 * Studio-only layer (composer + task runner + drawers), lazy-loaded so the
 * public showcase bundle never ships generation code or starts task polling.
 */
export default function StudioLayer({
  models,
  providers,
  authorMode = false,
  stats,
  customModels,
  onSaveCustomModels,
  onRescan,
  onImportZip,
  onExportAllZip,
  onOpenItem,
}: StudioLayerProps) {
  const { enqueueTasks, retryTask, dismissTask, clearDone } = useTaskRunner(models);

  return (
    <>
      <PromptComposer
        models={models}
        providers={providers}
        authorMode={authorMode}
        onSubmitTasks={enqueueTasks}
      />

      <TasksDrawer
        onRetry={(tk) => void retryTask(tk)}
        onDismiss={(id) => void dismissTask(id)}
        onClearDone={() => void clearDone()}
        onOpenItem={onOpenItem}
      />

      <SettingsModal
        providers={providers}
        stats={stats}
        customModels={customModels}
        onSaveCustomModels={onSaveCustomModels}
        onRescan={onRescan}
        onImportZip={onImportZip}
        onExportAllZip={onExportAllZip}
      />
    </>
  );
}

import { create } from "zustand";
import type { GenerationTask } from "@/types";

/**
 * Lightweight task store, split from the runner engine so shared UI
 * (GalleryGrid/TopBar) can read task state without pulling the provider
 * adapter and model catalog into the showcase bundle.
 */
interface TaskStoreState {
  tasks: GenerationTask[];
  hydrated: boolean;
  setTasks: (tasks: GenerationTask[]) => void;
  upsertLocalTask: (task: GenerationTask) => void;
}

export const useTaskStore = create<TaskStoreState>((set) => ({
  tasks: [],
  hydrated: false,
  setTasks: (tasks) => set({ tasks, hydrated: true }),
  upsertLocalTask: (task) =>
    set((s) => {
      const exists = s.tasks.some((t) => t.id === task.id);
      return {
        tasks: exists ? s.tasks.map((t) => (t.id === task.id ? task : t)) : [task, ...s.tasks],
      };
    }),
}));

export const TERMINAL_TASK_STATUSES = new Set(["succeeded", "failed", "cancelled"]);

export function isTerminalTaskStatus(status: GenerationTask["status"]): boolean {
  return TERMINAL_TASK_STATUSES.has(status);
}

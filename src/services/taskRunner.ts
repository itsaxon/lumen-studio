import { useQueryClient } from "@tanstack/react-query";
import { useCallback, useEffect, useRef } from "react";
import { toast } from "sonner";
import { create } from "zustand";
import {
  clearPersistedFinishedTasks,
  deletePersistedTask,
  fetchTasks,
  IS_SHOWCASE_MODE,
  persistTask,
  resolveGalleryAssetUrl,
  saveMediaToDisk,
  uploadVideoPoster,
} from "@/services/api";
import {
  type GeneratedMediaOutput,
  pollAsyncTask,
  submitGeneration,
} from "@/services/providerAdapter";
import { useStudioStore } from "@/store/useStudioStore";
import type { GenerationTask, ModelConfig, UsageInfo } from "@/types";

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

async function extractVideoPosterInBrowser(
  videoUrl: string,
): Promise<{ dataUrl: string; width: number; height: number; videoDuration: number } | null> {
  return new Promise((resolve) => {
    const video = document.createElement("video");
    video.crossOrigin = "anonymous";
    video.muted = true;
    video.playsInline = true;
    video.preload = "auto";
    video.src = videoUrl;

    const timeout = window.setTimeout(() => {
      cleanup();
      resolve(null);
    }, 15000);

    const cleanup = () => {
      window.clearTimeout(timeout);
      video.pause();
      video.removeAttribute("src");
      video.load();
    };

    video.addEventListener("loadeddata", () => {
      const targetTime = Math.min(0.4, (video.duration || 1) * 0.1);
      video.currentTime = Number.isFinite(targetTime) ? targetTime : 0;
    });

    video.addEventListener("seeked", () => {
      try {
        const w = video.videoWidth || 1280;
        const h = video.videoHeight || 720;
        const canvas = document.createElement("canvas");
        const scale = Math.min(1, 720 / Math.max(w, h));
        canvas.width = Math.max(1, Math.round(w * scale));
        canvas.height = Math.max(1, Math.round(h * scale));
        const ctx = canvas.getContext("2d");
        if (!ctx) {
          cleanup();
          resolve(null);
          return;
        }
        ctx.drawImage(video, 0, 0, canvas.width, canvas.height);
        const dataUrl = canvas.toDataURL("image/webp", 0.85);
        const duration = Number.isFinite(video.duration) ? video.duration : 0;
        cleanup();
        resolve({ dataUrl, width: w, height: h, videoDuration: duration });
      } catch {
        cleanup();
        resolve(null);
      }
    });

    video.addEventListener("error", () => {
      cleanup();
      resolve(null);
    });
  });
}

function sendDesktopNotification(title: string, body: string) {
  const enabled = useStudioStore.getState().notificationsEnabled;
  if (!enabled || typeof Notification === "undefined" || Notification.permission !== "granted") {
    return;
  }
  try {
    new Notification(title, { body, icon: "/logo-dark.png" });
  } catch {
    // ignore
  }
}

export function useTaskRunner(models: ModelConfig[]) {
  const queryClient = useQueryClient();
  const activePollers = useRef<Set<string>>(new Set());
  const modelsRef = useRef(models);
  modelsRef.current = models;

  const updateTask = useCallback(async (task: GenerationTask) => {
    const stamped = { ...task, updatedAt: new Date().toISOString() };
    useTaskStore.getState().upsertLocalTask(stamped);
    await persistTask(stamped).catch(() => {});
    return stamped;
  }, []);

  const finalizeOutputs = useCallback(
    async (
      task: GenerationTask,
      outputs: GeneratedMediaOutput[],
      meta: {
        usage?: UsageInfo;
        rawRequest?: Record<string, unknown>;
        rawResponse?: Record<string, unknown>;
        modelName?: string;
      },
    ) => {
      const downloading = await updateTask({ ...task, status: "downloading", progress: 88 });
      const started = task.startedAt
        ? new Date(task.startedAt).getTime()
        : new Date(task.createdAt).getTime();
      const durationMs = Math.max(0, Date.now() - started);
      const savedIds: string[] = [];

      for (const out of outputs) {
        const saved = await saveMediaToDisk({
          mediaType: task.mediaType,
          mode: task.mode,
          provider: task.provider,
          model: task.model,
          modelName: meta.modelName,
          prompt: task.prompt,
          negativePrompt: task.negativePrompt,
          params: task.params,
          seed: out.seed ?? (typeof task.params.seed === "number" ? task.params.seed : undefined),
          durationMs,
          isPrivate: false,
          albums: [],
          tags: [],
          references: task.references,
          usage: meta.usage,
          rawRequest: meta.rawRequest ?? task.rawRequest,
          rawResponse: meta.rawResponse,
          batchId: task.batchId,
          sourceUrl: out.sourceUrl,
          sourceBase64: out.sourceBase64,
          sourceMimeType: out.sourceMimeType,
        });
        savedIds.push(saved.id);

        if (saved.mediaType === "video") {
          const videoUrl = resolveGalleryAssetUrl(saved.filePath);
          const poster = await extractVideoPosterInBrowser(videoUrl);
          if (poster) {
            await uploadVideoPoster(saved.id, poster).catch(() => {});
          }
        }
      }

      await updateTask({
        ...downloading,
        status: "succeeded",
        progress: 100,
        completedAt: new Date().toISOString(),
        resultIds: savedIds,
      });

      await queryClient.invalidateQueries({ queryKey: ["gallery"] });
      toast.success("作品生成完成", {
        description: task.prompt.slice(0, 72),
      });
      sendDesktopNotification("作品生成完成", task.prompt.slice(0, 100));
    },
    [queryClient, updateTask],
  );

  const pollLoop = useCallback(
    async (task: GenerationTask) => {
      if (!task.remoteTaskId || activePollers.current.has(task.id)) return;
      activePollers.current.add(task.id);

      let current = task;
      const pollIntervalMs = task.provider === "volcengine-ark" ? 6000 : 10000;
      const modelMeta = modelsRef.current.find(
        (m) => m.provider === task.provider && m.id === task.model,
      );

      try {
        while (true) {
          await new Promise((r) => setTimeout(r, pollIntervalMs));
          const latest = useTaskStore.getState().tasks.find((t) => t.id === current.id);
          if (!latest || latest.status === "succeeded" || latest.status === "failed") {
            break;
          }

          try {
            const poll = await pollAsyncTask(current.provider, current.remoteTaskId!);
            if (poll.status === "succeeded" && poll.outputs) {
              await finalizeOutputs(current, poll.outputs, {
                usage: poll.usage,
                rawResponse: poll.rawResponse,
                modelName: modelMeta?.name,
              });
              break;
            }
            if (poll.status === "failed") {
              await updateTask({
                ...current,
                status: "failed",
                remoteStatus: poll.remoteStatus,
                error: poll.error || "生成失败",
              });
              toast.error(poll.error || "视频生成失败");
              break;
            }
            const nextProgress = Math.min(
              84,
              Math.max(poll.progress, (current.progress || 15) + 4),
            );
            current = await updateTask({
              ...current,
              status: "polling",
              remoteStatus: poll.remoteStatus,
              progress: nextProgress,
            });
          } catch (err) {
            const msg = err instanceof Error ? err.message : String(err);
            if (msg.startsWith("401:") || msg.startsWith("404:")) {
              await updateTask({ ...current, status: "failed", error: msg });
              toast.error(msg);
              break;
            }
          }
        }
      } finally {
        activePollers.current.delete(task.id);
      }
    },
    [finalizeOutputs, updateTask],
  );

  useEffect(() => {
    if (IS_SHOWCASE_MODE) return;
    let cancelled = false;
    void fetchTasks().then((tasks) => {
      if (cancelled) return;
      useTaskStore.getState().setTasks(tasks);
      for (const t of tasks) {
        if (t.status === "polling" && t.remoteTaskId) {
          void pollLoop(t);
        }
      }
    });
    return () => {
      cancelled = true;
    };
  }, [pollLoop]);

  const runTask = useCallback(
    async (task: GenerationTask) => {
      const modelConfig = modelsRef.current.find(
        (m) => m.provider === task.provider && m.id === task.model,
      );
      if (!modelConfig) {
        await updateTask({
          ...task,
          status: "failed",
          error: `未找到模型配置：${task.provider}/${task.model}`,
        });
        return;
      }

      const submitting = await updateTask({
        ...task,
        status: "submitting",
        progress: 12,
        startedAt: new Date().toISOString(),
        error: undefined,
      });

      try {
        const res = await submitGeneration(submitting, modelConfig);
        if (res.kind === "immediate") {
          await finalizeOutputs(submitting, res.outputs, {
            usage: res.usage,
            rawRequest: res.rawRequest,
            rawResponse: res.rawResponse,
            modelName: modelConfig.name,
          });
        } else {
          const polling = await updateTask({
            ...submitting,
            status: "polling",
            progress: 20,
            remoteTaskId: res.remoteTaskId,
            rawRequest: res.rawRequest,
          });
          void pollLoop(polling);
        }
      } catch (err) {
        const message = err instanceof Error ? err.message : String(err);
        await updateTask({
          ...submitting,
          status: "failed",
          error: message,
        });
        toast.error(message);
      }
    },
    [finalizeOutputs, pollLoop, updateTask],
  );

  const enqueueTasks = useCallback(
    async (newTasks: GenerationTask[]) => {
      for (const t of newTasks) {
        await updateTask(t);
      }
      for (const t of newTasks) {
        void runTask(t);
      }
    },
    [runTask, updateTask],
  );

  const retryTask = useCallback(
    async (task: GenerationTask) => {
      const reset: GenerationTask = {
        ...task,
        status: "queued",
        progress: 0,
        error: undefined,
        remoteTaskId: undefined,
        remoteStatus: undefined,
      };
      await runTask(reset);
    },
    [runTask],
  );

  const dismissTask = useCallback(async (id: string) => {
    const tasks = await deletePersistedTask(id);
    useTaskStore.getState().setTasks(tasks);
  }, []);

  const clearDone = useCallback(async () => {
    const tasks = await clearPersistedFinishedTasks();
    useTaskStore.getState().setTasks(tasks);
  }, []);

  return { enqueueTasks, retryTask, dismissTask, clearDone };
}

import { useQueryClient } from "@tanstack/react-query";
import { useCallback, useEffect } from "react";
import { toast } from "sonner";
import {
  clearPersistedFinishedTasks,
  deletePersistedTask,
  fetchTasks,
  IS_SHOWCASE_MODE,
  patchPersistedTask,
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
import { isTerminalTaskStatus, useTaskStore } from "@/store/useTaskStore";
import type { GenerationTask, ModelConfig, UsageInfo } from "@/types";

/** Max generations submitting/downloading at once; extra tasks wait in queue. */
const CONCURRENCY = 2;
/** Hard stop for a single remote generation (polling included). */
const POLL_DEADLINE_MS = 45 * 60 * 1000;
/** Consecutive transient poll errors (5xx/429/network) before giving up. */
const MAX_TRANSIENT_ERRORS = 5;
const PERSIST_TOAST_THROTTLE_MS = 30_000;

// Module-level engine state: survives re-renders and StrictMode double effects.
let modelCatalog: ModelConfig[] = [];
let galleryQueryClient: ReturnType<typeof useQueryClient> | null = null;
let initialized = false;
const submitControllers = new Map<string, AbortController>();
const pollControllers = new Map<string, AbortController>();
const pendingQueue: string[] = [];
let lastPersistToastAt = 0;

function findLocalTask(id: string): GenerationTask | undefined {
  return useTaskStore.getState().tasks.find((t) => t.id === id);
}

function isCancelled(id: string): boolean {
  return (
    submitControllers.get(id)?.signal.aborted === true ||
    pollControllers.get(id)?.signal.aborted === true
  );
}

/** Fatal upstream errors: retrying the same poll can never succeed. */
export function isFatalPollError(message: string): boolean {
  return (
    /^(400|401|403|404|410|422):/.test(message) || /^HTTP (400|401|403|404|410|422)\b/.test(message)
  );
}

function sleep(ms: number): Promise<void> {
  return new Promise((r) => setTimeout(r, ms));
}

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

async function updateTask(task: GenerationTask): Promise<GenerationTask> {
  const stamped = { ...task, updatedAt: new Date().toISOString() };
  useTaskStore.getState().upsertLocalTask(stamped);
  try {
    await persistTask(stamped);
  } catch (err) {
    // Persist failures must not silently lose durability — tell the user (throttled).
    const now = Date.now();
    if (now - lastPersistToastAt > PERSIST_TOAST_THROTTLE_MS) {
      lastPersistToastAt = now;
      toast.error("任务状态写入磁盘失败，刷新后可能无法恢复", {
        description: err instanceof Error ? err.message : String(err),
      });
    }
  }
  return stamped;
}

/**
 * Download + persist outputs. Idempotent across refresh/retry: resultIds are
 * persisted after every saved output, and already-saved outputs (stable
 * provider order) are skipped on re-entry. Each output is captured separately
 * so one bad file never duplicates or blocks the others.
 */
async function finalizeOutputs(
  task: GenerationTask,
  outputs: GeneratedMediaOutput[],
  meta: { usage?: UsageInfo; modelName?: string },
): Promise<void> {
  const downloading = await updateTask({ ...task, status: "downloading", progress: 88 });
  const started = task.startedAt
    ? new Date(task.startedAt).getTime()
    : new Date(task.createdAt).getTime();
  const durationMs = Math.max(0, Date.now() - started);
  const savedIds: string[] = [...(task.resultIds ?? [])];
  const skipCount = savedIds.length;
  const errors: string[] = [];

  for (let i = 0; i < outputs.length; i++) {
    if (i < skipCount) continue;
    const latest = findLocalTask(task.id);
    if (!latest || latest.status === "cancelled" || isCancelled(task.id)) return;
    const out = outputs[i]!;
    try {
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
        isPrivate: Boolean(task.isPrivate),
        albums: [],
        tags: [],
        references: task.references,
        usage: meta.usage,
        batchId: task.batchId,
        sourceUrl: out.sourceUrl,
        sourceBase64: out.sourceBase64,
        sourceMimeType: out.sourceMimeType,
      });
      savedIds.push(saved.id);
      // Durable partial progress: a refresh mid-download resumes after this id.
      await patchPersistedTask(task.id, { resultIds: [...savedIds] }).catch(() => {});
      useTaskStore.getState().upsertLocalTask({ ...downloading, resultIds: [...savedIds] });

      if (saved.mediaType === "video") {
        const videoUrl = resolveGalleryAssetUrl(saved.filePath);
        const poster = await extractVideoPosterInBrowser(videoUrl);
        if (poster) {
          await uploadVideoPoster(saved.id, poster).catch(() => {});
        }
      }
    } catch (err) {
      errors.push(
        `第 ${i + 1} 个输出落盘失败：${err instanceof Error ? err.message : String(err)}`,
      );
    }
  }

  const latest = findLocalTask(task.id);
  if (!latest || latest.status === "cancelled" || isCancelled(task.id)) return;

  if (errors.length > 0) {
    await updateTask({
      ...downloading,
      status: "failed",
      error: errors.join("；"),
      resultIds: savedIds,
    });
    toast.error("部分输出落盘失败", { description: errors[0] });
    return;
  }

  await updateTask({
    ...downloading,
    status: "succeeded",
    progress: 100,
    completedAt: new Date().toISOString(),
    resultIds: savedIds,
  });

  await galleryQueryClient?.invalidateQueries({ queryKey: ["gallery"] });
  toast.success("作品生成完成", { description: task.prompt.slice(0, 72) });
  sendDesktopNotification("作品生成完成", task.prompt.slice(0, 100));
}

async function pollLoop(task: GenerationTask, ctl: AbortController): Promise<void> {
  if (!task.remoteTaskId || pollControllers.has(task.id)) return;
  pollControllers.set(task.id, ctl);

  let current = task;
  const pollIntervalMs =
    task.provider === "volcengine-ark" ? 6000 : task.mediaType === "image" ? 5000 : 10000;
  const modelMeta = modelCatalog.find((m) => m.provider === task.provider && m.id === task.model);
  const deadline = Date.now() + POLL_DEADLINE_MS;
  let transientErrors = 0;
  let backoffMs = 3000;

  try {
    while (true) {
      if (ctl.signal.aborted) break;
      await sleep(pollIntervalMs);
      if (ctl.signal.aborted) break;
      const latest = findLocalTask(current.id);
      if (!latest || isTerminalTaskStatus(latest.status)) break;

      let poll: Awaited<ReturnType<typeof pollAsyncTask>>;
      try {
        poll = await pollAsyncTask(current.provider, current.remoteTaskId!, ctl.signal);
        transientErrors = 0;
        backoffMs = 3000;
      } catch (err) {
        if (ctl.signal.aborted) break;
        const msg = err instanceof Error ? err.message : String(err);
        if (isFatalPollError(msg)) {
          await updateTask({ ...current, status: "failed", error: msg });
          toast.error(msg);
          break;
        }
        transientErrors += 1;
        if (transientErrors >= MAX_TRANSIENT_ERRORS || Date.now() > deadline) {
          const failMsg = `轮询连续失败 ${transientErrors} 次，已停止：${msg}`;
          await updateTask({ ...current, status: "failed", error: failMsg });
          toast.error(failMsg);
          break;
        }
        // Transient (5xx/429/network): exponential backoff 3s→6s→12s→24s→30s.
        await sleep(backoffMs);
        backoffMs = Math.min(30_000, backoffMs * 2);
        continue;
      }

      if (poll.status === "succeeded" && poll.outputs) {
        // Finalize OUTSIDE the poll error handling: a save failure must mark the
        // task failed with a clear message, not be swallowed as a poll error.
        try {
          await finalizeOutputs(current, poll.outputs, {
            usage: poll.usage,
            modelName: modelMeta?.name,
          });
        } catch (err) {
          const msg = err instanceof Error ? err.message : String(err);
          await updateTask({ ...current, status: "failed", error: `落盘失败：${msg}` });
          toast.error(`作品落盘失败：${msg}`);
        }
        break;
      }
      if (poll.status === "failed") {
        await updateTask({
          ...current,
          status: "failed",
          remoteStatus: poll.remoteStatus,
          error: poll.error || "生成失败",
        });
        toast.error(
          poll.error || (current.mediaType === "video" ? "视频生成失败" : "图片生成失败"),
        );
        break;
      }
      if (Date.now() > deadline) {
        const failMsg = "生成超时（45 分钟），已停止轮询；可稍后在服务商控制台查看结果";
        await updateTask({ ...current, status: "failed", error: failMsg });
        toast.error(failMsg);
        break;
      }
      const nextProgress = Math.min(84, Math.max(poll.progress, (current.progress || 15) + 4));
      current = await updateTask({
        ...current,
        status: "polling",
        remoteStatus: poll.remoteStatus,
        progress: nextProgress,
      });
    }
  } finally {
    pollControllers.delete(task.id);
  }
}

async function runTask(task: GenerationTask, ctl: AbortController): Promise<void> {
  const modelConfig = modelCatalog.find((m) => m.provider === task.provider && m.id === task.model);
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
    const res = await submitGeneration(submitting, modelConfig, ctl.signal);
    if (ctl.signal.aborted) return;
    if (res.kind === "immediate") {
      await finalizeOutputs(submitting, res.outputs, {
        usage: res.usage,
        modelName: modelConfig.name,
      });
    } else {
      const polling = await updateTask({
        ...submitting,
        status: "polling",
        progress: 20,
        remoteTaskId: res.remoteTaskId,
      });
      // Release the submit slot; polling continues under the same controller
      // (cancelTask aborts it via pollControllers).
      submitControllers.delete(task.id);
      pumpQueue();
      void pollLoop(polling, ctl);
    }
  } catch (err) {
    if (ctl.signal.aborted) return;
    const message = err instanceof Error ? err.message : String(err);
    await updateTask({ ...submitting, status: "failed", error: message });
    toast.error(message);
  }
}

function pumpQueue(): void {
  while (submitControllers.size < CONCURRENCY && pendingQueue.length > 0) {
    const id = pendingQueue.shift()!;
    const task = findLocalTask(id);
    if (task?.status !== "queued") continue;
    const ctl = new AbortController();
    submitControllers.set(id, ctl);
    void runTask(task, ctl).finally(() => {
      submitControllers.delete(id);
      pumpQueue();
    });
  }
}

function scheduleTask(task: GenerationTask): void {
  if (pendingQueue.includes(task.id) || submitControllers.has(task.id)) return;
  pendingQueue.push(task.id);
  pumpQueue();
}

async function cancelTaskInternal(id: string): Promise<void> {
  const ctl = submitControllers.get(id) ?? pollControllers.get(id);
  ctl?.abort();
  const qi = pendingQueue.indexOf(id);
  if (qi >= 0) pendingQueue.splice(qi, 1);
  const task = findLocalTask(id);
  if (task && !isTerminalTaskStatus(task.status)) {
    await updateTask({ ...task, status: "cancelled", error: undefined });
  }
}

/**
 * Pure refresh-recovery mapping (unit-testable):
 * - submitting  -> failed (the in-flight submit died with the page; retry is safe)
 * - downloading -> polling when a remote id exists (finalize skips saved outputs),
 *                  otherwise failed (immediate outputs are unrecoverable)
 * - queued/polling/terminal statuses pass through unchanged
 */
export function recoverInterruptedTasks(persisted: GenerationTask[]): GenerationTask[] {
  return persisted.map((t) => {
    if (t.status === "submitting") {
      return { ...t, status: "failed" as const, error: "页面刷新导致提交中断，请重试" };
    }
    if (t.status === "downloading") {
      return t.remoteTaskId
        ? { ...t, status: "polling" as const }
        : { ...t, status: "failed" as const, error: "页面刷新导致下载中断，请重试" };
    }
    return t;
  });
}

/**
 * Refresh recovery:
 * - submitting  -> failed (the in-flight submit died with the page; retry is safe)
 * - downloading -> re-poll when a remote id exists (finalize skips saved outputs),
 *                  otherwise failed (immediate outputs are unrecoverable)
 * - queued      -> re-scheduled
 * - polling     -> pollers restarted
 */
async function initRunner(): Promise<void> {
  if (initialized || IS_SHOWCASE_MODE) return;
  initialized = true;

  let persisted: GenerationTask[];
  try {
    persisted = await fetchTasks();
  } catch (err) {
    toast.error("无法读取服务端任务队列，刷新恢复已跳过", {
      description: err instanceof Error ? err.message : String(err),
    });
    return;
  }

  const recovered = recoverInterruptedTasks(persisted);

  useTaskStore.getState().setTasks(recovered);

  recovered.forEach((t, i) => {
    const original = persisted[i]!;
    if (t.status !== original.status || t.error !== original.error) {
      void updateTask(t);
    }
    if (t.status === "polling" && t.remoteTaskId) {
      void pollLoop(t, new AbortController());
    } else if (t.status === "queued") {
      scheduleTask(t);
    }
  });
}

export function useTaskRunner(models: ModelConfig[]) {
  const queryClient = useQueryClient();
  modelCatalog = models;
  galleryQueryClient = queryClient;

  useEffect(() => {
    void initRunner();
  }, []);

  const enqueueTasks = useCallback(async (newTasks: GenerationTask[]) => {
    for (const t of newTasks) {
      await updateTask(t);
    }
    for (const t of newTasks) {
      scheduleTask(t);
    }
  }, []);

  const retryTask = useCallback(async (task: GenerationTask) => {
    if (
      submitControllers.has(task.id) ||
      pollControllers.has(task.id) ||
      pendingQueue.includes(task.id)
    ) {
      toast.info("该任务已在运行中");
      return;
    }
    const reset: GenerationTask = {
      ...task,
      status: "queued",
      progress: 0,
      error: undefined,
      remoteTaskId: undefined,
      remoteStatus: undefined,
      resultIds: undefined,
    };
    await updateTask(reset);
    scheduleTask(reset);
  }, []);

  const cancelTask = useCallback(async (id: string) => {
    await cancelTaskInternal(id);
  }, []);

  const dismissTask = useCallback(async (id: string) => {
    if (submitControllers.has(id) || pollControllers.has(id) || pendingQueue.includes(id)) {
      await cancelTaskInternal(id);
    }
    try {
      const tasks = await deletePersistedTask(id);
      useTaskStore.getState().setTasks(tasks);
    } catch (err) {
      toast.error("删除任务失败", {
        description: err instanceof Error ? err.message : String(err),
      });
    }
  }, []);

  const clearDone = useCallback(async () => {
    try {
      const tasks = await clearPersistedFinishedTasks();
      useTaskStore.getState().setTasks(tasks);
    } catch (err) {
      toast.error("清理已完成任务失败", {
        description: err instanceof Error ? err.message : String(err),
      });
    }
  }, []);

  return { enqueueTasks, retryTask, cancelTask, dismissTask, clearDone };
}

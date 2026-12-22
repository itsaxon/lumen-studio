import fs from "node:fs/promises";
import path from "node:path";
import type { GenerationTask, ReferenceAsset } from "../src/types/index.ts";
import { ensureGalleryDirs, getGalleryRoot } from "./galleryStorage.ts";
import { isValidItemId } from "./security.ts";

function getTasksFilePath(projectRoot = process.cwd()): string {
  return path.join(getGalleryRoot(projectRoot), ".tasks.json");
}

const MAX_TASKS = 100;
const ACTIVE_STATUSES = new Set(["queued", "submitting", "polling", "downloading"]);

/**
 * Single serial queue for ALL read-modify-write cycles. Previously only writes
 * were queued, so concurrent upserts could lose updates; a rejected write also
 * poisoned the chain forever. Every operation now runs inside the queue and
 * the chain recovers after failures.
 */
let queue: Promise<unknown> = Promise.resolve();
let tmpSeq = 0;

function enqueue<T>(fn: () => Promise<T>): Promise<T> {
  const run = queue.then(fn, fn);
  // Keep the chain alive even when fn rejects; callers still see the rejection.
  queue = run.then(
    () => undefined,
    () => undefined,
  );
  return run;
}

function sanitizeTaskReferences(task: GenerationTask): GenerationTask {
  if (!Array.isArray(task.references)) return task;
  const refs: ReferenceAsset[] = task.references.map((ref) => {
    const next = { ...ref };
    // Never persist megabytes of base64 in .tasks.json: once a reference has a
    // saved path, the data URL is redundant.
    if (next.savedPath && typeof next.url === "string" && next.url.startsWith("data:")) {
      next.url = next.savedPath;
    }
    return next;
  });
  return { ...task, references: refs };
}

async function readTasksUnsafe(projectRoot: string): Promise<GenerationTask[]> {
  const file = getTasksFilePath(projectRoot);
  let raw: string;
  try {
    raw = await fs.readFile(file, "utf-8");
  } catch {
    return []; // missing file is normal
  }
  try {
    const parsed: unknown = JSON.parse(raw);
    if (!Array.isArray(parsed)) throw new Error("tasks file is not an array");
    return parsed.filter(
      (t): t is GenerationTask =>
        typeof t === "object" && t !== null && isValidItemId((t as GenerationTask).id),
    );
  } catch {
    // Corrupt file: back it up instead of silently dropping all history.
    const backup = `${file}.corrupt-${Date.now()}`;
    await fs.writeFile(backup, raw, "utf-8").catch(() => {});
    console.warn(`[lumen] .tasks.json is corrupt; backed up to ${backup} and starting fresh.`);
    return [];
  }
}

async function writeTasksUnsafe(tasks: GenerationTask[], projectRoot: string): Promise<void> {
  const file = getTasksFilePath(projectRoot);
  const tmpFile = `${file}.${process.pid}.${++tmpSeq}.tmp`;
  try {
    await fs.writeFile(tmpFile, JSON.stringify(tasks, null, 2), "utf-8");
    await fs.rename(tmpFile, file);
  } catch (err) {
    await fs.unlink(tmpFile).catch(() => {});
    throw err;
  }
}

export async function readTasks(projectRoot = process.cwd()): Promise<GenerationTask[]> {
  await ensureGalleryDirs(projectRoot);
  return enqueue(() => readTasksUnsafe(projectRoot));
}

export async function writeTasks(
  tasks: GenerationTask[],
  projectRoot = process.cwd(),
): Promise<void> {
  await ensureGalleryDirs(projectRoot);
  await enqueue(() => writeTasksUnsafe(tasks, projectRoot));
}

/** Trim to MAX_TASKS but never drop active (queued/running) tasks. */
function trimTasks(tasks: GenerationTask[]): GenerationTask[] {
  if (tasks.length <= MAX_TASKS) return tasks;
  const active = tasks.filter((t) => ACTIVE_STATUSES.has(t.status));
  const finished = tasks.filter((t) => !ACTIVE_STATUSES.has(t.status));
  const keepFinished = Math.max(0, MAX_TASKS - active.length);
  return [...active, ...finished.slice(0, keepFinished)];
}

export async function upsertTask(
  task: GenerationTask,
  projectRoot = process.cwd(),
): Promise<GenerationTask[]> {
  if (!isValidItemId(task.id)) {
    throw new Error("Invalid task id");
  }
  const clean = sanitizeTaskReferences(task);
  await ensureGalleryDirs(projectRoot);
  return enqueue(async () => {
    const tasks = await readTasksUnsafe(projectRoot);
    const idx = tasks.findIndex((t) => t.id === clean.id);
    const next = idx >= 0 ? tasks.map((t, i) => (i === idx ? clean : t)) : [clean, ...tasks];
    const trimmed = trimTasks(next);
    await writeTasksUnsafe(trimmed, projectRoot);
    return trimmed;
  });
}

export async function removeTask(
  taskId: string,
  projectRoot = process.cwd(),
): Promise<GenerationTask[]> {
  await ensureGalleryDirs(projectRoot);
  return enqueue(async () => {
    const tasks = await readTasksUnsafe(projectRoot);
    const next = tasks.filter((t) => t.id !== taskId);
    await writeTasksUnsafe(next, projectRoot);
    return next;
  });
}

export async function clearFinishedTasks(projectRoot = process.cwd()): Promise<GenerationTask[]> {
  await ensureGalleryDirs(projectRoot);
  return enqueue(async () => {
    const tasks = await readTasksUnsafe(projectRoot);
    const next = tasks.filter((t) => !["succeeded", "failed", "cancelled"].includes(t.status));
    await writeTasksUnsafe(next, projectRoot);
    return next;
  });
}

/** Persist a partial update atomically (read-modify-write inside the queue). */
export async function patchTask(
  taskId: string,
  patch: Partial<GenerationTask>,
  projectRoot = process.cwd(),
): Promise<GenerationTask | null> {
  await ensureGalleryDirs(projectRoot);
  return enqueue(async () => {
    const tasks = await readTasksUnsafe(projectRoot);
    const idx = tasks.findIndex((t) => t.id === taskId);
    if (idx < 0) return null;
    const merged = sanitizeTaskReferences({ ...tasks[idx]!, ...patch, id: taskId });
    const next = tasks.map((t, i) => (i === idx ? merged : t));
    await writeTasksUnsafe(next, projectRoot);
    return merged;
  });
}

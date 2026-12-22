import fs from "node:fs/promises";
import path from "node:path";
import type { GenerationTask } from "../src/types/index.ts";
import { ensureGalleryDirs, getGalleryRoot } from "./galleryStorage.ts";

function getTasksFilePath(projectRoot = process.cwd()): string {
  return path.join(getGalleryRoot(projectRoot), ".tasks.json");
}

let writeQueue: Promise<void> = Promise.resolve();

export async function readTasks(projectRoot = process.cwd()): Promise<GenerationTask[]> {
  await ensureGalleryDirs(projectRoot);
  const file = getTasksFilePath(projectRoot);
  try {
    const raw = await fs.readFile(file, "utf-8");
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? (parsed as GenerationTask[]) : [];
  } catch {
    return [];
  }
}

export async function writeTasks(
  tasks: GenerationTask[],
  projectRoot = process.cwd(),
): Promise<void> {
  await ensureGalleryDirs(projectRoot);
  const file = getTasksFilePath(projectRoot);
  const tmpFile = `${file}.tmp`;
  writeQueue = writeQueue.then(async () => {
    await fs.writeFile(tmpFile, JSON.stringify(tasks, null, 2), "utf-8");
    await fs.rename(tmpFile, file);
  });
  await writeQueue;
}

export async function upsertTask(
  task: GenerationTask,
  projectRoot = process.cwd(),
): Promise<GenerationTask[]> {
  const tasks = await readTasks(projectRoot);
  const idx = tasks.findIndex((t) => t.id === task.id);
  const next = idx >= 0 ? tasks.map((t, i) => (i === idx ? task : t)) : [task, ...tasks];
  // Keep latest 100 tasks
  const trimmed = next.slice(0, 100);
  await writeTasks(trimmed, projectRoot);
  return trimmed;
}

export async function removeTask(
  taskId: string,
  projectRoot = process.cwd(),
): Promise<GenerationTask[]> {
  const tasks = await readTasks(projectRoot);
  const next = tasks.filter((t) => t.id !== taskId);
  await writeTasks(next, projectRoot);
  return next;
}

export async function clearFinishedTasks(projectRoot = process.cwd()): Promise<GenerationTask[]> {
  const tasks = await readTasks(projectRoot);
  const next = tasks.filter((t) => t.status !== "succeeded" && t.status !== "failed");
  await writeTasks(next, projectRoot);
  return next;
}

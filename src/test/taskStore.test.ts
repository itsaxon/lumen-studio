// @vitest-environment node
import fs from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  clearFinishedTasks,
  patchTask,
  readTasks,
  removeTask,
  upsertTask,
  writeTasks,
} from "../../server/taskStore";
import type { GenerationTask } from "../../src/types/index";

function task(id: string, status: GenerationTask["status"] = "succeeded"): GenerationTask {
  return {
    id,
    provider: "bailian-tokenplan",
    model: "happywan",
    mediaType: "video",
    mode: "text-to-video",
    prompt: "waves",
    params: {},
    status,
    progress: status === "succeeded" ? 100 : 0,
  } as GenerationTask;
}

describe("taskStore — atomic, serial, recoverable task persistence", () => {
  let tmpDir: string;

  beforeEach(async () => {
    tmpDir = await fs.mkdtemp(path.join(os.tmpdir(), "lumen-tasks-"));
  });

  afterEach(async () => {
    vi.restoreAllMocks();
    await fs.rm(tmpDir, { recursive: true, force: true });
  });

  it("rejects invalid task ids instead of writing them", async () => {
    await expect(upsertTask(task("../evil"), tmpDir)).rejects.toThrow("Invalid task id");
    expect(await readTasks(tmpDir)).toEqual([]);
  });

  it("concurrent upserts never lose updates (single serial queue)", async () => {
    await Promise.all(Array.from({ length: 8 }, (_, i) => upsertTask(task(`t_${i}`), tmpDir)));
    const stored = await readTasks(tmpDir);
    expect(stored).toHaveLength(8);
    for (let i = 0; i < 8; i++) {
      expect(stored.some((t) => t.id === `t_${i}`)).toBe(true);
    }
  });

  it("backs up a corrupt .tasks.json and starts fresh", async () => {
    await upsertTask(task("keep"), tmpDir);
    const file = path.join(tmpDir, "gallery", ".tasks.json");
    await fs.writeFile(file, "{not json!!", "utf-8");
    const warn = vi.spyOn(console, "warn").mockImplementation(() => {});
    expect(await readTasks(tmpDir)).toEqual([]);
    warn.mockRestore();
    const siblings = await fs.readdir(path.join(tmpDir, "gallery"));
    expect(siblings.some((n) => n.startsWith(".tasks.json.corrupt-"))).toBe(true);
  });

  it("strips base64 data URLs from references once a savedPath exists", async () => {
    const t = task("with_ref");
    t.references = [
      {
        role: "first_frame",
        name: "ref.png",
        mimeType: "image/png",
        url: `data:image/png;base64,${"A".repeat(50_000)}`,
        savedPath: "refs/ref.png",
      },
    ];
    await upsertTask(t, tmpDir);
    const raw = await fs.readFile(path.join(tmpDir, "gallery", ".tasks.json"), "utf-8");
    expect(raw).not.toContain("base64");
    expect(raw.length).toBeLessThan(5_000);
    const [stored] = await readTasks(tmpDir);
    expect(stored?.references?.[0]?.url).toBe("refs/ref.png");
  });

  it("recovers the write queue after a failed rename (no poisoned chain)", async () => {
    const renameSpy = vi.spyOn(fs, "rename");
    renameSpy.mockRejectedValueOnce(new Error("simulated disk failure"));
    await expect(upsertTask(task("fail_first"), tmpDir)).rejects.toThrow("simulated disk failure");
    renameSpy.mockRestore();
    // The queue must still work after the rejection.
    await upsertTask(task("after_failure"), tmpDir);
    const stored = await readTasks(tmpDir);
    expect(stored.map((t) => t.id)).toContain("after_failure");
  });

  it("trims finished history to 100 but never drops active tasks", async () => {
    const finished = Array.from({ length: 110 }, (_, i) => task(`done_${i}`));
    const active = [task("run_1", "polling"), task("run_2", "submitting")];
    await writeTasks([...finished, ...active], tmpDir);
    const after = await upsertTask(task("new_one"), tmpDir);
    expect(after.length).toBeLessThanOrEqual(100);
    expect(after.some((t) => t.id === "run_1")).toBe(true);
    expect(after.some((t) => t.id === "run_2")).toBe(true);
    expect(after.some((t) => t.id === "new_one")).toBe(true);
  });

  it("patchTask merges atomically and removeTask/clearFinishedTasks behave", async () => {
    await upsertTask(task("p1", "polling"), tmpDir);
    const patched = await patchTask("p1", { status: "succeeded", progress: 100 }, tmpDir);
    expect(patched?.status).toBe("succeeded");
    expect(await patchTask("missing", { progress: 1 }, tmpDir)).toBeNull();

    await upsertTask(task("active", "queued"), tmpDir);
    const cleared = await clearFinishedTasks(tmpDir);
    expect(cleared.map((t) => t.id)).toEqual(["active"]);

    const removed = await removeTask("active", tmpDir);
    expect(removed).toEqual([]);
  });
});

import { describe, expect, it } from "vitest";
import { isFatalPollError, recoverInterruptedTasks } from "@/services/taskRunner";
import type { GenerationTask } from "@/types";

function task(patch: Partial<GenerationTask>): GenerationTask {
  return {
    id: "task_1",
    provider: "bailian-tokenplan",
    model: "happywan",
    mediaType: "video",
    mode: "text-to-video",
    prompt: "waves",
    params: {},
    status: "queued",
    progress: 0,
    createdAt: "2026-01-01T00:00:00.000Z",
    ...patch,
  } as GenerationTask;
}

describe("isFatalPollError — stop retrying hopeless polls", () => {
  it("classifies 4xx client errors as fatal", () => {
    expect(isFatalPollError("400: Bad Request")).toBe(true);
    expect(isFatalPollError("401: Unauthorized")).toBe(true);
    expect(isFatalPollError("403: Forbidden")).toBe(true);
    expect(isFatalPollError("404: Not Found")).toBe(true);
    expect(isFatalPollError("410: Gone")).toBe(true);
    expect(isFatalPollError("422: Unprocessable")).toBe(true);
    expect(isFatalPollError("HTTP 404 Not Found")).toBe(true);
  });

  it("keeps transient/server/network errors retryable", () => {
    expect(isFatalPollError("500: Internal Server Error")).toBe(false);
    expect(isFatalPollError("429: Too Many Requests")).toBe(false);
    expect(isFatalPollError("503: Service Unavailable")).toBe(false);
    expect(isFatalPollError("fetch failed")).toBe(false);
    expect(isFatalPollError("请求超时（30s）")).toBe(false);
  });
});

describe("recoverInterruptedTasks — refresh recovery regression", () => {
  it("marks interrupted submits as failed with a retry hint", () => {
    const [r] = recoverInterruptedTasks([task({ status: "submitting" })]);
    expect(r?.status).toBe("failed");
    expect(r?.error).toContain("刷新");
  });

  it("re-polls interrupted downloads when a remote id exists", () => {
    const [r] = recoverInterruptedTasks([
      task({ status: "downloading", remoteTaskId: "remote-1" }),
    ]);
    expect(r?.status).toBe("polling");
  });

  it("fails interrupted downloads without a remote id (unrecoverable)", () => {
    const [r] = recoverInterruptedTasks([task({ status: "downloading" })]);
    expect(r?.status).toBe("failed");
    expect(r?.error).toContain("刷新");
  });

  it("passes queued/polling/terminal tasks through unchanged", () => {
    const input = [
      task({ id: "t_q", status: "queued" }),
      task({ id: "t_p", status: "polling", remoteTaskId: "r" }),
      task({ id: "t_s", status: "succeeded" }),
      task({ id: "t_f", status: "failed", error: "boom" }),
      task({ id: "t_c", status: "cancelled" }),
    ];
    expect(recoverInterruptedTasks(input)).toEqual(input);
  });
});

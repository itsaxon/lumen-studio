import { afterEach, describe, expect, it, vi } from "vitest";
import { pollAsyncTask } from "@/services/providerAdapter";

function mockPollResponse(body: Record<string, unknown>) {
  vi.stubGlobal(
    "fetch",
    vi.fn(async () => new Response(JSON.stringify(body), { status: 200 })),
  );
}

afterEach(() => {
  vi.unstubAllGlobals();
});

describe("pollAsyncTask — UNKNOWN streak guard (no infinite retry, no false failure)", () => {
  it("treats a transient UNKNOWN as running, then fails after 10 consecutive", async () => {
    const id = `streak-${Date.now()}-a`;
    mockPollResponse({ output: {} }); // task_status missing -> UNKNOWN
    for (let i = 0; i < 9; i++) {
      const r = await pollAsyncTask("bailian-tokenplan", id);
      expect(r.status).toBe("running");
    }
    const tenth = await pollAsyncTask("bailian-tokenplan", id);
    expect(tenth.status).toBe("failed");
    expect(tenth.error).toContain("UNKNOWN");
  });

  it("resets the streak when a real status arrives", async () => {
    const id = `streak-${Date.now()}-b`;
    mockPollResponse({ output: {} });
    for (let i = 0; i < 6; i++) await pollAsyncTask("bailian-tokenplan", id);
    mockPollResponse({ output: { task_status: "RUNNING" } });
    expect((await pollAsyncTask("bailian-tokenplan", id)).status).toBe("running");
    mockPollResponse({ output: {} });
    for (let i = 0; i < 9; i++) {
      expect((await pollAsyncTask("bailian-tokenplan", id)).status).toBe("running");
    }
  });

  it("maps SUCCEEDED with video_url to succeeded outputs", async () => {
    mockPollResponse({
      output: { task_status: "SUCCEEDED", video_url: "https://cdn.example/v.mp4" },
    });
    const r = await pollAsyncTask("bailian-tokenplan", `ok-${Date.now()}`);
    expect(r.status).toBe("succeeded");
    expect(r.outputs?.[0]?.sourceUrl).toBe("https://cdn.example/v.mp4");
  });

  it("maps Bailian Kling async image SUCCEEDED choices to multiple image outputs", async () => {
    mockPollResponse({
      output: {
        task_status: "SUCCEEDED",
        choices: [
          {
            finish_reason: "stop",
            message: {
              role: "assistant",
              content: [
                {
                  type: "image",
                  image: "https://p4-fdl.klingai.com/1.png",
                  watermark_image: "https://p4-fdl.klingai.com/1-wm.png",
                },
                {
                  type: "image",
                  image: "https://p4-fdl.klingai.com/2.png",
                },
              ],
            },
          },
        ],
      },
      usage: { image_count: 2, SR: "4k", size: "4992*3328", credits_consumed: 49.6 },
    });
    const r = await pollAsyncTask("bailian", `kling-${Date.now()}`);
    expect(r.status).toBe("succeeded");
    expect(r.outputs).toEqual([
      { sourceUrl: "https://p4-fdl.klingai.com/1.png" },
      { sourceUrl: "https://p4-fdl.klingai.com/2.png" },
    ]);
    expect(r.usage?.imageCount).toBe(2);
  });

  it("fails a SUCCEEDED task that carries no media URL", async () => {
    mockPollResponse({ output: { task_status: "SUCCEEDED" } });
    const r = await pollAsyncTask("bailian-tokenplan", `empty-${Date.now()}`);
    expect(r.status).toBe("failed");
  });

  it("volcengine: succeeded without video_url is a failure, not a silent success", async () => {
    mockPollResponse({ status: "succeeded", content: {} });
    const r = await pollAsyncTask("volcengine-ark", `vol-${Date.now()}`);
    expect(r.status).toBe("failed");
    expect(r.error).toContain("video_url");
  });

  it("volcengine: running maps to running with progress", async () => {
    mockPollResponse({ status: "running" });
    const r = await pollAsyncTask("volcengine-ark", `vol-run-${Date.now()}`);
    expect(r.status).toBe("running");
    expect(r.progress).toBeGreaterThan(0);
  });
});

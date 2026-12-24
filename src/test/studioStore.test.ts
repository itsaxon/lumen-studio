import { beforeEach, describe, expect, it, vi } from "vitest";
import { useStudioStore } from "@/store/useStudioStore";
import type { ReferenceAsset } from "@/types";

const ref: ReferenceAsset = {
  role: "first_frame",
  name: "frame.png",
  mimeType: "image/png",
  url: "data:image/png;base64,AA",
};

beforeEach(() => {
  useStudioStore.setState({
    mode: "text-to-image",
    references: [],
    batchCount: 1,
    selectedItemId: null,
  });
});

describe("useStudioStore — mode/reference consistency (validation-bypass regression)", () => {
  it("clears references when the mode changes so stale frames cannot bypass validation", () => {
    useStudioStore.setState({ mode: "image-to-video", references: [ref] });
    useStudioStore.getState().setMode("text-to-video");
    expect(useStudioStore.getState().references).toEqual([]);
  });

  it("keeps references when setMode is called with the current mode", () => {
    useStudioStore.setState({ mode: "image-to-video", references: [ref] });
    useStudioStore.getState().setMode("image-to-video");
    expect(useStudioStore.getState().references).toHaveLength(1);
  });

  it("loadRemix sets mode and references atomically and clears selection", () => {
    useStudioStore.setState({ selectedItemId: "old" });
    useStudioStore.getState().loadRemix({
      mode: "image-to-video",
      provider: "volcengine-ark",
      modelId: "doubao-seedance-2-6-261215",
      prompt: "remix",
      references: [ref],
    });
    const s = useStudioStore.getState();
    expect(s.mode).toBe("image-to-video");
    expect(s.references).toHaveLength(1);
    expect(s.prompt).toBe("remix");
    expect(s.selectedItemId).toBeNull();
  });

  it("clamps batchCount into 1..4", () => {
    useStudioStore.getState().setBatchCount(99);
    expect(useStudioStore.getState().batchCount).toBe(4);
    useStudioStore.getState().setBatchCount(-3);
    expect(useStudioStore.getState().batchCount).toBe(1);
  });

  it("ignores legacy persisted gridDensity on rehydration and always defaults to M", async () => {
    const backing = new Map<string, string>();
    backing.set(
      "lumen-studio-prefs-v2",
      JSON.stringify({ state: { theme: "light", gridDensity: "l" }, version: 0 }),
    );
    vi.stubGlobal("localStorage", {
      getItem: (key: string) => backing.get(key) ?? null,
      setItem: (key: string, value: string) => {
        backing.set(key, value);
      },
      removeItem: (key: string) => {
        backing.delete(key);
      },
    });

    try {
      useStudioStore.setState({ theme: "dark", gridDensity: "l" });

      await useStudioStore.persist.rehydrate();

      const s = useStudioStore.getState();
      expect(s.theme).toBe("light");
      expect(s.gridDensity).toBe("m");

      const partialize = useStudioStore.persist.getOptions().partialize;
      expect(partialize?.(s)).toEqual({ theme: "light" });
    } finally {
      vi.unstubAllGlobals();
      useStudioStore.setState({ theme: "dark", gridDensity: "m" });
    }
  });
});

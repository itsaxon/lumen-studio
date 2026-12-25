import { act, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { GalleryGrid } from "@/components/gallery/GalleryGrid";
import { useStudioStore } from "@/store/useStudioStore";
import { useTaskStore } from "@/store/useTaskStore";
import type { GenerationTask } from "@/types";

function activeTask(overrides: Partial<GenerationTask> = {}): GenerationTask {
  return {
    id: "task-active",
    provider: "volcengine-ark",
    model: "kling/kling-v3-image-generation",
    mediaType: "image",
    mode: "text-to-image",
    prompt: "A moody hotel lounge portrait with soft wings.",
    params: { resolution: "2k", aspect_ratio: "9:16" },
    status: "submitting",
    progress: 20,
    createdAt: "2026-01-01T00:00:00.000Z",
    startedAt: "2026-01-01T00:00:00.000Z",
    updatedAt: "2026-01-01T00:00:00.000Z",
    ...overrides,
  };
}

function renderGrid(task: GenerationTask = activeTask()) {
  useTaskStore.setState({ tasks: [task], hydrated: true });
  return render(
    <GalleryGrid
      items={[]}
      modelOptions={[]}
      isLoading={false}
      onOpenItem={() => {}}
      onToggleFavorite={() => {}}
    />,
  );
}

beforeEach(() => {
  vi.useFakeTimers();
  vi.setSystemTime(new Date("2026-01-01T00:00:12.000Z"));
  useStudioStore.setState({
    activeView: "all",
    gridDensity: "m",
    searchQuery: "",
    filterProvider: "all",
    filterModel: "all",
    filterDate: "all",
    selectMode: false,
    selectedIds: [],
    tasksDrawerOpen: false,
  });
});

afterEach(() => {
  vi.useRealTimers();
});

describe("GalleryGrid generating card", () => {
  it("shows 生成中 and live elapsed time without progress bars or top-right arrow icon", () => {
    renderGrid();

    const card = screen.getByRole("button", { name: "生成中，已耗时 00:12，打开任务抽屉" });
    expect(card.style.aspectRatio).toBe("0.5625");
    expect(card.querySelector('[data-testid="generation-grainient"]')).toBeInTheDocument();
    expect(card.querySelector(".generation-card__sweep")).toBeNull();
    expect(card.querySelector(".generation-card__rim")).toBeNull();
    expect(card.querySelector("svg")).toBeNull();
    expect(screen.queryByRole("progressbar")).toBeNull();
    expect(screen.getByText("生成中")).toBeInTheDocument();
    expect(screen.queryByText("提交中")).toBeNull();
    expect(screen.queryByText("已耗时")).toBeNull();
    expect(screen.getByTestId("generation-elapsed")).toHaveTextContent("00:12");

    act(() => {
      vi.advanceTimersByTime(5000);
    });
    expect(screen.getByTestId("generation-elapsed")).toHaveTextContent("00:17");

    fireEvent.click(card);
    expect(useStudioStore.getState().tasksDrawerOpen).toBe(true);
  });

  it("reads the output dimensions from size tokens", () => {
    renderGrid(activeTask({ params: { size: "864x1536" } }));
    expect(
      screen.getByRole("button", { name: "生成中，已耗时 00:12，打开任务抽屉" }).style.aspectRatio,
    ).toBe("0.5625");
  });
});

import { fireEvent, render, screen } from "@testing-library/react";
import { beforeEach, describe, expect, it } from "vitest";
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
    status: "polling",
    progress: 20,
    createdAt: "2026-01-01T00:00:00.000Z",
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

describe("GalleryGrid generating card", () => {
  it("matches the requested output ratio and exposes accessible progress", () => {
    renderGrid();

    const card = screen.getByRole("button", { name: "生成中，进度 20%，打开任务抽屉" });
    expect(card.style.aspectRatio).toBe("0.5625");
    expect(card.querySelector('[data-testid="generation-grainient"]')).toBeInTheDocument();
    expect(card.querySelector(".generation-card__sweep")).toBeNull();
    expect(card.querySelector(".generation-card__rim")).toBeNull();
    expect(screen.getByRole("progressbar", { name: "生成进度" })).toHaveAttribute(
      "aria-valuenow",
      "20",
    );

    fireEvent.click(card);
    expect(useStudioStore.getState().tasksDrawerOpen).toBe(true);
  });

  it("reads the output dimensions from size tokens", () => {
    renderGrid(activeTask({ params: { size: "864x1536" } }));
    expect(
      screen.getByRole("button", { name: "生成中，进度 20%，打开任务抽屉" }).style.aspectRatio,
    ).toBe("0.5625");
  });
});

import { render, screen } from "@testing-library/react";
import { beforeEach, describe, expect, it } from "vitest";
import { GalleryGrid } from "@/components/gallery/GalleryGrid";
import { useStudioStore } from "@/store/useStudioStore";
import { useTaskStore } from "@/store/useTaskStore";
import type { GalleryItem, GenerationTask } from "@/types";

function item(id: string): GalleryItem {
  return {
    id,
    mediaType: "image",
    mode: "text-to-image",
    provider: "openai",
    model: "gpt-image-2.6-sunburst",
    prompt: `prompt ${id}`,
    params: {},
    createdAt: "2026-01-01T00:00:00.000Z",
    filePath: `public/2026-01/${id}.png`,
    thumbPath: `public/2026-01/${id}.thumb.webp`,
    fileSize: 100,
    width: 1024,
    height: 1024,
    favorite: false,
    isPrivate: false,
    albums: [],
    tags: [],
  };
}

function activeTask(id: string): GenerationTask {
  return {
    id,
    provider: "openai",
    model: "gpt-image-2.6-sunburst",
    mediaType: "image",
    mode: "text-to-image",
    prompt: "generating",
    params: { size: "864x1536" },
    status: "submitting",
    progress: 12,
    createdAt: "2026-01-01T00:00:00.000Z",
    updatedAt: "2026-01-01T00:00:00.000Z",
  };
}

beforeEach(() => {
  Object.defineProperty(window, "innerWidth", { configurable: true, value: 1024 });
  useTaskStore.setState({ tasks: [], hydrated: true });
  useStudioStore.setState({
    activeView: "all",
    gridDensity: "m",
    searchQuery: "",
    filterProvider: "all",
    filterModel: "all",
    filterDate: "all",
    selectMode: false,
    selectedIds: [],
  });
});

describe("GalleryGrid dot-grid backdrop", () => {
  it("hides the dot grid when no cards exist, and keeps it visible across generating, sparse and full gallery states", () => {
    const { rerender } = render(
      <GalleryGrid
        items={[]}
        modelOptions={[]}
        isLoading={false}
        isLibraryEmpty
        onOpenItem={() => {}}
        onToggleFavorite={() => {}}
      />,
    );

    const assertDotGrid = () => {
      const dotGrid = screen.getByTestId("gallery-dot-grid");
      expect(dotGrid).toHaveClass("fixed", "inset-0", "-z-10", "opacity-[0.18]");
      expect(dotGrid.style.backgroundSize).toBe("18px 18px");
      expect(dotGrid.textContent).toBe("");
    };

    // Empty state (LUMEN wordmark only, no overlapping background dot grid)
    expect(screen.queryByTestId("gallery-dot-grid")).toBeNull();

    // Active generation with zero finished items
    useTaskStore.setState({ tasks: [activeTask("t-1")], hydrated: true });
    rerender(
      <GalleryGrid
        items={[]}
        modelOptions={[]}
        isLoading={false}
        onOpenItem={() => {}}
        onToggleFavorite={() => {}}
      />,
    );
    assertDotGrid();

    // Sparse finished gallery
    useTaskStore.setState({ tasks: [], hydrated: true });
    rerender(
      <GalleryGrid
        items={[item("a")]}
        modelOptions={[]}
        isLoading={false}
        onOpenItem={() => {}}
        onToggleFavorite={() => {}}
      />,
    );
    assertDotGrid();

    // Full multi-row gallery
    rerender(
      <GalleryGrid
        items={Array.from({ length: 8 }, (_, idx) => item(`n-${idx}`))}
        modelOptions={[]}
        isLoading={false}
        onOpenItem={() => {}}
        onToggleFavorite={() => {}}
      />,
    );
    assertDotGrid();
  });
});

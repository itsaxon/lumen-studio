import { render, screen } from "@testing-library/react";
import { beforeEach, describe, expect, it } from "vitest";
import { GalleryGrid } from "@/components/gallery/GalleryGrid";
import { useStudioStore } from "@/store/useStudioStore";
import { useTaskStore } from "@/store/useTaskStore";
import type { GalleryItem } from "@/types";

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

describe("GalleryGrid sparse backdrop", () => {
  it("shows the full-screen dot grid while the grid holds fewer than a full row", () => {
    const { rerender } = render(
      <GalleryGrid
        items={[item("a")]}
        modelOptions={[]}
        isLoading={false}
        onOpenItem={() => {}}
        onToggleFavorite={() => {}}
      />,
    );

    const dotGrid = screen.getByTestId("gallery-dot-grid");
    expect(dotGrid).toHaveClass("fixed", "inset-0", "-z-10");
    expect(dotGrid).toHaveClass("opacity-[0.08]");
    expect(dotGrid.style.backgroundSize).toBe("18px 18px");
    expect(dotGrid.textContent).toBe("");

    rerender(
      <GalleryGrid
        items={Array.from({ length: 8 }, (_, idx) => item(`n-${idx}`))}
        modelOptions={[]}
        isLoading={false}
        onOpenItem={() => {}}
        onToggleFavorite={() => {}}
      />,
    );
    expect(screen.queryByTestId("gallery-dot-grid")).toBeNull();
  });
});

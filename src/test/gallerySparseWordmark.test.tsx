import { render, screen } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { GalleryGrid } from "@/components/gallery/GalleryGrid";
import { useStudioStore } from "@/store/useStudioStore";
import { useTaskStore } from "@/store/useTaskStore";
import type { GalleryItem } from "@/types";

vi.mock("@/components/motion/DotMatrixWordmark", () => ({
  DotMatrixWordmark: ({ text, className }: { text: string; className?: string }) => (
    <div data-testid="dot-matrix-wordmark" className={className}>
      {text}
    </div>
  ),
}));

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
  it("shows the dot-matrix wordmark while the grid holds fewer than a full row", () => {
    const { rerender } = render(
      <GalleryGrid
        items={[item("a")]}
        modelOptions={[]}
        isLoading={false}
        onOpenItem={() => {}}
        onToggleFavorite={() => {}}
      />,
    );

    expect(screen.getByTestId("dot-matrix-wordmark")).toHaveTextContent("LUMEN");
    expect(screen.getByTestId("dot-matrix-wordmark")).toHaveClass("opacity-[0.16]");

    rerender(
      <GalleryGrid
        items={Array.from({ length: 8 }, (_, idx) => item(`n-${idx}`))}
        modelOptions={[]}
        isLoading={false}
        onOpenItem={() => {}}
        onToggleFavorite={() => {}}
      />,
    );
    expect(screen.queryByTestId("dot-matrix-wordmark")).toBeNull();
  });
});

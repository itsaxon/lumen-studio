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
  useTaskStore.setState({ tasks: [], hydrated: true });
  useStudioStore.setState({
    activeView: "all",
    searchQuery: "",
    filterProvider: "all",
    filterModel: "all",
    filterDate: "all",
    selectMode: false,
    selectedIds: [],
  });
});

describe("GalleryGrid card numbering", () => {
  it("numbers cards from the current result count down and reveals numbers on hover", () => {
    render(
      <GalleryGrid
        items={[item("a"), item("b"), item("c")]}
        modelOptions={[]}
        isLoading={false}
        onOpenItem={() => {}}
        onToggleFavorite={() => {}}
      />,
    );

    expect(screen.getByText("03")).toBeInTheDocument();
    expect(screen.getByText("02")).toBeInTheDocument();
    expect(screen.getByText("01")).toBeInTheDocument();
    expect(screen.getByText("03").parentElement).toHaveClass("hover-reveal");
  });
});

import { render, screen } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("@/services/api", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@/services/api")>();
  return { ...actual, IS_SHOWCASE_MODE: true };
});

import { GalleryGrid } from "@/components/gallery/GalleryGrid";
import { useStudioStore } from "@/store/useStudioStore";
import { useTaskStore } from "@/store/useTaskStore";
import type { GalleryItem } from "@/types";

function item(id: string): GalleryItem {
  return {
    id,
    mediaType: "image",
    mode: "text-to-image",
    provider: "modelgo",
    model: "doubao-seedream-5.0-pro",
    prompt: `prompt ${id}`,
    params: {},
    createdAt: "2026-12-25T00:00:00.000Z",
    filePath: `public/2026-12/${id}.jpg`,
    thumbPath: `public/2026-12/${id}.thumb.webp`,
    fileSize: 100,
    width: 1440,
    height: 2560,
    favorite: false,
    isPrivate: false,
    albums: [],
    tags: [],
  };
}

beforeEach(() => {
  Object.defineProperty(window, "innerWidth", { configurable: true, value: 1440 });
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

describe("Showcase GalleryGrid dot-grid backdrop", () => {
  it("renders a full-width section-scoped dot grid matching Studio behind the showcase gallery", () => {
    const { container, rerender } = render(
      <GalleryGrid
        items={[item("a"), item("b")]}
        modelOptions={["SEEDREAM 5.0 PRO"]}
        isLoading={false}
        onOpenItem={() => {}}
        onToggleFavorite={() => {}}
      />,
    );

    const section = container.querySelector("#lumen-gallery");
    expect(section).toHaveClass("relative", "isolate", "w-full");

    const dotGrid = screen.getByTestId("showcase-gallery-dot-grid");
    expect(dotGrid).toHaveClass("absolute", "inset-0", "-z-10", "opacity-[0.18]");
    expect(dotGrid).not.toHaveClass("fixed");
    expect(dotGrid.style.backgroundSize).toBe("18px 18px");
    expect(screen.queryByTestId("gallery-dot-grid")).toBeNull();

    // Still shown when filtered by a model pill with matching items
    useStudioStore.setState({ filterModel: "SEEDREAM 5.0 PRO" });
    rerender(
      <GalleryGrid
        items={[item("a")]}
        modelOptions={["SEEDREAM 5.0 PRO"]}
        isLoading={false}
        onOpenItem={() => {}}
        onToggleFavorite={() => {}}
      />,
    );
    expect(screen.getByTestId("showcase-gallery-dot-grid")).toBeInTheDocument();

    // Hidden when filtered empty state renders the LUMEN wordmark
    rerender(
      <GalleryGrid
        items={[]}
        modelOptions={["SEEDREAM 5.0 PRO"]}
        isLoading={false}
        onOpenItem={() => {}}
        onToggleFavorite={() => {}}
      />,
    );
    expect(screen.queryByTestId("showcase-gallery-dot-grid")).toBeNull();
  });
});

import { render, screen } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("@/services/api", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@/services/api")>();
  return { ...actual, IS_SHOWCASE_MODE: true };
});

import { GalleryGrid } from "@/components/gallery/GalleryGrid";
import { useStudioStore } from "@/store/useStudioStore";
import { useTaskStore } from "@/store/useTaskStore";

beforeEach(() => {
  useTaskStore.setState({ tasks: [], hydrated: true });
  useStudioStore.setState({
    activeView: "videos",
    searchQuery: "",
    filterProvider: "all",
    filterModel: "all",
    filterDate: "all",
  });
});

describe("Showcase empty state", () => {
  it("shows only the title when a showcase view has no works", () => {
    const { container } = render(
      <GalleryGrid
        items={[]}
        modelOptions={[]}
        isLoading={false}
        onOpenItem={() => {}}
        onToggleFavorite={() => {}}
      />,
    );

    expect(screen.getByRole("heading", { name: "展厅暂无作品" })).toBeInTheDocument();
    expect(
      screen.queryByText("在本地创作并推送 ./gallery 目录后，作品将以无损原画呈现于此。"),
    ).toBeNull();
    expect(container.querySelector(".lucide-sparkles")).toBeNull();
  });
});

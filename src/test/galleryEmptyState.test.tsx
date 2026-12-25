import { createEvent, fireEvent, render, screen } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { GalleryGrid } from "@/components/gallery/GalleryGrid";
import { useStudioStore } from "@/store/useStudioStore";
import { useTaskStore } from "@/store/useTaskStore";

vi.mock("@/components/motion/DotMatrixWordmark", () => ({
  DotMatrixWordmark: ({ text, className }: { text: string; className?: string }) => (
    <div data-testid="dot-matrix-wordmark" className={className}>
      {text}
    </div>
  ),
}));

function renderEmptyGrid(isLibraryEmpty: boolean) {
  return render(
    <GalleryGrid
      items={[]}
      modelOptions={[]}
      isLoading={false}
      isLibraryEmpty={isLibraryEmpty}
      onOpenItem={() => {}}
      onToggleFavorite={() => {}}
    />,
  );
}

beforeEach(() => {
  useTaskStore.setState({ tasks: [], hydrated: true });
  useStudioStore.setState({
    activeView: "all",
    searchQuery: "",
    filterProvider: "all",
    filterModel: "all",
    filterDate: "all",
    mode: "text-to-image",
  });
});

describe("GalleryGrid empty state", () => {
  it("shows the pointer-reactive dot wordmark when no work has ever been generated", () => {
    renderEmptyGrid(true);
    const wordmark = screen.getByTestId("dot-matrix-wordmark");
    expect(wordmark).toHaveTextContent("LUMEN");
    expect(wordmark).toHaveClass("w-full");
    expect(wordmark.className).not.toMatch(/max-w-/);
    expect(wordmark.className).not.toMatch(/\bmb-\d/);
    expect(wordmark.parentElement).toHaveClass("items-center");
    expect(wordmark.parentElement).toHaveClass("justify-center");
    expect(wordmark.parentElement).toHaveClass("select-none");
    expect(wordmark.parentElement?.className).toContain(
      "min-h-[calc(100dvh-var(--topbar-h,76px)-12.75rem)]",
    );
    const multiClick = createEvent.mouseDown(wordmark.parentElement!, { detail: 2 });
    fireEvent(wordmark.parentElement!, multiClick);
    expect(multiClick.defaultPrevented).toBe(true);
    expect(screen.getByRole("heading", { name: "画布静候光影" })).toHaveClass("sr-only");
    expect(screen.queryByText("在下方悬浮创作坞输入提示词，唤醒你的第一件原画作品。")).toBeNull();
  });

  it("keeps the plain empty state when the library is not empty", () => {
    const { unmount } = renderEmptyGrid(false);
    expect(screen.queryByTestId("dot-matrix-wordmark")).toBeNull();
    unmount();
  });

  it("shows the LUMEN dot wordmark when studio videos, favorites, or images tab is empty", () => {
    for (const view of ["videos", "favorites", "images"] as const) {
      useStudioStore.setState({ activeView: view });
      const { unmount } = renderEmptyGrid(false);
      expect(screen.getByTestId("dot-matrix-wordmark")).toHaveTextContent("LUMEN");
      expect(screen.getByRole("heading", { name: "画布静候光影" })).toHaveClass("sr-only");
      expect(screen.queryByTestId("gallery-dot-grid")).toBeNull();
      unmount();
    }
  });

  it("shows only the dot wordmark when filters leave no matches", () => {
    useStudioStore.setState({ searchQuery: "missing" });
    renderEmptyGrid(true);
    expect(screen.getByTestId("dot-matrix-wordmark")).toHaveTextContent("LUMEN");
    expect(screen.getByRole("heading", { name: "没有匹配的作品" })).toHaveClass("sr-only");
    expect(screen.queryByText("试试调整搜索关键词或筛选条件。")).toBeNull();
    expect(screen.queryByRole("button", { name: "清除搜索与筛选" })).toBeNull();
  });

  it("keeps the neutral showcase empty state without the studio wordmark", () => {
    useStudioStore.setState({ activeView: "showcase" });
    renderEmptyGrid(true);
    expect(screen.queryByTestId("dot-matrix-wordmark")).toBeNull();
    expect(screen.getByRole("heading", { name: "展厅暂无作品" })).toBeInTheDocument();
  });
});

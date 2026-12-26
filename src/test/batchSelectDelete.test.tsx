import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { BatchActionBar } from "@/components/gallery/BatchActionBar";
import { GalleryGrid } from "@/components/gallery/GalleryGrid";
import { TopBar } from "@/components/layout/TopBar";
import { useStudioStore } from "@/store/useStudioStore";
import type { GalleryItem } from "@/types";

function makeItem(id: string, prompt: string): GalleryItem {
  return {
    id,
    mediaType: "image",
    mode: "text-to-image",
    provider: "volcengine-ark",
    model: "doubao-seedream-5-5-261028",
    prompt,
    params: {},
    createdAt: "2026-12-26T00:00:00.000Z",
    filePath: `private/2026-12/${id}.png`,
    fileSize: 1024,
    width: 1024,
    height: 1536,
    favorite: false,
    isPrivate: true,
    albums: [],
    tags: [],
  };
}

describe("Homepage multi-select delete (Scheme A)", () => {
  beforeEach(() => {
    useStudioStore.setState({
      selectMode: false,
      selectedIds: [],
      activeView: "all",
      searchQuery: "",
      filterProvider: "all",
      filterModel: "all",
      filterDate: "all",
    });
  });

  it("renders the TopBar multi-select button matching existing frost-pill icon style and hides when empty", () => {
    const emptyView = render(<TopBar hasItems={false} />);
    expect(screen.queryByRole("button", { name: "多选删除" })).toBeNull();
    emptyView.unmount();

    render(<TopBar hasItems={true} />);
    const selectBtn = screen.getByRole("button", { name: "多选删除" });
    const uploadBtn = screen.getByRole("button", { name: "录入本地作品" });

    // Matches existing TopBar icon pill styling & icon dimensions
    expect(selectBtn).toHaveClass("frost-pill", "h-8.5", "w-8.5", "rounded-full");
    expect(selectBtn.querySelector("svg")).toHaveClass("h-3.5", "w-3.5");
    expect(uploadBtn.querySelector("svg")).toHaveClass("h-3.5", "w-3.5");
    expect(selectBtn).toHaveAttribute("aria-pressed", "false");

    fireEvent.click(selectBtn);
    expect(useStudioStore.getState().selectMode).toBe(true);
    const activeBtn = screen.getByRole("button", { name: "退出多选" });
    expect(activeBtn).toHaveAttribute("aria-pressed", "true");
    expect(activeBtn).toHaveClass("bg-[#DADADB]", "text-[#080808]");
  });

  it("selects individual cards and Shift+click ranges in selectMode without opening detail", () => {
    const items = [
      makeItem("a", "作品 A"),
      makeItem("b", "作品 B"),
      makeItem("c", "作品 C"),
      makeItem("d", "作品 D"),
    ];
    const onOpen = vi.fn();
    useStudioStore.setState({ selectMode: true, selectedIds: [] });

    render(
      <GalleryGrid
        items={items}
        modelOptions={[]}
        isLoading={false}
        onOpenItem={onOpen}
        onToggleFavorite={() => {}}
      />,
    );

    const cardA = screen.getByRole("button", { name: "选择 作品 A" });
    const cardC = screen.getByRole("button", { name: "选择 作品 C" });

    fireEvent.click(cardA);
    expect(onOpen).not.toHaveBeenCalled();
    expect(useStudioStore.getState().selectedIds).toEqual(["a"]);

    // Shift+click selects contiguous range a..c
    fireEvent.click(cardC, { shiftKey: true });
    expect(useStudioStore.getState().selectedIds).toEqual(["a", "b", "c"]);
  });

  it("supports select-all, two-step delete confirmation, and Escape exit in BatchActionBar", async () => {
    const onBatchDelete = vi.fn(async () => {});
    useStudioStore.setState({ selectMode: true, selectedIds: [] });

    render(<BatchActionBar visibleIds={["a", "b", "c"]} onBatchDelete={onBatchDelete} />);

    // Disabled delete when nothing selected
    expect(screen.getByRole("button", { name: "删除" })).toBeDisabled();

    // Select all
    fireEvent.click(screen.getByRole("button", { name: "全选" }));
    expect(useStudioStore.getState().selectedIds).toEqual(["a", "b", "c"]);
    expect(screen.getByRole("button", { name: "取消全选" })).toBeInTheDocument();

    // First click enters confirm state, does not delete yet
    fireEvent.click(screen.getByRole("button", { name: "删除 (3)" }));
    expect(onBatchDelete).not.toHaveBeenCalled();
    expect(screen.getByRole("button", { name: "确认删除 3 项" })).toBeInTheDocument();

    // Escape cancels confirmation first without exiting selectMode
    fireEvent.keyDown(window, { key: "Escape" });
    expect(useStudioStore.getState().selectMode).toBe(true);
    expect(screen.getByRole("button", { name: "删除 (3)" })).toBeInTheDocument();

    // Confirm delete invokes callback
    fireEvent.click(screen.getByRole("button", { name: "删除 (3)" }));
    fireEvent.click(screen.getByRole("button", { name: "确认删除 3 项" }));
    await waitFor(() => expect(onBatchDelete).toHaveBeenCalledWith(["a", "b", "c"]));
    await waitFor(() => expect(screen.getByRole("button", { name: "删除 (3)" })).toBeEnabled());

    // Escape when not confirming exits selectMode and clears selection
    fireEvent.keyDown(window, { key: "Escape" });
    expect(useStudioStore.getState().selectMode).toBe(false);
    expect(useStudioStore.getState().selectedIds).toEqual([]);
  });
});

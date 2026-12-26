import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { beforeEach, describe, expect, it } from "vitest";
import { TopBar } from "@/components/layout/TopBar";
import { useStudioStore } from "@/store/useStudioStore";
import { useTaskStore } from "@/store/useTaskStore";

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

describe("TopBar utility controls", () => {
  it("keeps search and settings while removing filter, select and queue controls", () => {
    render(<TopBar />);

    fireEvent.click(screen.getByRole("button", { name: "搜索" }));
    expect(screen.queryByRole("dialog")).toBeNull();
    const search = screen.getByLabelText("搜索作品");
    expect(search).toHaveAttribute("placeholder", "搜索");
    expect(search.closest(".frost-bar")).toBeInTheDocument();

    expect(screen.queryByTitle("筛选")).toBeNull();
    expect(screen.queryByTitle("选择")).toBeNull();
    expect(screen.queryByTitle("队列")).toBeNull();
    expect(screen.queryByRole("button", { name: "筛选作品" })).toBeNull();
    expect(screen.queryByRole("button", { name: "选择" })).toBeNull();
    expect(screen.queryByRole("button", { name: "任务队列" })).toBeNull();
    expect(screen.getByTitle("设置")).toBeInTheDocument();
    expect(screen.getByTitle("切换主题")).toBeInTheDocument();

    const importBtn = screen.getByRole("button", { name: "录入本地作品" });
    expect(importBtn).toHaveTextContent("");
    expect(importBtn).toHaveClass("frost-pill", "h-8.5", "w-8.5", "rounded-full");
    fireEvent.click(importBtn);
    expect(useStudioStore.getState().importOpen).toBe(true);
  });

  it("hides density tools for an empty library", () => {
    render(<TopBar hasItems={false} />);

    expect(screen.queryByLabelText("图片视图大小")).toBeNull();
    expect(screen.getByTitle("设置")).toBeInTheDocument();
    expect(screen.getByTitle("录入本地作品")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "搜索" })).toBeInTheDocument();
    expect(screen.getByTitle("切换主题")).toBeInTheDocument();
  });

  it("narrows the sticky bar once the page is scrolled", async () => {
    const { container } = render(<TopBar />);
    const bar = container.querySelector(".frost-bar");
    expect(bar).toHaveClass("h-[54px]");
    expect(bar).toHaveClass("max-w-[1680px]");

    Object.defineProperty(window, "scrollY", { configurable: true, value: 120 });
    fireEvent.scroll(window);
    await waitFor(() => expect(bar).toHaveClass("max-w-[1120px]"));
    expect(bar).toHaveClass("h-[54px]");

    Object.defineProperty(window, "scrollY", { configurable: true, value: 0 });
    fireEvent.scroll(window);
    await waitFor(() => expect(bar).toHaveClass("max-w-[1680px]"));
  });
});

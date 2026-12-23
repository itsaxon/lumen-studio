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
  it("uses the short search placeholder and icon-only controls with Chinese hover labels", () => {
    render(<TopBar modelOptions={[]} totalFiltered={0} onExportSelected={() => {}} />);

    fireEvent.click(screen.getByRole("button", { name: "搜索" }));
    expect(screen.queryByRole("dialog")).toBeNull();
    const search = screen.getByLabelText("搜索作品");
    expect(search).toHaveAttribute("placeholder", "搜索");
    expect(search.closest(".frost-bar")).toBeInTheDocument();

    const filter = screen.getByTitle("筛选");
    const select = screen.getByTitle("选择");
    const queue = screen.getByTitle("队列");

    expect(filter).toHaveTextContent("");
    expect(select).toHaveTextContent("");
    expect(queue).toHaveTextContent("");
    expect(filter).toHaveAttribute("aria-label", "筛选作品");
    expect(queue).toHaveAttribute("aria-label", "任务队列");
    expect(screen.queryByText("筛选")).toBeNull();
    expect(screen.queryByText("选择")).toBeNull();
    expect(screen.queryByText("任务队列")).toBeNull();

    fireEvent.click(select);
    expect(useStudioStore.getState().selectMode).toBe(true);
    expect(select).toHaveAttribute("aria-pressed", "true");
    expect(select).toHaveAttribute("title", "退出选择");
  });

  it("hides density, filter, selection and queue tools for an empty library", () => {
    render(
      <TopBar modelOptions={[]} totalFiltered={0} hasItems={false} onExportSelected={() => {}} />,
    );

    expect(screen.queryByLabelText("图片视图大小")).toBeNull();
    expect(screen.queryByTitle("筛选")).toBeNull();
    expect(screen.queryByTitle("选择")).toBeNull();
    expect(screen.queryByTitle("队列")).toBeNull();
    expect(screen.getByTitle("设置")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "搜索" })).toBeInTheDocument();
    expect(screen.getByTitle("切换主题")).toBeInTheDocument();
  });

  it("narrows the sticky bar once the page is scrolled", async () => {
    const { container } = render(
      <TopBar modelOptions={[]} totalFiltered={0} onExportSelected={() => {}} />,
    );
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

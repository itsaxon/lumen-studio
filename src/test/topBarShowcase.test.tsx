import { fireEvent, render, screen, within } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("@/services/api", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@/services/api")>();
  return { ...actual, IS_SHOWCASE_MODE: true };
});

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

describe("TopBar in showcase mode", () => {
  it("hides the favorites tab and filters button, and leaves GitHub as an icon-only link", () => {
    render(<TopBar modelOptions={[]} totalFiltered={0} hasItems onExportSelected={() => {}} />);

    expect(screen.queryByText("收藏")).toBeNull();
    expect(screen.queryByRole("button", { name: "筛选作品" })).toBeNull();
    expect(screen.getAllByText("全部").length).toBeGreaterThan(0);
    expect(screen.getAllByText("图片").length).toBeGreaterThan(0);
    expect(screen.getAllByText("视频").length).toBeGreaterThan(0);

    const github = screen.getByRole("link", { name: "GitHub 仓库" });
    expect(github).toHaveTextContent("");
    expect(github).toHaveAttribute("title", "GitHub 仓库");
    expect(github.querySelector("svg")).toBeInTheDocument();
  });

  it("collapses mobile search, nav, density, GitHub and theme into a hamburger menu", async () => {
    render(<TopBar modelOptions={[]} totalFiltered={0} hasItems onExportSelected={() => {}} />);

    const trigger = screen.getByRole("button", { name: "打开菜单" });
    fireEvent.click(trigger);
    const dialog = await screen.findByRole("dialog");

    expect(within(dialog).getByText("浏览")).toBeInTheDocument();
    expect(within(dialog).getByRole("button", { name: "全部" })).toBeInTheDocument();
    expect(within(dialog).getByRole("button", { name: "图片" })).toBeInTheDocument();
    expect(within(dialog).getByRole("button", { name: "视频" })).toBeInTheDocument();
    expect(within(dialog).getByRole("button", { name: "搜索" })).toBeInTheDocument();
    expect(within(dialog).getByText("视图大小")).toBeInTheDocument();
    expect(within(dialog).getByRole("link", { name: "GitHub 仓库" })).toBeInTheDocument();
    expect(within(dialog).getByRole("button", { name: "切换主题" })).toBeInTheDocument();

    fireEvent.click(within(dialog).getByRole("button", { name: "图片" }));
    expect(useStudioStore.getState().activeView).toBe("images");
    expect(screen.queryByRole("dialog")).toBeNull();
  });

  it("opens the search field from the mobile menu", async () => {
    render(<TopBar modelOptions={[]} totalFiltered={0} hasItems onExportSelected={() => {}} />);

    fireEvent.click(screen.getByRole("button", { name: "打开菜单" }));
    const dialog = await screen.findByRole("dialog");
    fireEvent.click(within(dialog).getByRole("button", { name: "搜索" }));

    expect(screen.queryByRole("dialog")).toBeNull();
    const input = screen.getByLabelText("搜索作品");
    expect(input).toHaveAttribute("placeholder", "搜索");
    fireEvent.change(input, { target: { value: "霓虹" } });
    expect(useStudioStore.getState().searchQuery).toBe("霓虹");

    fireEvent.click(screen.getByRole("button", { name: "收起搜索" }));
    expect(screen.queryByLabelText("搜索作品")).toBeNull();
  });
});

import { render, screen } from "@testing-library/react";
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
});

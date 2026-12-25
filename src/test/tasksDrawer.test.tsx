import { render, screen } from "@testing-library/react";
import { beforeEach, describe, expect, it } from "vitest";
import { TasksDrawer } from "@/components/tasks/TasksDrawer";
import { useStudioStore } from "@/store/useStudioStore";
import { useTaskStore } from "@/store/useTaskStore";

beforeEach(() => {
  useTaskStore.setState({ tasks: [], hydrated: true });
  useStudioStore.setState({ tasksDrawerOpen: true });
});

describe("TasksDrawer header", () => {
  it("keeps a single-line header without the removed storage hint and portals to document.body", () => {
    const { container } = render(
      <TasksDrawer
        onRetry={() => {}}
        onDismiss={() => {}}
        onClearDone={() => {}}
        onOpenItem={() => {}}
      />,
    );

    const title = screen.getByRole("heading", { name: "任务队列" });
    expect(container.contains(title)).toBe(false);
    expect(document.body.contains(title)).toBe(true);
    expect(screen.queryByText(/刷新自动续传/)).toBeNull();
    expect(screen.queryByText(/\.tasks\.json/)).toBeNull();
    expect(title.parentElement).toHaveClass("items-center");
    expect(title.parentElement).toHaveClass("justify-between");
    expect(title.parentElement).toHaveClass("gap-3");
    expect(title).toHaveClass("min-w-0");
    expect(title.nextElementSibling).toHaveClass("shrink-0");
    expect(screen.getByRole("button", { name: "关闭任务队列" })).toBeInTheDocument();
  });
});

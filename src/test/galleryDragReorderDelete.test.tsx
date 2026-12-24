import { act, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { GalleryGrid } from "@/components/gallery/GalleryGrid";
import { useStudioStore } from "@/store/useStudioStore";
import { useTaskStore } from "@/store/useTaskStore";
import type { GalleryItem } from "@/types";

function makeItem(id: string): GalleryItem {
  return {
    id,
    mediaType: "image",
    mode: "text-to-image",
    provider: "openai",
    model: "gpt-image-2.6-sunburst",
    prompt: `prompt ${id}`,
    params: {},
    createdAt: "2026-01-01T00:00:00.000Z",
    filePath: `private/2026-01/${id}.png`,
    thumbPath: `private/2026-01/${id}.thumb.webp`,
    fileSize: 100,
    width: 864,
    height: 1536,
    favorite: false,
    isPrivate: true,
    albums: [],
    tags: [],
  };
}

function mockRect(left: number, top: number, width: number, height: number): DOMRect {
  return {
    left,
    top,
    width,
    height,
    right: left + width,
    bottom: top + height,
    x: left,
    y: top,
    toJSON: () => ({}),
  };
}

function dispatchPointer(
  target: EventTarget,
  type: "pointerdown" | "pointermove" | "pointerup" | "pointercancel",
  init: {
    pointerId?: number;
    clientX?: number;
    clientY?: number;
    button?: number;
    pointerType?: string;
  } = {},
) {
  const event = new MouseEvent(type, {
    bubbles: true,
    cancelable: true,
    clientX: init.clientX ?? 0,
    clientY: init.clientY ?? 0,
    button: init.button ?? 0,
  });
  Object.defineProperty(event, "pointerId", { value: init.pointerId ?? 1 });
  Object.defineProperty(event, "pointerType", { value: init.pointerType ?? "mouse" });
  act(() => {
    target.dispatchEvent(event);
  });
}

beforeEach(() => {
  vi.useFakeTimers();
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

afterEach(() => {
  vi.useRealTimers();
});

describe("GalleryGrid long-press drag reorder and bottom-right wastebasket delete", () => {
  it("keeps short clicks opening details without showing the wastebasket", () => {
    const onOpenItem = vi.fn();
    const onReorderItems = vi.fn();
    const onDropDelete = vi.fn();
    const items = [makeItem("a"), makeItem("b")];

    render(
      <GalleryGrid
        items={items}
        modelOptions={[]}
        isLoading={false}
        onOpenItem={onOpenItem}
        onToggleFavorite={() => {}}
        onReorderItems={onReorderItems}
        onDropDelete={onDropDelete}
      />,
    );

    const cardA = document.querySelector('[data-gallery-card-id="a"]') as HTMLDivElement;
    dispatchPointer(cardA, "pointerdown", { clientX: 60, clientY: 120 });
    act(() => {
      vi.advanceTimersByTime(100);
    });
    dispatchPointer(window, "pointerup", { clientX: 60, clientY: 120 });

    expect(screen.queryByTestId("gallery-trash-zone")).not.toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: "prompt a，打开详情" }));
    expect(onOpenItem).toHaveBeenCalledWith("a");
    expect(onReorderItems).not.toHaveBeenCalled();
    expect(onDropDelete).not.toHaveBeenCalled();
  });

  it("long-presses to reorder cards, updates numbering live, and shows an icon-free bottom-right wastebasket", () => {
    const onOpenItem = vi.fn();
    const onReorderItems = vi.fn();
    const onDropDelete = vi.fn();
    const items = [makeItem("a"), makeItem("b"), makeItem("c")];

    render(
      <GalleryGrid
        items={items}
        modelOptions={[]}
        isLoading={false}
        onOpenItem={onOpenItem}
        onToggleFavorite={() => {}}
        onReorderItems={onReorderItems}
        onDropDelete={onDropDelete}
      />,
    );

    // Initial numbering: a=03, b=02, c=01
    expect(screen.getByTestId("card-number-a")).toHaveTextContent("03");
    expect(screen.getByTestId("card-number-b")).toHaveTextContent("02");
    expect(screen.getByTestId("card-number-c")).toHaveTextContent("01");

    // Wastebasket is absent at rest.
    expect(screen.queryByTestId("gallery-trash-zone")).not.toBeInTheDocument();

    const cardA = document.querySelector('[data-gallery-card-id="a"]') as HTMLDivElement;
    const cardB = document.querySelector('[data-gallery-card-id="b"]') as HTMLDivElement;
    const cardC = document.querySelector('[data-gallery-card-id="c"]') as HTMLDivElement;

    vi.spyOn(cardA, "getBoundingClientRect").mockReturnValue(mockRect(20, 100, 200, 320));
    vi.spyOn(cardB, "getBoundingClientRect").mockReturnValue(mockRect(240, 100, 200, 320));
    vi.spyOn(cardC, "getBoundingClientRect").mockReturnValue(mockRect(460, 100, 200, 320));

    dispatchPointer(cardA, "pointerdown", { clientX: 80, clientY: 200 });
    act(() => {
      vi.advanceTimersByTime(150);
    });

    // Bottom-right wastebasket appears with strictly zero SVG icons.
    const trash = screen.getByTestId("gallery-trash-zone");
    expect(trash).toBeInTheDocument();
    expect(trash.querySelector("svg")).toBeNull();
    expect(trash).toHaveTextContent("拖至此删除");

    // Drag card A onto card C's slot.
    dispatchPointer(window, "pointermove", { clientX: 520, clientY: 200 });

    // Numbering updates immediately to reflect new order [b, c, a]: b=03, c=02, a=01.
    expect(screen.getByTestId("card-number-b")).toHaveTextContent("03");
    expect(screen.getByTestId("card-number-c")).toHaveTextContent("02");
    expect(screen.getByTestId("card-number-a")).toHaveTextContent("01");

    // Release commits reorder and suppresses accidental detail-modal click.
    dispatchPointer(window, "pointerup", { clientX: 520, clientY: 200 });
    expect(onReorderItems).toHaveBeenCalledWith(["b", "c", "a"]);
    expect(onDropDelete).not.toHaveBeenCalled();

    fireEvent.click(screen.getByRole("button", { name: "prompt a，打开详情" }));
    expect(onOpenItem).not.toHaveBeenCalled();
  });

  it("deletes the dragged image when dropped into the bottom-right wastebasket", () => {
    const onReorderItems = vi.fn();
    const onDropDelete = vi.fn();
    const items = [makeItem("a"), makeItem("b")];

    render(
      <GalleryGrid
        items={items}
        modelOptions={[]}
        isLoading={false}
        onOpenItem={() => {}}
        onToggleFavorite={() => {}}
        onReorderItems={onReorderItems}
        onDropDelete={onDropDelete}
      />,
    );

    const cardB = document.querySelector('[data-gallery-card-id="b"]') as HTMLDivElement;
    vi.spyOn(cardB, "getBoundingClientRect").mockReturnValue(mockRect(240, 100, 200, 320));

    dispatchPointer(cardB, "pointerdown", { clientX: 300, clientY: 200 });
    act(() => {
      vi.advanceTimersByTime(300);
    });

    const trash = screen.getByTestId("gallery-trash-zone");
    vi.spyOn(trash, "getBoundingClientRect").mockReturnValue(mockRect(1200, 740, 216, 136));

    dispatchPointer(window, "pointermove", { clientX: 1280, clientY: 800 });
    expect(trash).toHaveAttribute("data-active", "true");
    expect(trash).toHaveTextContent("松手删除");
    expect(trash.querySelector("svg")).toBeNull();

    dispatchPointer(window, "pointerup", { clientX: 1280, clientY: 800 });
    expect(onDropDelete).toHaveBeenCalledWith(items[1]);
    expect(onReorderItems).not.toHaveBeenCalled();
  });

  it("cancels drag cleanly on Escape without reordering or deleting", () => {
    const onReorderItems = vi.fn();
    const onDropDelete = vi.fn();
    const items = [makeItem("a"), makeItem("b")];

    render(
      <GalleryGrid
        items={items}
        modelOptions={[]}
        isLoading={false}
        onOpenItem={() => {}}
        onToggleFavorite={() => {}}
        onReorderItems={onReorderItems}
        onDropDelete={onDropDelete}
      />,
    );

    const cardA = document.querySelector('[data-gallery-card-id="a"]') as HTMLDivElement;
    const cardB = document.querySelector('[data-gallery-card-id="b"]') as HTMLDivElement;
    vi.spyOn(cardA, "getBoundingClientRect").mockReturnValue(mockRect(20, 100, 200, 320));
    vi.spyOn(cardB, "getBoundingClientRect").mockReturnValue(mockRect(240, 100, 200, 320));

    dispatchPointer(cardA, "pointerdown", { clientX: 80, clientY: 200 });
    act(() => {
      vi.advanceTimersByTime(150);
    });
    dispatchPointer(window, "pointermove", { clientX: 300, clientY: 200 });
    expect(screen.getByTestId("card-number-b")).toHaveTextContent("02");

    act(() => {
      window.dispatchEvent(new KeyboardEvent("keydown", { key: "Escape" }));
    });
    dispatchPointer(window, "pointerup", { clientX: 300, clientY: 200 });

    expect(screen.queryByTestId("gallery-trash-zone")).not.toBeInTheDocument();
    expect(onReorderItems).not.toHaveBeenCalled();
    expect(onDropDelete).not.toHaveBeenCalled();
    expect(screen.getByTestId("card-number-a")).toHaveTextContent("02");
    expect(screen.getByTestId("card-number-b")).toHaveTextContent("01");
  });
});

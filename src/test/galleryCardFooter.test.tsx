import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { GalleryCard } from "@/components/gallery/GalleryCard";
import { useStudioStore } from "@/store/useStudioStore";
import type { GalleryItem } from "@/types";

const item: GalleryItem = {
  id: "card-76",
  mediaType: "image",
  mode: "text-to-image",
  provider: "openai",
  model: "gpt-image-2.6-sunburst",
  prompt: "极简建筑光影，深夜雾面金属与暖色窗光",
  params: { size: "864x1536" },
  createdAt: "2026-12-25T00:00:00.000Z",
  filePath: "private/2026-12/card-76.png",
  thumbPath: "private/2026-12/card-76.thumb.webp",
  fileSize: 2048,
  width: 864,
  height: 1536,
  favorite: false,
  isPrivate: true,
  albums: [],
  tags: [],
};

beforeEach(() => {
  useStudioStore.setState({ selectMode: false, selectedIds: [] });
});

describe("GalleryCard hover footer and prompt copy", () => {
  it("shows only the index by default, reveals model + aspect ratio on hover, morphs index to copy-prompt button, and preserves favorite", async () => {
    const writeText = vi.fn().mockResolvedValue(undefined);
    Object.defineProperty(navigator, "clipboard", {
      configurable: true,
      value: { writeText },
    });

    const onOpen = vi.fn();
    const onToggleFavorite = vi.fn();

    render(
      <GalleryCard item={item} number={76} onOpen={onOpen} onToggleFavorite={onToggleFavorite} />,
    );

    // Index number is visible by default and fades out on hover
    const numEl = screen.getByTestId("card-number-card-76");
    expect(numEl).toHaveTextContent("76");
    expect(numEl).not.toHaveClass("opacity-0");
    expect(numEl).toHaveClass("group-hover:opacity-0", "group-hover:scale-75");
    expect(numEl).not.toHaveClass("group-focus-within:opacity-0");

    // Model badge + aspect ratio sit inside a hover-reveal pill
    const modelText = screen.getByText("GPT IMAGE 2.6");
    const ratioText = screen.getByText("9:16");
    expect(modelText.parentElement).toBe(ratioText.parentElement);
    expect(modelText.parentElement).toHaveClass("hover-reveal");

    // Copy button is hidden by default and reveals on hover in the same slot as the number
    const copyBtn = screen.getByRole("button", { name: "复制提示词" });
    expect(copyBtn).toHaveClass(
      "opacity-0",
      "scale-75",
      "group-hover:opacity-100",
      "group-hover:scale-100",
    );
    expect(copyBtn).not.toHaveClass("group-focus-within:opacity-100");
    expect(copyBtn.parentElement).toBe(numEl.parentElement);

    // Clicking copy copies the prompt without opening detail modal
    fireEvent.click(copyBtn);
    await waitFor(() => expect(writeText).toHaveBeenCalledWith(item.prompt));
    expect(onOpen).not.toHaveBeenCalled();

    // Studio top-right favorite button remains intact and clickable
    const favBtn = screen.getByRole("button", { name: "收藏" });
    fireEvent.click(favBtn);
    expect(onToggleFavorite).toHaveBeenCalledWith(item);
    expect(onOpen).not.toHaveBeenCalled();
  });
});

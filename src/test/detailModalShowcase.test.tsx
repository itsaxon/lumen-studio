import { fireEvent, render, screen, within } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";

vi.mock("@/services/api", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@/services/api")>();
  return { ...actual, IS_SHOWCASE_MODE: true };
});

import { DetailModal } from "@/components/gallery/DetailModal";
import type { GalleryItem } from "@/types";

const item: GalleryItem = {
  id: "kling-v4",
  mediaType: "image",
  mode: "text-to-image",
  provider: "bailian",
  model: "kling/kling-v4-image-generation",
  prompt: "一场夜色里的霓虹电影。",
  params: { resolution: "2k", aspect_ratio: "auto" },
  seed: 1,
  durationMs: 57100,
  createdAt: "2026-12-23T00:00:00.000Z",
  filePath: "public/2026-12/kling.png",
  thumbPath: "public/2026-12/kling.thumb.webp",
  fileSize: 100,
  width: 1536,
  height: 2720,
  favorite: false,
  isPrivate: false,
  albums: [],
  tags: [],
  usage: { imageCount: 1 },
};

function renderDetail() {
  return render(
    <DetailModal
      item={item}
      currentIndex={0}
      totalCount={1}
      hasPrev={false}
      hasNext={false}
      onClose={() => {}}
      onPrev={() => {}}
      onNext={() => {}}
      onToggleFavorite={() => {}}
    />,
  );
}

describe("DetailModal showcase trimming", () => {
  it("removes the provider path, generation info and duplicate prompt copy control", () => {
    renderDetail();

    expect(screen.queryByText(/kling\/kling-v4-image-generation/)).toBeNull();
    expect(screen.queryByText(/阿里云百炼/)).toBeNull();
    expect(screen.queryByText("生成信息")).toBeNull();
    expect(screen.queryByText("生成参数")).toBeNull();
    expect(screen.queryByText("下载无损原文件")).toBeNull();
    expect(screen.queryByRole("button", { name: "复制" })).toBeNull();

    expect(screen.getByText("KLING V4 IMAGE")).toBeInTheDocument();
    expect(screen.queryByText("提示词")).toBeNull();
    expect(screen.getByRole("button", { name: "复制提示词" })).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "下载" })).toBeInTheDocument();
  });

  it("makes the copy action the wide button and puts it before download", () => {
    renderDetail();

    const copy = screen.getByRole("button", { name: "复制提示词" });
    const download = screen.getByRole("link", { name: "下载" });
    expect(copy).toHaveClass("flex-1");
    expect(download).not.toHaveClass("flex-1");
    expect(copy.compareDocumentPosition(download) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
  });

  it("puts the icon-only pager directly under the image", () => {
    renderDetail();

    const image = screen.getByAltText(item.prompt);
    expect(image.className).not.toMatch(/\bborder-/);
    const prev = screen.getByRole("button", { name: "上一件作品" });
    const next = screen.getByRole("button", { name: "下一件作品" });
    expect(screen.queryByText(/切换作品/)).toBeNull();
    expect(prev).toBeDisabled();
    expect(next).toBeDisabled();
    expect(prev).not.toHaveClass("frost-pill");
    expect(prev).not.toHaveClass("rounded-full");
    expect(image).toHaveAttribute("width", "1536");
    expect(image).toHaveAttribute("height", "2720");
    expect(prev.parentElement).toBe(next.parentElement);
    expect(image.compareDocumentPosition(prev) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
  });

  it("opens a fullscreen viewer from the image, shows aspect ratio in the spec pill, and exposes a top-right close control", () => {
    renderDetail();

    const specPill = screen.getByTestId("detail-spec-pill");
    expect(specPill).toHaveTextContent("9:16");
    expect(specPill).not.toHaveTextContent("原图");

    fireEvent.click(screen.getByAltText(item.prompt));
    const fullscreen = screen.getByRole("dialog", { name: "全屏查看作品" });
    const close = screen.getByRole("button", { name: "关闭全屏" });
    expect(fullscreen).toContainElement(close);
    expect(within(fullscreen).getByAltText(item.prompt)).toBeInTheDocument();

    fireEvent.click(close);
    expect(screen.queryByRole("button", { name: "关闭全屏" })).toBeNull();
    expect(screen.queryByTestId("detail-variant-rail")).toBeNull();
  });

  it("renders a thumbnail rail for merged same-prompt variants and updates image, specs, model, download, and fullscreen", () => {
    const mergedItem: GalleryItem = {
      ...item,
      id: "rm-01-1",
      model: "doubao-seedream-5-0-pro-260628",
      filePath: "public/2026-12/rm-01-1.jpg",
      thumbPath: "public/2026-12/rm-01-1.thumb.webp",
      fileSize: 377 * 1024,
      width: 1584,
      height: 2816,
      variants: [
        {
          id: "rm-01-1",
          mediaType: "image",
          provider: "volcengine-ark",
          model: "doubao-seedream-5-0-pro-260628",
          filePath: "public/2026-12/rm-01-1.jpg",
          thumbPath: "public/2026-12/rm-01-1.thumb.webp",
          fileSize: 377 * 1024,
          width: 1584,
          height: 2816,
        },
        {
          id: "rm-01-2",
          mediaType: "image",
          provider: "openai",
          model: "gpt-image-2.6-sunburst",
          filePath: "public/2026-12/rm-01-2.png",
          thumbPath: "public/2026-12/rm-01-2.thumb.webp",
          fileSize: 512 * 1024,
          width: 1440,
          height: 2560,
        },
      ],
    };

    render(
      <DetailModal
        item={mergedItem}
        currentIndex={0}
        totalCount={1}
        hasPrev={false}
        hasNext={false}
        onClose={() => {}}
        onPrev={() => {}}
        onNext={() => {}}
        onToggleFavorite={() => {}}
      />,
    );

    const rail = screen.getByTestId("detail-variant-rail");
    const tabs = within(rail).getAllByRole("tab");
    expect(tabs).toHaveLength(2);
    expect(tabs[0]).toHaveAttribute("aria-selected", "true");
    expect(tabs[1]).toHaveAttribute("aria-selected", "false");

    const specPill = screen.getByTestId("detail-spec-pill");
    expect(specPill).toHaveTextContent("1584 × 2816");
    expect(specPill).toHaveTextContent("JPG");
    expect(screen.getByText("SEEDREAM 5.0 PRO")).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "下载" })).toHaveAttribute("download", "rm-01-1.jpg");

    // Switch to the second variant thumbnail
    fireEvent.click(tabs[1]!);

    expect(tabs[0]).toHaveAttribute("aria-selected", "false");
    expect(tabs[1]).toHaveAttribute("aria-selected", "true");
    expect(specPill).toHaveTextContent("1440 × 2560");
    expect(specPill).toHaveTextContent("PNG");
    expect(screen.getByText("GPT IMAGE 2.6")).toBeInTheDocument();
    expect(screen.queryByText("GPT IMAGE 2.6 SUNBURST")).toBeNull();
    expect(screen.getByRole("link", { name: "下载" })).toHaveAttribute("download", "rm-01-2.png");
    expect(screen.getByAltText(mergedItem.prompt)).toHaveAttribute(
      "src",
      expect.stringContaining("rm-01-2.png"),
    );

    // Fullscreen opens the active second variant
    fireEvent.click(screen.getByAltText(mergedItem.prompt));
    const fullscreen = screen.getByRole("dialog", { name: "全屏查看作品" });
    expect(within(fullscreen).getByAltText(mergedItem.prompt)).toHaveAttribute(
      "src",
      expect.stringContaining("rm-01-2.png"),
    );
  });
});

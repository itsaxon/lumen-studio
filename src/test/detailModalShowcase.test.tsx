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

function renderDetail(onClose = vi.fn()) {
  return render(
    <DetailModal
      item={item}
      currentIndex={0}
      totalCount={1}
      hasPrev={false}
      hasNext={false}
      onClose={onClose}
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

  it("opens a fullscreen viewer from the image, closes fullscreen on backdrop click, and closes detail on stage blank click", () => {
    const onClose = vi.fn();
    renderDetail(onClose);

    // Top-left pill displays aspect ratio instead of "原图"
    const specPill = screen.getByTestId("detail-spec-pill");
    expect(specPill).toHaveTextContent("9:16");
    expect(specPill).not.toHaveTextContent("原图");

    // Clicking the photo opens fullscreen without closing detail modal
    fireEvent.click(screen.getByAltText(item.prompt));
    expect(onClose).not.toHaveBeenCalled();

    const fullscreen = screen.getByRole("dialog", { name: "全屏查看作品" });
    const close = screen.getByRole("button", { name: "关闭全屏" });
    const fsImage = within(fullscreen).getByAltText(item.prompt);
    expect(fullscreen).toContainElement(close);
    expect(fsImage).toBeInTheDocument();
    expect(fsImage).toHaveClass("max-h-full", "max-w-full", "object-contain");
    expect(fsImage).not.toHaveClass("w-full", "h-full");

    // Clicking the fullscreen photo keeps fullscreen open
    fireEvent.click(fsImage);
    expect(screen.getByRole("dialog", { name: "全屏查看作品" })).toBeInTheDocument();
    expect(onClose).not.toHaveBeenCalled();

    // Clicking blank backdrop around the fullscreen photo exits fullscreen back to detail
    fireEvent.click(fullscreen);
    expect(screen.queryByRole("dialog", { name: "全屏查看作品" })).toBeNull();
    expect(onClose).not.toHaveBeenCalled();
    expect(screen.getByAltText(item.prompt)).toBeInTheDocument();

    // Clicking blank stage area in detail modal closes the modal
    fireEvent.click(screen.getByTestId("detail-stage"));
    expect(onClose).toHaveBeenCalledTimes(1);
  });
});

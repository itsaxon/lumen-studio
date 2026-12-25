import { fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";

vi.mock("@/services/api", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@/services/api")>();
  return { ...actual, IS_SHOWCASE_MODE: false };
});

import { DetailModal } from "@/components/gallery/DetailModal";
import type { GalleryItem } from "@/types";

const item: GalleryItem = {
  id: "seedream-1",
  mediaType: "image",
  mode: "text-to-image",
  provider: "modelgo",
  model: "doubao-seedream-5.0-pro",
  prompt: "场景：晚上，一间浴室里，墙上挂着一面原木框的镜子。",
  params: { size: "1440x2560" },
  createdAt: "2026-12-25T00:00:00.000Z",
  filePath: "private/2026-12/seedream.jpg",
  thumbPath: "private/2026-12/seedream.thumb.webp",
  fileSize: 389 * 1024,
  width: 1440,
  height: 2560,
  favorite: false,
  isPrivate: true,
  albums: [],
  tags: [],
};

describe("DetailModal studio layout parity with showcase", () => {
  it("matches showcase actions (wide copy prompt + download) and only adds the favorite button", () => {
    const onToggleFavorite = vi.fn();
    const onClose = vi.fn();

    render(
      <DetailModal
        item={item}
        currentIndex={0}
        totalCount={1}
        hasPrev={false}
        hasNext={false}
        onClose={onClose}
        onPrev={() => {}}
        onNext={() => {}}
        onToggleFavorite={onToggleFavorite}
      />,
    );

    const specPill = screen.getByTestId("detail-spec-pill");
    expect(specPill).toHaveTextContent("9:16");
    expect(specPill).not.toHaveTextContent("原图");

    const modelTitle = screen.getByText("SEEDREAM 5.0 PRO");
    const favoriteBtn = screen.getByRole("button", { name: "收藏" });
    const copyBtn = screen.getByRole("button", { name: "复制提示词" });
    const downloadLink = screen.getByRole("link", { name: "下载" });

    expect(modelTitle).toBeInTheDocument();
    expect(favoriteBtn).toBeInTheDocument();
    expect(favoriteBtn.parentElement).toHaveClass("-my-2");

    expect(copyBtn).toHaveClass("flex-1");
    expect(downloadLink).not.toHaveClass("flex-1");
    expect(
      copyBtn.compareDocumentPosition(downloadLink) & Node.DOCUMENT_POSITION_FOLLOWING,
    ).toBeTruthy();

    expect(screen.queryByRole("button", { name: "再创作" })).toBeNull();
    expect(screen.queryByRole("button", { name: "图生视频" })).toBeNull();
    expect(screen.queryByRole("button", { name: "删除作品" })).toBeNull();

    fireEvent.click(favoriteBtn);
    expect(onToggleFavorite).toHaveBeenCalledWith(item);
    expect(onClose).not.toHaveBeenCalled();

    // Clicking the photo enters fullscreen; clicking fullscreen backdrop returns to detail
    fireEvent.click(screen.getByAltText(item.prompt));
    const fullscreen = screen.getByRole("dialog", { name: "全屏查看作品" });
    fireEvent.click(fullscreen);
    expect(screen.queryByRole("dialog", { name: "全屏查看作品" })).toBeNull();
    expect(onClose).not.toHaveBeenCalled();

    // Clicking blank stage area closes detail modal
    fireEvent.click(screen.getByTestId("detail-stage"));
    expect(onClose).toHaveBeenCalledTimes(1);
  });
});

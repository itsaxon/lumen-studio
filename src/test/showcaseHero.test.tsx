import { fireEvent, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { ShowcaseHero } from "@/components/showcase/ShowcaseHero";
import type { GalleryItem } from "@/types";

function item(id: string, patch: Partial<GalleryItem> = {}): GalleryItem {
  return {
    id,
    mediaType: "image",
    mode: "text-to-image",
    provider: "openai",
    model: "gpt-image-2.6-sunburst",
    prompt: `prompt ${id}`,
    params: {},
    createdAt: "2026-01-01T00:00:00.000Z",
    filePath: `public/2026-01/${id}.png`,
    thumbPath: `public/2026-01/${id}.thumb.webp`,
    fileSize: 100,
    width: 1024,
    height: 1024,
    favorite: false,
    isPrivate: false,
    albums: [],
    tags: [],
    ...patch,
  };
}

const images = Array.from({ length: 20 }, (_, i) => item(`img-${i}`));
const pool = [
  ...images,
  item("vid-1", { mediaType: "video", thumbPath: undefined, filePath: "public/2026-01/vid-1.mp4" }),
];

function notifyMotionPreferenceChange() {
  const fn = (globalThis as Record<string, unknown>).__LUMEN_NOTIFY_MQ_CHANGE__;
  if (typeof fn === "function") (fn as () => void)();
}

afterEach(() => {
  vi.restoreAllMocks();
  (globalThis as Record<string, unknown>).__LUMEN_REDUCED_MOTION__ = false;
  notifyMotionPreferenceChange();
});

describe("ShowcaseHero — random, neutral, rightward marquee (owner acceptance)", () => {
  it("renders 12 real plates + 12 aria-hidden duplicates, excluding videos", () => {
    const { container } = render(<ShowcaseHero items={pool} onOpenItem={() => {}} />);
    const plates = screen.getAllByTestId("hero-plate");
    expect(plates).toHaveLength(12);
    const ids = plates.map((p) => p.getAttribute("data-item-id"));
    expect(ids).not.toContain("vid-1");
    expect(new Set(ids).size).toBe(12);

    const duplicates = container.querySelectorAll('button[aria-hidden="true"]');
    expect(duplicates).toHaveLength(12);
    for (const d of duplicates) expect(d.getAttribute("tabindex")).toBe("-1");
  });

  it("uses thumbnails (not multi-MB originals) for the first paint", () => {
    render(<ShowcaseHero items={pool} onOpenItem={() => {}} />);
    const firstImg = screen.getAllByTestId("hero-plate")[0]?.querySelector("img");
    expect(firstImg?.getAttribute("src")).toContain(".thumb.webp");
  });

  it("has no green (#47C86D) borders or accents anywhere in the hero", () => {
    const { container } = render(<ShowcaseHero items={pool} onOpenItem={() => {}} />);
    const html = container.innerHTML.toLowerCase();
    expect(html).not.toContain("47c86d");
    expect(html).not.toContain("71,200,109");
    expect(html).not.toContain("71, 200, 109");
    const plate = screen.getAllByTestId("hero-plate")[0];
    expect(plate?.className).toContain("border-white/20");
    expect(plate?.className).toContain("ring-white/85");
  });

  it("shuffles per mount: different Math.random streams pick different plates", () => {
    const randomSpy = vi.spyOn(Math, "random");
    randomSpy.mockReturnValue(0.999999); // identity shuffle
    const first = render(<ShowcaseHero items={pool} onOpenItem={() => {}} />);
    const firstId = screen.getAllByTestId("hero-plate")[0]?.getAttribute("data-item-id");
    first.unmount();

    randomSpy.mockReturnValue(0); // swap-with-front shuffle
    render(<ShowcaseHero items={pool} onOpenItem={() => {}} />);
    const secondId = screen.getAllByTestId("hero-plate")[0]?.getAttribute("data-item-id");
    expect(firstId).not.toBe(secondId);
  });

  it("auto-scrolls rightward via the duplicated marquee track", () => {
    render(<ShowcaseHero items={pool} onOpenItem={() => {}} />);
    const viewport = screen.getByTestId("hero-marquee");
    const track = screen.getByTestId("hero-marquee-track");
    expect(viewport.getAttribute("aria-roledescription")).toBe("carousel");
    expect(track.className).toContain("lumen-marquee-track");
    expect(track.style.getPropertyValue("--marquee-duration")).toMatch(/^\d+s$/);
    // Two identical halves => translateX(-50% -> 0) loops seamlessly rightward.
    expect(track.children).toHaveLength(24);
    expect(viewport.getAttribute("data-paused")).toBeNull();
  });

  it("uses the shared dot-matrix hero without the removed copy or pause control", () => {
    const { container } = render(<ShowcaseHero items={pool} onOpenItem={() => {}} />);
    expect(container.querySelector("canvas")).toBeInTheDocument();
    expect(container.firstElementChild).not.toHaveClass("dark");
    expect(screen.queryByText("GPT IMAGE 2.6")).toBeNull();
    expect(screen.queryByText("光影所至，帧帧原画。")).toBeNull();
    expect(screen.queryByText("浏览作品集")).toBeNull();
    expect(screen.queryByText("本地拉取运行")).toBeNull();
    expect(screen.queryByText("精选作品 · 每次随机")).toBeNull();
    expect(screen.queryByRole("button", { name: "暂停滚动" })).toBeNull();
    expect(screen.getByRole("heading", { name: "Lumen 原画展厅" })).toHaveClass("sr-only");
  });

  it("keeps plates reachable under prefers-reduced-motion", () => {
    (globalThis as Record<string, unknown>).__LUMEN_REDUCED_MOTION__ = true;
    notifyMotionPreferenceChange();
    render(<ShowcaseHero items={pool} onOpenItem={() => {}} />);
    expect(screen.getAllByTestId("hero-plate")).toHaveLength(12);
  });

  it("opens the lightbox with the clicked item id", () => {
    const onOpenItem = vi.fn();
    render(<ShowcaseHero items={pool} onOpenItem={onOpenItem} />);
    const plate = screen.getAllByTestId("hero-plate")[0]!;
    fireEvent.click(plate);
    expect(onOpenItem).toHaveBeenCalledWith(plate.getAttribute("data-item-id"));
  });

  it("renders no marquee or hero dot-grid bridge when the usable pool is empty", () => {
    render(<ShowcaseHero items={[item("v", { mediaType: "video" })]} onOpenItem={() => {}} />);
    expect(screen.queryByTestId("hero-marquee")).toBeNull();
    expect(screen.queryByTestId("showcase-hero-dot-grid")).toBeNull();
  });

  it("removes the divider line, sits flush at the bottom, and fades the dot grid strictly across the marquee height", () => {
    const { container } = render(<ShowcaseHero items={pool} onOpenItem={() => {}} />);
    const heroSection = container.firstElementChild;
    expect(heroSection).not.toHaveClass("border-b");

    const marqueeWrapper = screen.getByTestId("hero-marquee").parentElement;
    expect(marqueeWrapper).not.toHaveClass("pb-10");

    const dotGrid = screen.getByTestId("showcase-hero-dot-grid");
    expect(dotGrid).toHaveClass(
      "absolute",
      "inset-x-0",
      "bottom-0",
      "-z-10",
      "h-[180px]",
      "sm:h-[260px]",
      "lg:h-[300px]",
      "opacity-[0.18]",
    );
    expect(dotGrid.style.backgroundSize).toBe("18px 18px");
    expect(dotGrid.style.backgroundPosition).toBe("0px 100%");
    expect(dotGrid.style.maskImage).toContain("to top");
    expect(dotGrid.style.maskImage).toContain("transparent 100%");
  });
});

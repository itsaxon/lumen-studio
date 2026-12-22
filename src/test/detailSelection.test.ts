import { describe, expect, it } from "vitest";
import { resolveDetailSelection } from "@/lib/detailSelection";
import type { GalleryItem } from "@/types";

function item(id: string, trashed = false): GalleryItem {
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
    fileSize: 100,
    favorite: false,
    isPrivate: false,
    trashed,
    albums: [],
    tags: [],
  };
}

describe("resolveDetailSelection — selection/filter/scroll-lock regression", () => {
  const a = item("a");
  const b = item("b");
  const c = item("c");
  const trashed = item("t", true);
  const all = [a, b, c, trashed];

  it("returns null item when nothing is selected", () => {
    const r = resolveDetailSelection(null, [a, b], all);
    expect(r.item).toBeNull();
    expect(r.index).toBe(-1);
    expect(r.navList).toEqual([a, b]);
  });

  it("prefers the filtered list when it contains the selection", () => {
    const r = resolveDetailSelection("b", [b], all);
    expect(r.item?.id).toBe("b");
    expect(r.index).toBe(0);
    expect(r.navList).toEqual([b]);
    expect(r.totalCount).toBe(1);
  });

  it("falls back to all non-trashed items when filters exclude the selection", () => {
    // Hero can open any item even when the active filter hides it.
    const r = resolveDetailSelection("c", [a], all);
    expect(r.item?.id).toBe("c");
    expect(r.navList.map((i) => i.id)).toEqual(["a", "b", "c"]);
    expect(r.index).toBe(2);
  });

  it("yields null for a dangling id so the caller can restore scrolling", () => {
    // Regression: deleted/filtered-away id must NOT keep the modal-less
    // Lenis scroll lock engaged.
    const r = resolveDetailSelection("gone", [a], all);
    expect(r.item).toBeNull();
    expect(r.index).toBe(-1);
  });

  it("never resolves trashed items", () => {
    const r = resolveDetailSelection("t", [], all);
    expect(r.item).toBeNull();
  });
});

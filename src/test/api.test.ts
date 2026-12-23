import { afterEach, describe, expect, it, vi } from "vitest";
import { fetchGallery, resolveGalleryAssetUrl } from "@/services/api";

afterEach(() => {
  vi.unstubAllGlobals();
});

describe("fetchGallery — load failures must surface, never fake an empty gallery", () => {
  it("rejects with the server error message on HTTP failure (studio mode)", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn(
        async () =>
          new Response(JSON.stringify({ error: "gallery disk unavailable" }), { status: 500 }),
      ),
    );
    await expect(fetchGallery()).rejects.toThrow("gallery disk unavailable");
  });

  it("rejects with an HTTP fallback when the body has no error field", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn(async () => new Response("", { status: 503 })),
    );
    await expect(fetchGallery()).rejects.toThrow(/HTTP 503/);
  });

  it("returns items on success", async () => {
    const payload = {
      items: [{ id: "a" }],
      albums: [],
      tags: [],
      stats: { itemCount: 1 },
    };
    vi.stubGlobal(
      "fetch",
      vi.fn(async () => new Response(JSON.stringify(payload))),
    );
    const r = await fetchGallery();
    expect(r.items).toHaveLength(1);
  });

  it("only requests the local studio catalog (never the Pages showcase)", async () => {
    const payload = { items: [], albums: [], tags: [], stats: { itemCount: 0 } };
    const fetchMock = vi.fn(async (_input: unknown) => new Response(JSON.stringify(payload)));
    vi.stubGlobal("fetch", fetchMock);

    await fetchGallery();

    expect(fetchMock.mock.calls.map((call) => call[0])).toEqual(["/api/gallery"]);
  });
});

describe("resolveGalleryAssetUrl", () => {
  it("passes through remote and data URLs", () => {
    expect(resolveGalleryAssetUrl("https://x/y.png")).toBe("https://x/y.png");
    expect(resolveGalleryAssetUrl("data:image/png;base64,AA")).toBe("data:image/png;base64,AA");
    expect(resolveGalleryAssetUrl(undefined)).toBe("");
  });

  it("routes studio reference images through the guarded API, not /gallery/", () => {
    expect(resolveGalleryAssetUrl("refs/abc.png")).toBe("/api/gallery/refs/abc.png");
  });

  it("serves public media from the gallery route and strips leading slashes", () => {
    expect(resolveGalleryAssetUrl("/public/2026-01/x.png")).toBe("/gallery/public/2026-01/x.png");
    expect(resolveGalleryAssetUrl("public/2026-01/x.png")).toBe("/gallery/public/2026-01/x.png");
  });
});

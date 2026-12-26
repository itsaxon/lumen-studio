import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { fireEvent, render, screen } from "@testing-library/react";
import type { ReactNode } from "react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import App from "@/App";
import { useStudioStore } from "@/store/useStudioStore";
import { useTaskStore } from "@/store/useTaskStore";
import type { GalleryItem } from "@/types";

const api = vi.hoisted(() => ({
  IS_SHOWCASE_MODE: true,
  deleteGalleryItem: vi.fn(),
  exportGalleryZip: vi.fn(),
  fetchGallery: vi.fn(),
  fetchStudioProviders: vi.fn(),
  reorderGalleryItems: vi.fn(),
  updateGalleryItem: vi.fn(),
  resolveGalleryAssetUrl: (p: string) => `/gallery/${p}`,
}));

vi.mock("@/services/api", () => api);

vi.mock("@/components/showcase/ShowcaseHero", () => ({
  ShowcaseHero: () => null,
}));

vi.mock("@/components/motion/SmoothScrollProvider", () => ({
  SmoothScrollProvider: ({ children }: { children: ReactNode }) => children,
}));

function makeItem(id: string, provider: GalleryItem["provider"], model: string): GalleryItem {
  return {
    id,
    mediaType: "image",
    mode: "text-to-image",
    provider,
    model,
    prompt: `work-${id}`,
    params: {},
    createdAt: "2026-12-25T00:00:00.000Z",
    filePath: `public/2026-12/${id}.jpg`,
    thumbPath: `public/2026-12/${id}.thumb.webp`,
    fileSize: 1024,
    width: 1440,
    height: 2560,
    favorite: false,
    isPrivate: false,
    albums: [],
    tags: [],
  };
}

beforeEach(() => {
  vi.clearAllMocks();
  api.fetchGallery.mockResolvedValue({
    items: [
      makeItem("mg-1", "modelgo", "doubao-seedream-5.0-pro"),
      makeItem("ark-1", "volcengine-ark", "doubao-seedream-5-0-pro-260628"),
      makeItem("gpt-1", "openai", "gpt-image-2.6"),
      makeItem("gpt-2", "openai", "gpt-image-2.6-sunburst"),
    ],
    albums: [],
    tags: [],
    stats: {
      publicBytes: 3072,
      privateBytes: 0,
      totalBytes: 3072,
      itemCount: 3,
      publicItemCount: 3,
      largestFileBytes: 1024,
      warnings: [],
    },
  });
  api.fetchStudioProviders.mockResolvedValue({ providers: [], authorMode: false });
  useTaskStore.setState({ tasks: [], hydrated: true });
  useStudioStore.setState({
    activeView: "all",
    gridDensity: "m",
    searchQuery: "",
    filterProvider: "all",
    filterModel: "all",
    filterDate: "all",
    sortOrder: "newest",
    selectedItemId: null,
    selectMode: false,
    selectedIds: [],
    settingsOpen: false,
    tasksDrawerOpen: false,
  });
});

describe("Showcase model filter deduplication", () => {
  it("merges cross-provider aliases with the same display name into one filter pill", async () => {
    const queryClient = new QueryClient({
      defaultOptions: { queries: { retry: false } },
    });

    render(
      <QueryClientProvider client={queryClient}>
        <App />
      </QueryClientProvider>,
    );

    const seedreamButtons = await screen.findAllByRole("button", { name: "SEEDREAM 5.0 PRO" });
    expect(seedreamButtons).toHaveLength(1);
    const gptButtons = screen.getAllByRole("button", { name: "GPT IMAGE 2.6" });
    expect(gptButtons).toHaveLength(1);
    expect(screen.queryByRole("button", { name: "GPT IMAGE 2.6 SUNBURST" })).toBeNull();

    // Selecting SEEDREAM 5.0 PRO includes both ModelGo and Volcengine Ark works, excluding GPT.
    fireEvent.click(seedreamButtons[0]!);
    expect(screen.getByRole("button", { name: "work-mg-1，打开详情" })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "work-ark-1，打开详情" })).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "work-gpt-1，打开详情" })).toBeNull();
    expect(screen.queryByRole("button", { name: "work-gpt-2，打开详情" })).toBeNull();

    // Selecting GPT IMAGE 2.6 includes both gpt-image-2.6 and gpt-image-2.6-sunburst works.
    fireEvent.click(gptButtons[0]!);
    expect(screen.getByRole("button", { name: "work-gpt-1，打开详情" })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "work-gpt-2，打开详情" })).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "work-mg-1，打开详情" })).toBeNull();

    // Clicking the active pill again clears the filter back to all items.
    fireEvent.click(gptButtons[0]!);
    expect(screen.getByRole("button", { name: "work-mg-1，打开详情" })).toBeInTheDocument();
  });
});

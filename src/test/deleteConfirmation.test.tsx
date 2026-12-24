import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import type { ReactNode } from "react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import App from "@/App";
import { useStudioStore } from "@/store/useStudioStore";
import { useTaskStore } from "@/store/useTaskStore";
import type { GalleryItem } from "@/types";

const api = vi.hoisted(() => ({
  IS_SHOWCASE_MODE: false,
  deleteGalleryItem: vi.fn(async (_id: string) => {}),
  exportGalleryZip: vi.fn(async (_ids: string[]) => new Blob()),
  fetchGallery: vi.fn(),
  fetchStudioProviders: vi.fn(),
  reorderGalleryItems: vi.fn(async (ids: string[]) => ids),
  updateGalleryItem: vi.fn(),
  resolveGalleryAssetUrl: (p: string) => `/gallery/${p}`,
}));

vi.mock("@/services/api", () => api);

vi.mock("@/components/StudioLayer", () => ({
  default: () => null,
}));

vi.mock("@/components/motion/SmoothScrollProvider", () => ({
  SmoothScrollProvider: ({ children }: { children: ReactNode }) => children,
}));

const item: GalleryItem = {
  id: "item-1",
  mediaType: "image",
  mode: "text-to-image",
  provider: "openai",
  model: "gpt-image-2.6-sunburst",
  prompt: "待删除的作品",
  params: {},
  createdAt: "2026-01-01T00:00:00.000Z",
  filePath: "private/2026-01/item-1.png",
  thumbPath: "private/2026-01/item-1.thumb.webp",
  fileSize: 1024,
  favorite: false,
  isPrivate: true,
  albums: [],
  tags: [],
};

function galleryResponse(items: GalleryItem[]) {
  return {
    items,
    albums: [],
    tags: [],
    stats: {
      publicBytes: 0,
      privateBytes: items.length * 1024,
      totalBytes: items.length * 1024,
      itemCount: items.length,
      publicItemCount: 0,
      largestFileBytes: 0,
      warnings: [],
    },
  };
}

function renderApp() {
  const queryClient = new QueryClient({
    defaultOptions: { queries: { retry: false }, mutations: { retry: false } },
  });
  return render(
    <QueryClientProvider client={queryClient}>
      <App />
    </QueryClientProvider>,
  );
}

beforeEach(() => {
  vi.clearAllMocks();
  api.fetchGallery.mockResolvedValueOnce(galleryResponse([item]));
  api.fetchGallery.mockResolvedValue(galleryResponse([]));
  api.fetchStudioProviders.mockResolvedValue({ providers: [], authorMode: false });
  api.updateGalleryItem.mockResolvedValue(item);
  useTaskStore.setState({ tasks: [], hydrated: true });
  useStudioStore.setState({
    activeView: "all",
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

describe("photo deletion confirmation", () => {
  it("warns that deletion cannot be undone and only deletes after confirmation", async () => {
    renderApp();

    fireEvent.click(await screen.findByRole("button", { name: "待删除的作品，打开详情" }));
    const detail = await screen.findByRole("dialog", { name: /作品详情/ });

    fireEvent.click(within(detail).getByRole("button", { name: "删除作品" }));
    const confirm = await screen.findByRole("alertdialog");

    expect(within(confirm).getByText("删除这件作品？")).toBeInTheDocument();
    expect(within(confirm).getByText(/删除后无法恢复/)).toBeInTheDocument();
    expect(within(confirm).getByText(/文件将从本地磁盘永久移除/)).toBeInTheDocument();
    expect(api.deleteGalleryItem).not.toHaveBeenCalled();

    fireEvent.click(within(confirm).getByRole("button", { name: "取消" }));
    await waitFor(() => expect(screen.queryByRole("alertdialog")).not.toBeInTheDocument());
    expect(api.deleteGalleryItem).not.toHaveBeenCalled();
    expect(screen.getByRole("dialog", { name: /作品详情/ })).toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: "删除作品" }));
    fireEvent.click(
      within(await screen.findByRole("alertdialog")).getByRole("button", { name: "永久删除" }),
    );

    await waitFor(() => expect(api.deleteGalleryItem).toHaveBeenCalledWith("item-1"));
    await waitFor(() => expect(screen.queryByRole("alertdialog")).not.toBeInTheDocument());
  });
});

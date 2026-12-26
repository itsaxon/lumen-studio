import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { ImportModal } from "@/components/import/ImportModal";
import { BUILTIN_MODELS } from "@/config/models";
import { saveMediaToDisk } from "@/services/api";
import { useStudioStore } from "@/store/useStudioStore";

vi.mock("@/services/api", () => ({
  saveMediaToDisk: vi.fn(async (payload: Record<string, unknown>) => ({
    id: `saved_${Math.random().toString(36).slice(2, 7)}`,
    ...payload,
  })),
}));

function makeImageFile(name: string, type = "image/png", content = "fake-image-bytes"): File {
  return new File([content], name, { type });
}

function renderImportModal() {
  const queryClient = new QueryClient();
  const invalidateSpy = vi.spyOn(queryClient, "invalidateQueries");
  const view = render(
    <QueryClientProvider client={queryClient}>
      <ImportModal models={BUILTIN_MODELS} />
    </QueryClientProvider>,
  );
  return { ...view, invalidateSpy };
}

describe("ImportModal", () => {
  beforeEach(() => {
    vi.mocked(saveMediaToDisk).mockReset();
    vi.mocked(saveMediaToDisk).mockImplementation(async (payload: Record<string, unknown>) => ({
      id: `saved_${Math.random().toString(36).slice(2, 7)}`,
      mediaType: "image",
      mode: "text-to-image",
      provider: "volcengine-ark",
      model: String(payload.model ?? ""),
      prompt: String(payload.prompt ?? ""),
      params: {},
      createdAt: new Date().toISOString(),
      filePath: "private/2026-12/test.png",
      fileSize: 16,
      favorite: false,
      isPrivate: true,
      albums: [],
      tags: [],
    }));
    useStudioStore.setState({ importOpen: true });
  });

  it("opens with one clean entry and omits all removed toolbar/hint elements", () => {
    renderImportModal();

    expect(screen.getByRole("heading", { name: "录入本地作品" })).toBeInTheDocument();
    expect(screen.getAllByTestId(/^import-entry-/)).toHaveLength(1);
    expect(screen.getByText("#01")).toBeInTheDocument();

    // Verify all user-removed controls and hint copy stay absent
    expect(screen.queryByText(/应用到全部/)).toBeNull();
    expect(screen.queryByText(/批量选图拆条/)).toBeNull();
    expect(screen.queryByText(/批量粘贴提示词/)).toBeNull();
    expect(screen.queryByText(/单独改模型/)).toBeNull();
    expect(screen.queryByText(/复制条目/)).toBeNull();
    expect(screen.queryByText(/图生图/)).toBeNull();
    expect(screen.queryByText(/支持多选/)).toBeNull();
    expect(screen.queryByText(/支持批量填写多组/)).toBeNull();
    expect(screen.queryByText(/落盘结构与工作室生成完全一致/)).toBeNull();
    expect(screen.getByRole("button", { name: "新增一组提示词条目" })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "开始录入（0 张）" })).toBeDisabled();
  });

  it("supports one prompt with multiple photos plus batch prompt groups, saving each to disk identically to generated items", async () => {
    const { invalidateSpy } = renderImportModal();
    const fileInput = screen.getByLabelText("选择本地图片") as HTMLInputElement;

    // Entry #01: 1 prompt + 2 photos
    const entry0 = screen.getByTestId("import-entry-0");
    fireEvent.click(within(entry0).getByRole("button", { name: "添加照片" }));
    fireEvent.change(fileInput, {
      target: {
        files: [
          makeImageFile("shot-a.jpg", "image/jpeg", "img-a"),
          makeImageFile("shot-b.png", "image/png", "img-b"),
        ],
      },
    });
    fireEvent.change(screen.getByLabelText("第 1 组提示词"), {
      target: { value: "暮色雨后的城市高空天台" },
    });

    // Add Entry #02: 1 prompt + 1 photo + optional negative prompt
    fireEvent.click(screen.getByRole("button", { name: "新增一组提示词条目" }));
    const entry1 = screen.getByTestId("import-entry-1");
    fireEvent.click(within(entry1).getByRole("button", { name: "添加照片" }));
    fireEvent.change(fileInput, {
      target: {
        files: [makeImageFile("portrait.webp", "image/webp", "img-c")],
      },
    });
    fireEvent.change(screen.getByLabelText("第 2 组提示词"), {
      target: { value: "午后老洋房百叶窗光影" },
    });
    fireEvent.click(within(entry1).getByRole("button", { name: "+ 反向提示词（可选）" }));
    fireEvent.change(screen.getByLabelText("第 2 组反向提示词"), {
      target: { value: "低清, 模糊" },
    });

    const submitBtn = screen.getByRole("button", { name: "开始录入（3 张）" });
    expect(submitBtn).toBeEnabled();
    fireEvent.click(submitBtn);

    await waitFor(() => expect(saveMediaToDisk).toHaveBeenCalledTimes(3));
    await waitFor(() => expect(useStudioStore.getState().importOpen).toBe(false));
    expect(invalidateSpy).toHaveBeenCalledWith({ queryKey: ["gallery"] });

    const calls = vi.mocked(saveMediaToDisk).mock.calls.map(([payload]) => payload);
    // Saved in reverse visual order so #01 photo 1 lands at the top of the gallery.
    expect(calls[0]).toMatchObject({
      mediaType: "image",
      mode: "text-to-image",
      provider: "volcengine-ark",
      model: "doubao-seedream-5-0-pro-260628",
      modelName: "Seedream 5.0 Pro",
      prompt: "午后老洋房百叶窗光影",
      negativePrompt: "低清, 模糊",
      params: { output_format: "webp" },
      isPrivate: true,
      albums: [],
      tags: [],
    });
    expect(calls[0]?.batchId).toBeUndefined();

    // Entry #01's two photos share the exact same prompt and batchId
    expect(calls[1]).toMatchObject({
      mediaType: "image",
      mode: "text-to-image",
      provider: "volcengine-ark",
      model: "doubao-seedream-5-0-pro-260628",
      prompt: "暮色雨后的城市高空天台",
      params: { output_format: "png" },
      isPrivate: true,
    });
    expect(calls[2]).toMatchObject({
      mediaType: "image",
      mode: "text-to-image",
      provider: "volcengine-ark",
      model: "doubao-seedream-5-0-pro-260628",
      prompt: "暮色雨后的城市高空天台",
      params: { output_format: "jpeg" },
      isPrivate: true,
    });
    expect(calls[1]?.batchId).toBeTruthy();
    expect(calls[1]?.batchId).toBe(calls[2]?.batchId);
    expect(String(calls[2]?.sourceBase64)).toMatch(/^data:image\/jpeg;base64,/);
  });

  it("supports entering a custom model name and validates it before submit", async () => {
    renderImportModal();
    const fileInput = screen.getByLabelText("选择本地图片") as HTMLInputElement;

    fireEvent.click(screen.getByRole("button", { name: "选择模型" }));
    fireEvent.click(screen.getByRole("option", { name: "自定义模型" }));

    const customInput = screen.getByLabelText("自定义模型名称");
    expect(customInput).toBeInTheDocument();

    const entry0 = screen.getByTestId("import-entry-0");
    fireEvent.click(within(entry0).getByRole("button", { name: "添加照片" }));
    fireEvent.change(fileInput, {
      target: { files: [makeImageFile("mj.png", "image/png")] },
    });
    fireEvent.change(screen.getByLabelText("第 1 组提示词"), {
      target: { value: "极简混凝土美术馆" },
    });

    // Empty custom model name blocks submit
    expect(screen.getByRole("button", { name: "开始录入（1 张）" })).toBeDisabled();

    fireEvent.change(customInput, { target: { value: "Midjourney v7" } });
    const submitBtn = screen.getByRole("button", { name: "开始录入（1 张）" });
    expect(submitBtn).toBeEnabled();
    fireEvent.click(submitBtn);

    await waitFor(() => expect(saveMediaToDisk).toHaveBeenCalledTimes(1));
    expect(vi.mocked(saveMediaToDisk).mock.calls[0]?.[0]).toMatchObject({
      provider: "openai",
      model: "Midjourney v7",
      modelName: "Midjourney v7",
      prompt: "极简混凝土美术馆",
      isPrivate: true,
    });
  });

  it("keeps only failed photos when a batch partially fails so retrying does not duplicate", async () => {
    vi.mocked(saveMediaToDisk)
      .mockRejectedValueOnce(new Error("磁盘空间不足"))
      .mockResolvedValueOnce({
        id: "ok_1",
        mediaType: "image",
        mode: "text-to-image",
        provider: "volcengine-ark",
        model: "doubao-seedream-5-0-pro-260628",
        prompt: "测试部分失败",
        params: {},
        createdAt: new Date().toISOString(),
        filePath: "private/2026-12/ok_1.png",
        fileSize: 16,
        favorite: false,
        isPrivate: true,
        albums: [],
        tags: [],
      });

    renderImportModal();
    const fileInput = screen.getByLabelText("选择本地图片") as HTMLInputElement;

    const entry0 = screen.getByTestId("import-entry-0");
    fireEvent.click(within(entry0).getByRole("button", { name: "添加照片" }));
    fireEvent.change(fileInput, {
      target: {
        files: [makeImageFile("first.png"), makeImageFile("second.png")],
      },
    });
    fireEvent.change(screen.getByLabelText("第 1 组提示词"), {
      target: { value: "测试部分失败" },
    });

    fireEvent.click(screen.getByRole("button", { name: "开始录入（2 张）" }));

    await waitFor(() => expect(saveMediaToDisk).toHaveBeenCalledTimes(2));
    // Modal stays open with only the 1 failed photo remaining
    expect(useStudioStore.getState().importOpen).toBe(true);
    await waitFor(() => {
      expect(screen.getByText("1 张照片")).toBeInTheDocument();
      expect(screen.getByRole("button", { name: "开始录入（1 张）" })).toBeEnabled();
    });
  });
});

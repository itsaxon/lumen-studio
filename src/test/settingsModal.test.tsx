import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { SettingsModal } from "@/components/settings/SettingsModal";
import { PROVIDER_META } from "@/config/models";
import { saveProviderConfig } from "@/services/api";
import { useStudioStore } from "@/store/useStudioStore";
import type { ProviderId, ProviderStatus } from "@/types";

vi.mock("@/services/api", () => ({
  saveProviderConfig: vi.fn(async () => ({})),
}));

const PROVIDER_IDS: ProviderId[] = [
  "openai",
  "volcengine-ark",
  "bailian",
  "bailian-tokenplan",
  "modelgo",
];

function providerStatus(id: ProviderId, configured: boolean): ProviderStatus {
  return {
    id,
    name: PROVIDER_META[id].name,
    nameEn: PROVIDER_META[id].nameEn,
    configured,
    envVars: [],
    supportsImage: true,
    supportsVideo: true,
  };
}

function renderSettings(providers: ProviderStatus[]) {
  const queryClient = new QueryClient();
  return render(
    <QueryClientProvider client={queryClient}>
      <SettingsModal providers={providers} />
    </QueryClientProvider>,
  );
}

describe("SettingsModal", () => {
  beforeEach(() => {
    vi.mocked(saveProviderConfig).mockClear();
  });

  it("renders only provider configuration without the removed archive and notification controls", () => {
    useStudioStore.setState({ settingsOpen: true });
    renderSettings(PROVIDER_IDS.map((id) => providerStatus(id, false)));

    expect(screen.getByRole("heading", { name: "工作室配置" })).toBeInTheDocument();
    expect(screen.queryByText(/API 密钥仅保存在本地/)).toBeNull();
    expect(screen.queryByText(/模型提供商密钥配置/)).toBeNull();
    expect(screen.queryByText(/支持 gpt-image-2.6-sunburst/)).toBeNull();
    expect(screen.queryByText("本地磁盘归档与恢复")).toBeNull();
    expect(screen.queryByRole("button", { name: "扫描重建索引" })).toBeNull();
    expect(screen.queryByRole("button", { name: "导入 ZIP 恢复" })).toBeNull();
    expect(screen.queryByRole("button", { name: "导出全部备份" })).toBeNull();
    expect(screen.queryByRole("button", { name: "自定义模型" })).toBeNull();
    expect(screen.queryByRole("switch")).toBeNull();
  });

  it("keeps the status badge on one line without amber warning colours", () => {
    useStudioStore.setState({ settingsOpen: true });
    const { container } = renderSettings(PROVIDER_IDS.map((id) => providerStatus(id, false)));

    for (const badge of screen.getAllByText("未配置")) {
      expect(badge).toHaveClass("whitespace-nowrap");
    }
    expect(container.querySelector(".bg-amber-400")).toBeNull();
    expect(container.querySelector(".text-amber-300")).toBeNull();
  });

  it("hides provider-internal names, the base URL editor and .env.local copy", () => {
    useStudioStore.setState({ settingsOpen: true });
    renderSettings(PROVIDER_IDS.map((id) => providerStatus(id, false)));

    for (const _id of PROVIDER_IDS) {
      fireEvent.click(screen.getAllByRole("button", { name: "配置" })[0]!);

      expect(
        screen.queryByText(
          /BASE_URL|WORKSPACE_ID|DASHSCOPE_REGION|OPENAI_API_KEY|ARK_API_KEY|MODELGO_API_KEY/,
        ),
      ).toBeNull();
      expect(screen.queryByText(/\.env\.local/)).toBeNull();
      expect(screen.queryByPlaceholderText(/OPENAI_API_KEY/)).toBeNull();
      expect(screen.getAllByRole("button", { name: "保存" })).toHaveLength(1);

      fireEvent.click(screen.getByRole("button", { name: "收起" }));
    }
  });

  it("renders Bailian workspace ID hidden by default, full-width, and omits region on save", async () => {
    useStudioStore.setState({ settingsOpen: true });
    renderSettings(PROVIDER_IDS.map((id) => providerStatus(id, false)));

    const bailianIndex = PROVIDER_IDS.indexOf("bailian");
    fireEvent.click(screen.getAllByRole("button", { name: "配置" })[bailianIndex]!);

    const apiKeyInput = screen.getByLabelText("API 密钥");
    const workspaceInput = screen.getByLabelText("业务空间 ID");

    expect(screen.queryByText(/可灵|HappyWan/)).toBeNull();
    expect(screen.queryByLabelText("地域")).toBeNull();
    expect(screen.queryByText("地域")).toBeNull();
    expect(workspaceInput).toHaveAttribute("type", "password");
    expect(workspaceInput).toHaveAttribute("placeholder", "粘贴业务空间 ID...");
    expect(workspaceInput).toHaveClass(
      "h-8.5",
      "w-full",
      "rounded-xl",
      "pl-3",
      "pr-9",
      "font-mono",
      "text-xs",
    );
    expect(apiKeyInput).toHaveClass(
      "h-8.5",
      "w-full",
      "rounded-xl",
      "pl-3",
      "pr-9",
      "font-mono",
      "text-xs",
    );

    fireEvent.click(screen.getByRole("button", { name: "显示业务空间 ID" }));
    expect(workspaceInput).toHaveAttribute("type", "text");
    fireEvent.click(screen.getByRole("button", { name: "隐藏业务空间 ID" }));
    expect(workspaceInput).toHaveAttribute("type", "password");

    fireEvent.change(apiKeyInput, { target: { value: "sk-bailian-test" } });
    fireEvent.change(workspaceInput, { target: { value: "ws-demo" } });
    fireEvent.click(screen.getByRole("button", { name: "保存" }));

    await waitFor(() =>
      expect(saveProviderConfig).toHaveBeenCalledWith({
        DASHSCOPE_API_KEY: "sk-bailian-test",
        DASHSCOPE_WORKSPACE_ID: "ws-demo",
      }),
    );
  });

  it("shows masked placeholder for configured Bailian workspace ID, keeps it when blank, and clears both on clear", async () => {
    useStudioStore.setState({ settingsOpen: true });
    renderSettings(
      PROVIDER_IDS.map((id) =>
        id === "bailian"
          ? {
              ...providerStatus(id, true),
              maskedKey: "••••",
              maskedWorkspaceId: "••••",
            }
          : providerStatus(id, false),
      ),
    );

    const bailianIndex = PROVIDER_IDS.indexOf("bailian");
    expect(screen.queryByText("••••")).toBeNull();
    fireEvent.click(screen.getAllByRole("button", { name: /配置|修改/ })[bailianIndex]!);

    const apiKeyInput = screen.getByLabelText("API 密钥");
    const workspaceInput = screen.getByLabelText("业务空间 ID");

    expect(workspaceInput).toHaveValue("");
    expect(workspaceInput).toHaveAttribute("type", "password");
    expect(workspaceInput).toHaveAttribute("placeholder", "已配置（••••），留空保持不变");

    // Updating only API key leaves workspace ID untouched
    fireEvent.change(apiKeyInput, { target: { value: "sk-updated" } });
    fireEvent.click(screen.getByRole("button", { name: "保存" }));

    await waitFor(() =>
      expect(saveProviderConfig).toHaveBeenCalledWith({
        DASHSCOPE_API_KEY: "sk-updated",
      }),
    );
    expect(useStudioStore.getState().settingsOpen).toBe(true);

    // Reopen and click clear: clears both API key and workspace ID
    vi.mocked(saveProviderConfig).mockClear();
    fireEvent.click(screen.getAllByRole("button", { name: /配置|修改/ })[bailianIndex]!);
    fireEvent.click(screen.getByRole("button", { name: "清除密钥" }));

    await waitFor(() =>
      expect(saveProviderConfig).toHaveBeenCalledWith({
        DASHSCOPE_API_KEY: "",
        DASHSCOPE_WORKSPACE_ID: "",
      }),
    );
    expect(useStudioStore.getState().settingsOpen).toBe(true);
  });
});

describe("SettingsModal footer spacing", () => {
  it("cancels Tailwind's extra space-y bottom margin on the Done row", () => {
    useStudioStore.setState({ settingsOpen: true });
    renderSettings(PROVIDER_IDS.map((id) => providerStatus(id, false)));

    expect(screen.getByRole("button", { name: "完成" }).parentElement).toHaveClass("mb-0");
  });
});

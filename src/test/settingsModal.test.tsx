import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { SettingsModal } from "@/components/settings/SettingsModal";
import { PROVIDER_META } from "@/config/models";
import { useStudioStore } from "@/store/useStudioStore";
import type { ProviderId, ProviderStatus } from "@/types";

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
});

describe("SettingsModal footer spacing", () => {
  it("cancels Tailwind's extra space-y bottom margin on the Done row", () => {
    useStudioStore.setState({ settingsOpen: true });
    renderSettings(PROVIDER_IDS.map((id) => providerStatus(id, false)));

    expect(screen.getByRole("button", { name: "完成" }).parentElement).toHaveClass("mb-0");
  });
});

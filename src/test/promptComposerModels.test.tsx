import { fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { PromptComposer } from "@/components/composer/PromptComposer";
import { BUILTIN_MODELS, PROVIDER_META } from "@/config/models";
import { formatModelDisplayName } from "@/lib/utils";
import { useStudioStore } from "@/store/useStudioStore";
import type { ProviderId, ProviderStatus } from "@/types";

const PROVIDER_IDS: ProviderId[] = ["openai", "volcengine-ark", "bailian", "bailian-tokenplan"];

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

describe("PromptComposer model picker", () => {
  it("lists only English provider names and models from configured providers", async () => {
    useStudioStore.setState({
      mode: "text-to-image",
      provider: "openai",
      modelId: "gpt-image-2.6-sunburst",
      params: {},
      compareMode: false,
    });

    const configured = new Set<ProviderId>(["openai", "volcengine-ark"]);
    const providers = PROVIDER_IDS.map((id) => providerStatus(id, configured.has(id)));

    render(
      <PromptComposer
        models={BUILTIN_MODELS}
        providers={providers}
        onSubmitTasks={async () => {}}
      />,
    );

    fireEvent.click(screen.getByRole("button", { name: "选择模型" }));
    const dialog = await screen.findByRole("dialog");

    const compatibleModels = BUILTIN_MODELS.filter((m) => m.modes.includes("text-to-image"));
    const expected: string[] = [];
    for (const pid of PROVIDER_IDS) {
      if (!configured.has(pid)) continue;
      const providerModels = compatibleModels.filter((m) => m.provider === pid);
      if (providerModels.length === 0) continue;
      expected.push(PROVIDER_META[pid].nameEn);
      expected.push(...providerModels.map((m) => formatModelDisplayName(m.id)));
    }

    // No descriptions, badges, provider configuration statuses, or Chinese
    // provider names are present in the popover — only the provider headings
    // and the models available for the current generation mode.
    expect(dialog.textContent?.replace(/\s+/g, " ").trim()).toBe(expected.join(""));
    expect(within(dialog).getByText("Volcengine Ark")).toBeInTheDocument();
    expect(within(dialog).queryByText("Alibaba Bailian")).toBeNull();
    expect(within(dialog).queryByText("KLING V4 IMAGE")).toBeNull();
    expect(within(dialog).queryByText("火山方舟")).toBeNull();
    expect(within(dialog).queryByText("未配置")).toBeNull();
    expect(within(dialog).queryByText("Flagship")).toBeNull();
    expect(within(dialog).queryByText("精细画面与多图高保真编辑主力模型")).toBeNull();

    fireEvent.click(within(dialog).getByRole("button", { name: "SEEDREAM 5.5" }));
    expect(useStudioStore.getState().provider).toBe("volcengine-ark");
    expect(useStudioStore.getState().modelId).toBe("doubao-seedream-5-5-261028");
  });

  it("shows no models when no provider is configured", async () => {
    useStudioStore.setState({
      mode: "text-to-image",
      provider: "openai",
      modelId: "gpt-image-2.6-sunburst",
      params: {},
      compareMode: false,
      settingsOpen: false,
    });

    render(
      <PromptComposer
        models={BUILTIN_MODELS}
        providers={PROVIDER_IDS.map((id) => providerStatus(id, false))}
        onSubmitTasks={async () => {}}
      />,
    );

    fireEvent.click(screen.getByRole("button", { name: "模型：未配置" }));
    const dialog = await screen.findByRole("dialog");

    expect(within(dialog).getByText("尚未配置任何提供商")).toBeInTheDocument();
    expect(within(dialog).queryByText("OpenAI")).toBeNull();
    expect(within(dialog).queryByText("GPT IMAGE 2.6 SUNBURST")).toBeNull();
    expect(within(dialog).getByRole("button", { name: "前往配置" })).toBeInTheDocument();

    fireEvent.click(within(dialog).getByRole("button", { name: "前往配置" }));
    expect(useStudioStore.getState().settingsOpen).toBe(true);
    useStudioStore.setState({ settingsOpen: false });
  });

  it("falls back to a configured provider's model when the stored one is unavailable", async () => {
    useStudioStore.setState({
      mode: "text-to-image",
      provider: "volcengine-ark",
      modelId: "doubao-seedream-5-5-261028",
      params: {},
      compareMode: false,
    });

    render(
      <PromptComposer
        models={BUILTIN_MODELS}
        providers={PROVIDER_IDS.map((id) => providerStatus(id, id === "openai"))}
        onSubmitTasks={async () => {}}
      />,
    );

    await waitFor(() => expect(useStudioStore.getState().provider).toBe("openai"));
    expect(useStudioStore.getState().modelId).toBe("gpt-image-2.6-sunburst");
    expect(screen.getByRole("button", { name: "选择模型" })).toHaveTextContent("GPT IMAGE 2.6");
  });

  it("only offers configured providers' models in the compare popover", async () => {
    useStudioStore.setState({
      mode: "text-to-image",
      provider: "openai",
      modelId: "gpt-image-2.6-sunburst",
      params: {},
      compareMode: false,
    });

    render(
      <PromptComposer
        models={BUILTIN_MODELS}
        providers={PROVIDER_IDS.map((id) => providerStatus(id, id === "openai"))}
        onSubmitTasks={async () => {}}
      />,
    );

    fireEvent.click(screen.getByRole("button", { name: "多模型并行对比" }));
    const dialog = await screen.findByRole("dialog");
    expect(within(dialog).getByText("GPT IMAGE 2.6 SUNBURST")).toBeInTheDocument();
    expect(within(dialog).queryByText("SEEDREAM 5.5")).toBeNull();
  });

  it("hides the compare trigger when no model is available", () => {
    useStudioStore.setState({
      mode: "text-to-image",
      provider: "openai",
      modelId: "gpt-image-2.6-sunburst",
      params: {},
      compareMode: false,
    });

    render(
      <PromptComposer
        models={BUILTIN_MODELS}
        providers={PROVIDER_IDS.map((id) => providerStatus(id, false))}
        onSubmitTasks={async () => {}}
      />,
    );

    expect(screen.queryByRole("button", { name: "多模型并行对比" })).toBeNull();
  });

  it("exits a stale compare mode when no model is available", async () => {
    useStudioStore.setState({
      mode: "text-to-image",
      provider: "openai",
      modelId: "gpt-image-2.6-sunburst",
      params: {},
      compareMode: true,
    });

    render(
      <PromptComposer
        models={BUILTIN_MODELS}
        providers={PROVIDER_IDS.map((id) => providerStatus(id, false))}
        onSubmitTasks={async () => {}}
      />,
    );

    await waitFor(() => expect(useStudioStore.getState().compareMode).toBe(false));
    expect(screen.getByRole("button", { name: "模型：未配置" })).toBeInTheDocument();
  });
});

describe("PromptComposer parameters trigger", () => {
  it("renders as an icon-only button without a parameter summary", () => {
    useStudioStore.setState({
      mode: "text-to-image",
      provider: "openai",
      modelId: "gpt-image-2.6-sunburst",
      params: {},
      compareMode: false,
    });

    render(
      <PromptComposer
        models={BUILTIN_MODELS}
        providers={[providerStatus("openai", true)]}
        onSubmitTasks={async () => {}}
      />,
    );

    const paramsButton = screen.getByRole("button", { name: "生成参数" });
    expect(paramsButton).toHaveAttribute("title", "生成参数");
    expect(paramsButton).toHaveTextContent("");
    expect(within(paramsButton).queryByText("AUTO")).toBeNull();
    expect(paramsButton.querySelector("svg")).toBeInTheDocument();
  });

  it("hides the parameters trigger when no model is available", () => {
    useStudioStore.setState({
      mode: "text-to-image",
      provider: "openai",
      modelId: "gpt-image-2.6-sunburst",
      params: {},
      compareMode: false,
    });

    render(
      <PromptComposer
        models={BUILTIN_MODELS}
        providers={PROVIDER_IDS.map((id) => providerStatus(id, false))}
        onSubmitTasks={async () => {}}
      />,
    );

    expect(screen.queryByRole("button", { name: "生成参数" })).toBeNull();
  });
});

describe("PromptComposer reference upload", () => {
  it("renders a single flat upload control without a nested track", () => {
    useStudioStore.setState({
      mode: "image-to-image",
      provider: "openai",
      modelId: "gpt-image-2.6-sunburst",
      params: {},
      references: [],
      compareMode: false,
    });

    render(
      <PromptComposer
        models={BUILTIN_MODELS}
        providers={[providerStatus("openai", true)]}
        onSubmitTasks={async () => {}}
      />,
    );

    const upload = screen.getByRole("button", { name: "上传参考图" });
    expect(upload.closest(".frost-track")).toBeNull();
    expect(upload).not.toHaveClass("frost-pill");
    expect(upload.querySelector("svg")).toBeInTheDocument();
  });
});

describe("PromptComposer prompt placeholder", () => {
  it("uses the concise placeholder in image and video modes", () => {
    const providers = PROVIDER_IDS.map((id) => providerStatus(id, true));
    useStudioStore.setState({
      mode: "text-to-image",
      provider: "openai",
      modelId: "gpt-image-2.6-sunburst",
      params: {},
      compareMode: false,
    });

    const first = render(
      <PromptComposer
        models={BUILTIN_MODELS}
        providers={providers}
        onSubmitTasks={async () => {}}
      />,
    );
    expect(screen.getByPlaceholderText("描述你想生成的画面...")).toBeInTheDocument();
    first.unmount();

    useStudioStore.setState({ mode: "text-to-video" });
    render(
      <PromptComposer
        models={BUILTIN_MODELS}
        providers={providers}
        onSubmitTasks={async () => {}}
      />,
    );
    expect(screen.getByPlaceholderText("描述你想生成的画面...")).toBeInTheDocument();
  });
});

describe("OpenAI image parameter panel", () => {
  it("keeps Chinese field labels while using uppercase English options and new defaults", async () => {
    useStudioStore.setState({
      mode: "text-to-image",
      provider: "openai",
      modelId: "gpt-image-2.6-sunburst",
      params: {},
      compareMode: false,
    });

    render(
      <PromptComposer
        models={BUILTIN_MODELS}
        providers={[providerStatus("openai", true)]}
        onSubmitTasks={async () => {}}
      />,
    );

    fireEvent.click(screen.getByRole("button", { name: "生成参数" }));
    const dialog = await screen.findByRole("dialog");

    expect(within(dialog).getByText("生成参数")).toBeInTheDocument();
    expect(within(dialog).getByText("单次生成数量")).toBeInTheDocument();
    for (const label of ["分辨率", "画质", "规划复杂度", "背景", "格式", "审核强度"]) {
      expect(within(dialog).getByText(label)).toBeInTheDocument();
    }
    expect(within(dialog).queryByText("RESOLUTION")).toBeNull();
    expect(within(dialog).queryByText(/\(auto\)/i)).toBeNull();

    const optionTexts = within(dialog)
      .getAllByRole("option")
      .map((option) => option.textContent?.trim() ?? "");
    expect(optionTexts).toContain("AUTO");
    expect(optionTexts).toContain("JPEG");
    expect(optionTexts).toContain("LOW");
    expect(optionTexts).toContain("TRANSPARENT (PNG/WEBP)");
    expect(optionTexts.every((text) => text === text.toUpperCase())).toBe(true);

    const selects = within(dialog).getAllByRole("combobox");
    expect(selects.map((select) => (select as HTMLSelectElement).value)).toEqual([
      "864x1536",
      "high",
      "high",
      "auto",
      "jpeg",
      "low",
    ]);
  });

  it("keeps the localized parameter panel for non-OpenAI models", async () => {
    useStudioStore.setState({
      mode: "text-to-image",
      provider: "volcengine-ark",
      modelId: "doubao-seedream-5-5-261028",
      params: {},
      compareMode: false,
    });

    render(
      <PromptComposer
        models={BUILTIN_MODELS}
        providers={[providerStatus("volcengine-ark", true)]}
        onSubmitTasks={async () => {}}
      />,
    );

    fireEvent.click(screen.getByRole("button", { name: "生成参数" }));
    const dialog = await screen.findByRole("dialog");
    expect(within(dialog).getByText("生成参数")).toBeInTheDocument();
    expect(within(dialog).getByText("分辨率")).toBeInTheDocument();
    expect(within(dialog).getByRole("option", { name: "2K (默认)" })).toBeInTheDocument();
  });
});

describe("PromptComposer prompt input height", () => {
  it("returns the prompt input to its initial height after submitting", async () => {
    useStudioStore.setState({
      mode: "text-to-image",
      provider: "openai",
      modelId: "gpt-image-2.6-sunburst",
      prompt: "",
      negativePrompt: "",
      params: {},
      references: [],
      batchCount: 1,
      compareMode: false,
      compareModelKeys: [],
    });

    const onSubmit = vi.fn(async () => {});
    render(
      <PromptComposer
        models={BUILTIN_MODELS}
        providers={[providerStatus("openai", true)]}
        onSubmitTasks={onSubmit}
      />,
    );

    const textarea = screen.getByPlaceholderText("描述你想生成的画面...");
    Object.defineProperty(textarea, "scrollHeight", { configurable: true, value: 420 });
    fireEvent.change(textarea, { target: { value: "A detailed prompt" } });
    await waitFor(() => expect(textarea.style.height).toBe("288px"));

    fireEvent.click(screen.getByRole("button", { name: "立即生成" }));
    await waitFor(() => expect(onSubmit).toHaveBeenCalledTimes(1));
    await waitFor(() => expect(textarea.style.height).toBe(""));
    expect(useStudioStore.getState().prompt).toBe("A detailed prompt");

    fireEvent.change(textarea, { target: { value: "A detailed prompt!" } });
    await waitFor(() => expect(textarea.style.height).toBe("288px"));
  });
});

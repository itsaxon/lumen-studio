import { loadEnv } from "vite";
import type { ProviderId, ProviderStatus } from "../src/types/index.ts";

export interface ResolvedProviderConfig {
  id: ProviderId;
  apiKey: string;
  baseUrl: string;
  configured: boolean;
  extraHeaders?: Record<string, string>;
}

export function resolveProvidersFromEnv(projectRoot = process.cwd()): {
  configs: Record<ProviderId, ResolvedProviderConfig>;
  statuses: ProviderStatus[];
} {
  // Load ALL env vars (empty prefix) from .env, .env.local, etc. (server-side only!)
  const env = { ...process.env, ...loadEnv("development", projectRoot, "") };

  const openaiKey = (env.OPENAI_API_KEY || "").trim();
  const openaiBase = (env.OPENAI_BASE_URL || "https://api.openai.com/v1").replace(/\/+$/, "");

  const arkKey = (env.ARK_API_KEY || "").trim();
  const arkBase = (env.ARK_BASE_URL || "https://ark.cn-beijing.volces.com/api/v3").replace(
    /\/+$/,
    "",
  );

  const dashKey = (env.DASHSCOPE_API_KEY || "").trim();
  const dashWorkspace = (env.DASHSCOPE_WORKSPACE_ID || "").trim();
  const dashRegion = (env.DASHSCOPE_REGION || "cn-beijing").trim();
  const dashBaseOverride = (env.DASHSCOPE_BASE_URL || "").trim();
  const dashBase = (
    dashBaseOverride ||
    (dashWorkspace
      ? `https://${dashWorkspace}.${dashRegion}.maas.aliyuncs.com`
      : "https://dashscope.aliyuncs.com")
  ).replace(/\/+$/, "");

  const tpKey = (env.DASHSCOPE_TOKENPLAN_API_KEY || "").trim();
  const tpBase = (
    env.DASHSCOPE_TOKENPLAN_BASE_URL || "https://token-plan.cn-beijing.maas.aliyuncs.com"
  ).replace(/\/+$/, "");

  const configs: Record<ProviderId, ResolvedProviderConfig> = {
    openai: {
      id: "openai",
      apiKey: openaiKey,
      baseUrl: openaiBase,
      configured: openaiKey.length > 0,
    },
    "volcengine-ark": {
      id: "volcengine-ark",
      apiKey: arkKey,
      baseUrl: arkBase,
      configured: arkKey.length > 0,
    },
    bailian: {
      id: "bailian",
      apiKey: dashKey,
      baseUrl: dashBase,
      configured: dashKey.length > 0,
    },
    "bailian-tokenplan": {
      id: "bailian-tokenplan",
      apiKey: tpKey,
      baseUrl: tpBase,
      configured: tpKey.length > 0,
    },
  };

  const statuses: ProviderStatus[] = [
    {
      id: "openai",
      name: "OpenAI",
      nameEn: "OpenAI",
      configured: configs.openai.configured,
      envVars: ["OPENAI_API_KEY", "OPENAI_BASE_URL"],
      baseUrl: openaiBase,
      supportsImage: true,
      supportsVideo: false,
      note: "支持 gpt-image-2.6-sunburst / flare 文生图与多图编辑",
      noteEn: "Supports gpt-image-2.6-sunburst / flare image generation & editing",
    },
    {
      id: "volcengine-ark",
      name: "火山方舟（按量付费）",
      nameEn: "Volcengine Ark (Pay-as-you-go)",
      configured: configs["volcengine-ark"].configured,
      envVars: ["ARK_API_KEY", "ARK_BASE_URL"],
      baseUrl: arkBase,
      supportsImage: true,
      supportsVideo: true,
      note: "支持 Seedream 5.5/5.0/4.0 生图与 Seedance 2.6/2.5/2.0 视频",
      noteEn: "Supports Seedream 5.5/5.0/4.0 images & Seedance 2.6/2.5/2.0 video",
    },
    {
      id: "bailian",
      name: "阿里云百炼（按量付费）",
      nameEn: "Alibaba Bailian (Pay-as-you-go)",
      configured: configs.bailian.configured,
      envVars: ["DASHSCOPE_API_KEY", "DASHSCOPE_WORKSPACE_ID", "DASHSCOPE_REGION"],
      baseUrl: dashBase,
      supportsImage: true,
      supportsVideo: true,
      note: dashWorkspace
        ? `已绑定业务空间专属域名 (${dashWorkspace}.${dashRegion})，支持 HappyWan 全系列`
        : "未填 DASHSCOPE_WORKSPACE_ID，当前走共享域名（调用 HappyWan 需填写业务空间 ID）",
      noteEn: dashWorkspace
        ? `Bound to workspace endpoint (${dashWorkspace}.${dashRegion}), HappyWan enabled`
        : "Using shared DashScope domain (set DASHSCOPE_WORKSPACE_ID to enable HappyWan)",
    },
    {
      id: "bailian-tokenplan",
      name: "阿里云百炼 TokenPlan",
      nameEn: "Alibaba Bailian TokenPlan",
      configured: configs["bailian-tokenplan"].configured,
      envVars: ["DASHSCOPE_TOKENPLAN_API_KEY", "DASHSCOPE_TOKENPLAN_BASE_URL"],
      baseUrl: tpBase,
      supportsImage: true,
      supportsVideo: true,
      note: "使用 sk-sp- 专属 Key（仅北京地域，无需 WorkspaceId），支持千问3.0/万相2.7/HappyWan/万相3.0/HappyHorse",
      noteEn:
        "Uses dedicated sk-sp- key (Beijing only, no WorkspaceId needed) for Qwen 3.0, Wan 2.7/3.0, HappyWan & HappyHorse",
    },
  ];

  return { configs, statuses };
}

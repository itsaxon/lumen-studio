import fsp from "node:fs/promises";
import path from "node:path";
import { loadEnv } from "vite";
import type { ProviderId, ProviderStatus } from "../src/types/index.ts";
import { HttpError } from "./security.ts";

export const ALLOWED_PROVIDER_ENV_KEYS = new Set([
  "OPENAI_API_KEY",
  "OPENAI_BASE_URL",
  "ARK_API_KEY",
  "ARK_BASE_URL",
  "DASHSCOPE_API_KEY",
  "DASHSCOPE_WORKSPACE_ID",
  "DASHSCOPE_REGION",
  "DASHSCOPE_BASE_URL",
  "DASHSCOPE_TOKENPLAN_API_KEY",
  "DASHSCOPE_TOKENPLAN_BASE_URL",
  "MODELGO_API_KEY",
  "MODELGO_BASE_URL",
]);

export function maskSecret(value: string): string {
  const v = value.trim();
  if (!v) return "";
  if (v.length <= 8) return "••••";
  return `${v.slice(0, 4)}••••${v.slice(-4)}`;
}

/**
 * Incrementally update whitelisted provider keys in `.env.local` while
 * preserving comments, blank lines, and unrelated variables (e.g. LUMEN_AUTHOR_MODE).
 */
export async function updateEnvLocal(
  updates: Record<string, string | null>,
  projectRoot = process.cwd(),
): Promise<void> {
  const entries = Object.entries(updates);
  if (entries.length === 0) return;

  const sanitized = new Map<string, string>();
  for (const [key, rawVal] of entries) {
    if (!ALLOWED_PROVIDER_ENV_KEYS.has(key)) {
      throw new HttpError(400, `Unsupported env key: ${key}`);
    }
    const val = rawVal === null ? "" : String(rawVal).trim();
    if (/[\r\n\0]/.test(val)) {
      throw new HttpError(400, `Invalid characters in ${key}`);
    }
    sanitized.set(key, val);
  }

  const envPath = path.join(projectRoot, ".env.local");
  let existing = "";
  try {
    existing = await fsp.readFile(envPath, "utf-8");
  } catch {
    existing =
      "# Lumen Studio — Local API Credentials (auto-updated from Studio Settings, gitignored)\n";
  }

  const eol = existing.includes("\r\n") ? "\r\n" : "\n";
  const lines = existing.split(/\r?\n/);
  const written = new Set<string>();

  const nextLines = lines.map((line) => {
    const match = line.match(/^\s*([A-Za-z_][A-Za-z0-9_]*)\s*=/);
    const k = match?.[1];
    if (k && sanitized.has(k)) {
      written.add(k);
      return `${k}=${sanitized.get(k)}`;
    }
    return line;
  });

  for (const [k, v] of sanitized.entries()) {
    if (!written.has(k)) {
      if (nextLines.length > 0 && nextLines[nextLines.length - 1] !== "") {
        nextLines.push(`${k}=${v}`);
      } else if (nextLines.length > 0) {
        nextLines.splice(nextLines.length - 1, 0, `${k}=${v}`);
      } else {
        nextLines.push(`${k}=${v}`);
      }
    }
  }

  let output = nextLines.join(eol);
  if (!output.endsWith(eol)) output += eol;
  await fsp.writeFile(envPath, output, "utf-8");
}

export interface ResolvedProviderConfig {
  id: ProviderId;
  apiKey: string;
  baseUrl: string;
  configured: boolean;
  extraHeaders?: Record<string, string>;
}

/**
 * Validate a provider base URL: must parse, be https (http only for loopback
 * test servers) and carry no credentials. Invalid values fall back to the
 * official endpoint instead of silently proxying keys to arbitrary hosts.
 */
function safeBaseUrl(raw: string | undefined, fallback: string, envName: string): string {
  const trimmed = (raw || "").trim().replace(/\/+$/, "");
  if (!trimmed) return fallback;
  try {
    const url = new URL(trimmed);
    const loopback =
      url.hostname === "localhost" || url.hostname === "127.0.0.1" || url.hostname === "[::1]";
    if (url.username || url.password) throw new Error("credentials in URL");
    if (url.protocol !== "https:" && !(url.protocol === "http:" && loopback)) {
      throw new Error(`unsupported protocol ${url.protocol}`);
    }
    return trimmed;
  } catch (err) {
    console.warn(
      `[lumen-studio] Ignoring invalid ${envName} (${trimmed}): ${err instanceof Error ? err.message : err}. Using ${fallback}.`,
    );
    return fallback;
  }
}

/**
 * Normalize DASHSCOPE_WORKSPACE_ID whether the user pasted:
 * - pure workspace id: `ws-xxxx`
 * - full workspace host: `ws-xxxx.cn-beijing.maas.aliyuncs.com`
 * - full URL: `https://ws-xxxx.cn-beijing.maas.aliyuncs.com[/...]`
 */
export function resolveDashscopeWorkspaceUrl(
  rawWorkspace: string,
  region: string,
): { baseUrl: string; displayHost: string } | null {
  const cleaned = rawWorkspace.trim().replace(/\/+$/, "");
  if (!cleaned) return null;
  if (/^https?:\/\//i.test(cleaned)) {
    try {
      const u = new URL(cleaned);
      return { baseUrl: u.origin, displayHost: u.host };
    } catch {
      return null;
    }
  }
  if (cleaned.includes(".")) {
    const host = cleaned.split("/")[0] || cleaned;
    return { baseUrl: `https://${host}`, displayHost: host };
  }
  const host = `${cleaned}.${region}.maas.aliyuncs.com`;
  return { baseUrl: `https://${host}`, displayHost: host };
}

export function resolveProvidersFromEnv(projectRoot = process.cwd()): {
  configs: Record<ProviderId, ResolvedProviderConfig>;
  statuses: ProviderStatus[];
  authorMode: boolean;
} {
  // Load ALL env vars (empty prefix) from .env, .env.local, etc. (server-side only!)
  // Real process.env wins over dotenv files so CI/shell overrides are respected.
  const env = { ...loadEnv("development", projectRoot, ""), ...process.env };
  const authorMode = (env.LUMEN_AUTHOR_MODE || "").trim().toLowerCase() === "true";

  const openaiKey = (env.OPENAI_API_KEY || "").trim();
  const openaiBase = safeBaseUrl(
    env.OPENAI_BASE_URL,
    "https://api.openai.com/v1",
    "OPENAI_BASE_URL",
  );

  const arkKey = (env.ARK_API_KEY || "").trim();
  const arkBase = safeBaseUrl(
    env.ARK_BASE_URL,
    "https://ark.cn-beijing.volces.com/api/v3",
    "ARK_BASE_URL",
  );

  const dashKey = (env.DASHSCOPE_API_KEY || "").trim();
  const dashWorkspace = (env.DASHSCOPE_WORKSPACE_ID || "").trim();
  const dashRegion = (env.DASHSCOPE_REGION || "cn-beijing").trim();
  const dashBaseOverride = (env.DASHSCOPE_BASE_URL || "").trim();
  const resolvedWorkspace = resolveDashscopeWorkspaceUrl(dashWorkspace, dashRegion);
  const dashBase = safeBaseUrl(
    dashBaseOverride || resolvedWorkspace?.baseUrl || "https://dashscope.aliyuncs.com",
    "https://dashscope.aliyuncs.com",
    "DASHSCOPE_BASE_URL",
  );

  const tpKey = (env.DASHSCOPE_TOKENPLAN_API_KEY || "").trim();
  const tpBase = safeBaseUrl(
    env.DASHSCOPE_TOKENPLAN_BASE_URL,
    "https://token-plan.cn-beijing.maas.aliyuncs.com",
    "DASHSCOPE_TOKENPLAN_BASE_URL",
  );

  const modelgoKey = (env.MODELGO_API_KEY || "").trim();
  const modelgoBase = safeBaseUrl(
    env.MODELGO_BASE_URL,
    "https://api.modelgo.ai/v1",
    "MODELGO_BASE_URL",
  );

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
    modelgo: {
      id: "modelgo",
      apiKey: modelgoKey,
      baseUrl: modelgoBase,
      configured: modelgoKey.length > 0,
    },
  };

  const statuses: ProviderStatus[] = [
    {
      id: "openai",
      name: "OpenAI",
      nameEn: "OpenAI",
      configured: configs.openai.configured,
      maskedKey: maskSecret(openaiKey),
      envVars: ["OPENAI_API_KEY", "OPENAI_BASE_URL"],
      baseUrl: openaiBase,
      supportsImage: true,
      supportsVideo: false,
      note: "支持 gpt-image-2.6-sunburst / flare 文生图与多图编辑",
      noteEn: "Supports gpt-image-2.6-sunburst / flare image generation & editing",
    },
    {
      id: "volcengine-ark",
      name: "火山方舟",
      nameEn: "Volcengine Ark",
      configured: configs["volcengine-ark"].configured,
      maskedKey: maskSecret(arkKey),
      envVars: ["ARK_API_KEY", "ARK_BASE_URL"],
      baseUrl: arkBase,
      supportsImage: true,
      supportsVideo: true,
      note: "支持 Seedream 5.5/5.0/4.0 生图与 Seedance 2.6/2.5/2.0 视频",
      noteEn: "Supports Seedream 5.5/5.0/4.0 images & Seedance 2.6/2.5/2.0 video",
    },
    {
      id: "bailian",
      name: "阿里云百炼",
      nameEn: "Alibaba Bailian",
      configured: configs.bailian.configured,
      maskedKey: maskSecret(dashKey),
      maskedWorkspaceId: maskSecret(dashWorkspace),
      region: dashRegion,
      envVars: ["DASHSCOPE_API_KEY", "DASHSCOPE_WORKSPACE_ID", "DASHSCOPE_REGION"],
      baseUrl: dashBase,
      supportsImage: true,
      supportsVideo: true,
      note: resolvedWorkspace
        ? `已绑定业务空间专属域名 (${resolvedWorkspace.displayHost})，支持可灵图像与 HappyWan 全系列`
        : "未填 DASHSCOPE_WORKSPACE_ID，当前走共享域名（调用可灵图像 / HappyWan 需填写业务空间 ID）",
      noteEn: resolvedWorkspace
        ? `Bound to workspace endpoint (${resolvedWorkspace.displayHost}), Kling & HappyWan enabled`
        : "Using shared DashScope domain (set DASHSCOPE_WORKSPACE_ID to enable Kling & HappyWan)",
    },
    {
      id: "bailian-tokenplan",
      name: "阿里云百炼 TokenPlan",
      nameEn: "Alibaba Bailian TokenPlan",
      configured: configs["bailian-tokenplan"].configured,
      maskedKey: maskSecret(tpKey),
      envVars: ["DASHSCOPE_TOKENPLAN_API_KEY", "DASHSCOPE_TOKENPLAN_BASE_URL"],
      baseUrl: tpBase,
      supportsImage: true,
      supportsVideo: true,
      note: "使用 sk-sp- 专属 Key（仅北京地域，无需 WorkspaceId），支持千问3.0/万相2.7/HappyWan/万相3.0/HappyHorse",
      noteEn:
        "Uses dedicated sk-sp- key (Beijing only, no WorkspaceId needed) for Qwen 3.0, Wan 2.7/3.0, HappyWan & HappyHorse",
    },
    {
      id: "modelgo",
      name: "ModelGo",
      nameEn: "ModelGo",
      configured: configs.modelgo.configured,
      maskedKey: maskSecret(modelgoKey),
      envVars: ["MODELGO_API_KEY", "MODELGO_BASE_URL"],
      baseUrl: modelgoBase,
      supportsImage: true,
      supportsVideo: false,
      note: "支持 Seedream 5.0 Pro 文生图与多图参考编辑",
      noteEn: "Supports Seedream 5.0 Pro text-to-image & multi-reference editing",
    },
  ];

  return { configs, statuses, authorMode };
}

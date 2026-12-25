// @vitest-environment node
import fsp from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { afterEach, describe, expect, it } from "vitest";
import {
  maskSecret,
  resolveDashscopeWorkspaceUrl,
  resolveProvidersFromEnv,
  updateEnvLocal,
} from "../../server/envConfig";

const tmpDirs: string[] = [];

async function makeTempDir() {
  const dir = await fsp.mkdtemp(path.join(os.tmpdir(), "lumen-env-"));
  tmpDirs.push(dir);
  return dir;
}

afterEach(async () => {
  while (tmpDirs.length > 0) {
    const dir = tmpDirs.pop()!;
    await fsp.rm(dir, { recursive: true, force: true }).catch(() => {});
  }
});

describe("resolveProvidersFromEnv — provider labels", () => {
  it("uses plain provider names without a pay-as-you-go suffix", async () => {
    const dir = await makeTempDir();
    const { statuses } = resolveProvidersFromEnv(dir);
    expect(statuses.map((s) => s.name)).toEqual([
      "OpenAI",
      "火山方舟",
      "阿里云百炼",
      "阿里云百炼 TokenPlan",
      "ModelGo",
    ]);
    expect(statuses.every((s) => !s.name.includes("按量付费"))).toBe(true);
    expect(statuses.every((s) => !s.nameEn.includes("Pay-as-you-go"))).toBe(true);
  });
});

describe("envConfig — maskSecret & workspace normalization", () => {
  it("masks secrets without leaking middle characters", () => {
    expect(maskSecret("")).toBe("");
    expect(maskSecret("short")).toBe("••••");
    expect(maskSecret("sk-proj-1234567890abcd")).toBe("sk-p••••abcd");
  });

  it("normalizes pure id, full hostname, and full URL for Bailian workspace", () => {
    expect(resolveDashscopeWorkspaceUrl("ws-abc", "cn-beijing")?.baseUrl).toBe(
      "https://ws-abc.cn-beijing.maas.aliyuncs.com",
    );
    expect(
      resolveDashscopeWorkspaceUrl("ws-abc.cn-beijing.maas.aliyuncs.com", "cn-beijing")?.baseUrl,
    ).toBe("https://ws-abc.cn-beijing.maas.aliyuncs.com");
    expect(
      resolveDashscopeWorkspaceUrl("https://ws-abc.cn-beijing.maas.aliyuncs.com/", "cn-beijing")
        ?.baseUrl,
    ).toBe("https://ws-abc.cn-beijing.maas.aliyuncs.com");
  });
});

describe("updateEnvLocal — safe incremental .env.local updates", () => {
  it("updates existing keys, appends new keys, and preserves comments & unrelated flags", async () => {
    const dir = await makeTempDir();
    const envPath = path.join(dir, ".env.local");
    await fsp.writeFile(
      envPath,
      "# my comment\nOPENAI_API_KEY=old-key\nLUMEN_AUTHOR_MODE=true\n",
      "utf-8",
    );

    await updateEnvLocal(
      {
        OPENAI_API_KEY: "sk-new-secret-1234",
        DASHSCOPE_WORKSPACE_ID: "ws-demo",
      },
      dir,
    );

    const content = await fsp.readFile(envPath, "utf-8");
    expect(content).toContain("# my comment");
    expect(content).toContain("OPENAI_API_KEY=sk-new-secret-1234");
    expect(content).toContain("LUMEN_AUTHOR_MODE=true");
    expect(content).toContain("DASHSCOPE_WORKSPACE_ID=ws-demo");
  });

  it("resolves and persists ModelGo API key with default https://api.modelgo.ai/v1 base URL", async () => {
    const dir = await makeTempDir();
    await updateEnvLocal({ MODELGO_API_KEY: "mg-secret-key-9999" }, dir);
    const { configs, statuses } = resolveProvidersFromEnv(dir);
    expect(configs.modelgo.configured).toBe(true);
    expect(configs.modelgo.baseUrl).toBe("https://api.modelgo.ai/v1");
    const status = statuses.find((s) => s.id === "modelgo");
    expect(status?.configured).toBe(true);
    expect(status?.supportsImage).toBe(true);
    expect(status?.supportsVideo).toBe(false);
    expect(status?.maskedKey).toBe("mg-s••••9999");
  });

  it("masks Bailian workspace ID in provider status", async () => {
    const dir = await makeTempDir();
    await updateEnvLocal(
      {
        DASHSCOPE_API_KEY: "sk-bailian-12345678",
        DASHSCOPE_WORKSPACE_ID: "ws-lro0xm1dja34ap7y",
      },
      dir,
    );
    const { statuses } = resolveProvidersFromEnv(dir);
    const bailian = statuses.find((s) => s.id === "bailian");
    expect(bailian?.maskedKey).toBe("sk-b••••5678");
    expect(bailian?.maskedWorkspaceId).toBe("ws-l••••ap7y");
  });

  it("disables Vite env watching so .env.local writes do not trigger full-page reloads", async () => {
    const { default: viteConfigFactory } = await import("../../vite.config");
    const resolved =
      typeof viteConfigFactory === "function"
        ? await viteConfigFactory({ command: "serve", mode: "development" })
        : viteConfigFactory;
    expect(resolved.envDir).toBe(false);
    expect(resolved.server?.watch?.ignored).toEqual(
      expect.arrayContaining(["**/.env", "**/.env.*"]),
    );
  });

  it("rejects non-whitelisted keys and newline injection", async () => {
    const dir = await makeTempDir();
    await expect(updateEnvLocal({ LUMEN_AUTHOR_MODE: "true" }, dir)).rejects.toThrow(
      /Unsupported env key/,
    );
    await expect(
      updateEnvLocal({ OPENAI_API_KEY: "sk-123\nLUMEN_AUTHOR_MODE=true" }, dir),
    ).rejects.toThrow(/Invalid characters/);
  });
});

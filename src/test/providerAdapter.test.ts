import { describe, expect, it } from "vitest";
import { BUILTIN_MODELS, mergeModelConfigs } from "@/config/models";
import { buildProviderRequest, sanitizeRawPayload } from "@/services/providerAdapter";

describe("providerAdapter request builders", () => {
  it("builds OpenAI T2I and JSON I2I edit requests without deprecated input_fidelity", async () => {
    const model = BUILTIN_MODELS.find(
      (m) => m.provider === "openai" && m.id === "gpt-image-2.6-sunburst",
    )!;

    const t2i = await buildProviderRequest(
      {
        provider: "openai",
        model: model.id,
        mode: "text-to-image",
        prompt: "Minimalist ceramic vase in warm morning light",
        params: { size: "1024x1024", quality: "high", output_format: "png", n: 2 },
      },
      model,
    );
    expect(t2i.endpoint).toBe("/images/generations");
    expect(t2i.body.model).toBe("gpt-image-2.6-sunburst");
    expect(t2i.body.n).toBe(2);
    expect("input_fidelity" in t2i.body).toBe(false);

    const i2i = await buildProviderRequest(
      {
        provider: "openai",
        model: model.id,
        mode: "image-to-image",
        prompt: "Change background to obsidian marble",
        params: { size: "auto", quality: "high", output_format: "webp" },
        references: [
          {
            role: "reference",
            name: "ref.png",
            mimeType: "image/png",
            url: "data:image/png;base64,AAAA",
          },
        ],
      },
      model,
    );
    expect(i2i.endpoint).toBe("/images/edits");
    expect(i2i.body.images).toEqual([{ image_url: "data:image/png;base64,AAAA" }]);
  });

  it("builds Volcengine Ark Seedream & Seedance first+last frame requests with adaptive ratio", async () => {
    const seedream = BUILTIN_MODELS.find(
      (m) => m.provider === "volcengine-ark" && m.id === "doubao-seedream-5-5-261028",
    )!;
    const imgReq = await buildProviderRequest(
      {
        provider: "volcengine-ark",
        model: seedream.id,
        mode: "text-to-image",
        prompt: "Cyberpunk glass architecture",
        params: { size: "2K", watermark: false },
      },
      seedream,
    );
    expect(imgReq.endpoint).toBe("/images/generations");
    expect(imgReq.body.watermark).toBe(false);
    expect("seed" in imgReq.body).toBe(false);

    const seedance = BUILTIN_MODELS.find(
      (m) => m.provider === "volcengine-ark" && m.id === "doubao-seedance-2-6-261215",
    )!;
    const vidReq = await buildProviderRequest(
      {
        provider: "volcengine-ark",
        model: seedance.id,
        mode: "image-to-video",
        prompt: "Camera slowly pushes in as mist rises",
        params: { resolution: "1080p", ratio: "16:9", duration: 5, generate_audio: true },
        references: [
          {
            role: "first_frame",
            name: "a.png",
            mimeType: "image/png",
            url: "https://ex.com/a.png",
          },
          { role: "last_frame", name: "b.png", mimeType: "image/png", url: "https://ex.com/b.png" },
        ],
      },
      seedance,
    );
    expect(vidReq.endpoint).toBe("/contents/generations/tasks");
    // Seedance 2.6 enforces adaptive ratio when first_frame is present
    expect(vidReq.body.ratio).toBe("adaptive");
    expect(vidReq.body.content).toHaveLength(3);
  });

  it("builds Alibaba Bailian & TokenPlan DashScope native image and async video requests", async () => {
    const qwen = BUILTIN_MODELS.find(
      (m) => m.provider === "bailian-tokenplan" && m.id === "qwen-image-3.0-pro",
    )!;
    const imgReq = await buildProviderRequest(
      {
        provider: "bailian-tokenplan",
        model: qwen.id,
        mode: "text-to-image",
        prompt: "极简水墨山岚",
        negativePrompt: "水印，文字",
        params: { size: "1024*1024", watermark: false },
      },
      qwen,
    );
    expect(imgReq.endpoint).toBe("/api/v1/services/aigc/multimodal-generation/generation");
    expect((imgReq.body.parameters as Record<string, unknown>).negative_prompt).toBe("水印，文字");

    const happywan = BUILTIN_MODELS.find(
      (m) => m.provider === "bailian-tokenplan" && m.id === "happywan",
    )!;
    const vidReq = await buildProviderRequest(
      {
        provider: "bailian-tokenplan",
        model: happywan.id,
        mode: "text-to-video",
        prompt: "Ocean waves at dusk",
        params: { resolution: "720P", duration: 5, audio: true },
      },
      happywan,
    );
    expect(vidReq.endpoint).toBe("/api/v1/services/aigc/video-generation/video-synthesis");
    expect(vidReq.headers?.["X-DashScope-Async"]).toBe("enable");
  });

  it("merges custom models and sanitizes large base64 strings", () => {
    const merged = mergeModelConfigs([
      {
        id: "custom-model-v1",
        name: "Custom Model",
        provider: "openai",
        mediaType: "image",
        modes: ["text-to-image"],
        endpoint: "/images/generations",
        async: false,
        params: [],
      },
    ]);
    expect(merged.some((m) => m.id === "custom-model-v1")).toBe(true);

    const sanitized = sanitizeRawPayload({
      data: [{ b64_json: "A".repeat(1000) }],
      nested: `data:image/png;base64,${"B".repeat(900)}`,
    });
    expect(String((sanitized.data as Array<{ b64_json: string }>)[0]?.b64_json)).toContain(
      "omitted",
    );
    expect(String(sanitized.nested)).toContain("omitted");
  });
});

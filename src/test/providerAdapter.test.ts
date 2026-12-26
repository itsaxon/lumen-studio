import { describe, expect, it, vi } from "vitest";
import { BUILTIN_MODELS, mergeModelConfigs } from "@/config/models";
import {
  buildProviderRequest,
  formatUserFacingError,
  submitGeneration,
} from "@/services/providerAdapter";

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

    // Custom size, default complexity omission, partial_images streaming, and GIF exclusion
    const customStream = await buildProviderRequest(
      {
        provider: "openai",
        model: model.id,
        mode: "text-to-image",
        prompt: "Minimalist architectural poster",
        params: {
          size: "custom",
          custom_width: 1440,
          custom_height: 2560,
          quality: "xhigh",
          complexity: "default",
          output_format: "svg",
          partial_images: 2,
        },
      },
      model,
    );
    expect(customStream.body.size).toBe("1440x2560");
    expect(customStream.body.quality).toBe("xhigh");
    expect("complexity" in customStream.body).toBe(false);
    expect(customStream.body.output_format).toBe("svg");
    expect(customStream.body.stream).toBe(true);
    expect(customStream.body.partial_images).toBe(2);

    const gifReq = await buildProviderRequest(
      {
        provider: "openai",
        model: model.id,
        mode: "text-to-image",
        prompt: "Looping neon rain",
        params: { output_format: "gif", partial_images: 2 },
      },
      model,
    );
    expect(gifReq.body.size).toBe("1440x2560");
    expect(gifReq.body.output_format).toBe("gif");
    expect("stream" in gifReq.body).toBe(false);
    expect("partial_images" in gifReq.body).toBe(false);

    // 9:16 1K / 2K / 4K presets map directly to OpenAI WIDTHxHEIGHT strings
    for (const preset of ["864x1536", "1440x2560", "2160x3840"]) {
      const req = await buildProviderRequest(
        {
          provider: "openai",
          model: model.id,
          mode: "text-to-image",
          prompt: "Vertical editorial portrait",
          params: { size: preset },
        },
        model,
      );
      expect(req.body.size).toBe(preset);
      expect(req.body.quality).toBe("max");
    }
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

  it("builds ModelGo Seedream 5.0 Pro T2I and I2I requests via OpenAI-compatible /images/generations", async () => {
    const modelgoModels = BUILTIN_MODELS.filter((m) => m.provider === "modelgo");
    expect(modelgoModels.map((m) => m.id)).toEqual(["doubao-seedream-5.0-pro"]);
    const model = modelgoModels[0]!;
    expect(model.mediaType).toBe("image");
    expect(model.modes).toEqual(["text-to-image", "image-to-image"]);

    const t2i = await buildProviderRequest(
      {
        provider: "modelgo",
        model: model.id,
        mode: "text-to-image",
        prompt: "A ginger cat on a windowsill, 16:9 landscape, film grain",
        params: {
          size: "2K",
          output_format: "jpeg",
          background: "opaque",
          optimize_prompt_mode: "standard",
          watermark: false,
          n: 3,
        },
      },
      model,
    );
    expect(t2i.endpoint).toBe("/images/generations");
    expect(t2i.body).toEqual({
      model: "doubao-seedream-5.0-pro",
      prompt: "A ginger cat on a windowsill, 16:9 landscape, film grain",
      size: "2K",
      response_format: "url",
      output_format: "jpeg",
      background: "opaque",
      watermark: false,
      optimize_prompt_options: { mode: "standard" },
    });
    expect("n" in t2i.body).toBe(false);
    expect("stream" in t2i.body).toBe(false);
    expect("image" in t2i.body).toBe(false);

    // Multi-reference I2I stays on /images/generations with `image` array;
    // transparent background upgrades output_format to png, custom size formats WxH.
    const i2i = await buildProviderRequest(
      {
        provider: "modelgo",
        model: model.id,
        mode: "image-to-image",
        prompt: "Put the cat from the first image into the neon street from the second",
        params: {
          size: "custom",
          custom_width: 1280,
          custom_height: 720,
          output_format: "jpeg",
          background: "transparent",
          optimize_prompt_mode: "fast",
          watermark: false,
        },
        references: [
          {
            role: "reference",
            name: "cat.jpg",
            mimeType: "image/jpeg",
            url: "https://example.com/cat.jpg",
          },
          {
            role: "reference",
            name: "street.jpg",
            mimeType: "image/jpeg",
            url: "https://example.com/street.jpg",
          },
        ],
      },
      model,
    );
    expect(i2i.endpoint).toBe("/images/generations");
    expect(i2i.body.size).toBe("1280x720");
    expect(i2i.body.output_format).toBe("png");
    expect(i2i.body.background).toBe("transparent");
    expect(i2i.body.optimize_prompt_options).toEqual({ mode: "fast" });
    expect(i2i.body.image).toEqual([
      "https://example.com/cat.jpg",
      "https://example.com/street.jpg",
    ]);

    // Verify submitGeneration parses ModelGo's synchronous response + usage.generated_images
    const fetchSpy = vi.spyOn(globalThis, "fetch").mockResolvedValueOnce(
      new Response(
        JSON.stringify({
          model: "doubao-seedream-5.0-pro",
          created: 1757318400,
          data: [{ url: "https://cdn.modelgo.ai/out.png", size: "2816x1584" }],
          usage: { generated_images: 1 },
        }),
        { status: 200, headers: { "Content-Type": "application/json" } },
      ),
    );
    try {
      const result = await submitGeneration(
        {
          provider: "modelgo",
          model: model.id,
          mode: "text-to-image",
          prompt: "Minimal studio chair",
          params: { size: "2K" },
        },
        model,
      );
      expect(result).toEqual({
        kind: "immediate",
        outputs: [{ sourceUrl: "https://cdn.modelgo.ai/out.png" }],
        usage: {
          imageCount: 1,
          outputTokens: undefined,
          totalTokens: undefined,
          raw: { generated_images: 1 },
        },
      });
      expect(fetchSpy).toHaveBeenCalledWith(
        "/api/proxy/modelgo/images/generations",
        expect.objectContaining({ method: "POST" }),
      );
    } finally {
      fetchSpy.mockRestore();
    }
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

  it("builds Bailian pay-as-you-go Kling v4 / v3-omni / v3 async image requests", async () => {
    const klingV4 = BUILTIN_MODELS.find(
      (m) => m.provider === "bailian" && m.id === "kling/kling-v4-image-generation",
    )!;
    expect(klingV4.async).toBe(true);

    // v4 single mode with multi-reference images
    const v4Single = await buildProviderRequest(
      {
        provider: "bailian",
        model: klingV4.id,
        mode: "image-to-image",
        prompt: "参考 <<<image_1>>> 生成夜景建筑",
        params: {
          resolution: "4k",
          aspect_ratio: "16:9",
          result_type: "single",
          series_amount: "4",
          n: 2,
          watermark: true,
        },
        references: [
          {
            role: "reference",
            name: "a.png",
            mimeType: "image/png",
            url: "https://example.com/a.png",
          },
          {
            role: "reference",
            name: "b.png",
            mimeType: "image/png",
            url: "https://example.com/b.png",
          },
        ],
      },
      klingV4,
    );
    expect(v4Single.endpoint).toBe("/api/v1/services/aigc/image-generation/generation");
    expect(v4Single.headers?.["X-DashScope-Async"]).toBe("enable");
    const v4SingleMsgs = (v4Single.body.input as { messages: Array<{ content: unknown[] }> })
      .messages;
    expect(v4SingleMsgs[0]!.content).toEqual([
      { text: "参考 <<<image_1>>> 生成夜景建筑" },
      { image: "https://example.com/a.png" },
      { image: "https://example.com/b.png" },
    ]);
    const v4SingleParams = v4Single.body.parameters as Record<string, unknown>;
    expect(v4SingleParams.result_type).toBe("single");
    expect(v4SingleParams.n).toBe(2);
    expect(v4SingleParams.watermark).toBe(false);
    expect("series_amount" in v4SingleParams).toBe(false);

    // v4 series mode (auto & numeric) omits n
    const v4Series = await buildProviderRequest(
      {
        provider: "bailian",
        model: klingV4.id,
        mode: "text-to-image",
        prompt: "四季光影连续组图",
        params: {
          resolution: "2k",
          aspect_ratio: "auto",
          result_type: "series",
          series_amount: "auto",
          n: 3,
        },
      },
      klingV4,
    );
    const v4SeriesParams = v4Series.body.parameters as Record<string, unknown>;
    expect(v4SeriesParams.result_type).toBe("series");
    expect(v4SeriesParams.series_amount).toBe("auto");
    expect("n" in v4SeriesParams).toBe(false);

    // v3 only accepts a single reference image and no result_type / series_amount
    const klingV3 = BUILTIN_MODELS.find(
      (m) => m.provider === "bailian" && m.id === "kling/kling-v3-image-generation",
    )!;
    const v3Req = await buildProviderRequest(
      {
        provider: "bailian",
        model: klingV3.id,
        mode: "image-to-image",
        prompt: "日落花店",
        params: { resolution: "2k", aspect_ratio: "1:1", n: 2, result_type: "series" },
        references: [
          {
            role: "reference",
            name: "1.png",
            mimeType: "image/png",
            url: "https://example.com/1.png",
          },
          {
            role: "reference",
            name: "2.png",
            mimeType: "image/png",
            url: "https://example.com/2.png",
          },
        ],
      },
      klingV3,
    );
    const v3Msgs = (v3Req.body.input as { messages: Array<{ content: unknown[] }> }).messages;
    expect(v3Msgs[0]!.content).toEqual([
      { text: "日落花店" },
      { image: "https://example.com/1.png" },
    ]);
    const v3Params = v3Req.body.parameters as Record<string, unknown>;
    expect(v3Params.n).toBe(2);
    expect("result_type" in v3Params).toBe(false);
    expect("series_amount" in v3Params).toBe(false);
  });

  it("merges custom models", () => {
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
  });

  it("translates OpenAI safety, auth, quota, and rate-limit errors into concise Chinese", () => {
    expect(
      formatUserFacingError(
        "400: Your request was rejected by the safety system. If you believe this is an error, contact us at help.openai.com and include the request ID req_0563e68cc05743b09b2bc82f1185fb4f.",
        "openai",
      ),
    ).toBe("内容未通过安全审核");

    expect(formatUserFacingError("400: [moderation_blocked] blocked", "openai")).toBe(
      "内容未通过安全审核",
    );
    expect(formatUserFacingError("401: Incorrect API key provided", "openai")).toBe(
      "API 密钥无效或已过期，请在设置中检查",
    );
    expect(
      formatUserFacingError("429: [insufficient_quota] You exceeded your current quota", "openai"),
    ).toBe("账户额度不足，请检查账单余额");
    expect(formatUserFacingError("429: Rate limit reached for images", "openai")).toBe(
      "请求过于频繁，请稍后再试",
    );
    expect(formatUserFacingError("500: upstream unknown failure", "openai")).toBe(
      "500: upstream unknown failure",
    );
    expect(
      formatUserFacingError(
        "400: Your request was rejected by the safety system.",
        "volcengine-ark",
      ),
    ).toBe("400: Your request was rejected by the safety system.");
  });
});

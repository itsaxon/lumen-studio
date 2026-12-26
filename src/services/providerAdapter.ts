import { resolveGalleryAssetUrl } from "@/services/api";
import type {
  GenerationMode,
  GenerationTask,
  ModelConfig,
  ProviderId,
  ReferenceAsset,
  UsageInfo,
} from "@/types";

export interface GeneratedMediaOutput {
  sourceUrl?: string;
  sourceBase64?: string;
  sourceMimeType?: string;
  seed?: number;
}

export type SubmitResult =
  | {
      kind: "immediate";
      outputs: GeneratedMediaOutput[];
      usage?: UsageInfo;
    }
  | {
      kind: "async";
      remoteTaskId: string;
    };

export interface PollResult {
  status: "pending" | "running" | "succeeded" | "failed";
  remoteStatus: string;
  progress: number;
  outputs?: GeneratedMediaOutput[];
  usage?: UsageInfo;
  error?: string;
}

function cleanParams(params: Record<string, unknown>): Record<string, unknown> {
  const out: Record<string, unknown> = {};
  for (const [k, v] of Object.entries(params)) {
    if (v === undefined || v === null || v === "") continue;
    out[k] = v;
  }
  return out;
}

async function resolveAssetToDataUrl(ref: ReferenceAsset, signal?: AbortSignal): Promise<string> {
  if (
    ref.url.startsWith("data:") ||
    ref.url.startsWith("http://") ||
    ref.url.startsWith("https://")
  ) {
    return ref.url;
  }
  // Relative gallery path -> fetch locally and convert to data URL for upstream API.
  // Uses the shared resolver so studio refs go through /api/gallery/refs and the
  // Pages base path is respected in showcase builds.
  const url = resolveGalleryAssetUrl(ref.savedPath || ref.url);
  const resp = await fetch(url, { signal });
  if (!resp.ok) throw new Error(`Failed to load reference image: ${ref.name}`);
  const blob = await resp.blob();
  return new Promise<string>((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result));
    reader.onerror = () => reject(new Error("Failed to encode reference image"));
    reader.readAsDataURL(blob);
  });
}

function extractApiError(data: Record<string, unknown>, status: number): string {
  const err = data.error as Record<string, unknown> | string | undefined;
  if (typeof err === "string" && err) return `${status}: ${err}`;
  if (err && typeof err === "object") {
    const msg = err.message || err.code || JSON.stringify(err);
    const code =
      typeof err.code === "string" && err.code && !String(msg).includes(err.code)
        ? `[${err.code}] `
        : "";
    return `${status}: ${code}${String(msg)}`;
  }
  if (typeof data.message === "string" && data.message) {
    const code = typeof data.code === "string" ? `[${data.code}] ` : "";
    return `${status}: ${code}${data.message}`;
  }
  return `HTTP ${status}`;
}

/**
 * Translate noisy upstream English API errors into concise Chinese copy for
 * user-facing toasts and task cards while keeping raw errors for unknown cases.
 */
export function formatUserFacingError(message: string, provider?: ProviderId): string {
  const trimmed = message.trim();
  if (!trimmed) return message;
  if (provider === "openai") {
    const lower = trimmed.toLowerCase();
    if (
      lower.includes("rejected by the safety system") ||
      lower.includes("safety_violations") ||
      lower.includes("safety system") ||
      lower.includes("moderation_blocked") ||
      lower.includes("content_policy_violation") ||
      lower.includes("content policy")
    ) {
      return "内容未通过安全审核";
    }
    if (
      /^401\b|^http 401\b/.test(lower) ||
      lower.includes("invalid_api_key") ||
      lower.includes("incorrect api key")
    ) {
      return "API 密钥无效或已过期，请在设置中检查";
    }
    if (
      lower.includes("insufficient_quota") ||
      lower.includes("billing_hard_limit_reached") ||
      lower.includes("exceeded your current quota")
    ) {
      return "账户额度不足，请检查账单余额";
    }
    if (
      /^429\b|^http 429\b/.test(lower) ||
      lower.includes("rate_limit_exceeded") ||
      lower.includes("rate limit reached")
    ) {
      return "请求过于频繁，请稍后再试";
    }
  }
  return message;
}

async function proxyFetchJson(
  provider: ProviderId,
  upstreamPath: string,
  options: {
    method?: "GET" | "POST" | "DELETE";
    headers?: Record<string, string>;
    body?: unknown;
    signal?: AbortSignal;
    timeoutMs?: number;
  } = {},
): Promise<Record<string, unknown>> {
  const pathClean = upstreamPath.startsWith("/") ? upstreamPath : `/${upstreamPath}`;
  const method = options.method || "POST";
  const timeoutMs = options.timeoutMs ?? (method === "GET" ? 30_000 : 10 * 60_000);

  // Combine caller cancellation with a hard timeout so polls/submits can never
  // hang forever (and cancelling a task aborts the in-flight request).
  const ctl = new AbortController();
  const timer = setTimeout(
    () => ctl.abort(new Error(`请求超时（${Math.round(timeoutMs / 1000)}s）`)),
    timeoutMs,
  );
  const external = options.signal;
  const onExternalAbort = () => ctl.abort(external?.reason);
  if (external) {
    if (external.aborted) ctl.abort(external.reason);
    else external.addEventListener("abort", onExternalAbort, { once: true });
  }

  let resp: Response;
  try {
    resp = await fetch(`/api/proxy/${provider}${pathClean}`, {
      method,
      headers: {
        "Content-Type": "application/json",
        ...options.headers,
      },
      body: options.body !== undefined ? JSON.stringify(options.body) : undefined,
      signal: ctl.signal,
    });
  } finally {
    clearTimeout(timer);
    external?.removeEventListener("abort", onExternalAbort);
  }

  const text = await resp.text();
  const contentType = resp.headers.get("content-type") || "";
  if (resp.ok && contentType.includes("text/event-stream")) {
    const completed: Array<Record<string, unknown>> = [];
    let lastPartial: Record<string, unknown> | null = null;
    let outputFormat: string | undefined;
    let usage: Record<string, unknown> | undefined;
    for (const line of text.split(/\r?\n/)) {
      if (!line.startsWith("data:")) continue;
      const payload = line.slice(5).trim();
      if (!payload || payload === "[DONE]") continue;
      try {
        const evt = JSON.parse(payload) as Record<string, unknown>;
        if (evt.error) {
          throw new Error(extractApiError(evt, resp.status));
        }
        const type = typeof evt.type === "string" ? evt.type : "";
        if (typeof evt.output_format === "string") outputFormat = evt.output_format;
        if (evt.usage && typeof evt.usage === "object") {
          usage = evt.usage as Record<string, unknown>;
        }
        if (type.endsWith(".completed") && typeof evt.b64_json === "string") {
          completed.push({ b64_json: evt.b64_json });
        } else if (typeof evt.b64_json === "string") {
          lastPartial = { b64_json: evt.b64_json };
        }
      } catch (err) {
        if (err instanceof Error && err.message !== "Unexpected end of JSON input") {
          if (err.message.startsWith(`${resp.status}:`)) throw err;
        }
      }
    }
    return {
      data: completed.length > 0 ? completed : lastPartial ? [lastPartial] : [],
      ...(outputFormat ? { output_format: outputFormat } : {}),
      ...(usage ? { usage } : {}),
    };
  }

  let json: Record<string, unknown> = {};
  try {
    json = text ? (JSON.parse(text) as Record<string, unknown>) : {};
  } catch {
    json = { rawText: text };
  }

  if (!resp.ok) {
    throw new Error(extractApiError(json, resp.status));
  }
  return json;
}

export async function buildProviderRequest(
  task: Pick<
    GenerationTask,
    "provider" | "model" | "mode" | "prompt" | "negativePrompt" | "params" | "references"
  >,
  modelConfig: ModelConfig,
  signal?: AbortSignal,
): Promise<{
  endpoint: string;
  headers?: Record<string, string>;
  body: Record<string, unknown>;
}> {
  const params = cleanParams(task.params);
  const refs = task.references ?? [];
  const resolvedRefs = await Promise.all(
    refs.map(async (r) => ({ ...r, url: await resolveAssetToDataUrl(r, signal) })),
  );

  // 1. OpenAI (Images: /images/generations & JSON /images/edits)
  if (task.provider === "openai") {
    const isEdit = task.mode === "image-to-image" && resolvedRefs.length > 0;
    const rawSize = String(params.size || "1440x2560");
    const customW = Number(params.custom_width);
    const customH = Number(params.custom_height);
    const size =
      rawSize === "custom"
        ? `${Number.isFinite(customW) && customW > 0 ? Math.round(customW) : 1024}x${
            Number.isFinite(customH) && customH > 0 ? Math.round(customH) : 1024
          }`
        : rawSize;
    const outputFormat = String(params.output_format || "jpeg");
    const partialImages = Number(params.partial_images) || 0;
    const body: Record<string, unknown> = {
      model: task.model,
      prompt: task.prompt,
      size,
      quality: params.quality || "max",
      background: params.background || "auto",
      output_format: outputFormat,
      moderation: params.moderation || "low",
      n: Number(params.n) || 1,
    };
    if (params.complexity && params.complexity !== "default") {
      body.complexity = params.complexity;
    }
    if ((outputFormat === "webp" || outputFormat === "jpeg") && params.output_compression) {
      body.output_compression = Number(params.output_compression);
    }
    if (partialImages > 0 && outputFormat !== "gif") {
      body.stream = true;
      body.partial_images = Math.min(3, Math.max(1, Math.round(partialImages)));
    }

    if (isEdit) {
      const imageRefs = resolvedRefs.filter((r) => r.role !== "mask");
      const maskRef = resolvedRefs.find((r) => r.role === "mask");
      body.images = imageRefs.map((r) => ({ image_url: r.url }));
      if (maskRef) {
        body.mask = { image_url: maskRef.url };
      }
      return { endpoint: "/images/edits", body };
    }
    return { endpoint: "/images/generations", body };
  }

  // 2. ModelGo (OpenAI-compatible /images/generations for Seedream 5.0 Pro;
  // I2I uses the JSON `image` field, never `/images/edits`, and never sends `n` or `stream`.)
  if (task.provider === "modelgo") {
    const rawSize = String(params.size || "2K");
    const customW = Number(params.custom_width);
    const customH = Number(params.custom_height);
    const size =
      rawSize === "custom"
        ? `${Number.isFinite(customW) && customW > 0 ? Math.round(customW) : 1024}x${
            Number.isFinite(customH) && customH > 0 ? Math.round(customH) : 1024
          }`
        : rawSize;
    const background = params.background === "transparent" ? "transparent" : "opaque";
    const outputFormat =
      background === "transparent" ? "png" : String(params.output_format || "jpeg");

    const body: Record<string, unknown> = {
      model: task.model,
      prompt: task.prompt,
      size,
      response_format: "url",
      output_format: outputFormat,
      background,
      watermark: params.watermark ?? false,
    };
    if (params.optimize_prompt_mode === "standard" || params.optimize_prompt_mode === "fast") {
      body.optimize_prompt_options = { mode: params.optimize_prompt_mode };
    }
    if (task.mode === "image-to-image" && resolvedRefs.length > 0) {
      const refsLimited = resolvedRefs.slice(0, modelConfig.maxReferenceImages || 14);
      body.image = refsLimited.length === 1 ? refsLimited[0]!.url : refsLimited.map((r) => r.url);
    }
    return { endpoint: modelConfig.endpoint || "/images/generations", body };
  }

  // 3. Volcengine Ark (Seedream Images & Seedance Videos)
  if (task.provider === "volcengine-ark") {
    if (modelConfig.mediaType === "image") {
      const body: Record<string, unknown> = {
        model: task.model,
        prompt: task.prompt,
        size: params.size || "2K",
        response_format: "url",
        watermark: params.watermark ?? false,
      };
      if (params.output_format) body.output_format = params.output_format;
      if (params.background && params.output_format !== "jpeg") {
        body.background = params.background;
      }
      if (task.mode === "image-to-image" && resolvedRefs.length > 0) {
        body.image =
          resolvedRefs.length === 1 ? resolvedRefs[0]!.url : resolvedRefs.map((r) => r.url);
      }
      return { endpoint: modelConfig.endpoint || "/images/generations", body };
    }

    // Seedance Video (/contents/generations/tasks)
    const content: Array<Record<string, unknown>> = [];
    if (task.prompt.trim()) {
      content.push({ type: "text", text: task.prompt.trim() });
    }

    if (task.mode === "image-to-video" && resolvedRefs.length > 0) {
      const firstFrame = resolvedRefs.find((r) => r.role === "first_frame");
      const lastFrame = resolvedRefs.find((r) => r.role === "last_frame");
      const refImages = resolvedRefs.filter((r) => r.role === "reference");

      if (firstFrame) {
        content.push({
          type: "image_url",
          image_url: { url: firstFrame.url },
          role: "first_frame",
        });
        if (lastFrame) {
          content.push({
            type: "image_url",
            image_url: { url: lastFrame.url },
            role: "last_frame",
          });
        }
      } else if (refImages.length > 0) {
        for (const img of refImages) {
          content.push({
            type: "image_url",
            image_url: { url: img.url },
            role: "reference_image",
          });
        }
      }
    }

    // Seedance 2.5/2.6 requires ratio: "adaptive" for first_frame / first+last frame tasks
    const hasFirstFrame = resolvedRefs.some((r) => r.role === "first_frame");
    const ratio = hasFirstFrame ? "adaptive" : String(params.ratio || "16:9");

    const body: Record<string, unknown> = {
      model: task.model,
      content,
      resolution: params.draft ? "480p" : params.resolution || "720p",
      ratio,
      duration: params.duration !== undefined ? Number(params.duration) : 5,
      generate_audio: params.generate_audio ?? true,
      watermark: params.watermark ?? false,
    };
    if (params.output_format) body.output_format = params.output_format;
    if (params.draft) body.draft = true;

    return { endpoint: modelConfig.endpoint || "/contents/generations/tasks", body };
  }

  // 3 & 4. Alibaba Bailian (Pay-as-you-go & TokenPlan share DashScope Native API)
  if (modelConfig.mediaType === "image") {
    const isKling = task.model.startsWith("kling/");
    const content: Array<Record<string, unknown>> = [];

    if (isKling) {
      // Kling requires exactly one text entry, followed by optional reference image URLs.
      // kling-v3-image-generation only supports a single reference image.
      content.push({ text: task.prompt.trim() });
      if (task.mode === "image-to-image" && resolvedRefs.length > 0) {
        const limit =
          task.model === "kling/kling-v3-image-generation"
            ? 1
            : modelConfig.maxReferenceImages || 10;
        for (const ref of resolvedRefs.slice(0, limit)) {
          content.push({ image: ref.url });
        }
      }

      const parameters: Record<string, unknown> = {
        ...params,
        // Kling images never add a watermark; the parameter panel has no toggle.
        watermark: false,
      };
      delete parameters.size;
      delete parameters.seed;
      delete parameters.negative_prompt;

      const supportsSeries =
        task.model === "kling/kling-v4-image-generation" ||
        task.model === "kling/kling-v3-omni-image-generation";

      if (supportsSeries && parameters.result_type === "series") {
        delete parameters.n;
        const rawAmount = parameters.series_amount;
        if (task.model === "kling/kling-v4-image-generation" && rawAmount === "auto") {
          parameters.series_amount = "auto";
        } else {
          const parsed = Number(rawAmount);
          const maxSeries = task.model === "kling/kling-v4-image-generation" ? 10 : 9;
          parameters.series_amount = Number.isFinite(parsed)
            ? Math.min(maxSeries, Math.max(2, Math.round(parsed)))
            : 4;
        }
      } else {
        delete parameters.series_amount;
        if (supportsSeries) {
          parameters.result_type = "single";
        } else {
          delete parameters.result_type;
        }
        const nVal = Number(params.n);
        parameters.n = Number.isFinite(nVal) && nVal >= 1 ? Math.min(9, Math.round(nVal)) : 1;
      }

      return {
        endpoint: modelConfig.endpoint || "/api/v1/services/aigc/image-generation/generation",
        headers: modelConfig.async ? { "X-DashScope-Async": "enable" } : undefined,
        body: {
          model: task.model,
          input: {
            messages: [{ role: "user", content }],
          },
          parameters,
        },
      };
    }

    if (task.mode === "image-to-image" && resolvedRefs.length > 0) {
      for (const ref of resolvedRefs) {
        content.push({ image: ref.url });
      }
    }
    content.push({ text: task.prompt });

    const parameters: Record<string, unknown> = {
      ...params,
      watermark: params.watermark ?? false,
    };

    if (modelConfig.supportsBatchCount && params.n) {
      parameters.n = Number(params.n);
    } else if (task.model !== "z-image-turbo") {
      parameters.n = 1;
    }

    if (modelConfig.supportsNegativePrompt && task.negativePrompt?.trim()) {
      parameters.negative_prompt = task.negativePrompt.trim();
    }

    if (parameters.seed !== undefined) {
      parameters.seed = Number(parameters.seed);
    }

    // Wan 2.7: 4K only valid for Pro pure T2I
    if (
      task.model.startsWith("wan2.7-image") &&
      task.mode === "image-to-image" &&
      parameters.size === "4K"
    ) {
      parameters.size = "2K";
    }

    return {
      endpoint: modelConfig.endpoint || "/api/v1/services/aigc/multimodal-generation/generation",
      headers: modelConfig.async ? { "X-DashScope-Async": "enable" } : undefined,
      body: {
        model: task.model,
        input: {
          messages: [{ role: "user", content }],
        },
        parameters,
      },
    };
  }

  // Bailian Video (Async video-synthesis)
  const input: Record<string, unknown> = {};
  if (task.prompt.trim()) input.prompt = task.prompt.trim();
  if (modelConfig.supportsNegativePrompt && task.negativePrompt?.trim()) {
    input.negative_prompt = task.negativePrompt.trim();
  }

  if (task.mode === "image-to-video" && resolvedRefs.length > 0) {
    const firstFrame = resolvedRefs.find((r) => r.role === "first_frame");
    const lastFrame = resolvedRefs.find((r) => r.role === "last_frame");
    const refImages = resolvedRefs.filter((r) => r.role === "reference");

    const media: Array<{ type: string; url: string }> = [];
    if (task.model.includes("r2v")) {
      for (const r of resolvedRefs) {
        media.push({ type: "reference_image", url: r.url });
      }
    } else if (firstFrame) {
      media.push({ type: "first_frame", url: firstFrame.url });
      if (lastFrame && modelConfig.supportsFirstLastFrame) {
        media.push({ type: "last_frame", url: lastFrame.url });
      }
    } else if (refImages.length > 0) {
      if (task.model.includes("i2v")) {
        media.push({ type: "first_frame", url: refImages[0]!.url });
      } else {
        for (const r of refImages) {
          media.push({ type: "reference_image", url: r.url });
        }
      }
    }
    if (media.length > 0) {
      input.media = media;
    }
  }

  const parameters: Record<string, unknown> = {
    ...params,
    watermark: params.watermark ?? false,
  };
  if (parameters.duration !== undefined) {
    parameters.duration = Number(parameters.duration);
  }
  if (parameters.seed !== undefined) {
    parameters.seed = Number(parameters.seed);
  }
  // HappyHorse I2V does not accept ratio
  if (task.model.includes("happyhorse") && task.model.includes("i2v")) {
    delete parameters.ratio;
  }
  // HappyWan: reference_task_type
  if (task.model.startsWith("happywan")) {
    parameters.reference_task_type =
      task.mode === "image-to-video" &&
      resolvedRefs.some((r) => r.role === "reference") &&
      !resolvedRefs.some((r) => r.role === "first_frame")
        ? "reference"
        : "auto";
    if (parameters.resolution !== "4K") {
      delete parameters.dynamic_range;
    }
  }

  return {
    endpoint: modelConfig.endpoint || "/api/v1/services/aigc/video-generation/video-synthesis",
    headers: { "X-DashScope-Async": "enable" },
    body: {
      model: task.model,
      input,
      parameters,
    },
  };
}

function parseUsage(provider: ProviderId, raw: Record<string, unknown>): UsageInfo | undefined {
  const u = raw.usage as Record<string, unknown> | undefined;
  if (!u || typeof u !== "object") return undefined;

  if (provider === "openai") {
    return {
      inputTokens: Number(u.input_tokens) || undefined,
      outputTokens: Number(u.output_tokens) || undefined,
      totalTokens: Number(u.total_tokens) || undefined,
      raw: u,
    };
  }
  if (provider === "volcengine-ark" || provider === "modelgo") {
    return {
      imageCount: Number(u.generated_images) || undefined,
      outputTokens: Number(u.output_tokens || u.completion_tokens) || undefined,
      totalTokens: Number(u.total_tokens) || undefined,
      raw: u,
    };
  }
  return {
    imageCount: Number(u.output_image_count || u.image_count) || undefined,
    videoDurationSec:
      Number(u.output_video_duration || u.duration || u.video_duration) || undefined,
    videoRatio: typeof u.ratio === "string" ? u.ratio : undefined,
    inputTokens: Number(u.input_tokens) || undefined,
    outputTokens: Number(u.output_tokens) || undefined,
    totalTokens: Number(u.total_tokens) || undefined,
    raw: u,
  };
}

export async function submitGeneration(
  task: Pick<
    GenerationTask,
    "provider" | "model" | "mode" | "prompt" | "negativePrompt" | "params" | "references"
  >,
  modelConfig: ModelConfig,
  signal?: AbortSignal,
): Promise<SubmitResult> {
  const req = await buildProviderRequest(task, modelConfig, signal);
  const rawResponse = await proxyFetchJson(task.provider, req.endpoint, {
    method: "POST",
    headers: req.headers,
    body: req.body,
    signal,
  });

  // Async video tasks
  if (modelConfig.async) {
    if (task.provider === "volcengine-ark") {
      const id = String(rawResponse.id || "");
      if (!id) throw new Error("Volcengine Ark did not return a task id");
      return { kind: "async", remoteTaskId: id };
    }
    const output = rawResponse.output as Record<string, unknown> | undefined;
    const taskId = String(output?.task_id || "");
    if (!taskId) throw new Error("Alibaba Bailian did not return a task_id");
    return { kind: "async", remoteTaskId: taskId };
  }

  // Immediate (sync) image outputs
  const outputs: GeneratedMediaOutput[] = [];

  if (task.provider === "openai") {
    const format = String(rawResponse.output_format || task.params.output_format || "png");
    const mime = format === "svg" ? "image/svg+xml" : `image/${format === "jpg" ? "jpeg" : format}`;
    const list = (rawResponse.data as Array<Record<string, unknown>>) || [];
    for (const entry of list) {
      if (typeof entry.b64_json === "string") {
        outputs.push({ sourceBase64: entry.b64_json, sourceMimeType: mime });
      } else if (typeof entry.url === "string") {
        outputs.push({ sourceUrl: entry.url, sourceMimeType: mime });
      }
    }
  } else if (task.provider === "volcengine-ark" || task.provider === "modelgo") {
    const format = String(task.params.output_format || "png");
    const fallbackMime = `image/${format === "jpg" ? "jpeg" : format}`;
    const list = (rawResponse.data as Array<Record<string, unknown>>) || [];
    for (const entry of list) {
      if (typeof entry.url === "string") {
        outputs.push({ sourceUrl: entry.url });
      } else if (typeof entry.b64_json === "string") {
        outputs.push({ sourceBase64: entry.b64_json, sourceMimeType: fallbackMime });
      }
    }
  } else {
    // Bailian DashScope multimodal-generation response
    const output = rawResponse.output as Record<string, unknown> | undefined;
    const choices = (output?.choices as Array<Record<string, unknown>>) || [];
    for (const choice of choices) {
      const msg = choice.message as Record<string, unknown> | undefined;
      const contents = (msg?.content as Array<Record<string, unknown>>) || [];
      for (const part of contents) {
        if (typeof part.image === "string" && part.image) {
          if (part.image.startsWith("data:")) {
            outputs.push({ sourceBase64: part.image });
          } else {
            outputs.push({ sourceUrl: part.image });
          }
        }
      }
    }
  }

  if (outputs.length === 0) {
    throw new Error("Provider returned no media outputs");
  }

  return {
    kind: "immediate",
    outputs,
    usage: parseUsage(task.provider, rawResponse),
  };
}

/**
 * Bailian occasionally answers UNKNOWN (or omits task_status) for a task that
 * is still alive. Treat it as running and only fail after a long streak, so a
 * transient gateway hiccup never kills a healthy generation.
 */
const unknownStreaks = new Map<string, number>();
const MAX_UNKNOWN_STREAK = 10;

export async function pollAsyncTask(
  provider: ProviderId,
  remoteTaskId: string,
  signal?: AbortSignal,
): Promise<PollResult> {
  if (provider === "volcengine-ark") {
    const raw = await proxyFetchJson(
      provider,
      `/contents/generations/tasks/${encodeURIComponent(remoteTaskId)}`,
      {
        method: "GET",
        signal,
      },
    );
    const statusStr = String(raw.status || "").toLowerCase();
    if (statusStr === "succeeded") {
      const content = raw.content as Record<string, unknown> | undefined;
      const videoUrl = typeof content?.video_url === "string" ? content.video_url : "";
      if (!videoUrl) {
        return {
          status: "failed",
          remoteStatus: statusStr,
          progress: 0,
          error: "Task succeeded without video_url",
        };
      }
      return {
        status: "succeeded",
        remoteStatus: statusStr,
        progress: 100,
        outputs: [{ sourceUrl: videoUrl, sourceMimeType: "video/mp4" }],
        usage: parseUsage(provider, raw),
      };
    }
    if (statusStr === "failed" || statusStr === "cancelled" || statusStr === "expired") {
      const errObj = raw.error as Record<string, unknown> | undefined;
      return {
        status: "failed",
        remoteStatus: statusStr,
        progress: 0,
        error: String(errObj?.message || `Task ${statusStr}`),
      };
    }
    return {
      status: statusStr === "running" ? "running" : "pending",
      remoteStatus: statusStr || "queued",
      progress: statusStr === "running" ? 55 : 18,
    };
  }

  // Bailian & Bailian TokenPlan: GET /api/v1/tasks/{task_id}
  const raw = await proxyFetchJson(provider, `/api/v1/tasks/${encodeURIComponent(remoteTaskId)}`, {
    method: "GET",
    signal,
  });
  const output = (raw.output as Record<string, unknown>) || {};
  const taskStatus = String(output.task_status || "UNKNOWN").toUpperCase();
  if (taskStatus !== "UNKNOWN") unknownStreaks.delete(remoteTaskId);

  if (taskStatus === "SUCCEEDED") {
    const outputs: GeneratedMediaOutput[] = [];
    if (typeof output.video_url === "string" && output.video_url) {
      outputs.push({ sourceUrl: output.video_url, sourceMimeType: "video/mp4" });
    }
    const choices = (output.choices as Array<Record<string, unknown>>) || [];
    for (const c of choices) {
      const msg = c.message as Record<string, unknown> | undefined;
      const parts = (msg?.content as Array<Record<string, unknown>>) || [];
      for (const p of parts) {
        if (typeof p.image === "string" && p.image) {
          outputs.push({ sourceUrl: p.image });
        } else if (typeof p.watermark_image === "string" && p.watermark_image) {
          outputs.push({ sourceUrl: p.watermark_image });
        }
      }
    }
    if (outputs.length === 0) {
      return {
        status: "failed",
        remoteStatus: taskStatus,
        progress: 0,
        error: "Bailian task succeeded without media URL",
      };
    }
    return {
      status: "succeeded",
      remoteStatus: taskStatus,
      progress: 100,
      outputs,
      usage: parseUsage(provider, raw),
    };
  }

  if (taskStatus === "FAILED" || taskStatus === "CANCELED") {
    unknownStreaks.delete(remoteTaskId);
    return {
      status: "failed",
      remoteStatus: taskStatus,
      progress: 0,
      error: String(output.message || output.code || `Task ${taskStatus}`),
    };
  }

  if (taskStatus === "UNKNOWN") {
    const streak = (unknownStreaks.get(remoteTaskId) ?? 0) + 1;
    unknownStreaks.set(remoteTaskId, streak);
    if (streak >= MAX_UNKNOWN_STREAK) {
      unknownStreaks.delete(remoteTaskId);
      return {
        status: "failed",
        remoteStatus: taskStatus,
        progress: 0,
        error: String(output.message || output.code || "任务状态持续 UNKNOWN，已停止轮询"),
      };
    }
    return { status: "running", remoteStatus: "UNKNOWN", progress: 30 };
  }

  return {
    status: taskStatus === "RUNNING" ? "running" : "pending",
    remoteStatus: taskStatus,
    progress: taskStatus === "RUNNING" ? 55 : 18,
  };
}

export function isModeVideo(mode: GenerationMode): boolean {
  return mode === "text-to-video" || mode === "image-to-video";
}

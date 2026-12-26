import { type ClassValue, clsx } from "clsx";
import { twMerge } from "tailwind-merge";

export function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs));
}

export function formatBytes(bytes: number): string {
  if (!Number.isFinite(bytes) || bytes <= 0) return "0 B";
  const units = ["B", "KB", "MB", "GB"];
  const idx = Math.min(Math.floor(Math.log(bytes) / Math.log(1024)), units.length - 1);
  const val = bytes / 1024 ** idx;
  return `${val >= 100 ? val.toFixed(0) : val >= 10 ? val.toFixed(1) : val.toFixed(2)} ${units[idx]}`;
}

export function formatDuration(ms?: number): string {
  if (!ms || ms < 0) return "—";
  if (ms < 1000) return `${Math.round(ms)}ms`;
  const sec = ms / 1000;
  if (sec < 60) return `${sec.toFixed(1)} 秒`;
  const mins = Math.floor(sec / 60);
  const rem = Math.round(sec % 60);
  return `${mins}分 ${rem}秒`;
}

export function formatVideoClock(sec?: number): string {
  if (!sec || !Number.isFinite(sec) || sec <= 0) return "—:—";
  const total = Math.round(sec);
  const mins = Math.floor(total / 60);
  const rem = total % 60;
  return `${mins}:${String(rem).padStart(2, "0")}`;
}

export function formatElapsedClock(totalSeconds: number): string {
  const safe = Number.isFinite(totalSeconds) && totalSeconds > 0 ? Math.floor(totalSeconds) : 0;
  const hours = Math.floor(safe / 3600);
  const mins = Math.floor((safe % 3600) / 60);
  const secs = safe % 60;
  const mm = String(mins).padStart(2, "0");
  const ss = String(secs).padStart(2, "0");
  return hours > 0 ? `${hours}:${mm}:${ss}` : `${mm}:${ss}`;
}

export function formatResolutionBadge(
  width?: number,
  height?: number,
  params?: Record<string, unknown>,
): string {
  const paramRes = typeof params?.resolution === "string" ? params.resolution.toUpperCase() : "";
  if (paramRes) return paramRes;
  const maxSide = Math.max(width || 0, height || 0);
  if (maxSide >= 3600) return "4K";
  if (maxSide >= 1800) return "1080P";
  if (maxSide >= 1200) return "720P";
  if (maxSide > 0) return "480P";
  return "1080P";
}

const STANDARD_ASPECT_RATIOS: ReadonlyArray<readonly [string, number]> = [
  ["1:1", 1],
  ["9:16", 9 / 16],
  ["16:9", 16 / 9],
  ["2:3", 2 / 3],
  ["3:2", 3 / 2],
  ["3:4", 3 / 4],
  ["4:3", 4 / 3],
  ["4:5", 4 / 5],
  ["5:4", 5 / 4],
  ["9:21", 9 / 21],
  ["21:9", 21 / 9],
];

function gcd(a: number, b: number): number {
  let x = Math.abs(Math.round(a));
  let y = Math.abs(Math.round(b));
  while (y !== 0) {
    const t = x % y;
    x = y;
    y = t;
  }
  return x || 1;
}

function ratioFromDimensions(width: number, height: number): string | null {
  if (!Number.isFinite(width) || !Number.isFinite(height) || width <= 0 || height <= 0) {
    return null;
  }
  const actual = width / height;
  let bestLabel: string | null = null;
  let bestErr = Number.POSITIVE_INFINITY;
  for (const [label, target] of STANDARD_ASPECT_RATIOS) {
    const err = Math.abs(actual - target) / target;
    if (err < bestErr) {
      bestErr = err;
      bestLabel = label;
    }
  }
  if (bestLabel && bestErr <= 0.03) return bestLabel;

  const divisor = gcd(width, height);
  const w = Math.round(width / divisor);
  const h = Math.round(height / divisor);
  if (w <= 25 && h <= 25) return `${w}:${h}`;
  return actual >= 1
    ? `${actual.toFixed(1).replace(/\.0$/, "")}:1`
    : `1:${(1 / actual).toFixed(1).replace(/\.0$/, "")}`;
}

export function formatAspectRatioLabel(
  width?: number,
  height?: number,
  params?: Record<string, unknown>,
): string | null {
  if (width && height) {
    const fromDims = ratioFromDimensions(width, height);
    if (fromDims) return fromDims;
  }

  const rawRatio = typeof params?.aspect_ratio === "string" ? params.aspect_ratio.trim() : "";
  if (/^\d+\s*:\s*\d+$/.test(rawRatio)) {
    return rawRatio.replace(/\s+/g, "");
  }

  const rawSize = typeof params?.size === "string" ? params.size.trim() : "";
  const sizeMatch = rawSize.match(/^(\d+)\s*[xX×*]\s*(\d+)$/);
  if (sizeMatch) {
    return ratioFromDimensions(Number(sizeMatch[1]), Number(sizeMatch[2]));
  }

  return null;
}

/**
 * Formats any provider model ID into clean ALL-CAPS English display form:
 * e.g. "doubao-seedream-5-5-261028" -> "SEEDREAM 5.5"
 *      "doubao-seedream-5-0-pro-260628" -> "SEEDREAM 5.0 PRO"
 *      "doubao-seedance-2-6-261215" -> "SEEDANCE 2.6"
 *      "gpt-image-2.6-sunburst" -> "GPT IMAGE 2.6"
 *      "wan2.7-image-pro" -> "WAN 2.7 PRO"
 *      "qwen-image-3.0-pro" -> "QWEN IMAGE 3.0 PRO"
 *      "happywan-prime" -> "HAPPYWAN PRIME"
 */
export function formatModelDisplayName(modelId: string): string {
  const id = modelId.trim().toLowerCase();
  if (!id) return "AI MODEL";

  if (id.startsWith("gpt-image-2.6-sunburst")) return "GPT IMAGE 2.6 SUNBURST";
  if (id.startsWith("gpt-image-2.6-flare")) return "GPT IMAGE 2.6 FLARE";
  if (id.startsWith("gpt-image-")) return id.replace(/-/g, " ").toUpperCase();

  if (id.startsWith("doubao-seedream-")) {
    const cleaned = id
      .replace(/^doubao-seedream-/, "")
      .replace(/-\d{6,8}$/, "")
      .replace(/^(\d+)-(\d+)/, "$1.$2")
      .replace(/-/g, " ");
    return `SEEDREAM ${cleaned}`.toUpperCase();
  }

  if (id.startsWith("doubao-seedance-")) {
    const cleaned = id
      .replace(/^doubao-seedance-/, "")
      .replace(/-\d{6,8}$/, "")
      .replace(/^(\d+)-(\d+)/, "$1.$2")
      .replace(/-/g, " ");
    return `SEEDANCE ${cleaned}`.toUpperCase();
  }

  if (id === "kling/kling-v4-image-generation") return "KLING V4 IMAGE";
  if (id === "kling/kling-v3-omni-image-generation") return "KLING V3 OMNI IMAGE";
  if (id === "kling/kling-v3-image-generation") return "KLING V3 IMAGE";
  if (id.startsWith("kling/")) {
    return id
      .replace(/^kling\//, "")
      .replace(/-image-generation$/, " image")
      .replace(/[-_]+/g, " ")
      .toUpperCase();
  }
  if (id.startsWith("wan2.7-image-pro")) return "WAN 2.7 PRO";
  if (id.startsWith("wan2.7-image")) return "WAN 2.7";
  if (id.startsWith("wan2.7-i2v")) return "WAN 2.7 I2V";
  if (id.startsWith("wan3.0-video")) return "WAN 3.0 VIDEO";
  if (id.startsWith("qwen-image-")) return id.replace(/-/g, " ").toUpperCase();
  if (id.startsWith("happywan")) return id.replace(/-/g, " ").toUpperCase();
  if (id.startsWith("happyhorse-")) return id.replace(/-/g, " ").toUpperCase();
  if (id === "z-image turbo" || id.startsWith("z-image-turbo")) return "Z-IMAGE TURBO";

  return modelId.replace(/[-_]+/g, " ").toUpperCase();
}

/** Shorter model label for gallery cards, detail headers, and filter pills */
export function formatShortModelBadge(modelId: string): string {
  const full = formatModelDisplayName(modelId);
  return full.replace(/^GPT IMAGE 2\.6\s+.+$/, "GPT IMAGE 2.6");
}

const DATE_FORMATTER = new Intl.DateTimeFormat("zh-CN", {
  year: "numeric",
  month: "2-digit",
  day: "2-digit",
  hour: "2-digit",
  minute: "2-digit",
});

export function formatDate(iso: string): string {
  try {
    const d = new Date(iso);
    return DATE_FORMATTER.format(d);
  } catch {
    return iso;
  }
}

export function startViewTransitionSafe(callback: () => void): void {
  const reduced = window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;
  const doc = document as Document & {
    startViewTransition?: (cb: () => void) => { finished: Promise<void> };
  };
  if (!reduced && typeof doc.startViewTransition === "function") {
    doc.startViewTransition(callback);
  } else {
    callback();
  }
}

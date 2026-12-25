import type {
  GenerationMode,
  MediaType,
  ModelConfig,
  ParamFieldSchema,
  ParamFieldType,
  ProviderId,
} from "../types/index.ts";

export const VALID_PROVIDER_IDS: ProviderId[] = [
  "openai",
  "volcengine-ark",
  "bailian",
  "bailian-tokenplan",
  "modelgo",
];

const VALID_MODES: GenerationMode[] = [
  "text-to-image",
  "image-to-image",
  "text-to-video",
  "image-to-video",
];

const VALID_MEDIA_TYPES: MediaType[] = ["image", "video"];
const VALID_PARAM_TYPES: ParamFieldType[] = ["select", "number", "boolean", "text", "size"];

function isRecord(v: unknown): v is Record<string, unknown> {
  return typeof v === "object" && v !== null && !Array.isArray(v);
}

function validateParamField(
  raw: unknown,
  index: number,
  errors: string[],
): ParamFieldSchema | null {
  if (!isRecord(raw)) {
    errors.push(`参数 #${index + 1} 必须是对象`);
    return null;
  }
  const key = typeof raw.key === "string" ? raw.key.trim() : "";
  const label = typeof raw.label === "string" ? raw.label.trim() : "";
  const type = raw.type as ParamFieldType;
  if (!key || !/^[A-Za-z0-9_.-]{1,64}$/.test(key)) {
    errors.push(`参数 #${index + 1} 的 key 无效（仅限字母数字 _ . -）`);
    return null;
  }
  if (!label) {
    errors.push(`参数 "${key}" 缺少 label`);
    return null;
  }
  if (!VALID_PARAM_TYPES.includes(type)) {
    errors.push(`参数 "${key}" 的 type 无效: ${String(raw.type)}`);
    return null;
  }
  const field: ParamFieldSchema = {
    key,
    label,
    labelEn: typeof raw.labelEn === "string" ? raw.labelEn : label,
    type,
  };
  if (raw.defaultValue !== undefined) {
    const dv = raw.defaultValue;
    if (typeof dv === "string" || typeof dv === "number" || typeof dv === "boolean") {
      field.defaultValue = dv;
    } else {
      errors.push(`参数 "${key}" 的 defaultValue 必须是字符串/数字/布尔`);
      return null;
    }
  }
  if (raw.options !== undefined) {
    if (!Array.isArray(raw.options)) {
      errors.push(`参数 "${key}" 的 options 必须是数组`);
      return null;
    }
    const options: ParamFieldSchema["options"] = [];
    for (const opt of raw.options) {
      if (!isRecord(opt)) continue;
      const value = opt.value;
      if (typeof value !== "string" && typeof value !== "number") continue;
      options.push({
        value,
        label: typeof opt.label === "string" ? opt.label : String(value),
        ...(typeof opt.labelEn === "string" ? { labelEn: opt.labelEn } : {}),
        ...(typeof opt.selectedLabel === "string" ? { selectedLabel: opt.selectedLabel } : {}),
      });
    }
    field.options = options;
  }
  for (const numKey of ["min", "max", "step"] as const) {
    if (raw[numKey] !== undefined) {
      const n = Number(raw[numKey]);
      if (!Number.isFinite(n)) {
        errors.push(`参数 "${key}" 的 ${numKey} 必须是数字`);
        return null;
      }
      field[numKey] = n;
    }
  }
  if (typeof raw.placeholder === "string") field.placeholder = raw.placeholder;
  if (typeof raw.description === "string") field.description = raw.description;
  if (typeof raw.descriptionEn === "string") field.descriptionEn = raw.descriptionEn;
  if (raw.modes !== undefined) {
    if (!Array.isArray(raw.modes)) {
      errors.push(`参数 "${key}" 的 modes 必须是数组`);
      return null;
    }
    field.modes = raw.modes.filter((m): m is GenerationMode =>
      VALID_MODES.includes(m as GenerationMode),
    );
  }
  return field;
}

export type ModelValidationResult =
  { ok: true; value: ModelConfig } | { ok: false; errors: string[] };

/**
 * Validate an untrusted custom-model entry (JSON editor / lumen.models.json /
 * PUT /api/models/custom). Returns a whitelisted, normalized ModelConfig or
 * human-readable errors. Never throws.
 */
export function validateModelConfig(raw: unknown): ModelValidationResult {
  const errors: string[] = [];
  if (!isRecord(raw)) {
    return { ok: false, errors: ["模型条目必须是 JSON 对象"] };
  }
  const id = typeof raw.id === "string" ? raw.id.trim() : "";
  const name = typeof raw.name === "string" ? raw.name.trim() : "";
  const provider = raw.provider as ProviderId;
  const mediaType = raw.mediaType as MediaType;

  if (
    !id ||
    id.length > 128 ||
    !/^[A-Za-z0-9][A-Za-z0-9._-]*(?:\/[A-Za-z0-9][A-Za-z0-9._-]*)?$/.test(id)
  ) {
    errors.push("id 无效（字母数字开头，可含 . _ - 及单个 / 命名空间，≤128 字符）");
  }
  if (!name) errors.push("缺少 name");
  if (!VALID_PROVIDER_IDS.includes(provider)) {
    errors.push(`provider 无效: ${String(raw.provider)}（可选 ${VALID_PROVIDER_IDS.join(" / ")}）`);
  }
  if (!VALID_MEDIA_TYPES.includes(mediaType)) {
    errors.push(`mediaType 无效: ${String(raw.mediaType)}（image / video）`);
  }
  if (!Array.isArray(raw.modes) || raw.modes.length === 0) {
    errors.push("modes 必须是非空数组");
  }
  const modes = Array.isArray(raw.modes)
    ? raw.modes.filter((m): m is GenerationMode => VALID_MODES.includes(m as GenerationMode))
    : [];
  if (Array.isArray(raw.modes) && raw.modes.length > 0 && modes.length === 0) {
    errors.push(`modes 全部无效（可选 ${VALID_MODES.join(" / ")}）`);
  }
  if (!Array.isArray(raw.params)) {
    errors.push("params 必须是数组");
  }
  const params: ParamFieldSchema[] = [];
  if (Array.isArray(raw.params)) {
    const seen = new Set<string>();
    raw.params.forEach((p, i) => {
      const field = validateParamField(p, i, errors);
      if (field) {
        if (seen.has(field.key)) {
          errors.push(`参数 key 重复: ${field.key}`);
          return;
        }
        seen.add(field.key);
        params.push(field);
      }
    });
  }
  if (raw.endpoint !== undefined && typeof raw.endpoint !== "string") {
    errors.push("endpoint 必须是字符串");
  }
  if (raw.async !== undefined && typeof raw.async !== "boolean") {
    errors.push("async 必须是布尔值");
  }
  if (errors.length > 0) return { ok: false, errors };

  const value: ModelConfig = {
    id,
    name,
    provider,
    mediaType,
    modes,
    endpoint: typeof raw.endpoint === "string" && raw.endpoint ? raw.endpoint : "",
    async: typeof raw.async === "boolean" ? raw.async : mediaType === "video",
    params,
  };
  for (const boolKey of [
    "supportsNegativePrompt",
    "supportsReferenceImages",
    "supportsFirstLastFrame",
    "supportsBatchCount",
  ] as const) {
    if (typeof raw[boolKey] === "boolean") value[boolKey] = raw[boolKey];
  }
  for (const numKey of ["maxReferenceImages", "maxBatchCount"] as const) {
    if (raw[numKey] !== undefined) {
      const n = Number(raw[numKey]);
      if (Number.isFinite(n) && n > 0) value[numKey] = Math.floor(n);
    }
  }
  for (const strKey of ["badge", "description", "descriptionEn"] as const) {
    if (typeof raw[strKey] === "string") value[strKey] = raw[strKey];
  }
  return { ok: true, value };
}

/** Filter a raw custom-models array down to valid entries (drops invalid ones). */
export function filterValidModels(rawModels: unknown): ModelConfig[] {
  if (!Array.isArray(rawModels)) return [];
  const out: ModelConfig[] = [];
  for (const raw of rawModels) {
    const result = validateModelConfig(raw);
    if (result.ok) out.push(result.value);
  }
  return out;
}

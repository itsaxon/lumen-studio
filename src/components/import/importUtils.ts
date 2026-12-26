import { formatModelDisplayName } from "@/lib/utils";
import type { ModelConfig, ProviderId } from "@/types";

export const CUSTOM_MODEL_KEY = "__custom__";
/** Server JSON cap is 80 MB; base64 expands binary by ~33%, so cap source files at 50 MB. */
export const MAX_IMPORT_IMAGE_BYTES = 50 * 1024 * 1024;

export interface ImportPhotoItem {
  id: string;
  file: File;
  name: string;
  mimeType: string;
  previewUrl: string;
  width?: number;
  height?: number;
  error?: string;
}

export interface ImportEntryDraft {
  uid: string;
  prompt: string;
  negativePrompt: string;
  showNegative: boolean;
  photos: ImportPhotoItem[];
}

export interface ResolvedImportModel {
  provider: ProviderId;
  model: string;
  modelName: string;
  displayLabel: string;
  isCustom: boolean;
  valid: boolean;
}

export interface ImportValidationResult {
  totalEntries: number;
  totalPhotos: number;
  hasAnyContent: boolean;
  issues: string[];
  canSubmit: boolean;
}

export function getImportableImageModels(models: ModelConfig[]): ModelConfig[] {
  return models.filter((m) => m.mediaType === "image");
}

export function groupModelsByProvider(models: ModelConfig[]): Array<[ProviderId, ModelConfig[]]> {
  const groups = new Map<ProviderId, ModelConfig[]>();
  for (const m of models) {
    const list = groups.get(m.provider) ?? [];
    list.push(m);
    groups.set(m.provider, list);
  }
  return Array.from(groups.entries());
}

export function getDefaultImportModelKey(models: ModelConfig[]): string {
  const imageModels = getImportableImageModels(models);
  const preferred =
    imageModels.find(
      (m) => m.provider === "volcengine-ark" && m.id === "doubao-seedream-5-0-pro-260628",
    ) ?? imageModels[0];
  return preferred ? `${preferred.provider}::${preferred.id}` : CUSTOM_MODEL_KEY;
}

export function inferCustomModelProvider(modelName: string): ProviderId {
  const lower = modelName.trim().toLowerCase();
  if (lower.includes("seedream") || lower.includes("doubao")) return "volcengine-ark";
  if (
    lower.includes("kling") ||
    lower.includes("qwen") ||
    lower.includes("wan") ||
    lower.includes("z-image")
  ) {
    return "bailian";
  }
  return "openai";
}

export function resolveImportModel(
  modelKey: string,
  customModelName: string,
  imageModels: ModelConfig[],
): ResolvedImportModel {
  if (modelKey === CUSTOM_MODEL_KEY) {
    const trimmed = customModelName.trim();
    return {
      provider: inferCustomModelProvider(trimmed),
      model: trimmed,
      modelName: trimmed,
      displayLabel: trimmed ? formatModelDisplayName(trimmed) : "自定义模型",
      isCustom: true,
      valid: trimmed.length > 0,
    };
  }

  const matched = imageModels.find((m) => `${m.provider}::${m.id}` === modelKey) ?? imageModels[0];

  if (!matched) {
    return {
      provider: "openai",
      model: "",
      modelName: "",
      displayLabel: "选择模型",
      isCustom: false,
      valid: false,
    };
  }

  return {
    provider: matched.provider,
    model: matched.id,
    modelName: matched.name,
    displayLabel: formatModelDisplayName(matched.id),
    isCustom: false,
    valid: true,
  };
}

export function inferOutputFormat(mimeType: string, fileName: string): string {
  const hay = `${mimeType} ${fileName}`.toLowerCase();
  if (hay.includes("jpeg") || hay.includes(".jpg")) return "jpeg";
  if (hay.includes("webp")) return "webp";
  if (hay.includes("gif")) return "gif";
  if (hay.includes("svg")) return "svg";
  return "png";
}

export function validateImportDraft(
  entries: ImportEntryDraft[],
  resolvedModel: ResolvedImportModel,
): ImportValidationResult {
  let totalPhotos = 0;
  let hasAnyContent = false;
  const issues: string[] = [];

  if (!resolvedModel.valid) {
    issues.push("请输入自定义模型名称");
  }

  entries.forEach((entry, idx) => {
    totalPhotos += entry.photos.length;
    const hasPrompt = entry.prompt.trim().length > 0;
    const hasPhotos = entry.photos.length > 0;
    if (hasPrompt || hasPhotos) hasAnyContent = true;

    const label = `#${String(idx + 1).padStart(2, "0")}`;
    if (!hasPhotos && !hasPrompt) {
      issues.push(`${label} 尚未填写`);
    } else if (!hasPhotos) {
      issues.push(`${label} 缺少照片`);
    } else if (!hasPrompt) {
      issues.push(`${label} 缺少提示词`);
    }
  });

  return {
    totalEntries: entries.length,
    totalPhotos,
    hasAnyContent: hasAnyContent || (resolvedModel.isCustom && !resolvedModel.valid),
    issues,
    canSubmit: resolvedModel.valid && entries.length > 0 && totalPhotos > 0 && issues.length === 0,
  };
}

export function buildImportSavePayload(args: {
  entry: ImportEntryDraft;
  photo: ImportPhotoItem;
  resolvedModel: ResolvedImportModel;
  dataUrl: string;
  batchId?: string;
}): Record<string, unknown> {
  const { entry, photo, resolvedModel, dataUrl, batchId } = args;
  const params: Record<string, unknown> = {
    output_format: inferOutputFormat(photo.mimeType, photo.name),
  };
  if (photo.width && photo.height) {
    params.size = `${photo.width}x${photo.height}`;
  }

  const trimmedNegative = entry.negativePrompt.trim();

  return {
    mediaType: "image",
    mode: "text-to-image",
    provider: resolvedModel.provider,
    model: resolvedModel.model,
    modelName: resolvedModel.modelName,
    prompt: entry.prompt.trim(),
    ...(trimmedNegative ? { negativePrompt: trimmedNegative } : {}),
    params,
    isPrivate: true,
    albums: [],
    tags: [],
    ...(batchId ? { batchId } : {}),
    sourceBase64: dataUrl,
    ...(photo.mimeType ? { sourceMimeType: photo.mimeType } : {}),
  };
}

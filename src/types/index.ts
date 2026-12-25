export type MediaType = "image" | "video";

export type ProviderId = "openai" | "volcengine-ark" | "bailian" | "bailian-tokenplan" | "modelgo";

export type GenerationMode =
  "text-to-image" | "image-to-image" | "text-to-video" | "image-to-video";

export type ParamFieldType = "select" | "number" | "boolean" | "text" | "size";

export interface ParamFieldOption {
  value: string | number;
  label: string;
  labelEn?: string;
  /** Optional concise label shown in the closed select trigger while the menu keeps `label`. */
  selectedLabel?: string;
}

export interface ParamFieldSchema {
  key: string;
  label: string;
  labelEn: string;
  type: ParamFieldType;
  defaultValue?: string | number | boolean;
  options?: ParamFieldOption[];
  min?: number;
  max?: number;
  step?: number;
  placeholder?: string;
  modes?: GenerationMode[];
  description?: string;
  descriptionEn?: string;
}

export interface ModelConfig {
  id: string;
  name: string;
  provider: ProviderId;
  mediaType: MediaType;
  modes: GenerationMode[];
  endpoint: string;
  async: boolean;
  supportsNegativePrompt?: boolean;
  supportsReferenceImages?: boolean;
  maxReferenceImages?: number;
  supportsFirstLastFrame?: boolean;
  supportsBatchCount?: boolean;
  maxBatchCount?: number;
  badge?: string;
  description?: string;
  descriptionEn?: string;
  params: ParamFieldSchema[];
}

export interface ProviderStatus {
  id: ProviderId;
  name: string;
  nameEn: string;
  configured: boolean;
  maskedKey?: string;
  maskedWorkspaceId?: string;
  region?: string;
  envVars: string[];
  baseUrl?: string;
  supportsImage: boolean;
  supportsVideo: boolean;
  note?: string;
  noteEn?: string;
}

export interface ReferenceAsset {
  role: "reference" | "first_frame" | "last_frame" | "mask";
  name: string;
  mimeType: string;
  /** Data URL during generation or relative gallery path when saved */
  url: string;
  /** Saved filename under gallery/refs if persisted */
  savedPath?: string;
}

export interface UsageInfo {
  inputTokens?: number;
  outputTokens?: number;
  totalTokens?: number;
  imageCount?: number;
  videoDurationSec?: number;
  videoRatio?: string;
  raw?: Record<string, unknown>;
}

export interface GalleryMediaVariant {
  id: string;
  mediaType: MediaType;
  provider?: ProviderId;
  model?: string;
  modelName?: string;
  params?: Record<string, unknown>;
  createdAt?: string;
  /** Relative path to original media from gallery root, e.g. "public/2026-12/xxx.jpg" */
  filePath: string;
  /** Relative path to WebP thumbnail or video poster */
  thumbPath?: string;
  /** Media file size in bytes */
  fileSize: number;
  width?: number;
  height?: number;
  videoDuration?: number;
}

export interface GalleryItem {
  id: string;
  mediaType: MediaType;
  mode: GenerationMode;
  provider: ProviderId;
  model: string;
  modelName?: string;
  prompt: string;
  negativePrompt?: string;
  params: Record<string, unknown>;
  seed?: number;
  durationMs?: number;
  createdAt: string;
  /** Relative path to original media from gallery root, e.g. "public/2026-12/xxx.png" */
  filePath: string;
  /** Relative path to WebP thumbnail or video poster */
  thumbPath?: string;
  /** Media file size in bytes */
  fileSize: number;
  width?: number;
  height?: number;
  videoDuration?: number;
  favorite: boolean;
  isPrivate: boolean;
  albums: string[];
  tags: string[];
  references?: ReferenceAsset[];
  usage?: UsageInfo;
  batchId?: string;
  /** Multiple outputs merged under the same prompt (online showcase only). */
  variants?: GalleryMediaVariant[];
}

export type TaskStatus =
  "queued" | "submitting" | "polling" | "downloading" | "succeeded" | "failed" | "cancelled";

export interface GenerationTask {
  id: string;
  batchId?: string;
  provider: ProviderId;
  model: string;
  mediaType: MediaType;
  mode: GenerationMode;
  prompt: string;
  negativePrompt?: string;
  params: Record<string, unknown>;
  references?: ReferenceAsset[];
  isPrivate?: boolean;
  albums?: string[];
  tags?: string[];
  status: TaskStatus;
  progress: number;
  remoteTaskId?: string;
  remoteStatus?: string;
  error?: string;
  createdAt: string;
  updatedAt: string;
  startedAt?: string;
  completedAt?: string;
  resultIds?: string[];
}

export interface StorageStats {
  publicBytes: number;
  privateBytes: number;
  totalBytes: number;
  itemCount: number;
  publicItemCount: number;
  largestFileBytes: number;
  largestFilePath?: string;
  warnings: Array<{
    code: "FILE_NEAR_100MB" | "PAGES_NEAR_1GB" | "LFS_BANDWIDTH_HINT";
    message: string;
    messageEn: string;
  }>;
}

export interface GalleryManifest {
  generatedAt: string;
  version: number;
  items: GalleryItem[];
  albums: string[];
  tags: string[];
}

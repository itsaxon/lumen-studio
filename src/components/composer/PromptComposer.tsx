import {
  AlertCircle,
  Check,
  ImagePlus,
  Layers,
  MinusCircle,
  SlidersHorizontal,
  Sparkles,
  X,
} from "lucide-react";
import { AnimatePresence, motion } from "motion/react";
import { type ChangeEvent, type KeyboardEvent, useEffect, useMemo, useRef, useState } from "react";
import { toast } from "sonner";
import { useShallow } from "zustand/react/shallow";
import { MagneticButton } from "@/components/motion/MagneticButton";
import { Badge } from "@/components/ui/badge";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { Switch } from "@/components/ui/switch";
import { getDefaultParams, PROVIDER_META } from "@/config/models";
import { cn, formatModelDisplayName, formatShortModelBadge } from "@/lib/utils";
import { resolveGalleryAssetUrl, uploadReferenceAsset } from "@/services/api";
import { useStudioStore } from "@/store/useStudioStore";
import type {
  GenerationMode,
  GenerationTask,
  ModelConfig,
  ProviderStatus,
  ReferenceAsset,
} from "@/types";

interface PromptComposerProps {
  models: ModelConfig[];
  providers: ProviderStatus[];
  authorMode?: boolean;
  onSubmitTasks: (tasks: GenerationTask[]) => Promise<void>;
}

const MODES: Array<{ id: GenerationMode; label: string }> = [
  { id: "text-to-image", label: "文生图" },
  { id: "image-to-image", label: "图生图" },
  { id: "text-to-video", label: "文生视频" },
  { id: "image-to-video", label: "图生视频" },
];

function fileToDataUrl(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result));
    reader.onerror = () => reject(new Error("读取图片失败"));
    reader.readAsDataURL(file);
  });
}

export function PromptComposer({
  models,
  providers,
  authorMode = false,
  onSubmitTasks,
}: PromptComposerProps) {
  const {
    mode,
    setMode,
    provider,
    modelId,
    setProviderAndModel,
    prompt,
    setPrompt,
    negativePrompt,
    setNegativePrompt,
    params,
    setParam,
    references,
    addReference,
    removeReference,
    clearReferences,
    batchCount,
    setBatchCount,
    compareMode,
    setCompareMode,
    compareModelKeys,
    toggleCompareModel,
    setSettingsOpen,
  } = useStudioStore(
    useShallow((s) => ({
      mode: s.mode,
      setMode: s.setMode,
      provider: s.provider,
      modelId: s.modelId,
      setProviderAndModel: s.setProviderAndModel,
      prompt: s.prompt,
      setPrompt: s.setPrompt,
      negativePrompt: s.negativePrompt,
      setNegativePrompt: s.setNegativePrompt,
      params: s.params,
      setParam: s.setParam,
      references: s.references,
      addReference: s.addReference,
      removeReference: s.removeReference,
      clearReferences: s.clearReferences,
      batchCount: s.batchCount,
      setBatchCount: s.setBatchCount,
      compareMode: s.compareMode,
      setCompareMode: s.setCompareMode,
      compareModelKeys: s.compareModelKeys,
      toggleCompareModel: s.toggleCompareModel,
      setSettingsOpen: s.setSettingsOpen,
    })),
  );

  const [focused, setFocused] = useState(false);
  const [showNegative, setShowNegative] = useState(false);
  const [submitting, setSubmitting] = useState(false);

  const refInputRef = useRef<HTMLInputElement | null>(null);
  const firstFrameInputRef = useRef<HTMLInputElement | null>(null);
  const lastFrameInputRef = useRef<HTMLInputElement | null>(null);
  const promptRef = useRef<HTMLTextAreaElement | null>(null);

  const providerStatusMap = useMemo(() => {
    const map = new Map<string, ProviderStatus>();
    for (const p of providers) map.set(p.id, p);
    return map;
  }, [providers]);

  const compatibleModels = useMemo(
    () => models.filter((m) => m.modes.includes(mode)),
    [models, mode],
  );

  const selectedModel = useMemo(
    () =>
      compatibleModels.find((m) => m.provider === provider && m.id === modelId) ||
      compatibleModels[0],
    [compatibleModels, provider, modelId],
  );

  useEffect(() => {
    if (!selectedModel) return;
    if (selectedModel.provider !== provider || selectedModel.id !== modelId) {
      setProviderAndModel(
        selectedModel.provider,
        selectedModel.id,
        getDefaultParams(selectedModel),
      );
    }
  }, [selectedModel, provider, modelId, setProviderAndModel]);

  const isVideoMode = mode === "text-to-video" || mode === "image-to-video";

  // Grow the prompt box with its content up to 9rem, then scroll internally.
  useEffect(() => {
    const el = promptRef.current;
    if (!el) return;
    el.style.height = "auto";
    el.style.height = `${Math.min(el.scrollHeight, 144)}px`;
  }, [prompt]);
  const needsReferences = mode === "image-to-image" || mode === "image-to-video";
  const currentProviderConfigured = selectedModel
    ? (providerStatusMap.get(selectedModel.provider)?.configured ?? false)
    : false;

  const paramSummary = useMemo(() => {
    if (!selectedModel) return "参数";
    const merged = { ...getDefaultParams(selectedModel), ...params };
    if (isVideoMode) {
      const res = String(merged.resolution || "720P").toUpperCase();
      const dur = Number(merged.duration) > 0 ? `${merged.duration}S` : "AUTO";
      return `${res} · ${dur}`;
    }
    if (!merged.size && merged.resolution) {
      const res = String(merged.resolution).toUpperCase();
      const ratio = merged.aspect_ratio ? ` · ${String(merged.aspect_ratio).toUpperCase()}` : "";
      const qty =
        merged.result_type === "series"
          ? ` · 组图${merged.series_amount === "auto" ? "AUTO" : `${merged.series_amount || 4}×`}`
          : selectedModel.supportsBatchCount && batchCount > 1
            ? ` · ${batchCount}×`
            : "";
      return `${res}${ratio}${qty}`;
    }
    const size = String(merged.size || "2K")
      .replace("*", "×")
      .toUpperCase();
    const qty = selectedModel.supportsBatchCount && batchCount > 1 ? ` · ${batchCount}×` : "";
    return `${size}${qty}`;
  }, [selectedModel, params, isVideoMode, batchCount]);

  const handleFileUpload = async (
    e: ChangeEvent<HTMLInputElement>,
    role: ReferenceAsset["role"],
  ) => {
    const files = Array.from(e.target.files || []);
    e.target.value = "";
    let added = 0;
    for (const file of files) {
      if (!file.type.startsWith("image/")) {
        toast.error(`「${file.name}」不是图片文件，已跳过`);
        continue;
      }
      if (file.size > 10 * 1024 * 1024) {
        toast.error(`「${file.name}」超过 10 MB 限制，已跳过`);
        continue;
      }
      if (references.length + added >= 8) {
        toast.error("参考图最多 8 张");
        break;
      }
      try {
        const dataUrl = await fileToDataUrl(file);
        // Persist once under gallery/refs; tasks then carry only the path,
        // keeping .tasks.json small and refresh-resume cheap.
        const saved = await uploadReferenceAsset({
          dataUrl,
          name: file.name,
          role,
          mimeType: file.type,
        });
        addReference(saved);
        added += 1;
      } catch (err) {
        toast.error(err instanceof Error ? err.message : `上传「${file.name}」失败`);
      }
    }
  };

  const handleGenerate = async () => {
    if (!selectedModel) {
      toast.error("请先选择一个模型");
      return;
    }
    if (needsReferences && references.length === 0) {
      toast.error(mode === "image-to-video" ? "请先上传首帧图" : "请先上传参考图");
      return;
    }
    if (!prompt.trim() && !(needsReferences && references.length > 0)) {
      toast.error("请输入提示词");
      return;
    }

    const targets: ModelConfig[] = compareMode
      ? compatibleModels.filter((m) => compareModelKeys.includes(`${m.provider}::${m.id}`))
      : [selectedModel];

    if (targets.length === 0) {
      toast.error("请至少选择一个对比模型");
      return;
    }

    const unconfigured = targets.filter((m) => !providerStatusMap.get(m.provider)?.configured);
    if (unconfigured.length > 0) {
      toast.error("当前提供商尚未在 .env.local 配置 API 密钥", {
        description: unconfigured.map((m) => PROVIDER_META[m.provider].name).join("、"),
      });
      setSettingsOpen(true);
      return;
    }

    setSubmitting(true);
    try {
      const batchId = `batch_${Date.now().toString(36)}`;
      const now = new Date().toISOString();
      const tasks: GenerationTask[] = [];

      if (compareMode) {
        for (const targetModel of targets) {
          const mergedParams = { ...getDefaultParams(targetModel), ...params };
          tasks.push({
            id: `task_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 6)}`,
            batchId,
            provider: targetModel.provider,
            model: targetModel.id,
            mediaType: targetModel.mediaType,
            mode,
            prompt: prompt.trim(),
            negativePrompt: negativePrompt.trim() || undefined,
            params: mergedParams,
            references: needsReferences ? references : undefined,
            isPrivate: authorMode,
            status: "queued",
            progress: 4,
            createdAt: now,
            updatedAt: now,
          });
        }
      } else {
        const count = selectedModel.supportsBatchCount ? batchCount : 1;
        if (selectedModel.provider === "openai" || selectedModel.provider.startsWith("bailian")) {
          tasks.push({
            id: `task_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 6)}`,
            batchId: count > 1 ? batchId : undefined,
            provider: selectedModel.provider,
            model: selectedModel.id,
            mediaType: selectedModel.mediaType,
            mode,
            prompt: prompt.trim(),
            negativePrompt: negativePrompt.trim() || undefined,
            params: { ...getDefaultParams(selectedModel), ...params, n: count },
            references: needsReferences ? references : undefined,
            isPrivate: authorMode,
            status: "queued",
            progress: 4,
            createdAt: now,
            updatedAt: now,
          });
        } else {
          for (let i = 0; i < count; i++) {
            tasks.push({
              id: `task_${Date.now().toString(36)}_${i}_${Math.random().toString(36).slice(2, 6)}`,
              batchId: count > 1 ? batchId : undefined,
              provider: selectedModel.provider,
              model: selectedModel.id,
              mediaType: selectedModel.mediaType,
              mode,
              prompt: prompt.trim(),
              negativePrompt: negativePrompt.trim() || undefined,
              params: { ...getDefaultParams(selectedModel), ...params },
              references: needsReferences ? references : undefined,
              isPrivate: false,
              status: "queued",
              progress: 4,
              createdAt: now,
              updatedAt: now,
            });
          }
        }
      }

      await onSubmitTasks(tasks);
    } finally {
      setSubmitting(false);
    }
  };

  const handleKeyDown = (e: KeyboardEvent<HTMLTextAreaElement>) => {
    if ((e.ctrlKey || e.metaKey) && e.key === "Enter") {
      e.preventDefault();
      void handleGenerate();
    }
  };

  const firstFrameRef = references.find((r) => r.role === "first_frame");
  const lastFrameRef = references.find((r) => r.role === "last_frame");
  const generalRefs = references.filter((r) => r.role === "reference");

  const groupedModels = useMemo(() => {
    const groups = new Map<string, ModelConfig[]>();
    for (const m of compatibleModels) {
      const list = groups.get(m.provider) || [];
      list.push(m);
      groups.set(m.provider, list);
    }
    return Array.from(groups.entries());
  }, [compatibleModels]);

  return (
    <div
      className="composer-dock pointer-events-none fixed inset-x-0 bottom-0 z-30 flex justify-center bg-gradient-to-t from-background via-background/82 to-transparent px-3 pt-12 pb-[max(1.25rem,env(safe-area-inset-bottom))] sm:px-6 sm:pb-6"
      style={{ bottom: "var(--vv-bottom, 0px)" }}
    >
      <div
        data-focused={focused}
        className="composer-glow-ring pointer-events-auto w-full max-w-[900px] rounded-[22px]"
      >
        <div
          className="frost-dock overflow-y-auto overscroll-contain rounded-[22px] p-3.5 sm:p-4"
          style={{ maxHeight: "min(70dvh, calc(var(--vv-height, 100dvh) * 0.72))" }}
          data-lenis-prevent
        >
          {/* Top Rail: Mode Switcher + Model / Params / Batch / Compare */}
          <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
            {/* Frosted Mode Track (NO pure black fill!) */}
            <div className="frost-track flex h-8 max-w-full items-center gap-0.5 overflow-x-auto rounded-full p-[3px] [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
              {MODES.map((m) => {
                const active = mode === m.id;
                return (
                  <button
                    key={m.id}
                    type="button"
                    onClick={() => setMode(m.id)}
                    className={cn(
                      "relative flex h-full items-center rounded-full px-3 text-xs transition-colors cursor-pointer",
                      active
                        ? "font-semibold text-[#080808]"
                        : "text-foreground/72 hover:bg-[#DADADB]/12 hover:text-foreground",
                    )}
                  >
                    {active && (
                      <motion.span
                        layoutId="composer-mode-pill"
                        transition={{ type: "spring", stiffness: 450, damping: 34 }}
                        className="absolute inset-0 rounded-full bg-[#DADADB]"
                      />
                    )}
                    <span className="relative z-10">{m.label}</span>
                  </button>
                );
              })}
            </div>

            {/* Right Controls */}
            <div className="flex flex-wrap items-center gap-1.5">
              {/* Model Selector */}
              {!compareMode && selectedModel && (
                <Popover>
                  <PopoverTrigger asChild>
                    <button
                      type="button"
                      className="frost-pill flex h-8 items-center gap-1.5 rounded-full px-3 text-xs text-foreground cursor-pointer"
                    >
                      <Sparkles className="h-3.5 w-3.5 text-foreground/85" />
                      <span className="max-w-[180px] truncate font-mono text-[11px] font-medium tracking-[0.04em]">
                        {formatShortModelBadge(selectedModel.id)}
                      </span>
                    </button>
                  </PopoverTrigger>
                  <PopoverContent
                    align="end"
                    className="max-h-[min(420px,70dvh)] w-[min(24rem,calc(100vw-1.5rem))] overflow-y-auto overscroll-contain p-3"
                  >
                    <div className="space-y-3">
                      {groupedModels.map(([pid, list]) => {
                        const status = providerStatusMap.get(pid);
                        const meta = PROVIDER_META[pid as keyof typeof PROVIDER_META];
                        return (
                          <div key={pid} className="space-y-1">
                            <div className="flex items-center justify-between px-2 py-1 text-[11px] font-medium text-muted-foreground">
                              <span>{meta?.name}</span>
                              <span
                                className={cn(
                                  "text-[10px]",
                                  status?.configured ? "text-[#47C86D]" : "text-amber-400",
                                )}
                              >
                                {status?.configured ? "已配置" : "未配置"}
                              </span>
                            </div>
                            {list.map((m) => {
                              const isSel =
                                m.provider === selectedModel.provider && m.id === selectedModel.id;
                              return (
                                <button
                                  key={`${m.provider}::${m.id}`}
                                  type="button"
                                  onClick={() =>
                                    setProviderAndModel(m.provider, m.id, getDefaultParams(m))
                                  }
                                  className={cn(
                                    "flex w-full items-start justify-between gap-2 rounded-xl px-2.5 py-2 text-left transition-colors cursor-pointer",
                                    isSel
                                      ? "bg-[#DADADB]/16 ring-1 ring-[#DADADB]/35"
                                      : "hover:bg-[#DADADB]/10",
                                  )}
                                >
                                  <div className="min-w-0">
                                    <div className="flex items-center gap-1.5">
                                      <span className="truncate font-mono text-xs font-medium tracking-[0.04em] text-foreground">
                                        {formatModelDisplayName(m.id)}
                                      </span>
                                      {m.badge && (
                                        <Badge
                                          variant="default"
                                          className="px-1.5 py-0.5 text-[9px]"
                                        >
                                          {m.badge}
                                        </Badge>
                                      )}
                                    </div>
                                    {m.description && (
                                      <div className="mt-0.5 text-[11px] text-muted-foreground">
                                        {m.description}
                                      </div>
                                    )}
                                  </div>
                                  {isSel && (
                                    <Check className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[#47C86D]" />
                                  )}
                                </button>
                              );
                            })}
                          </div>
                        );
                      })}
                    </div>
                  </PopoverContent>
                </Popover>
              )}

              {/* Schema-Driven Parameters Popover */}
              {selectedModel && selectedModel.params.length > 0 && (
                <Popover>
                  <PopoverTrigger asChild>
                    <button
                      type="button"
                      title="生成参数"
                      className="frost-pill flex h-8 items-center gap-1.5 rounded-full px-3 text-xs text-foreground cursor-pointer"
                    >
                      <SlidersHorizontal className="h-3.5 w-3.5" />
                      <span className="font-mono text-[11px]">{paramSummary}</span>
                    </button>
                  </PopoverTrigger>
                  <PopoverContent
                    align="end"
                    className="w-[min(20rem,calc(100vw-1.5rem))] space-y-3"
                  >
                    <div className="flex items-center justify-between">
                      <span className="text-xs font-semibold text-foreground">生成参数</span>
                      <span className="font-mono text-[10px] text-muted-foreground">
                        {formatModelDisplayName(selectedModel.id)}
                      </span>
                    </div>

                    {selectedModel.supportsBatchCount && !compareMode && (
                      <div className="flex items-center justify-between gap-2 text-xs">
                        <span className="text-muted-foreground">单次生成数量</span>
                        <div className="frost-track flex items-center gap-0.5 rounded-full p-0.5">
                          {[1, 2, 3, 4].map((n) => (
                            <button
                              key={n}
                              type="button"
                              onClick={() => setBatchCount(n)}
                              className={cn(
                                "h-6 w-7 rounded-full font-mono text-[11px] transition-colors cursor-pointer",
                                batchCount === n
                                  ? "bg-[#DADADB] font-semibold text-[#080808]"
                                  : "text-foreground/70 hover:text-foreground",
                              )}
                            >
                              {n}×
                            </button>
                          ))}
                        </div>
                      </div>
                    )}

                    <div className="space-y-2.5">
                      {selectedModel.params
                        .filter((f) => !f.modes || f.modes.includes(mode))
                        .map((field) => {
                          const val = params[field.key] ?? field.defaultValue ?? "";

                          if (field.type === "boolean") {
                            return (
                              <div
                                key={field.key}
                                className="flex items-center justify-between gap-2 text-xs"
                              >
                                <span className="text-muted-foreground">{field.label}</span>
                                <Switch
                                  checked={Boolean(val)}
                                  onCheckedChange={(checked) => setParam(field.key, checked)}
                                />
                              </div>
                            );
                          }

                          if (field.type === "select" && field.options) {
                            return (
                              <div key={field.key} className="space-y-1">
                                <div className="text-[11px] text-muted-foreground">
                                  {field.label}
                                </div>
                                <select
                                  value={String(val)}
                                  onChange={(e) => {
                                    const matched = field.options?.find(
                                      (o) => String(o.value) === e.target.value,
                                    );
                                    setParam(field.key, matched ? matched.value : e.target.value);
                                  }}
                                  className="h-8 w-full rounded-xl border border-border bg-surface-elevated px-2.5 text-xs text-foreground outline-none"
                                >
                                  {field.options.map((opt) => (
                                    <option key={String(opt.value)} value={String(opt.value)}>
                                      {opt.label}
                                    </option>
                                  ))}
                                </select>
                              </div>
                            );
                          }

                          return (
                            <div key={field.key} className="space-y-1">
                              <div className="text-[11px] text-muted-foreground">{field.label}</div>
                              <input
                                type={field.type === "number" ? "number" : "text"}
                                min={field.min}
                                max={field.max}
                                step={field.step}
                                placeholder={field.placeholder}
                                value={val === undefined || val === null ? "" : String(val)}
                                onChange={(e) => {
                                  const raw = e.target.value;
                                  setParam(
                                    field.key,
                                    raw === ""
                                      ? undefined
                                      : field.type === "number"
                                        ? Number(raw)
                                        : raw,
                                  );
                                }}
                                className="h-8 w-full rounded-xl border border-border bg-surface-elevated px-2.5 text-xs text-foreground outline-none"
                              />
                            </div>
                          );
                        })}
                    </div>
                  </PopoverContent>
                </Popover>
              )}

              {/* Multi-Model Compare Popover */}
              <Popover>
                <PopoverTrigger asChild>
                  <button
                    type="button"
                    aria-label="多模型并行对比"
                    title="多模型并行对比"
                    className={cn(
                      "frost-pill flex h-8 items-center justify-center gap-1.5 rounded-full text-xs cursor-pointer",
                      compareMode
                        ? "border-[#47C86D]/60 bg-[#47C86D]/18 px-3 text-[#47C86D]"
                        : "w-8 text-foreground/90",
                    )}
                  >
                    <Layers className="h-3.5 w-3.5" />
                    {compareMode && <span>对比 {compareModelKeys.length}</span>}
                  </button>
                </PopoverTrigger>
                <PopoverContent
                  align="end"
                  className="max-h-80 w-[min(20rem,calc(100vw-1.5rem))] space-y-2.5 overflow-y-auto overscroll-contain"
                  data-lenis-prevent
                >
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-semibold">多模型并行对比</span>
                    <Switch checked={compareMode} onCheckedChange={setCompareMode} />
                  </div>
                  <p className="text-[11px] text-muted-foreground">
                    最多选择 4 个模型，用同一提示词并行生成对比。
                  </p>
                  <div className="space-y-1">
                    {compatibleModels.map((m) => {
                      const key = `${m.provider}::${m.id}`;
                      const checked = compareModelKeys.includes(key);
                      const ok = providerStatusMap.get(m.provider)?.configured;
                      return (
                        <button
                          key={key}
                          type="button"
                          onClick={() => {
                            if (!compareMode) setCompareMode(true);
                            toggleCompareModel(key);
                          }}
                          className={cn(
                            "flex w-full items-center justify-between rounded-xl px-2.5 py-1.5 text-left text-xs transition-colors cursor-pointer",
                            checked ? "bg-[#DADADB]/16 text-foreground" : "hover:bg-[#DADADB]/10",
                          )}
                        >
                          <span className="flex items-center gap-2 truncate">
                            <span
                              className={cn(
                                "h-1.5 w-1.5 shrink-0 rounded-full",
                                ok ? "bg-[#47C86D]" : "bg-amber-400",
                              )}
                            />
                            <span className="truncate font-mono text-[11px]">
                              {formatModelDisplayName(m.id)}
                            </span>
                          </span>
                          {checked && <Check className="h-3.5 w-3.5 shrink-0 text-[#47C86D]" />}
                        </button>
                      );
                    })}
                  </div>
                </PopoverContent>
              </Popover>

              {/* Negative Prompt Toggle */}
              {selectedModel?.supportsNegativePrompt && (
                <button
                  type="button"
                  aria-label="反向提示词"
                  title="反向提示词"
                  onClick={() => setShowNegative((s) => !s)}
                  className={cn(
                    "frost-pill flex h-8 w-8 items-center justify-center rounded-full cursor-pointer",
                    showNegative || negativePrompt
                      ? "border-[#47C86D]/60 text-[#47C86D]"
                      : "text-foreground/85",
                  )}
                >
                  <MinusCircle className="h-3.5 w-3.5" />
                </button>
              )}
            </div>
          </div>

          {/* Reference Images Bar (Auto-shown in I2I & I2V modes) */}
          <AnimatePresence initial={false}>
            {needsReferences && (
              <motion.div
                initial={{ opacity: 0, height: 0 }}
                animate={{ opacity: 1, height: "auto" }}
                exit={{ opacity: 0, height: 0 }}
                className="mb-2.5 overflow-hidden"
              >
                <div className="frost-track flex flex-wrap items-center gap-2 rounded-2xl p-2">
                  <input
                    ref={refInputRef}
                    type="file"
                    accept="image/*"
                    multiple
                    className="hidden"
                    onChange={(e) => void handleFileUpload(e, "reference")}
                  />
                  <input
                    ref={firstFrameInputRef}
                    type="file"
                    accept="image/*"
                    className="hidden"
                    onChange={(e) => void handleFileUpload(e, "first_frame")}
                  />
                  <input
                    ref={lastFrameInputRef}
                    type="file"
                    accept="image/*"
                    className="hidden"
                    onChange={(e) => void handleFileUpload(e, "last_frame")}
                  />

                  {mode === "image-to-video" ? (
                    <>
                      {firstFrameRef ? (
                        <div className="relative h-12 w-16 overflow-hidden rounded-xl border border-border-strong">
                          <img
                            src={resolveGalleryAssetUrl(firstFrameRef.url)}
                            alt="首帧图"
                            className="h-full w-full object-cover"
                          />
                          <span className="absolute inset-x-0 bottom-0 bg-[#080808]/75 px-1 text-center text-[9px] text-[#F4F4F5]">
                            首帧
                          </span>
                          <button
                            type="button"
                            aria-label="移除首帧图"
                            onClick={() => removeReference(references.indexOf(firstFrameRef))}
                            className="absolute right-0.5 top-0.5 flex h-5 w-5 items-center justify-center rounded-full bg-[#080808]/85 text-white cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white/80"
                          >
                            <X className="h-2.5 w-2.5" />
                          </button>
                        </div>
                      ) : (
                        <button
                          type="button"
                          onClick={() => firstFrameInputRef.current?.click()}
                          className="frost-pill flex h-12 items-center gap-1.5 rounded-xl px-3 text-xs text-foreground/85 cursor-pointer"
                        >
                          <ImagePlus className="h-3.5 w-3.5" />
                          <span>上传首帧图</span>
                        </button>
                      )}

                      {selectedModel?.supportsFirstLastFrame &&
                        (lastFrameRef ? (
                          <div className="relative h-12 w-16 overflow-hidden rounded-xl border border-[#DADADB]/40">
                            <img
                              src={resolveGalleryAssetUrl(lastFrameRef.url)}
                              alt="尾帧图"
                              className="h-full w-full object-cover"
                            />
                            <span className="absolute inset-x-0 bottom-0 bg-[#080808]/75 px-1 text-center text-[9px] text-[#F4F4F5]">
                              尾帧
                            </span>
                            <button
                              type="button"
                              aria-label="移除尾帧图"
                              onClick={() => removeReference(references.indexOf(lastFrameRef))}
                              className="absolute right-0.5 top-0.5 flex h-5 w-5 items-center justify-center rounded-full bg-[#080808]/85 text-white cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white/80"
                            >
                              <X className="h-2.5 w-2.5" />
                            </button>
                          </div>
                        ) : (
                          <button
                            type="button"
                            onClick={() => lastFrameInputRef.current?.click()}
                            className="frost-pill flex h-12 items-center gap-1.5 rounded-xl px-3 text-xs text-muted-foreground hover:text-foreground cursor-pointer"
                          >
                            <ImagePlus className="h-3.5 w-3.5" />
                            <span>尾帧图（可选）</span>
                          </button>
                        ))}

                      {generalRefs.map((ref) => {
                        const idx = references.indexOf(ref);
                        return (
                          <div
                            key={`${ref.name}-${idx}`}
                            className="relative h-12 w-12 overflow-hidden rounded-xl border border-[#DADADB]/30"
                          >
                            <img
                              src={resolveGalleryAssetUrl(ref.url)}
                              alt={ref.name}
                              className="h-full w-full object-cover"
                            />
                            <button
                              type="button"
                              aria-label="移除参考图"
                              onClick={() => removeReference(idx)}
                              className="absolute right-0.5 top-0.5 flex h-5 w-5 items-center justify-center rounded-full bg-[#080808]/85 text-white cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white/80"
                            >
                              <X className="h-2.5 w-2.5" />
                            </button>
                          </div>
                        );
                      })}
                      {selectedModel?.supportsReferenceImages && !firstFrameRef && (
                        <button
                          type="button"
                          onClick={() => refInputRef.current?.click()}
                          className="frost-pill flex h-12 items-center gap-1.5 rounded-xl px-3 text-xs text-muted-foreground hover:text-foreground cursor-pointer"
                        >
                          <ImagePlus className="h-3.5 w-3.5" />
                          <span>参考图</span>
                        </button>
                      )}
                    </>
                  ) : (
                    <>
                      {references.map((ref, idx) => (
                        <div
                          key={`${ref.name}-${idx}`}
                          className="relative h-12 w-12 overflow-hidden rounded-xl border border-[#DADADB]/30"
                        >
                          <img
                            src={resolveGalleryAssetUrl(ref.url)}
                            alt={ref.name}
                            className="h-full w-full object-cover"
                          />
                          <button
                            type="button"
                            aria-label="移除参考图"
                            onClick={() => removeReference(idx)}
                            className="absolute right-0.5 top-0.5 flex h-5 w-5 items-center justify-center rounded-full bg-[#080808]/85 text-white cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white/80"
                          >
                            <X className="h-2.5 w-2.5" />
                          </button>
                        </div>
                      ))}
                      <button
                        type="button"
                        onClick={() => refInputRef.current?.click()}
                        className="frost-pill flex h-12 items-center gap-1.5 rounded-xl px-3 text-xs text-foreground/85 cursor-pointer"
                      >
                        <ImagePlus className="h-3.5 w-3.5" />
                        <span>上传参考图</span>
                      </button>
                    </>
                  )}

                  {references.length > 0 && (
                    <button
                      type="button"
                      onClick={clearReferences}
                      className="ml-auto px-2 text-[11px] text-muted-foreground hover:text-foreground cursor-pointer"
                    >
                      清空
                    </button>
                  )}
                </div>
              </motion.div>
            )}
          </AnimatePresence>

          {/* Optional Negative Prompt Input */}
          <AnimatePresence initial={false}>
            {showNegative && selectedModel?.supportsNegativePrompt && (
              <motion.div
                initial={{ opacity: 0, height: 0 }}
                animate={{ opacity: 1, height: "auto" }}
                exit={{ opacity: 0, height: 0 }}
                className="mb-2.5 overflow-hidden"
              >
                <input
                  type="text"
                  value={negativePrompt}
                  onChange={(e) => setNegativePrompt(e.target.value)}
                  placeholder="反向提示词（可选）：不希望画面中出现的元素…"
                  data-lenis-prevent
                  className="frost-track h-8.5 w-full rounded-xl px-3 text-base text-foreground placeholder:text-muted-foreground outline-none focus:border-[#DADADB]/40 sm:text-xs"
                />
              </motion.div>
            )}
          </AnimatePresence>

          {/* Main Prompt Input + Single Surgical #47C86D Magnetic CTA Pill */}
          <div className="flex items-end gap-3">
            <textarea
              ref={promptRef}
              rows={2}
              value={prompt}
              onFocus={() => setFocused(true)}
              onBlur={() => setFocused(false)}
              onKeyDown={handleKeyDown}
              onChange={(e) => setPrompt(e.target.value)}
              placeholder={
                isVideoMode
                  ? "描述画面主体、运动轨迹、运镜节奏与光影氛围…"
                  : "描述你想生成的画面，支持中英文、镜头语言与光影细节…"
              }
              data-lenis-prevent
              className="max-h-36 min-h-[48px] min-w-0 flex-1 resize-none overflow-y-auto overscroll-contain bg-transparent px-1 py-1 text-base leading-relaxed text-foreground placeholder:text-foreground/45 outline-none sm:text-sm"
            />

            <MagneticButton
              onClick={() => void handleGenerate()}
              disabled={submitting || (needsReferences && references.length === 0)}
              className="h-[42px] shrink-0 rounded-full bg-[#47C86D] px-5.5 text-sm font-semibold text-[#080808] shadow-[0_6px_24px_rgba(71,200,109,0.36)] transition-all hover:brightness-105"
            >
              <Sparkles className="h-4 w-4" />
              <span>{submitting ? "提交中…" : "立即生成"}</span>
            </MagneticButton>
          </div>

          {/* Subtle Unconfigured Hint Only When Needed */}
          {!currentProviderConfigured && !compareMode && providers.length > 0 && (
            <div className="mt-2 flex items-center justify-between px-1 text-[11px]">
              <button
                type="button"
                onClick={() => setSettingsOpen(true)}
                className="flex items-center gap-1.5 text-amber-300/90 hover:underline cursor-pointer"
              >
                <AlertCircle className="h-3 w-3" />
                <span>当前提供商未在 .env.local 配置 API 密钥，点击查看配置指引</span>
              </button>
              <span className="hidden text-muted-foreground sm:inline">Ctrl + Enter 快速生成</span>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

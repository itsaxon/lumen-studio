import {
  Check,
  ChevronDown,
  ImagePlus,
  Layers,
  MinusCircle,
  SlidersHorizontal,
  X,
} from "lucide-react";
import { AnimatePresence, motion } from "motion/react";
import {
  type ChangeEvent,
  type KeyboardEvent,
  type ClipboardEvent as ReactClipboardEvent,
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import { toast } from "sonner";
import { useShallow } from "zustand/react/shallow";
import { GenerateGlyph, ModelGlyph } from "@/components/composer/ComposerGlyphs";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { Switch } from "@/components/ui/switch";
import { getDefaultParams, PROVIDER_META } from "@/config/models";
import { cn, formatModelDisplayName } from "@/lib/utils";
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
  onSubmitTasks: (tasks: GenerationTask[]) => Promise<void>;
}

const MODES: Array<{ id: GenerationMode; label: string }> = [
  { id: "text-to-image", label: "文生图" },
  { id: "image-to-image", label: "图生图" },
  { id: "text-to-video", label: "文生视频" },
  { id: "image-to-video", label: "图生视频" },
];

// Long prompts can grow to 18rem (288px), then scroll inside the textarea.
// The box cap also keeps room for the top rail and CTA footer on short screens.
const PROMPT_MAX_HEIGHT = 288;
const COMPOSER_MAX_HEIGHT = "min(90dvh, calc(var(--vv-height, 100dvh) * 0.92))";
const PROMPT_BOX_MAX_HEIGHT = `min(18rem, calc(${COMPOSER_MAX_HEIGHT} - 8.25rem))`;

function fileToDataUrl(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result));
    reader.onerror = () => reject(new Error("读取图片失败"));
    reader.readAsDataURL(file);
  });
}

function extractClipboardImages(clipboardData: DataTransfer | null | undefined): File[] {
  if (!clipboardData) return [];
  const files: File[] = [];
  const items = Array.from(clipboardData.items ?? []);
  for (const item of items) {
    if (item.kind === "file" && item.type.startsWith("image/")) {
      const f = item.getAsFile();
      if (f) files.push(f);
    }
  }
  if (files.length === 0) {
    for (const f of Array.from(clipboardData.files ?? [])) {
      if (f.type.startsWith("image/")) files.push(f);
    }
  }
  return files;
}

/** Flat, single-layer add control for reference images. */
function ReferenceUploadButton({ label, onClick }: { label: string; onClick: () => void }) {
  return (
    <button
      type="button"
      onClick={onClick}
      className="flex h-12 items-center gap-1.5 rounded-xl bg-[#DADADB]/8 px-3.5 text-xs text-foreground/80 transition-colors hover:bg-[#DADADB]/14 hover:text-foreground cursor-pointer"
    >
      <ImagePlus className="h-3.5 w-3.5" />
      <span>{label}</span>
    </button>
  );
}

export function PromptComposer({ models, providers, onSubmitTasks }: PromptComposerProps) {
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
    hasOpenModal,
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
      hasOpenModal:
        s.settingsOpen || s.importOpen || s.tasksDrawerOpen || Boolean(s.selectedItemId),
    })),
  );

  const [showNegative, setShowNegative] = useState(false);
  const [modelMenuOpen, setModelMenuOpen] = useState(false);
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

  // Only models from providers with credentials may be selected or listed.
  const availableModels = useMemo(
    () => compatibleModels.filter((m) => providerStatusMap.get(m.provider)?.configured),
    [compatibleModels, providerStatusMap],
  );

  // When no provider is configured (or the status is still loading), keep the
  // current selection as a fallback so the "未配置" hint and params remain.
  const selectedModel = useMemo(() => {
    const pool = availableModels.length > 0 ? availableModels : compatibleModels;
    return pool.find((m) => m.provider === provider && m.id === modelId) || pool[0];
  }, [availableModels, compatibleModels, provider, modelId]);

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

  // Grow the prompt box with its content up to 18rem, then scroll internally.
  useEffect(() => {
    const el = promptRef.current;
    if (!el) return;
    el.style.height = "auto";
    el.style.height = `${Math.min(el.scrollHeight, PROMPT_MAX_HEIGHT)}px`;
  }, [prompt]);
  const needsReferences = mode === "image-to-image" || mode === "image-to-video";
  const hasConfiguredProvider = providers.some((p) => p.configured);
  const hasAvailableModels = availableModels.length > 0;
  const showModelUnconfigured = providers.length > 0 && !hasAvailableModels;

  // Without any selectable model there is nothing to compare; exit compare
  // mode so the model picker isn't hidden by a stale toggle.
  useEffect(() => {
    if (providers.length > 0 && compareMode && !hasAvailableModels) {
      setCompareMode(false);
    }
  }, [providers.length, compareMode, hasAvailableModels, setCompareMode]);

  const uploadReferenceFiles = useCallback(
    async (files: File[], role: ReferenceAsset["role"]) => {
      let added = 0;
      const currentCount = useStudioStore.getState().references.length;
      for (const file of files) {
        const ext = (file.type.split("/")[1] || "png").replace(/[^a-z0-9]/gi, "") || "png";
        const fileName = file.name?.trim() || `pasted-${Date.now().toString(36)}.${ext}`;
        if (!file.type.startsWith("image/")) {
          toast.error(`「${fileName}」不是图片文件，已跳过`);
          continue;
        }
        if (file.size > 10 * 1024 * 1024) {
          toast.error(`「${fileName}」超过 10 MB 限制，已跳过`);
          continue;
        }
        if (currentCount + added >= 8) {
          toast.error("参考图最多 8 张");
          break;
        }
        try {
          const dataUrl = await fileToDataUrl(file);
          // Persist once under gallery/refs; tasks then carry only the path,
          // keeping .tasks.json small and refresh-resume cheap.
          const saved = await uploadReferenceAsset({
            dataUrl,
            name: fileName,
            role,
            mimeType: file.type,
          });
          addReference(saved);
          added += 1;
        } catch (err) {
          toast.error(err instanceof Error ? err.message : `上传「${fileName}」失败`);
        }
      }
    },
    [addReference],
  );

  const handleFileUpload = async (
    e: ChangeEvent<HTMLInputElement>,
    role: ReferenceAsset["role"],
  ) => {
    const files = Array.from(e.target.files || []);
    e.target.value = "";
    await uploadReferenceFiles(files, role);
  };

  const resolvePasteRole = useCallback((): ReferenceAsset["role"] => {
    if (mode !== "image-to-video") return "reference";
    const refs = useStudioStore.getState().references;
    if (!refs.some((r) => r.role === "first_frame")) return "first_frame";
    if (selectedModel?.supportsFirstLastFrame && !refs.some((r) => r.role === "last_frame")) {
      return "last_frame";
    }
    return "reference";
  }, [mode, selectedModel?.supportsFirstLastFrame]);

  const handleDockPaste = (e: ReactClipboardEvent<HTMLDivElement>) => {
    if (!needsReferences) return;
    const imageFiles = extractClipboardImages(e.clipboardData);
    if (imageFiles.length === 0) return;
    e.preventDefault();
    void uploadReferenceFiles(imageFiles, resolvePasteRole());
  };

  useEffect(() => {
    if (!needsReferences || hasOpenModal) return;
    const onWindowPaste = (e: ClipboardEvent) => {
      if (e.defaultPrevented) return;
      const target = e.target as HTMLElement | null;
      if (
        target &&
        (target.tagName === "INPUT" || target.tagName === "TEXTAREA" || target.isContentEditable)
      ) {
        return;
      }
      const imageFiles = extractClipboardImages(e.clipboardData);
      if (imageFiles.length === 0) return;
      e.preventDefault();
      void uploadReferenceFiles(imageFiles, resolvePasteRole());
    };
    window.addEventListener("paste", onWindowPaste);
    return () => window.removeEventListener("paste", onWindowPaste);
  }, [needsReferences, hasOpenModal, uploadReferenceFiles, resolvePasteRole]);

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
      ? availableModels.filter((m) => compareModelKeys.includes(`${m.provider}::${m.id}`))
      : [selectedModel];

    if (targets.length === 0) {
      toast.error("请至少选择一个对比模型");
      return;
    }

    const unconfigured = targets.filter((m) => !providerStatusMap.get(m.provider)?.configured);
    if (unconfigured.length > 0) {
      toast.error("当前提供商尚未配置 API 密钥", {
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
            isPrivate: true,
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
            isPrivate: true,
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
              isPrivate: true,
              status: "queued",
              progress: 4,
              createdAt: now,
              updatedAt: now,
            });
          }
        }
      }

      await onSubmitTasks(tasks);
      const promptInput = promptRef.current;
      if (promptInput) {
        promptInput.style.height = "";
        promptInput.scrollTop = 0;
      }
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
    for (const m of availableModels) {
      const list = groups.get(m.provider) || [];
      list.push(m);
      groups.set(m.provider, list);
    }
    return Array.from(groups.entries());
  }, [availableModels]);

  return (
    <div
      className="composer-dock pointer-events-none fixed inset-x-0 bottom-0 z-30 flex justify-center bg-gradient-to-t from-background via-background/82 to-transparent px-3 pt-12 pb-[max(1.25rem,env(safe-area-inset-bottom))] sm:px-6 sm:pb-6"
      style={{ bottom: "var(--vv-bottom, 0px)" }}
    >
      <div className="pointer-events-auto w-full max-w-[900px] rounded-[22px]">
        <div
          className="frost-dock overflow-y-auto overscroll-contain rounded-[22px] p-3.5 transition-colors duration-200 sm:p-4"
          style={{ maxHeight: COMPOSER_MAX_HEIGHT }}
          onPaste={handleDockPaste}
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
                <Popover open={modelMenuOpen} onOpenChange={setModelMenuOpen}>
                  <PopoverTrigger asChild>
                    <button
                      type="button"
                      aria-label={showModelUnconfigured ? "模型：未配置" : "选择模型"}
                      className="frost-pill flex h-8 items-center gap-1.5 rounded-full px-3 text-xs text-foreground cursor-pointer"
                    >
                      <ModelGlyph
                        className={cn(
                          "h-3.5 w-3.5",
                          showModelUnconfigured ? "text-muted-foreground" : "text-foreground/85",
                        )}
                      />
                      {showModelUnconfigured ? (
                        <span className="text-[11px] font-medium text-muted-foreground">
                          未配置
                        </span>
                      ) : (
                        <span className="max-w-[220px] truncate font-mono text-[11px] font-medium tracking-[0.04em]">
                          {formatModelDisplayName(selectedModel.id)}
                        </span>
                      )}
                    </button>
                  </PopoverTrigger>
                  <PopoverContent
                    side="top"
                    sideOffset={26}
                    align="end"
                    className="max-h-[min(420px,62dvh,var(--radix-popover-content-available-height,62dvh))] w-[min(24rem,calc(100vw-1.5rem))] overflow-y-auto overscroll-contain p-3"
                  >
                    {groupedModels.length === 0 ? (
                      <div className="flex flex-col items-center gap-2 px-3 py-5 text-center">
                        <p className="text-xs text-muted-foreground">
                          {hasConfiguredProvider ? "当前模式暂无可用模型" : "尚未配置任何提供商"}
                        </p>
                        <button
                          type="button"
                          onClick={() => {
                            setModelMenuOpen(false);
                            setSettingsOpen(true);
                          }}
                          className="frost-pill rounded-full px-3 py-1.5 text-[11px] text-foreground cursor-pointer"
                        >
                          前往配置
                        </button>
                      </div>
                    ) : (
                      <div className="space-y-3">
                        {groupedModels.map(([pid, list]) => {
                          const meta = PROVIDER_META[pid as keyof typeof PROVIDER_META];
                          return (
                            <div key={pid} className="space-y-1">
                              <div className="px-2 py-1 text-[11px] font-medium text-muted-foreground">
                                {meta?.nameEn}
                              </div>
                              {list.map((m) => {
                                const isSel =
                                  m.provider === selectedModel.provider &&
                                  m.id === selectedModel.id;
                                return (
                                  <button
                                    key={`${m.provider}::${m.id}`}
                                    type="button"
                                    onClick={() =>
                                      setProviderAndModel(m.provider, m.id, getDefaultParams(m))
                                    }
                                    className={cn(
                                      "flex w-full items-center justify-between gap-2 rounded-xl px-2.5 py-2 text-left transition-colors cursor-pointer",
                                      isSel
                                        ? "bg-[#DADADB]/16 ring-1 ring-[#DADADB]/35"
                                        : "hover:bg-[#DADADB]/10",
                                    )}
                                  >
                                    <span className="truncate font-mono text-xs font-medium tracking-[0.04em] text-foreground">
                                      {formatModelDisplayName(m.id)}
                                    </span>
                                    {isSel && (
                                      <Check className="h-3.5 w-3.5 shrink-0 text-[#47C86D]" />
                                    )}
                                  </button>
                                );
                              })}
                            </div>
                          );
                        })}
                      </div>
                    )}
                  </PopoverContent>
                </Popover>
              )}

              {/* Schema-Driven Parameters Popover */}
              {hasAvailableModels && selectedModel && selectedModel.params.length > 0 && (
                <Popover>
                  <PopoverTrigger asChild>
                    <button
                      type="button"
                      title="生成参数"
                      aria-label="生成参数"
                      className="frost-pill flex h-8 w-8 items-center justify-center rounded-full text-foreground cursor-pointer"
                    >
                      <SlidersHorizontal className="h-3.5 w-3.5" />
                    </button>
                  </PopoverTrigger>
                  <PopoverContent
                    side="top"
                    sideOffset={26}
                    align="end"
                    className="max-h-[min(68dvh,38rem,var(--radix-popover-content-available-height,68dvh))] w-[min(20rem,calc(100vw-1.5rem))] space-y-3 overflow-y-auto overscroll-contain"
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
                            const selectedOption = field.options.find(
                              (o) => String(o.value) === String(val),
                            );
                            return (
                              <div key={field.key} className="space-y-1">
                                <div className="text-[11px] text-muted-foreground">
                                  {field.label}
                                </div>
                                <div className="relative h-8 w-full rounded-xl border border-border bg-surface-elevated focus-within:border-border-strong">
                                  <span
                                    aria-hidden="true"
                                    data-testid={`param-select-display-${field.key}`}
                                    className="pointer-events-none flex h-full w-full items-center justify-between px-2.5 text-xs text-foreground"
                                  >
                                    <span className="truncate">
                                      {selectedOption?.selectedLabel ??
                                        selectedOption?.label ??
                                        String(val)}
                                    </span>
                                    <ChevronDown className="h-3.5 w-3.5 shrink-0 text-muted-foreground" />
                                  </span>
                                  <select
                                    aria-label={field.label}
                                    value={String(val)}
                                    onChange={(e) => {
                                      const matched = field.options?.find(
                                        (o) => String(o.value) === e.target.value,
                                      );
                                      const nextVal = matched ? matched.value : e.target.value;
                                      setParam(field.key, nextVal);
                                      if (field.key === "size" && nextVal === "custom") {
                                        if (!params.custom_width) setParam("custom_width", 1024);
                                        if (!params.custom_height) {
                                          setParam("custom_height", 1024);
                                        }
                                      }
                                    }}
                                    className="absolute inset-0 h-full w-full cursor-pointer bg-surface-elevated text-xs text-foreground opacity-0 outline-none"
                                  >
                                    {field.options.map((opt) => (
                                      <option
                                        key={String(opt.value)}
                                        value={String(opt.value)}
                                        className="bg-surface-elevated text-foreground"
                                      >
                                        {opt.label}
                                      </option>
                                    ))}
                                  </select>
                                </div>
                                {field.key === "size" && String(val) === "custom" && (
                                  <div className="grid grid-cols-2 gap-2 pt-1">
                                    <input
                                      type="number"
                                      aria-label="自定义宽度"
                                      min={256}
                                      max={3840}
                                      step={16}
                                      placeholder="宽 (px)"
                                      value={
                                        params.custom_width === undefined
                                          ? "1024"
                                          : String(params.custom_width)
                                      }
                                      onChange={(e) => {
                                        const n = Number(e.target.value);
                                        setParam(
                                          "custom_width",
                                          e.target.value === ""
                                            ? ""
                                            : Number.isFinite(n)
                                              ? n
                                              : 1024,
                                        );
                                      }}
                                      className="h-8 w-full rounded-xl border border-border bg-surface-elevated px-2.5 font-mono text-xs text-foreground outline-none"
                                    />
                                    <input
                                      type="number"
                                      aria-label="自定义高度"
                                      min={256}
                                      max={3840}
                                      step={16}
                                      placeholder="高 (px)"
                                      value={
                                        params.custom_height === undefined
                                          ? "1024"
                                          : String(params.custom_height)
                                      }
                                      onChange={(e) => {
                                        const n = Number(e.target.value);
                                        setParam(
                                          "custom_height",
                                          e.target.value === ""
                                            ? ""
                                            : Number.isFinite(n)
                                              ? n
                                              : 1024,
                                        );
                                      }}
                                      className="h-8 w-full rounded-xl border border-border bg-surface-elevated px-2.5 font-mono text-xs text-foreground outline-none"
                                    />
                                  </div>
                                )}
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
              {hasAvailableModels && (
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
                    side="top"
                    sideOffset={26}
                    align="end"
                    className="max-h-[min(20rem,var(--radix-popover-content-available-height,20rem))] w-[min(20rem,calc(100vw-1.5rem))] space-y-2.5 overflow-y-auto overscroll-contain"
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
                      {availableModels.map((m) => {
                        const key = `${m.provider}::${m.id}`;
                        const checked = compareModelKeys.includes(key);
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
                            <span className="truncate font-mono text-[11px]">
                              {formatModelDisplayName(m.id)}
                            </span>
                            {checked && <Check className="h-3.5 w-3.5 shrink-0 text-[#47C86D]" />}
                          </button>
                        );
                      })}
                    </div>
                  </PopoverContent>
                </Popover>
              )}

              {/* Negative Prompt Toggle */}
              {hasAvailableModels && selectedModel?.supportsNegativePrompt && (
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
                className="overflow-hidden"
              >
                {/* Keep the gap inside the measured box: a margin on the animated
                    element would snap away after the height tween finishes. */}
                <div className="flex flex-wrap items-center gap-2 pb-3">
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
                        <ReferenceUploadButton
                          label="上传首帧图"
                          onClick={() => firstFrameInputRef.current?.click()}
                        />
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
                          <ReferenceUploadButton
                            label="尾帧图（可选）"
                            onClick={() => lastFrameInputRef.current?.click()}
                          />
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
                        <ReferenceUploadButton
                          label="参考图"
                          onClick={() => refInputRef.current?.click()}
                        />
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
                      <ReferenceUploadButton
                        label="上传参考图"
                        onClick={() => refInputRef.current?.click()}
                      />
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
            {hasAvailableModels && showNegative && selectedModel?.supportsNegativePrompt && (
              <motion.div
                initial={{ opacity: 0, height: 0 }}
                animate={{ opacity: 1, height: "auto" }}
                exit={{ opacity: 0, height: 0 }}
                className="overflow-hidden"
              >
                <div className="pb-2.5">
                  <input
                    type="text"
                    value={negativePrompt}
                    onChange={(e) => setNegativePrompt(e.target.value)}
                    placeholder="反向提示词（可选）：不希望画面中出现的元素…"
                    data-lenis-prevent
                    className="frost-track h-8.5 w-full rounded-xl px-3 text-base text-foreground placeholder:text-muted-foreground outline-none focus:border-[#DADADB]/40 sm:text-xs"
                  />
                </div>
              </motion.div>
            )}
          </AnimatePresence>

          {/* Main Prompt Input; the CTA sits in a footer row so long prompts use the full width. */}
          <div className="space-y-2.5">
            <textarea
              ref={promptRef}
              rows={2}
              value={prompt}
              onKeyDown={handleKeyDown}
              onChange={(e) => setPrompt(e.target.value)}
              placeholder="唤醒你的下一副作品..."
              data-lenis-prevent
              style={{
                // Leave room for the composer padding, top rail and CTA footer
                // so the textarea stays inside the dock on short viewports.
                maxHeight: PROMPT_BOX_MAX_HEIGHT,
              }}
              className="min-h-[48px] w-full resize-none overflow-y-auto overscroll-contain bg-transparent px-1 py-1 text-base leading-relaxed text-foreground placeholder:text-foreground/45 outline-none sm:text-sm"
            />

            <div className="flex items-center gap-3 pl-1">
              <span className="hidden text-[11px] tracking-wide text-muted-foreground sm:inline">
                ⌘ / Ctrl + Enter 生成
              </span>
              <button
                type="button"
                onClick={() => void handleGenerate()}
                disabled={submitting || (needsReferences && references.length === 0)}
                className="group/generate relative ml-auto inline-flex h-[42px] shrink-0 items-center justify-center gap-2 select-none rounded-full bg-[#47C86D] px-5.5 text-sm font-semibold text-[#080808] shadow-[inset_0_1px_0_rgba(255,255,255,0.38),0_6px_24px_rgba(71,200,109,0.36)] transition-[transform,box-shadow,filter] duration-200 ease-out cursor-pointer hover:brightness-[1.04] hover:shadow-[inset_0_1px_0_rgba(255,255,255,0.56),0_8px_28px_rgba(71,200,109,0.5)] active:scale-[0.97] disabled:cursor-not-allowed disabled:opacity-45 disabled:active:scale-100 motion-reduce:transition-none motion-reduce:active:scale-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white/70"
              >
                <GenerateGlyph className="h-4 w-4 transition-transform duration-200 ease-out group-hover/generate:scale-105 motion-reduce:transition-none motion-reduce:group-hover/generate:scale-100" />
                <span>{submitting ? "提交中…" : "立即生成"}</span>
              </button>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}

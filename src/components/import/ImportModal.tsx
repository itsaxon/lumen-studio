import { useQueryClient } from "@tanstack/react-query";
import { Check, ChevronDown, ImagePlus, PencilLine, Plus, X } from "lucide-react";
import {
  type ChangeEvent,
  type ClipboardEvent,
  type DragEvent,
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import { toast } from "sonner";
import { useShallow } from "zustand/react/shallow";
import { ModelGlyph } from "@/components/composer/ComposerGlyphs";
import {
  buildImportSavePayload,
  CUSTOM_MODEL_KEY,
  getDefaultImportModelKey,
  getImportableImageModels,
  groupModelsByProvider,
  type ImportEntryDraft,
  type ImportGenerationMode,
  type ImportPhotoItem,
  MAX_IMPORT_IMAGE_BYTES,
  MAX_IMPORT_REFERENCE_BYTES,
  MAX_IMPORT_REFERENCES,
  resolveImportModel,
  validateImportDraft,
} from "@/components/import/importUtils";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { PROVIDER_META } from "@/config/models";
import { cn, formatAspectRatioLabel, formatModelDisplayName } from "@/lib/utils";
import { saveMediaToDisk, uploadReferenceAsset } from "@/services/api";
import { useStudioStore } from "@/store/useStudioStore";
import type { ModelConfig, ReferenceAsset } from "@/types";

interface ImportModalProps {
  models: ModelConfig[];
}

let uidSeq = 0;
function nextUid(prefix: string): string {
  uidSeq += 1;
  return `${prefix}_${Date.now().toString(36)}_${uidSeq}`;
}

function createBlankEntry(): ImportEntryDraft {
  return {
    uid: nextUid("entry"),
    prompt: "",
    negativePrompt: "",
    showNegative: false,
    photos: [],
    references: [],
  };
}

function fileToDataUrl(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result));
    reader.onerror = () => reject(new Error(`读取「${file.name}」失败`));
    reader.readAsDataURL(file);
  });
}

function probeImageDimensions(
  objectUrl: string,
): Promise<{ width: number; height: number } | null> {
  return new Promise((resolve) => {
    const img = new Image();
    img.onload = () => {
      if (img.naturalWidth > 0 && img.naturalHeight > 0) {
        resolve({ width: img.naturalWidth, height: img.naturalHeight });
      } else {
        resolve(null);
      }
    };
    img.onerror = () => resolve(null);
    img.src = objectUrl;
  });
}

function revokePhotoUrls(entries: ImportEntryDraft[]) {
  for (const entry of entries) {
    for (const photo of entry.photos) {
      if (photo.previewUrl.startsWith("blob:")) {
        URL.revokeObjectURL(photo.previewUrl);
      }
    }
    for (const ref of entry.references ?? []) {
      if (ref.previewUrl.startsWith("blob:")) {
        URL.revokeObjectURL(ref.previewUrl);
      }
    }
  }
}

export function ImportModal({ models }: ImportModalProps) {
  const { importOpen, setImportOpen } = useStudioStore(
    useShallow((s) => ({
      importOpen: s.importOpen,
      setImportOpen: s.setImportOpen,
    })),
  );

  const queryClient = useQueryClient();

  const imageModels = useMemo(() => getImportableImageModels(models), [models]);
  const groupedModels = useMemo(() => groupModelsByProvider(imageModels), [imageModels]);
  const defaultModelKey = useMemo(() => getDefaultImportModelKey(models), [models]);

  const [importMode, setImportMode] = useState<ImportGenerationMode>("text-to-image");
  const [modelKey, setModelKey] = useState<string>(defaultModelKey);
  const [customModelName, setCustomModelName] = useState("");
  const [modelMenuOpen, setModelMenuOpen] = useState(false);
  const [entries, setEntries] = useState<ImportEntryDraft[]>(() => [createBlankEntry()]);
  const [draggingEntryUid, setDraggingEntryUid] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [saveProgress, setSaveProgress] = useState<{ done: number; total: number } | null>(null);

  const entriesRef = useRef(entries);
  entriesRef.current = entries;

  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const refFileInputRef = useRef<HTMLInputElement | null>(null);
  const pendingPickerEntryUidRef = useRef<string | null>(null);
  const pendingRefPickerEntryUidRef = useRef<string | null>(null);
  const customModelInputRef = useRef<HTMLInputElement | null>(null);
  const modelDropdownRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (modelKey === CUSTOM_MODEL_KEY && importOpen) {
      customModelInputRef.current?.focus();
    }
  }, [modelKey, importOpen]);

  useEffect(() => {
    if (!modelMenuOpen) return;
    const handlePointerDown = (event: PointerEvent) => {
      if (!modelDropdownRef.current?.contains(event.target as Node)) {
        setModelMenuOpen(false);
      }
    };
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        event.stopPropagation();
        setModelMenuOpen(false);
      }
    };
    window.addEventListener("pointerdown", handlePointerDown);
    window.addEventListener("keydown", handleKeyDown, true);
    return () => {
      window.removeEventListener("pointerdown", handlePointerDown);
      window.removeEventListener("keydown", handleKeyDown, true);
    };
  }, [modelMenuOpen]);

  useEffect(
    () => () => {
      revokePhotoUrls(entriesRef.current);
    },
    [],
  );

  const resetDraft = useCallback(() => {
    revokePhotoUrls(entriesRef.current);
    setImportMode("text-to-image");
    setEntries([createBlankEntry()]);
    setDraggingEntryUid(null);
    setSaveProgress(null);
    setModelMenuOpen(false);
  }, []);

  const resolvedModel = useMemo(
    () => resolveImportModel(modelKey, customModelName, imageModels),
    [modelKey, customModelName, imageModels],
  );

  const validation = useMemo(
    () => validateImportDraft(entries, resolvedModel, importMode),
    [entries, resolvedModel, importMode],
  );

  const appendFilesToEntry = useCallback((entryUid: string, rawFiles: File[]) => {
    const accepted: ImportPhotoItem[] = [];
    for (const file of rawFiles) {
      if (!file.type.startsWith("image/")) {
        toast.error(`「${file.name}」不是图片文件，已跳过`);
        continue;
      }
      if (file.size > MAX_IMPORT_IMAGE_BYTES) {
        toast.error(`「${file.name}」超过 50 MB 限制，已跳过`);
        continue;
      }
      const previewUrl =
        typeof URL !== "undefined" && typeof URL.createObjectURL === "function"
          ? URL.createObjectURL(file)
          : "";
      accepted.push({
        id: nextUid("photo"),
        file,
        name: file.name || "image.png",
        mimeType: file.type,
        previewUrl,
      });
    }
    if (accepted.length === 0) return;

    setEntries((prev) =>
      prev.map((entry) =>
        entry.uid === entryUid ? { ...entry, photos: [...entry.photos, ...accepted] } : entry,
      ),
    );

    // Measure natural width/height asynchronously so cards display ratio badges
    // and save payloads include accurate size params.
    for (const item of accepted) {
      if (!item.previewUrl) continue;
      void probeImageDimensions(item.previewUrl).then((dims) => {
        if (!dims) return;
        setEntries((prev) =>
          prev.map((entry) =>
            entry.uid === entryUid
              ? {
                  ...entry,
                  photos: entry.photos.map((p) =>
                    p.id === item.id ? { ...p, width: dims.width, height: dims.height } : p,
                  ),
                }
              : entry,
          ),
        );
      });
    }
  }, []);

  const appendReferencesToEntry = useCallback((entryUid: string, rawFiles: File[]) => {
    const existingCount =
      entriesRef.current.find((e) => e.uid === entryUid)?.references?.length ?? 0;
    const accepted: ImportPhotoItem[] = [];
    for (const file of rawFiles) {
      const name = file.name || "reference.png";
      if (!file.type.startsWith("image/")) {
        toast.error(`「${name}」不是图片文件，已跳过`);
        continue;
      }
      if (file.size > MAX_IMPORT_REFERENCE_BYTES) {
        toast.error(`「${name}」超过 10 MB 限制，已跳过`);
        continue;
      }
      if (existingCount + accepted.length >= MAX_IMPORT_REFERENCES) {
        toast.error(`参考图最多 ${MAX_IMPORT_REFERENCES} 张`);
        break;
      }
      const previewUrl =
        typeof URL !== "undefined" && typeof URL.createObjectURL === "function"
          ? URL.createObjectURL(file)
          : "";
      accepted.push({
        id: nextUid("ref"),
        file,
        name,
        mimeType: file.type,
        previewUrl,
      });
    }
    if (accepted.length === 0) return;

    setEntries((prev) =>
      prev.map((entry) =>
        entry.uid === entryUid
          ? { ...entry, references: [...(entry.references ?? []), ...accepted] }
          : entry,
      ),
    );
  }, []);

  const handleTriggerFilePicker = (entryUid: string) => {
    if (saving) return;
    pendingPickerEntryUidRef.current = entryUid;
    if (fileInputRef.current) {
      fileInputRef.current.value = "";
      fileInputRef.current.click();
    }
  };

  const handleTriggerRefPicker = (entryUid: string) => {
    if (saving) return;
    pendingRefPickerEntryUidRef.current = entryUid;
    if (refFileInputRef.current) {
      refFileInputRef.current.value = "";
      refFileInputRef.current.click();
    }
  };

  const handleFileInputChange = (e: ChangeEvent<HTMLInputElement>) => {
    const files = Array.from(e.target.files ?? []);
    e.target.value = "";
    const targetUid = pendingPickerEntryUidRef.current;
    pendingPickerEntryUidRef.current = null;
    if (!targetUid || files.length === 0) return;
    appendFilesToEntry(targetUid, files);
  };

  const handleRefFileInputChange = (e: ChangeEvent<HTMLInputElement>) => {
    const files = Array.from(e.target.files ?? []);
    e.target.value = "";
    const targetUid = pendingRefPickerEntryUidRef.current;
    pendingRefPickerEntryUidRef.current = null;
    if (!targetUid || files.length === 0) return;
    appendReferencesToEntry(targetUid, files);
  };

  const handleRemoveReference = (entryUid: string, refId: string) => {
    if (saving) return;
    setEntries((prev) =>
      prev.map((entry) => {
        if (entry.uid !== entryUid) return entry;
        const refs = entry.references ?? [];
        const target = refs.find((r) => r.id === refId);
        if (target?.previewUrl.startsWith("blob:")) {
          URL.revokeObjectURL(target.previewUrl);
        }
        return { ...entry, references: refs.filter((r) => r.id !== refId) };
      }),
    );
  };

  const handleEntryDragOver = (e: DragEvent<HTMLFieldSetElement>, entryUid: string) => {
    if (saving) return;
    e.preventDefault();
    if (draggingEntryUid !== entryUid) setDraggingEntryUid(entryUid);
  };

  const handleEntryDragLeave = (e: DragEvent<HTMLFieldSetElement>, entryUid: string) => {
    if (
      !e.currentTarget.contains(e.relatedTarget as Node | null) &&
      draggingEntryUid === entryUid
    ) {
      setDraggingEntryUid(null);
    }
  };

  const handleEntryDrop = (e: DragEvent<HTMLFieldSetElement>, entryUid: string) => {
    e.preventDefault();
    setDraggingEntryUid(null);
    if (saving) return;
    const files = Array.from(e.dataTransfer?.files ?? []);
    if (files.length > 0) appendFilesToEntry(entryUid, files);
  };

  const handleEntryPaste = (e: ClipboardEvent<HTMLTextAreaElement>, entryUid: string) => {
    if (saving) return;
    const clipboardItems = Array.from(e.clipboardData?.items ?? []);
    const imageFiles: File[] = [];
    for (const item of clipboardItems) {
      if (item.kind === "file" && item.type.startsWith("image/")) {
        const f = item.getAsFile();
        if (f) imageFiles.push(f);
      }
    }
    if (imageFiles.length > 0) {
      e.preventDefault();
      appendFilesToEntry(entryUid, imageFiles);
    }
  };

  const handleRemovePhoto = (entryUid: string, photoId: string) => {
    if (saving) return;
    setEntries((prev) =>
      prev.map((entry) => {
        if (entry.uid !== entryUid) return entry;
        const target = entry.photos.find((p) => p.id === photoId);
        if (target?.previewUrl.startsWith("blob:")) {
          URL.revokeObjectURL(target.previewUrl);
        }
        return { ...entry, photos: entry.photos.filter((p) => p.id !== photoId) };
      }),
    );
  };

  const handleAddEntry = () => {
    if (saving) return;
    setEntries((prev) => [...prev, createBlankEntry()]);
  };

  const handleRemoveEntry = (entryUid: string) => {
    if (saving) return;
    setEntries((prev) => {
      if (prev.length <= 1) return prev;
      const target = prev.find((e) => e.uid === entryUid);
      if (target) revokePhotoUrls([target]);
      return prev.filter((e) => e.uid !== entryUid);
    });
  };

  const handlePromptChange = (entryUid: string, value: string) => {
    setEntries((prev) =>
      prev.map((entry) => (entry.uid === entryUid ? { ...entry, prompt: value } : entry)),
    );
  };

  const handleNegativePromptChange = (entryUid: string, value: string) => {
    setEntries((prev) =>
      prev.map((entry) => (entry.uid === entryUid ? { ...entry, negativePrompt: value } : entry)),
    );
  };

  const handleToggleNegative = (entryUid: string) => {
    setEntries((prev) =>
      prev.map((entry) =>
        entry.uid === entryUid ? { ...entry, showNegative: !entry.showNegative } : entry,
      ),
    );
  };

  const handleOpenChange = (open: boolean) => {
    if (saving) return;
    setImportOpen(open);
    if (!open) {
      resetDraft();
    }
  };

  const handleSubmit = async () => {
    if (!validation.canSubmit || saving) return;

    const batchPrefix = `batch_${Date.now().toString(36)}`;
    // Flatten entries × photos; iterate in reverse so prepending to gallery order
    // and descending createdAt keep #01 photo 1 at the very top of the Studio grid.
    const jobs: Array<{
      entry: ImportEntryDraft;
      photo: ImportPhotoItem;
      batchId?: string;
    }> = [];

    entries.forEach((entry, entryIdx) => {
      const batchId = entry.photos.length > 1 ? `${batchPrefix}_${entryIdx}` : undefined;
      for (const photo of entry.photos) {
        jobs.push({ entry, photo, batchId });
      }
    });

    const orderedJobs = [...jobs].reverse();

    setSaving(true);
    setSaveProgress({ done: 0, total: orderedJobs.length });

    const succeededPhotoIds = new Set<string>();
    const failedErrors = new Map<string, string>();
    const uploadedRefsByEntry = new Map<string, ReferenceAsset[]>();
    let done = 0;

    try {
      // Upload each entry's reference images once when importing image-to-image works
      // so multi-photo entries share the exact same persisted reference files on disk.
      if (importMode === "image-to-image") {
        for (const entry of entries) {
          const refs = entry.references ?? [];
          if (refs.length === 0) continue;
          const savedRefs: ReferenceAsset[] = [];
          for (const refItem of refs) {
            const refDataUrl = await fileToDataUrl(refItem.file);
            const savedRef = await uploadReferenceAsset({
              dataUrl: refDataUrl,
              name: refItem.name,
              role: "reference",
              mimeType: refItem.mimeType,
            });
            savedRefs.push(savedRef);
          }
          uploadedRefsByEntry.set(entry.uid, savedRefs);
        }
      }

      for (const job of orderedJobs) {
        try {
          const dataUrl = await fileToDataUrl(job.photo.file);
          const payload = buildImportSavePayload({
            entry: job.entry,
            photo: job.photo,
            resolvedModel,
            dataUrl,
            batchId: job.batchId,
            mode: importMode,
            references: uploadedRefsByEntry.get(job.entry.uid),
          });
          await saveMediaToDisk(payload);
          succeededPhotoIds.add(job.photo.id);
        } catch (err) {
          const message = err instanceof Error ? err.message : "落盘失败";
          failedErrors.set(job.photo.id, message);
        } finally {
          done += 1;
          setSaveProgress({ done, total: orderedJobs.length });
        }
      }

      if (succeededPhotoIds.size > 0) {
        await queryClient.invalidateQueries({ queryKey: ["gallery"] });
      }

      if (failedErrors.size === 0) {
        toast.success(`已录入 ${succeededPhotoIds.size} 张作品`);
        resetDraft();
        setImportOpen(false);
        return;
      }

      // Keep only failed photos in the modal so the user can retry without duplicating saved ones.
      setEntries((prev) => {
        const remaining: ImportEntryDraft[] = [];
        for (const entry of prev) {
          const leftPhotos: ImportPhotoItem[] = [];
          for (const photo of entry.photos) {
            if (succeededPhotoIds.has(photo.id)) {
              if (photo.previewUrl.startsWith("blob:")) URL.revokeObjectURL(photo.previewUrl);
            } else {
              leftPhotos.push({ ...photo, error: failedErrors.get(photo.id) });
            }
          }
          if (leftPhotos.length > 0) {
            remaining.push({ ...entry, photos: leftPhotos });
          }
        }
        return remaining.length > 0 ? remaining : [createBlankEntry()];
      });

      const firstErr = Array.from(failedErrors.values())[0];
      toast.error(
        succeededPhotoIds.size > 0
          ? `已录入 ${succeededPhotoIds.size} 张，${failedErrors.size} 张失败`
          : "录入失败",
        firstErr ? { description: firstErr } : undefined,
      );
    } catch (err) {
      toast.error("录入失败", {
        description: err instanceof Error ? err.message : "上传参考图失败",
      });
    } finally {
      setSaving(false);
      setSaveProgress(null);
    }
  };

  return (
    <Dialog open={importOpen} onOpenChange={handleOpenChange}>
      <DialogContent
        hideClose={saving}
        aria-describedby={undefined}
        onEscapeKeyDown={(e) => {
          if (saving) e.preventDefault();
        }}
        onPointerDownOutside={(e) => {
          if (saving) e.preventDefault();
        }}
        className="flex w-[min(94vw,46rem)] max-h-[min(88dvh,88vh)] flex-col overflow-visible overflow-y-visible p-0 sm:p-0"
      >
        <input
          ref={fileInputRef}
          type="file"
          accept="image/*"
          multiple
          aria-label="选择本地图片"
          className="hidden"
          onChange={handleFileInputChange}
        />
        <input
          ref={refFileInputRef}
          type="file"
          accept="image/*"
          multiple
          aria-label="选择参考图"
          className="hidden"
          onChange={handleRefFileInputChange}
        />

        {/* Header */}
        <DialogHeader className="mb-0 shrink-0 rounded-t-[22px] border-b border-border px-5 py-5 pr-14 sm:px-6">
          <DialogTitle className="leading-[34px]">录入本地作品</DialogTitle>
        </DialogHeader>

        {/* Mode + Model Selector Bar */}
        <div className="relative z-20 shrink-0 border-b border-border bg-foreground/[0.02] px-5 py-3.5 sm:px-6">
          <div className="flex flex-wrap items-center gap-2.5">
            {/* Generation Mode Toggle */}
            <div
              role="tablist"
              aria-label="录入模式"
              className="frost-track flex h-8.5 shrink-0 items-center gap-0.5 rounded-full p-[3px]"
            >
              {(
                [
                  { id: "text-to-image", label: "文生图" },
                  { id: "image-to-image", label: "图生图" },
                ] as const
              ).map((m) => {
                const active = importMode === m.id;
                return (
                  <button
                    key={m.id}
                    type="button"
                    role="tab"
                    aria-selected={active}
                    disabled={saving}
                    onClick={() => setImportMode(m.id)}
                    className={cn(
                      "flex h-full items-center rounded-full px-3 text-xs transition-colors cursor-pointer disabled:opacity-50",
                      active
                        ? "bg-[#DADADB] font-semibold text-[#080808]"
                        : "text-foreground/72 hover:bg-[#DADADB]/12 hover:text-foreground",
                    )}
                  >
                    {m.label}
                  </button>
                );
              })}
            </div>

            <span aria-hidden="true" className="hidden h-4 w-px bg-border sm:block" />

            <span className="shrink-0 text-xs font-medium text-muted-foreground">模型</span>

            <div ref={modelDropdownRef} className="relative">
              <button
                type="button"
                disabled={saving}
                aria-label="选择模型"
                aria-expanded={modelMenuOpen}
                aria-haspopup="listbox"
                onClick={() => setModelMenuOpen((open) => !open)}
                className="frost-pill flex h-8.5 max-w-full items-center gap-2 rounded-full px-3.5 text-xs text-foreground cursor-pointer disabled:opacity-50"
              >
                <ModelGlyph className="h-3.5 w-3.5 shrink-0 text-foreground/85" />
                <span className="max-w-[220px] truncate font-mono text-[11px] font-medium tracking-[0.04em]">
                  {modelKey === CUSTOM_MODEL_KEY ? "CUSTOM MODEL" : resolvedModel.displayLabel}
                </span>
                <ChevronDown
                  className={cn(
                    "h-3.5 w-3.5 shrink-0 text-muted-foreground",
                    modelMenuOpen && "rotate-180",
                  )}
                />
              </button>

              {modelMenuOpen && (
                <div
                  role="listbox"
                  aria-label="模型列表"
                  data-lenis-prevent
                  className="absolute left-0 top-full z-30 mt-2 max-h-[min(360px,52dvh)] w-[min(22rem,calc(100vw-3rem))] overflow-y-auto overscroll-contain rounded-2xl border border-border-strong bg-surface/95 p-3 text-foreground shadow-[0_24px_64px_rgba(0,0,0,0.45)] backdrop-blur-2xl dark:bg-[#121215]/95 dark:shadow-[0_28px_72px_rgba(0,0,0,0.78)]"
                >
                  <div className="space-y-3">
                    {groupedModels.map(([pid, list]) => {
                      const meta = PROVIDER_META[pid];
                      return (
                        <div key={pid} className="space-y-1">
                          <div className="px-2 py-1 text-[11px] font-medium text-muted-foreground">
                            {meta?.nameEn ?? pid}
                          </div>
                          {list.map((m) => {
                            const key = `${m.provider}::${m.id}`;
                            const selected = modelKey === key;
                            return (
                              <button
                                key={key}
                                type="button"
                                role="option"
                                aria-selected={selected}
                                onClick={() => {
                                  setModelKey(key);
                                  setModelMenuOpen(false);
                                }}
                                className={cn(
                                  "flex w-full items-center justify-between gap-2 rounded-xl px-2.5 py-2 text-left transition-colors cursor-pointer",
                                  selected
                                    ? "bg-[#DADADB]/16 ring-1 ring-[#DADADB]/35"
                                    : "hover:bg-[#DADADB]/10",
                                )}
                              >
                                <span className="truncate font-mono text-xs font-medium tracking-[0.04em] text-foreground">
                                  {formatModelDisplayName(m.id)}
                                </span>
                                {selected && (
                                  <Check className="h-3.5 w-3.5 shrink-0 text-[#47C86D]" />
                                )}
                              </button>
                            );
                          })}
                        </div>
                      );
                    })}

                    <div className="border-t border-border pt-2.5">
                      <button
                        type="button"
                        role="option"
                        aria-selected={modelKey === CUSTOM_MODEL_KEY}
                        onClick={() => {
                          setModelKey(CUSTOM_MODEL_KEY);
                          setModelMenuOpen(false);
                        }}
                        className={cn(
                          "flex w-full items-center justify-between gap-2 rounded-xl px-2.5 py-2 text-left transition-colors cursor-pointer",
                          modelKey === CUSTOM_MODEL_KEY
                            ? "bg-[#DADADB]/16 ring-1 ring-[#DADADB]/35"
                            : "hover:bg-[#DADADB]/10",
                        )}
                      >
                        <span className="flex items-center gap-2 font-mono text-xs font-medium tracking-[0.04em] text-foreground">
                          <PencilLine className="h-3.5 w-3.5 shrink-0 text-muted-foreground" />
                          <span>CUSTOM MODEL</span>
                        </span>
                        {modelKey === CUSTOM_MODEL_KEY && (
                          <Check className="h-3.5 w-3.5 shrink-0 text-[#47C86D]" />
                        )}
                      </button>
                    </div>
                  </div>
                </div>
              )}
            </div>

            {modelKey === CUSTOM_MODEL_KEY && (
              <input
                ref={customModelInputRef}
                type="text"
                aria-label="自定义模型名称"
                value={customModelName}
                onChange={(e) => setCustomModelName(e.target.value)}
                placeholder="输入自定义模型名称"
                disabled={saving}
                className="h-8.5 min-w-[11rem] flex-1 rounded-full border border-border bg-surface-elevated px-3.5 font-mono text-xs text-foreground placeholder:text-muted-foreground outline-none transition-colors focus:border-border-strong"
              />
            )}
          </div>
        </div>

        {/* Scrollable Entries Body */}
        <div
          data-lenis-prevent
          className="min-h-0 flex-1 space-y-3.5 overflow-y-auto overscroll-contain px-5 py-4 sm:px-6"
        >
          {entries.map((entry, idx) => {
            const num = String(idx + 1).padStart(2, "0");
            const isDragging = draggingEntryUid === entry.uid;

            return (
              <fieldset
                key={entry.uid}
                aria-label={`第 ${idx + 1} 组录入条目`}
                data-testid={`import-entry-${idx}`}
                onDragOver={(e) => handleEntryDragOver(e, entry.uid)}
                onDragLeave={(e) => handleEntryDragLeave(e, entry.uid)}
                onDrop={(e) => handleEntryDrop(e, entry.uid)}
                className={cn(
                  "frost-track min-w-0 rounded-2xl p-3.5 transition-colors sm:p-4",
                  isDragging && "border-[#47C86D]/70 bg-[#47C86D]/[0.05]",
                )}
              >
                {/* Entry Header */}
                <div className="mb-3 flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <span className="inline-flex h-6 items-center rounded-full bg-[#DADADB] px-2.5 font-mono text-[11px] font-semibold text-[#080808]">
                      #{num}
                    </span>
                    <span className="text-xs text-muted-foreground">
                      {entry.photos.length} 张照片
                      {importMode === "image-to-image" &&
                        ` · ${(entry.references ?? []).length} 张参考图`}
                    </span>
                  </div>

                  {entries.length > 1 && (
                    <button
                      type="button"
                      disabled={saving}
                      aria-label={`删除第 ${idx + 1} 组`}
                      title="删除本组"
                      onClick={() => handleRemoveEntry(entry.uid)}
                      className="frost-pill flex h-7 w-7 items-center justify-center rounded-full text-muted-foreground hover:text-rose-400 cursor-pointer disabled:opacity-45"
                    >
                      <X className="h-3.5 w-3.5" />
                    </button>
                  )}
                </div>

                {/* Image-to-Image Reference Strip */}
                {importMode === "image-to-image" && (
                  <fieldset
                    aria-label={`第 ${idx + 1} 组参考图`}
                    data-testid={`import-entry-refs-${idx}`}
                    onDragOver={(e) => {
                      if (saving) return;
                      e.preventDefault();
                      e.stopPropagation();
                    }}
                    onDrop={(e) => {
                      e.preventDefault();
                      e.stopPropagation();
                      setDraggingEntryUid(null);
                      if (saving) return;
                      const files = Array.from(e.dataTransfer?.files ?? []);
                      if (files.length > 0) appendReferencesToEntry(entry.uid, files);
                    }}
                    className="mb-3 flex flex-wrap items-center gap-2 border-0 p-0"
                  >
                    {(entry.references ?? []).map((ref) => (
                      <div
                        key={ref.id}
                        title={ref.name}
                        className="relative h-12 w-12 shrink-0 overflow-hidden rounded-xl border border-border bg-surface-elevated"
                      >
                        {ref.previewUrl ? (
                          <img
                            src={ref.previewUrl}
                            alt={ref.name}
                            className="h-full w-full object-cover"
                          />
                        ) : (
                          <div className="flex h-full w-full items-center justify-center px-1 text-center font-mono text-[9px] text-muted-foreground">
                            {ref.name}
                          </div>
                        )}
                        <button
                          type="button"
                          disabled={saving}
                          aria-label={`移除参考图 ${ref.name}`}
                          onClick={() => handleRemoveReference(entry.uid, ref.id)}
                          className="absolute right-0.5 top-0.5 flex h-4.5 w-4.5 items-center justify-center rounded-full bg-[#080808]/80 text-[#F4F4F5] transition-colors hover:bg-rose-500 cursor-pointer disabled:opacity-45"
                        >
                          <X className="h-2.5 w-2.5" />
                        </button>
                      </div>
                    ))}
                    {(entry.references ?? []).length < MAX_IMPORT_REFERENCES && (
                      <button
                        type="button"
                        disabled={saving}
                        onClick={() => handleTriggerRefPicker(entry.uid)}
                        className="flex h-12 items-center gap-1.5 rounded-xl border border-dashed border-border-strong bg-surface-elevated/40 px-3 text-xs font-medium text-muted-foreground transition-colors hover:border-foreground/45 hover:bg-surface-elevated/75 hover:text-foreground cursor-pointer disabled:opacity-45"
                      >
                        <ImagePlus className="h-3.5 w-3.5" />
                        <span>上传参考图</span>
                      </button>
                    )}
                  </fieldset>
                )}

                {/* Entry Body: Equal-Sized Left Photo Box | Right Prompt Box */}
                <div className="grid grid-cols-1 items-stretch gap-3.5 sm:grid-cols-2">
                  {/* Adaptive Photo Grid: matches prompt box size when 0 photos, 2-col for 1, 3-col for 2+ */}
                  <div
                    className={cn(
                      "grid gap-2",
                      entry.photos.length === 0
                        ? "grid-cols-1"
                        : entry.photos.length === 1
                          ? "grid-cols-2"
                          : "grid-cols-3",
                    )}
                  >
                    {entry.photos.map((photo) => {
                      const ratioLabel = formatAspectRatioLabel(photo.width, photo.height);
                      return (
                        <div
                          key={photo.id}
                          title={photo.error || photo.name}
                          className={cn(
                            "group relative aspect-[3/4] overflow-hidden rounded-xl border bg-surface-elevated",
                            photo.error
                              ? "border-rose-400/70 ring-1 ring-rose-400/50"
                              : "border-border",
                          )}
                        >
                          {photo.previewUrl ? (
                            <img
                              src={photo.previewUrl}
                              alt={photo.name}
                              className="h-full w-full object-cover"
                            />
                          ) : (
                            <div className="flex h-full w-full items-center justify-center px-1 text-center font-mono text-[10px] text-muted-foreground">
                              {photo.name}
                            </div>
                          )}
                          {ratioLabel && (
                            <span className="pointer-events-none absolute bottom-1 left-1 rounded-md bg-[#080808]/68 px-1.5 py-0.5 font-mono text-[10px] leading-none text-[#F4F4F5] backdrop-blur-sm">
                              {ratioLabel}
                            </span>
                          )}
                          <button
                            type="button"
                            disabled={saving}
                            aria-label={`移除照片 ${photo.name}`}
                            onClick={() => handleRemovePhoto(entry.uid, photo.id)}
                            className="absolute right-1 top-1 flex h-5 w-5 items-center justify-center rounded-full bg-[#080808]/80 text-[#F4F4F5] transition-colors hover:bg-rose-500 cursor-pointer disabled:opacity-45"
                          >
                            <X className="h-3 w-3" />
                          </button>
                        </div>
                      );
                    })}

                    <button
                      type="button"
                      disabled={saving}
                      onClick={() => handleTriggerFilePicker(entry.uid)}
                      className={cn(
                        "flex flex-col items-center justify-center gap-1.5 rounded-xl border border-dashed border-border-strong bg-surface-elevated/40 text-muted-foreground transition-colors hover:border-foreground/45 hover:bg-surface-elevated/75 hover:text-foreground cursor-pointer disabled:opacity-45",
                        entry.photos.length === 0 ? "h-[7.25rem] w-full" : "aspect-[3/4]",
                      )}
                    >
                      <ImagePlus className="h-4 w-4" />
                      <span className="text-[11px] font-medium">添加照片</span>
                    </button>
                  </div>

                  {/* Prompt Box: matches empty photo dropzone and stretches flush with multi-row photo grids */}
                  <div className="relative min-w-0">
                    <textarea
                      rows={4}
                      aria-label={`第 ${idx + 1} 组提示词`}
                      value={entry.prompt}
                      disabled={saving}
                      onChange={(e) => handlePromptChange(entry.uid, e.target.value)}
                      onPaste={(e) => handleEntryPaste(e, entry.uid)}
                      placeholder="输入提示词…"
                      data-lenis-prevent
                      className="block h-[7.25rem] w-full resize-none rounded-xl border border-border bg-surface-elevated/70 px-3.5 py-2.5 text-sm leading-relaxed text-foreground placeholder:text-muted-foreground/75 outline-none transition-colors focus:border-border-strong disabled:opacity-60 sm:absolute sm:inset-0 sm:h-full"
                    />
                  </div>
                </div>

                {/* Optional Negative Prompt */}
                <div className="mt-2 space-y-2">
                  {entry.showNegative && (
                    <input
                      type="text"
                      aria-label={`第 ${idx + 1} 组反向提示词`}
                      value={entry.negativePrompt}
                      disabled={saving}
                      onChange={(e) => handleNegativePromptChange(entry.uid, e.target.value)}
                      placeholder="反向提示词（可选）"
                      className="h-8.5 w-full rounded-xl border border-border bg-surface-elevated/70 px-3 text-xs text-foreground placeholder:text-muted-foreground/75 outline-none transition-colors focus:border-border-strong disabled:opacity-60"
                    />
                  )}
                  <div className="flex justify-end">
                    <button
                      type="button"
                      disabled={saving}
                      onClick={() => handleToggleNegative(entry.uid)}
                      className="text-[11px] text-muted-foreground transition-colors hover:text-foreground cursor-pointer disabled:opacity-45"
                    >
                      {entry.showNegative ? "收起反向提示词" : "+ 反向提示词（可选）"}
                    </button>
                  </div>
                </div>
              </fieldset>
            );
          })}

          <button
            type="button"
            disabled={saving}
            onClick={handleAddEntry}
            className="flex h-11 w-full items-center justify-center gap-1.5 rounded-2xl border border-dashed border-border-strong text-xs font-medium text-muted-foreground transition-colors hover:border-foreground/40 hover:bg-foreground/[0.03] hover:text-foreground cursor-pointer disabled:opacity-45"
          >
            <Plus className="h-3.5 w-3.5" />
            <span>新增一组提示词条目</span>
          </button>
        </div>

        {/* Sticky Footer */}
        <div className="shrink-0 flex flex-col gap-3 rounded-b-[22px] border-t border-border bg-foreground/[0.02] px-5 py-3.5 sm:flex-row sm:items-center sm:justify-between sm:px-6">
          <div className="min-w-0 text-xs">
            {saveProgress ? (
              <div className="space-y-1.5">
                <div className="font-medium text-[#47C86D]">
                  正在录入 {saveProgress.done} / {saveProgress.total}…
                </div>
                <div className="h-1.5 w-48 overflow-hidden rounded-full bg-border">
                  <div
                    className="h-full rounded-full bg-[#47C86D] transition-all duration-300"
                    style={{
                      width: `${Math.round((saveProgress.done / Math.max(1, saveProgress.total)) * 100)}%`,
                    }}
                  />
                </div>
              </div>
            ) : validation.canSubmit ? (
              <span className="text-foreground">
                共 <strong className="font-mono">{validation.totalEntries}</strong> 组 ·{" "}
                <strong className="font-mono">{validation.totalPhotos}</strong> 张照片
              </span>
            ) : !validation.hasAnyContent ? (
              <span className="text-muted-foreground">
                共 {validation.totalEntries} 组 · {validation.totalPhotos} 张照片
              </span>
            ) : (
              <span className="text-amber-500 dark:text-amber-400">
                {validation.issues.slice(0, 2).join("、")}
                {validation.issues.length > 2 ? "…" : ""}
              </span>
            )}
          </div>

          <div className="flex shrink-0 items-center justify-end gap-2">
            <Button
              variant="frost"
              size="sm"
              className="h-9 px-4"
              disabled={saving}
              onClick={() => handleOpenChange(false)}
            >
              取消
            </Button>
            <Button
              variant="accent"
              size="sm"
              className="h-9 px-5 disabled:shadow-none"
              disabled={!validation.canSubmit || saving}
              onClick={() => void handleSubmit()}
            >
              {saving ? "录入中…" : "开始录入"}
            </Button>
          </div>
        </div>
      </DialogContent>
    </Dialog>
  );
}

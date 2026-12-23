import { useQueryClient } from "@tanstack/react-query";
import { Code, Download, Eye, EyeOff, KeyRound, RefreshCw, Save, Trash2, Upload } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { toast } from "sonner";
import { useShallow } from "zustand/react/shallow";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Switch } from "@/components/ui/switch";
import { cn, formatBytes } from "@/lib/utils";
import { saveProviderConfig } from "@/services/api";
import { useStudioStore } from "@/store/useStudioStore";
import type { ModelConfig, ProviderId, ProviderStatus, StorageStats } from "@/types";

const PROVIDER_FIELD_KEYS: Record<
  ProviderId,
  { apiKey: string; baseUrl: string; workspaceId?: string; region?: string }
> = {
  openai: { apiKey: "OPENAI_API_KEY", baseUrl: "OPENAI_BASE_URL" },
  "volcengine-ark": { apiKey: "ARK_API_KEY", baseUrl: "ARK_BASE_URL" },
  bailian: {
    apiKey: "DASHSCOPE_API_KEY",
    workspaceId: "DASHSCOPE_WORKSPACE_ID",
    region: "DASHSCOPE_REGION",
    baseUrl: "DASHSCOPE_BASE_URL",
  },
  "bailian-tokenplan": {
    apiKey: "DASHSCOPE_TOKENPLAN_API_KEY",
    baseUrl: "DASHSCOPE_TOKENPLAN_BASE_URL",
  },
};

interface SettingsModalProps {
  providers: ProviderStatus[];
  stats?: StorageStats;
  customModels: ModelConfig[];
  onSaveCustomModels: (models: ModelConfig[]) => Promise<void>;
  onRescan: () => Promise<void>;
  onImportZip: (file: File) => Promise<void>;
  onExportAllZip: () => Promise<void>;
}

export function SettingsModal({
  providers,
  stats,
  customModels,
  onSaveCustomModels,
  onRescan,
  onImportZip,
  onExportAllZip,
}: SettingsModalProps) {
  const { notificationsEnabled, setNotificationsEnabled, settingsOpen, setSettingsOpen } =
    useStudioStore(
      useShallow((s) => ({
        notificationsEnabled: s.notificationsEnabled,
        setNotificationsEnabled: s.setNotificationsEnabled,
        settingsOpen: s.settingsOpen,
        setSettingsOpen: s.setSettingsOpen,
      })),
    );

  const queryClient = useQueryClient();
  const [showModelEditor, setShowModelEditor] = useState(false);
  const [modelsJson, setModelsJson] = useState("[]");
  const [savingModels, setSavingModels] = useState(false);
  const [busyAction, setBusyAction] = useState<string | null>(null);
  const [editingProvider, setEditingProvider] = useState<ProviderId | null>(null);
  const [keyInput, setKeyInput] = useState("");
  const [showKey, setShowKey] = useState(false);
  const [workspaceInput, setWorkspaceInput] = useState("");
  const [regionInput, setRegionInput] = useState("cn-beijing");
  const [baseUrlInput, setBaseUrlInput] = useState("");
  const [savingProvider, setSavingProvider] = useState(false);
  const importRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    if (settingsOpen) {
      setModelsJson(JSON.stringify(customModels, null, 2));
    } else {
      setEditingProvider(null);
      setKeyInput("");
      setShowKey(false);
    }
  }, [customModels, settingsOpen]);

  const openProviderEditor = (p: ProviderStatus) => {
    if (editingProvider === p.id) {
      setEditingProvider(null);
      setKeyInput("");
      setShowKey(false);
      return;
    }
    setEditingProvider(p.id);
    setKeyInput("");
    setShowKey(false);
    setWorkspaceInput(p.workspaceId || "");
    setRegionInput(p.region || "cn-beijing");
    setBaseUrlInput("");
  };

  const handleSaveProvider = async (p: ProviderStatus) => {
    const map = PROVIDER_FIELD_KEYS[p.id];
    const updates: Record<string, string | null> = {};
    if (keyInput.trim()) {
      updates[map.apiKey] = keyInput.trim();
    }
    if (map.workspaceId) {
      updates[map.workspaceId] = workspaceInput.trim();
    }
    if (map.region && regionInput.trim()) {
      updates[map.region] = regionInput.trim();
    }
    if (baseUrlInput.trim()) {
      updates[map.baseUrl] = baseUrlInput.trim();
    }
    if (Object.keys(updates).length === 0) {
      toast.error("请输入要保存的 API 密钥或配置项");
      return;
    }
    setSavingProvider(true);
    try {
      await saveProviderConfig(updates);
      await queryClient.invalidateQueries({ queryKey: ["providers"] });
      setKeyInput("");
      setShowKey(false);
      setEditingProvider(null);
      toast.success(`${p.name} 配置已写入本地 .env.local 并立即生效`);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "保存密钥失败");
    } finally {
      setSavingProvider(false);
    }
  };

  const handleClearProviderKey = async (p: ProviderStatus) => {
    const map = PROVIDER_FIELD_KEYS[p.id];
    setSavingProvider(true);
    try {
      await saveProviderConfig({ [map.apiKey]: "" });
      await queryClient.invalidateQueries({ queryKey: ["providers"] });
      setKeyInput("");
      setEditingProvider(null);
      toast.success(`已清除 ${p.name} 的本地 API 密钥`);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "清除密钥失败");
    } finally {
      setSavingProvider(false);
    }
  };

  const handleNotificationToggle = async (checked: boolean) => {
    if (!checked) {
      setNotificationsEnabled(false);
      return;
    }
    if (typeof Notification === "undefined") {
      toast.error("当前浏览器不支持系统通知");
      return;
    }
    const perm = await Notification.requestPermission();
    if (perm === "granted") {
      setNotificationsEnabled(true);
      toast.success("已开启视频完成桌面通知");
    } else {
      toast.error("桌面通知权限未授予");
    }
  };

  const handleSaveModels = async () => {
    try {
      const parsed = JSON.parse(modelsJson);
      if (!Array.isArray(parsed)) {
        toast.error("配置必须是 ModelConfig 数组 JSON");
        return;
      }
      setSavingModels(true);
      await onSaveCustomModels(parsed as ModelConfig[]);
      toast.success("自定义模型配置已保存并生效");
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "JSON 格式错误");
    } finally {
      setSavingModels(false);
    }
  };

  const runAction = async (key: string, fn: () => Promise<void>) => {
    setBusyAction(key);
    try {
      await fn();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "操作失败，请重试");
    } finally {
      setBusyAction(null);
    }
  };

  return (
    <Dialog open={settingsOpen} onOpenChange={setSettingsOpen}>
      <DialogContent className="w-[min(94vw,45rem)] space-y-5">
        <DialogHeader>
          <DialogTitle>工作室配置</DialogTitle>
          <DialogDescription>
            API 密钥仅保存在本地 .env.local，由 Vite 服务端代理转发时注入，永不暴露到浏览器。
          </DialogDescription>
        </DialogHeader>

        {/* Provider API Keys Status List (with inline local .env.local editor) */}
        <section className="space-y-2.5">
          <div className="flex items-center justify-between text-xs">
            <span className="font-medium text-muted-foreground">
              模型提供商密钥配置（自动写入本地 .env.local，仅限本机生效）
            </span>
          </div>
          <div className="frost-track divide-y divide-border overflow-hidden rounded-2xl">
            {providers.map((p) => {
              const isEditing = editingProvider === p.id;
              const fieldMap = PROVIDER_FIELD_KEYS[p.id];
              return (
                <div key={p.id} className="px-4 py-3.5">
                  <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
                    <div className="min-w-0 space-y-0.5">
                      <div className="flex items-center gap-2">
                        <span
                          className={cn(
                            "h-2 w-2 shrink-0 rounded-full",
                            p.configured ? "bg-[#47C86D]" : "bg-amber-400",
                          )}
                        />
                        <span className="text-sm font-medium text-foreground">{p.name}</span>
                        {p.configured && p.maskedKey && (
                          <code className="font-mono text-[10px] text-muted-foreground">
                            {p.maskedKey}
                          </code>
                        )}
                      </div>
                      <p className="pl-4 text-xs text-muted-foreground">{p.note}</p>
                    </div>

                    <div className="flex flex-row items-center justify-between gap-2 pl-4 sm:justify-end sm:pl-0">
                      <Badge variant={p.configured ? "success" : "warning"}>
                        {p.configured ? "已配置" : "未配置"}
                      </Badge>
                      <Button
                        variant="frost"
                        size="sm"
                        className="h-7 rounded-full px-2.5 text-[11px]"
                        onClick={() => openProviderEditor(p)}
                      >
                        <KeyRound className="h-3 w-3" />
                        <span>{isEditing ? "收起" : p.configured ? "修改" : "配置"}</span>
                      </Button>
                    </div>
                  </div>

                  {isEditing && (
                    <div className="mt-3 space-y-2.5 border-t border-border/70 pt-3">
                      <div className="space-y-1">
                        <label
                          htmlFor={`key-${p.id}`}
                          className="block font-mono text-[11px] text-muted-foreground"
                        >
                          {fieldMap.apiKey}
                        </label>
                        <div className="relative flex items-center">
                          <input
                            id={`key-${p.id}`}
                            type={showKey ? "text" : "password"}
                            autoComplete="off"
                            spellCheck={false}
                            value={keyInput}
                            onChange={(e) => setKeyInput(e.target.value)}
                            placeholder={
                              p.configured
                                ? `已配置（${p.maskedKey}），留空保持不变`
                                : `粘贴 ${fieldMap.apiKey}…`
                            }
                            className="h-8.5 w-full rounded-xl border border-border bg-surface-elevated pl-3 pr-9 font-mono text-xs text-foreground outline-none focus:border-border-strong"
                          />
                          <button
                            type="button"
                            aria-label={showKey ? "隐藏密钥" : "显示密钥"}
                            onClick={() => setShowKey((s) => !s)}
                            className="absolute right-2.5 cursor-pointer text-muted-foreground hover:text-foreground"
                          >
                            {showKey ? (
                              <EyeOff className="h-3.5 w-3.5" />
                            ) : (
                              <Eye className="h-3.5 w-3.5" />
                            )}
                          </button>
                        </div>
                      </div>

                      {p.id === "bailian" && (
                        <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                          <div className="space-y-1">
                            <label
                              htmlFor={`ws-${p.id}`}
                              className="block font-mono text-[11px] text-muted-foreground"
                            >
                              DASHSCOPE_WORKSPACE_ID（可灵 / HappyWan 必填）
                            </label>
                            <input
                              id={`ws-${p.id}`}
                              type="text"
                              spellCheck={false}
                              value={workspaceInput}
                              onChange={(e) => setWorkspaceInput(e.target.value)}
                              placeholder="ws-xxxx 或完整业务空间域名"
                              className="h-8.5 w-full rounded-xl border border-border bg-surface-elevated px-3 font-mono text-xs text-foreground outline-none focus:border-border-strong"
                            />
                          </div>
                          <div className="space-y-1">
                            <label
                              htmlFor={`region-${p.id}`}
                              className="block font-mono text-[11px] text-muted-foreground"
                            >
                              DASHSCOPE_REGION
                            </label>
                            <input
                              id={`region-${p.id}`}
                              type="text"
                              spellCheck={false}
                              value={regionInput}
                              onChange={(e) => setRegionInput(e.target.value)}
                              placeholder="cn-beijing"
                              className="h-8.5 w-full rounded-xl border border-border bg-surface-elevated px-3 font-mono text-xs text-foreground outline-none focus:border-border-strong"
                            />
                          </div>
                        </div>
                      )}

                      <div className="space-y-1">
                        <label
                          htmlFor={`url-${p.id}`}
                          className="block font-mono text-[11px] text-muted-foreground"
                        >
                          {fieldMap.baseUrl}（可选，留空保持当前：{p.baseUrl}）
                        </label>
                        <input
                          id={`url-${p.id}`}
                          type="url"
                          spellCheck={false}
                          value={baseUrlInput}
                          onChange={(e) => setBaseUrlInput(e.target.value)}
                          placeholder={p.baseUrl}
                          className="h-8.5 w-full rounded-xl border border-border bg-surface-elevated px-3 font-mono text-xs text-foreground outline-none focus:border-border-strong"
                        />
                      </div>

                      <div className="flex items-center justify-between pt-1">
                        {p.configured ? (
                          <Button
                            variant="ghost"
                            size="sm"
                            disabled={savingProvider}
                            onClick={() => void handleClearProviderKey(p)}
                            className="h-7.5 px-2.5 text-xs text-rose-400 hover:text-rose-300"
                          >
                            <Trash2 className="h-3 w-3" />
                            <span>清除密钥</span>
                          </Button>
                        ) : (
                          <span />
                        )}
                        <div className="flex items-center gap-2">
                          <Button
                            variant="ghost"
                            size="sm"
                            disabled={savingProvider}
                            onClick={() => setEditingProvider(null)}
                            className="h-7.5 px-3 text-xs"
                          >
                            取消
                          </Button>
                          <Button
                            variant="default"
                            size="sm"
                            disabled={savingProvider}
                            onClick={() => void handleSaveProvider(p)}
                            className="h-7.5 px-4 text-xs"
                          >
                            <Save className="h-3 w-3" />
                            <span>{savingProvider ? "保存中…" : "保存到 .env.local"}</span>
                          </Button>
                        </div>
                      </div>
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        </section>

        {/* Local Disk Archive & Recovery Card */}
        <section className="frost-track space-y-3.5 rounded-2xl p-4">
          <div>
            <div className="text-sm font-medium text-foreground">本地磁盘归档与恢复</div>
            <p className="mt-0.5 text-xs text-muted-foreground">
              {stats
                ? `已保存 ${stats.itemCount} 件无损原图与视频（共 ${formatBytes(stats.totalBytes)}），支持一键扫描恢复与 ZIP 备份迁移`
                : "生成的原图与视频连同提示词元数据均保存在本地 ./gallery 目录"}
            </p>
          </div>

          <input
            ref={importRef}
            type="file"
            accept=".zip,application/zip"
            className="hidden"
            onChange={(e) => {
              const file = e.target.files?.[0];
              if (file) void runAction("import", () => onImportZip(file));
              e.target.value = "";
            }}
          />

          <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
            <Button
              variant="frost"
              size="sm"
              className="rounded-xl"
              disabled={busyAction !== null}
              onClick={() => void runAction("rescan", onRescan)}
            >
              <RefreshCw className={cn("h-3.5 w-3.5", busyAction === "rescan" && "animate-spin")} />
              <span>扫描重建索引</span>
            </Button>

            <Button
              variant="frost"
              size="sm"
              className="rounded-xl"
              disabled={busyAction !== null}
              onClick={() => importRef.current?.click()}
            >
              <Upload className="h-3.5 w-3.5" />
              <span>导入 ZIP 恢复</span>
            </Button>

            <Button
              variant="frost"
              size="sm"
              className="rounded-xl"
              disabled={busyAction !== null}
              onClick={() => void runAction("export", onExportAllZip)}
            >
              <Download className="h-3.5 w-3.5" />
              <span>导出全部备份</span>
            </Button>

            <Button
              variant="frost"
              size="sm"
              className={cn("rounded-xl", showModelEditor && "border-[#47C86D]/60 text-[#47C86D]")}
              onClick={() => setShowModelEditor((s) => !s)}
            >
              <Code className="h-3.5 w-3.5" />
              <span>自定义模型</span>
            </Button>
          </div>

          {showModelEditor && (
            <div className="space-y-2.5 border-t border-border pt-3">
              <div className="flex items-center justify-between text-xs">
                <span className="text-muted-foreground">
                  编辑项目根目录{" "}
                  <code className="font-mono text-foreground">lumen.models.json</code>
                </span>
                <Button
                  size="sm"
                  variant="default"
                  disabled={savingModels}
                  onClick={handleSaveModels}
                >
                  <Save className="h-3.5 w-3.5" />
                  保存配置
                </Button>
              </div>
              <textarea
                rows={6}
                value={modelsJson}
                onChange={(e) => setModelsJson(e.target.value)}
                spellCheck={false}
                aria-label="自定义模型 JSON 配置"
                className="w-full rounded-xl border border-border bg-muted/60 p-3 font-mono text-[11px] text-foreground outline-none focus:border-border-strong focus:ring-2 focus:ring-foreground/25"
              />
            </div>
          )}
        </section>

        {/* Footer Notification Switch + Done CTA */}
        <div className="flex items-center justify-between pt-1">
          <div className="flex items-center gap-3">
            <Switch
              checked={notificationsEnabled}
              onCheckedChange={(v) => void handleNotificationToggle(v)}
            />
            <span className="text-xs text-foreground/85">视频异步生成完成后发送桌面通知</span>
          </div>
          <Button
            variant="default"
            size="sm"
            className="px-6"
            onClick={() => setSettingsOpen(false)}
          >
            完成
          </Button>
        </div>
      </DialogContent>
    </Dialog>
  );
}

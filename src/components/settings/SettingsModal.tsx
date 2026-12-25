import { useQueryClient } from "@tanstack/react-query";
import { Eye, EyeOff, KeyRound, Save, Trash2 } from "lucide-react";
import { useEffect, useState } from "react";
import { toast } from "sonner";
import { useShallow } from "zustand/react/shallow";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { cn } from "@/lib/utils";
import { saveProviderConfig } from "@/services/api";
import { useStudioStore } from "@/store/useStudioStore";
import type { ProviderId, ProviderStatus } from "@/types";

const PROVIDER_FIELD_KEYS: Record<ProviderId, { apiKey: string; workspaceId?: string }> = {
  openai: { apiKey: "OPENAI_API_KEY" },
  "volcengine-ark": { apiKey: "ARK_API_KEY" },
  bailian: {
    apiKey: "DASHSCOPE_API_KEY",
    workspaceId: "DASHSCOPE_WORKSPACE_ID",
  },
  "bailian-tokenplan": {
    apiKey: "DASHSCOPE_TOKENPLAN_API_KEY",
  },
  modelgo: {
    apiKey: "MODELGO_API_KEY",
  },
};

interface SettingsModalProps {
  providers: ProviderStatus[];
}

export function SettingsModal({ providers }: SettingsModalProps) {
  const { settingsOpen, setSettingsOpen } = useStudioStore(
    useShallow((s) => ({
      settingsOpen: s.settingsOpen,
      setSettingsOpen: s.setSettingsOpen,
    })),
  );

  const queryClient = useQueryClient();
  const [editingProvider, setEditingProvider] = useState<ProviderId | null>(null);
  const [keyInput, setKeyInput] = useState("");
  const [showKey, setShowKey] = useState(false);
  const [workspaceInput, setWorkspaceInput] = useState("");
  const [showWorkspace, setShowWorkspace] = useState(false);
  const [savingProvider, setSavingProvider] = useState(false);

  useEffect(() => {
    if (!settingsOpen) {
      setEditingProvider(null);
      setKeyInput("");
      setShowKey(false);
      setWorkspaceInput("");
      setShowWorkspace(false);
    }
  }, [settingsOpen]);

  const openProviderEditor = (p: ProviderStatus) => {
    if (editingProvider === p.id) {
      setEditingProvider(null);
      setKeyInput("");
      setShowKey(false);
      setWorkspaceInput("");
      setShowWorkspace(false);
      return;
    }
    setEditingProvider(p.id);
    setKeyInput("");
    setShowKey(false);
    setWorkspaceInput("");
    setShowWorkspace(false);
  };

  const handleSaveProvider = async (p: ProviderStatus) => {
    const map = PROVIDER_FIELD_KEYS[p.id];
    const updates: Record<string, string | null> = {};
    if (keyInput.trim()) {
      updates[map.apiKey] = keyInput.trim();
    }
    if (map.workspaceId && workspaceInput.trim()) {
      updates[map.workspaceId] = workspaceInput.trim();
    }
    if (Object.keys(updates).length === 0) {
      toast.error("请输入要保存的 API 密钥或配置项");
      return;
    }
    setSavingProvider(true);
    try {
      const updated = await saveProviderConfig(updates);
      if (Array.isArray(updated?.providers)) {
        queryClient.setQueryData(["providers"], updated);
      }
      await queryClient.invalidateQueries({ queryKey: ["providers"] });
      setKeyInput("");
      setShowKey(false);
      setWorkspaceInput("");
      setShowWorkspace(false);
      setEditingProvider(null);
      toast.success(`${p.name} 配置已保存并立即生效`);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "保存密钥失败");
    } finally {
      setSavingProvider(false);
    }
  };

  const handleClearProviderKey = async (p: ProviderStatus) => {
    const map = PROVIDER_FIELD_KEYS[p.id];
    const updates: Record<string, string> = { [map.apiKey]: "" };
    if (map.workspaceId) {
      updates[map.workspaceId] = "";
    }
    setSavingProvider(true);
    try {
      const updated = await saveProviderConfig(updates);
      if (Array.isArray(updated?.providers)) {
        queryClient.setQueryData(["providers"], updated);
      }
      await queryClient.invalidateQueries({ queryKey: ["providers"] });
      setKeyInput("");
      setShowKey(false);
      setWorkspaceInput("");
      setShowWorkspace(false);
      setEditingProvider(null);
      toast.success(`已清除 ${p.name} 的本地 API 密钥`);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "清除密钥失败");
    } finally {
      setSavingProvider(false);
    }
  };

  return (
    <Dialog open={settingsOpen} onOpenChange={setSettingsOpen}>
      <DialogContent className="w-[min(94vw,45rem)] space-y-5" aria-describedby={undefined}>
        <DialogHeader>
          <DialogTitle>工作室配置</DialogTitle>
        </DialogHeader>

        {/* Provider API Keys Status List (with inline credential editor) */}
        <section>
          <div className="frost-track divide-y divide-border overflow-hidden rounded-2xl">
            {providers.map((p) => {
              const isEditing = editingProvider === p.id;
              return (
                <div key={p.id} className="px-4 py-3.5">
                  <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
                    <div className="min-w-0">
                      <div className="flex items-center gap-2">
                        <span
                          className={cn(
                            "h-2 w-2 shrink-0 rounded-full",
                            p.configured ? "bg-[#47C86D]" : "bg-muted-foreground/35",
                          )}
                        />
                        <span className="text-sm font-medium text-foreground">{p.name}</span>
                      </div>
                    </div>

                    <div className="flex shrink-0 flex-row items-center justify-between gap-2 pl-4 sm:justify-end sm:pl-0">
                      <Badge
                        variant={p.configured ? "success" : "default"}
                        className={cn(
                          "shrink-0 whitespace-nowrap",
                          !p.configured && "text-muted-foreground",
                        )}
                      >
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
                          API 密钥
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
                                : "粘贴 API 密钥…"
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
                        <div className="space-y-1">
                          <label
                            htmlFor={`ws-${p.id}`}
                            className="block font-mono text-[11px] text-muted-foreground"
                          >
                            业务空间 ID
                          </label>
                          <div className="relative flex items-center">
                            <input
                              id={`ws-${p.id}`}
                              type={showWorkspace ? "text" : "password"}
                              autoComplete="off"
                              spellCheck={false}
                              value={workspaceInput}
                              onChange={(e) => setWorkspaceInput(e.target.value)}
                              placeholder={
                                p.maskedWorkspaceId
                                  ? `已配置（${p.maskedWorkspaceId}），留空保持不变`
                                  : "粘贴业务空间 ID..."
                              }
                              className="h-8.5 w-full rounded-xl border border-border bg-surface-elevated pl-3 pr-9 font-mono text-xs text-foreground outline-none focus:border-border-strong"
                            />
                            <button
                              type="button"
                              aria-label={showWorkspace ? "隐藏业务空间 ID" : "显示业务空间 ID"}
                              onClick={() => setShowWorkspace((s) => !s)}
                              className="absolute right-2.5 cursor-pointer text-muted-foreground hover:text-foreground"
                            >
                              {showWorkspace ? (
                                <EyeOff className="h-3.5 w-3.5" />
                              ) : (
                                <Eye className="h-3.5 w-3.5" />
                              )}
                            </button>
                          </div>
                        </div>
                      )}

                      <div className="flex items-center justify-between pt-1">
                        {p.configured || p.maskedWorkspaceId ? (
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
                            <span>{savingProvider ? "保存中…" : "保存"}</span>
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

        {/* Footer Done CTA */}
        {/* `space-y-5` also targets children before the absolutely positioned
            close button; cancel its extra bottom margin on the last in-flow row. */}
        <div className="mb-0 flex justify-end pt-1">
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

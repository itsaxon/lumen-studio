import { create } from "zustand";
import { createJSONStorage, persist } from "zustand/middleware";
import type { GenerationMode, ProviderId, ReferenceAsset } from "@/types";

export type NavView = "all" | "images" | "videos" | "favorites" | "showcase";
export type DateFilter = "all" | "today" | "week" | "month";
export type SortOrder = "newest" | "oldest";
export type GridDensity = "s" | "m" | "l";

interface StudioState {
  // Preferences
  theme: "dark" | "light";
  gridDensity: GridDensity;

  // Navigation & Filters
  activeView: NavView;
  searchQuery: string;
  filterProvider: ProviderId | "all";
  filterModel: string | "all";
  filterDate: DateFilter;
  sortOrder: SortOrder;

  // Selection & Modals
  selectedItemId: string | null;
  selectMode: boolean;
  selectedIds: string[];
  settingsOpen: boolean;
  importOpen: boolean;
  tasksDrawerOpen: boolean;

  // Composer State
  mode: GenerationMode;
  provider: ProviderId;
  modelId: string;
  prompt: string;
  negativePrompt: string;
  params: Record<string, unknown>;
  references: ReferenceAsset[];
  batchCount: number;
  compareMode: boolean;
  compareModelKeys: string[];

  // Actions
  setTheme: (theme: "dark" | "light") => void;
  toggleTheme: () => void;
  setGridDensity: (density: GridDensity) => void;

  setActiveView: (view: NavView) => void;
  setSearchQuery: (q: string) => void;
  setFilterProvider: (p: ProviderId | "all") => void;
  setFilterModel: (m: string | "all") => void;
  setFilterDate: (d: DateFilter) => void;
  setSortOrder: (s: SortOrder) => void;

  setSelectedItemId: (id: string | null) => void;
  toggleSelectMode: (force?: boolean) => void;
  toggleItemSelected: (id: string) => void;
  setSelectedIds: (ids: string[]) => void;
  clearSelection: () => void;
  setSettingsOpen: (open: boolean) => void;
  setImportOpen: (open: boolean) => void;
  setTasksDrawerOpen: (open: boolean) => void;

  setMode: (mode: GenerationMode) => void;
  setProviderAndModel: (
    provider: ProviderId,
    modelId: string,
    defaultParams?: Record<string, unknown>,
  ) => void;
  setPrompt: (prompt: string) => void;
  setNegativePrompt: (neg: string) => void;
  setParam: (key: string, value: unknown) => void;
  setParams: (params: Record<string, unknown>) => void;
  addReference: (ref: ReferenceAsset) => void;
  removeReference: (index: number) => void;
  clearReferences: () => void;
  setBatchCount: (n: number) => void;
  setCompareMode: (enabled: boolean) => void;
  toggleCompareModel: (key: string) => void;
  loadRemix: (payload: {
    mode: GenerationMode;
    provider: ProviderId;
    modelId: string;
    prompt: string;
    negativePrompt?: string;
    params?: Record<string, unknown>;
    references?: ReferenceAsset[];
  }) => void;
}

// Persist only tiny preferences; coalesce writes so typing in the prompt box
// never hits localStorage on every keystroke.
let pendingPersist: { key: string; value: string } | null = null;
let persistTimer: ReturnType<typeof setTimeout> | null = null;

function flushPersist() {
  if (!pendingPersist) return;
  const { key, value } = pendingPersist;
  pendingPersist = null;
  if (persistTimer) {
    clearTimeout(persistTimer);
    persistTimer = null;
  }
  try {
    localStorage.setItem(key, value);
  } catch {
    // Storage may be unavailable (private mode / quota); ignore.
  }
}

if (typeof window !== "undefined") {
  window.addEventListener("pagehide", flushPersist);
  document.addEventListener("visibilitychange", () => {
    if (document.visibilityState === "hidden") flushPersist();
  });
}

const throttledLocalStorage = {
  getItem: (name: string) => {
    try {
      return localStorage.getItem(name);
    } catch {
      return null;
    }
  },
  setItem: (name: string, value: string) => {
    pendingPersist = { key: name, value };
    if (!persistTimer) {
      persistTimer = setTimeout(flushPersist, 250);
    }
  },
  removeItem: (name: string) => {
    try {
      localStorage.removeItem(name);
    } catch {
      // ignore
    }
  },
};

export const useStudioStore = create<StudioState>()(
  persist(
    (set) => ({
      theme: "dark",
      gridDensity: "m",

      activeView: "all",
      searchQuery: "",
      filterProvider: "all",
      filterModel: "all",
      filterDate: "all",
      sortOrder: "newest",

      selectedItemId: null,
      selectMode: false,
      selectedIds: [],
      settingsOpen: false,
      importOpen: false,
      tasksDrawerOpen: false,

      mode: "text-to-image",
      provider: "volcengine-ark",
      modelId: "doubao-seedream-5-5-261028",
      prompt: "",
      negativePrompt: "",
      params: {},
      references: [],
      batchCount: 1,
      compareMode: false,
      compareModelKeys: [],

      setTheme: (theme) => set({ theme }),
      toggleTheme: () => set((s) => ({ theme: s.theme === "dark" ? "light" : "dark" })),
      setGridDensity: (gridDensity) => set({ gridDensity }),

      setActiveView: (activeView) => set({ activeView }),
      setSearchQuery: (searchQuery) => set({ searchQuery }),
      setFilterProvider: (filterProvider) => set({ filterProvider, filterModel: "all" }),
      setFilterModel: (filterModel) => set({ filterModel }),
      setFilterDate: (filterDate) => set({ filterDate }),
      setSortOrder: (sortOrder) => set({ sortOrder }),

      setSelectedItemId: (selectedItemId) => set({ selectedItemId }),
      toggleSelectMode: (force) =>
        set((s) => {
          const next = force ?? !s.selectMode;
          return { selectMode: next, selectedIds: next ? s.selectedIds : [] };
        }),
      toggleItemSelected: (id) =>
        set((s) => ({
          selectedIds: s.selectedIds.includes(id)
            ? s.selectedIds.filter((x) => x !== id)
            : [...s.selectedIds, id],
        })),
      setSelectedIds: (ids) => set({ selectedIds: Array.from(new Set(ids)) }),
      clearSelection: () => set({ selectedIds: [], selectMode: false }),
      setSettingsOpen: (settingsOpen) => set({ settingsOpen }),
      setImportOpen: (importOpen) => set({ importOpen }),
      setTasksDrawerOpen: (tasksDrawerOpen) => set({ tasksDrawerOpen }),

      // Switching modes drops leftover reference images so they can never
      // bypass prompt validation or leak into an unrelated generation.
      setMode: (mode) => set((s) => (s.mode === mode ? s : { mode, references: [] })),
      setProviderAndModel: (provider, modelId, defaultParams) =>
        set((s) => ({
          provider,
          modelId,
          params: defaultParams ? { ...defaultParams } : s.params,
        })),
      setPrompt: (prompt) => set({ prompt }),
      setNegativePrompt: (negativePrompt) => set({ negativePrompt }),
      setParam: (key, value) =>
        set((s) => ({
          params: { ...s.params, [key]: value },
        })),
      setParams: (params) => set({ params }),
      addReference: (ref) =>
        set((s) => ({
          references:
            ref.role === "first_frame" || ref.role === "last_frame"
              ? [...s.references.filter((r) => r.role !== ref.role), ref]
              : [...s.references, ref],
        })),
      removeReference: (index) =>
        set((s) => ({ references: s.references.filter((_, i) => i !== index) })),
      clearReferences: () => set({ references: [] }),
      setBatchCount: (batchCount) => set({ batchCount: Math.max(1, Math.min(4, batchCount)) }),
      setCompareMode: (compareMode) => set({ compareMode }),
      toggleCompareModel: (key) =>
        set((s) => ({
          compareModelKeys: s.compareModelKeys.includes(key)
            ? s.compareModelKeys.filter((k) => k !== key)
            : [...s.compareModelKeys, key].slice(0, 4),
        })),
      loadRemix: (payload) =>
        set({
          mode: payload.mode,
          provider: payload.provider,
          modelId: payload.modelId,
          prompt: payload.prompt,
          negativePrompt: payload.negativePrompt ?? "",
          params: payload.params ?? {},
          references: payload.references ?? [],
          selectedItemId: null,
        }),
    }),
    {
      name: "lumen-studio-prefs-v2",
      storage: createJSONStorage(() => throttledLocalStorage),
      partialize: (state) => ({
        theme: state.theme,
      }),
      // Ignore legacy persisted `gridDensity` so every fresh visit starts at "m".
      merge: (persisted, current) => {
        const stored = persisted as Partial<StudioState> | undefined;
        return {
          ...current,
          theme:
            stored?.theme === "light" || stored?.theme === "dark" ? stored.theme : current.theme,
          gridDensity: "m",
        };
      },
    },
  ),
);

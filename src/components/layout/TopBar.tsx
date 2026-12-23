import {
  CheckSquare,
  Download,
  Github,
  Menu,
  Moon,
  Search,
  Settings,
  SlidersHorizontal,
  Sun,
  X,
} from "lucide-react";
import { motion } from "motion/react";
import { useEffect, useRef, useState } from "react";
import { Button } from "@/components/ui/button";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { PROVIDER_META } from "@/config/models";
import { cn, formatModelDisplayName, startViewTransitionSafe } from "@/lib/utils";
import { IS_SHOWCASE_MODE } from "@/services/api";
import {
  type DateFilter,
  type GridDensity,
  type NavView,
  useStudioStore,
} from "@/store/useStudioStore";
import { useTaskStore } from "@/store/useTaskStore";
import type { ProviderId } from "@/types";

interface TopBarProps {
  modelOptions: string[];
  totalFiltered: number;
  hasItems?: boolean;
  onExportSelected: () => void;
}

const BASE = (import.meta.env.BASE_URL || "/").replace(/\/+$/, "");

export function TopBar({
  modelOptions,
  totalFiltered,
  hasItems = true,
  onExportSelected,
}: TopBarProps) {
  const theme = useStudioStore((s) => s.theme);
  const toggleTheme = useStudioStore((s) => s.toggleTheme);
  const activeView = useStudioStore((s) => s.activeView);
  const setActiveView = useStudioStore((s) => s.setActiveView);
  const searchQuery = useStudioStore((s) => s.searchQuery);
  const setSearchQuery = useStudioStore((s) => s.setSearchQuery);
  const filterProvider = useStudioStore((s) => s.filterProvider);
  const setFilterProvider = useStudioStore((s) => s.setFilterProvider);
  const filterModel = useStudioStore((s) => s.filterModel);
  const setFilterModel = useStudioStore((s) => s.setFilterModel);
  const filterDate = useStudioStore((s) => s.filterDate);
  const setFilterDate = useStudioStore((s) => s.setFilterDate);
  const sortOrder = useStudioStore((s) => s.sortOrder);
  const setSortOrder = useStudioStore((s) => s.setSortOrder);
  const selectMode = useStudioStore((s) => s.selectMode);
  const toggleSelectMode = useStudioStore((s) => s.toggleSelectMode);
  const selectedIds = useStudioStore((s) => s.selectedIds);
  const setSettingsOpen = useStudioStore((s) => s.setSettingsOpen);
  const setTasksDrawerOpen = useStudioStore((s) => s.setTasksDrawerOpen);
  const gridDensity = useStudioStore((s) => s.gridDensity);
  const setGridDensity = useStudioStore((s) => s.setGridDensity);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [searchOpen, setSearchOpen] = useState(false);
  const [mobileSearchOpen, setMobileSearchOpen] = useState(false);
  const [condensed, setCondensed] = useState(false);
  const desktopSearchInputRef = useRef<HTMLInputElement | null>(null);
  const mobileSearchInputRef = useRef<HTMLInputElement | null>(null);
  const searchAreaRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (searchOpen) desktopSearchInputRef.current?.focus();
  }, [searchOpen]);

  useEffect(() => {
    if (mobileSearchOpen) mobileSearchInputRef.current?.focus();
  }, [mobileSearchOpen]);

  useEffect(() => {
    if (!searchOpen) return;
    const handlePointerDown = (event: PointerEvent) => {
      if (!searchAreaRef.current?.contains(event.target as Node)) setSearchOpen(false);
    };
    window.addEventListener("pointerdown", handlePointerDown);
    return () => window.removeEventListener("pointerdown", handlePointerDown);
  }, [searchOpen]);

  useEffect(() => {
    let frame = 0;
    let isCondensed = window.scrollY > 64;

    const updateCondensed = () => {
      frame = 0;
      // Hysteresis keeps the width from flapping around the threshold.
      const next = isCondensed ? window.scrollY > 16 : window.scrollY > 64;
      if (next === isCondensed) return;
      isCondensed = next;
      setCondensed(next);
    };
    const onScroll = () => {
      if (!frame) frame = requestAnimationFrame(updateCondensed);
    };

    setCondensed(isCondensed);
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => {
      if (frame) cancelAnimationFrame(frame);
      window.removeEventListener("scroll", onScroll);
    };
  }, []);

  const densityOptions: Array<{ id: GridDensity; label: string; title: string }> = [
    { id: "s", label: "S", title: "小图视图（每行更多）" },
    { id: "m", label: "M", title: "中图视图（均衡）" },
    { id: "l", label: "L", title: "大图视图（沉浸）" },
  ];

  const activeTaskCount = useTaskStore(
    (s) =>
      s.tasks.filter(
        (tk) =>
          tk.status === "queued" ||
          tk.status === "submitting" ||
          tk.status === "polling" ||
          tk.status === "downloading",
      ).length,
  );

  const allNavItems: Array<{ id: NavView; label: string }> = [
    { id: "all", label: "全部" },
    { id: "images", label: "图片" },
    { id: "videos", label: "视频" },
    { id: "favorites", label: "收藏" },
  ];
  const navItems = IS_SHOWCASE_MODE
    ? allNavItems.filter((item) => item.id !== "favorites")
    : allNavItems;

  const hasFilters = filterProvider !== "all" || filterModel !== "all" || filterDate !== "all";

  const handleToggleTheme = () => {
    startViewTransitionSafe(() => {
      toggleTheme();
    });
  };

  const logoSrc = `${BASE}/${theme === "dark" ? "logo-dark.png" : "logo-light.png"}`;

  return (
    <header className="pointer-events-none fixed inset-x-0 top-0 z-40 px-3 pt-[max(0.75rem,env(safe-area-inset-top))] sm:px-6 sm:pt-3.5">
      <div
        className={cn(
          "frost-bar pointer-events-auto relative mx-auto flex h-[54px] max-w-[1680px] items-center justify-between gap-2 rounded-full px-3 transition-[max-width] duration-700 ease-[cubic-bezier(0.22,1,0.36,1)] will-change-[max-width] sm:gap-3 sm:px-4",
          condensed && "max-w-[1120px]",
        )}
      >
        {/* Left: User Logo + Brand Wordmark ONLY */}
        <button
          type="button"
          aria-label="Lumen 首页"
          onClick={() => setActiveView("all")}
          className="group flex shrink-0 items-center gap-2.5 pl-1 pr-2 cursor-pointer"
        >
          <img
            src={logoSrc}
            alt=""
            className="h-7 w-7 rounded-[6px] object-contain transition-transform duration-300 group-hover:scale-105"
          />
          <span className="font-brand text-[16px] font-semibold tracking-tight text-foreground">
            Lumen
          </span>
        </button>

        {/* Center: Translucent Frosted Nav Pill Track (NO pure black background!) */}
        <nav
          aria-label="主导航"
          className={cn(
            "frost-track hidden h-9 items-center gap-0.5 rounded-full p-[3px] lg:flex",
            (!searchOpen || !condensed) &&
              "xl:absolute xl:left-1/2 xl:top-1/2 xl:-translate-x-1/2 xl:-translate-y-1/2",
          )}
        >
          {navItems.map((item) => {
            const active = activeView === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => setActiveView(item.id)}
                className={cn(
                  "relative flex h-full items-center rounded-full px-4 text-[13px] transition-colors cursor-pointer",
                  active
                    ? "font-semibold text-[#080808]"
                    : "font-normal text-foreground/72 hover:bg-[#DADADB]/12 hover:text-foreground",
                )}
              >
                {active && (
                  <motion.span
                    layoutId="lumen-nav-pill"
                    transition={{ type: "spring", stiffness: 440, damping: 34 }}
                    className="absolute inset-0 rounded-full bg-[#DADADB] shadow-[0_2px_10px_rgba(218,218,219,0.28)]"
                  />
                )}
                <span className="relative z-10">{item.label}</span>
              </button>
            );
          })}
        </nav>

        {/* Right Controls */}
        <div className="flex min-w-0 items-center justify-end gap-1 sm:gap-2">
          {/* Search (desktop): icon expands an inline field to its left */}
          <div ref={searchAreaRef} className="hidden items-center lg:flex">
            {searchOpen && (
              <div className="flex items-center">
                <input
                  ref={desktopSearchInputRef}
                  id="lumen-desktop-search"
                  type="text"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  onKeyDown={(event) => {
                    if (event.key === "Escape") setSearchOpen(false);
                  }}
                  placeholder="搜索"
                  aria-label="搜索作品"
                  autoComplete="off"
                  className="h-8.5 w-28 bg-transparent px-2 text-xs text-foreground placeholder:text-muted-foreground focus:outline-none min-[1440px]:w-40 2xl:w-52"
                />
                {searchQuery && (
                  <button
                    type="button"
                    aria-label="清空搜索"
                    onClick={() => setSearchQuery("")}
                    className="mr-1 shrink-0 text-muted-foreground hover:text-foreground cursor-pointer"
                  >
                    <X className="h-3.5 w-3.5" />
                  </button>
                )}
              </div>
            )}
            <button
              type="button"
              aria-label="搜索"
              title="搜索"
              aria-expanded={searchOpen}
              aria-controls="lumen-desktop-search"
              onClick={() => setSearchOpen((open) => !open)}
              className="frost-pill flex h-8.5 w-8.5 items-center justify-center rounded-full text-foreground/90 cursor-pointer"
            >
              <Search className="h-3.5 w-3.5" />
            </button>
          </div>

          {/* Grid Density Switcher (S / M / L) — both Studio and Showcase */}
          {hasItems && (
            <fieldset
              aria-label="图片视图大小"
              className="frost-track hidden h-8.5 items-center gap-0.5 rounded-full p-[3px] lg:flex"
            >
              {densityOptions.map((opt) => {
                const active = gridDensity === opt.id;
                return (
                  <button
                    key={opt.id}
                    type="button"
                    title={opt.title}
                    aria-pressed={active}
                    onClick={() => setGridDensity(opt.id)}
                    className={cn(
                      "relative flex h-full w-7 items-center justify-center rounded-full font-mono text-[11px] transition-colors cursor-pointer",
                      active
                        ? "font-semibold text-[#080808]"
                        : "text-foreground/70 hover:text-foreground",
                    )}
                  >
                    {active && (
                      <motion.span
                        layoutId="lumen-density-pill"
                        transition={{ type: "spring", stiffness: 460, damping: 34 }}
                        className="absolute inset-0 rounded-full bg-[#DADADB]"
                      />
                    )}
                    <span className="relative z-10">{opt.label}</span>
                  </button>
                );
              })}
            </fieldset>
          )}

          {/* Filters Popover — studio only */}
          {hasItems && !IS_SHOWCASE_MODE && (
            <Popover>
              <PopoverTrigger asChild>
                <button
                  type="button"
                  aria-label="筛选作品"
                  title="筛选"
                  className={cn(
                    "frost-pill flex h-8.5 w-8.5 items-center justify-center gap-1.5 rounded-full text-xs text-foreground/90 cursor-pointer",
                    hasFilters && "border-[#47C86D]/60",
                  )}
                >
                  <SlidersHorizontal className="h-3.5 w-3.5" />
                  {hasFilters && <span className="h-1.5 w-1.5 rounded-full bg-[#47C86D]" />}
                </button>
              </PopoverTrigger>
              <PopoverContent align="end" className="w-[min(20rem,calc(100vw-1.5rem))] space-y-3.5">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-medium text-foreground">
                    筛选与排序（共 {totalFiltered} 件）
                  </span>
                  {hasFilters && (
                    <button
                      type="button"
                      onClick={() => {
                        setFilterProvider("all");
                        setFilterModel("all");
                        setFilterDate("all");
                      }}
                      className="text-xs text-[#47C86D] hover:underline cursor-pointer"
                    >
                      重置
                    </button>
                  )}
                </div>

                <div className="space-y-1.5">
                  <div className="text-[11px] text-muted-foreground">模型提供商</div>
                  <select
                    value={filterProvider}
                    onChange={(e) => setFilterProvider(e.target.value as ProviderId | "all")}
                    aria-label="按模型提供商筛选"
                    className="h-8.5 w-full rounded-xl border border-border bg-surface-elevated px-2.5 text-xs text-foreground outline-none"
                  >
                    <option value="all">全部提供商</option>
                    {(Object.keys(PROVIDER_META) as ProviderId[]).map((pid) => (
                      <option key={pid} value={pid}>
                        {PROVIDER_META[pid].name}
                      </option>
                    ))}
                  </select>
                </div>

                <div className="space-y-1.5">
                  <div className="text-[11px] text-muted-foreground">模型</div>
                  <select
                    value={filterModel}
                    onChange={(e) => setFilterModel(e.target.value)}
                    aria-label="按模型筛选"
                    className="h-8.5 w-full rounded-xl border border-border bg-surface-elevated px-2.5 font-mono text-xs text-foreground outline-none"
                  >
                    <option value="all">全部模型</option>
                    {modelOptions.map((m) => (
                      <option key={m} value={m}>
                        {formatModelDisplayName(m)}
                      </option>
                    ))}
                  </select>
                </div>

                <div className="grid grid-cols-2 gap-2">
                  <div className="space-y-1.5">
                    <div className="text-[11px] text-muted-foreground">创作时间</div>
                    <select
                      value={filterDate}
                      onChange={(e) => setFilterDate(e.target.value as DateFilter)}
                      aria-label="按创作时间筛选"
                      className="h-8.5 w-full rounded-xl border border-border bg-surface-elevated px-2 text-xs text-foreground outline-none"
                    >
                      <option value="all">全部时间</option>
                      <option value="today">今天</option>
                      <option value="week">近 7 天</option>
                      <option value="month">近 30 天</option>
                    </select>
                  </div>

                  <div className="space-y-1.5">
                    <div className="text-[11px] text-muted-foreground">排序</div>
                    <select
                      value={sortOrder}
                      onChange={(e) => setSortOrder(e.target.value as "newest" | "oldest")}
                      aria-label="排序方式"
                      className="h-8.5 w-full rounded-xl border border-border bg-surface-elevated px-2 text-xs text-foreground outline-none"
                    >
                      <option value="newest">最新创作</option>
                      <option value="oldest">最早创作</option>
                    </select>
                  </div>
                </div>
              </PopoverContent>
            </Popover>
          )}

          {!IS_SHOWCASE_MODE && (
            <>
              {hasItems && (
                <>
                  {/* Multi-Select & Batch Export ZIP */}
                  <button
                    type="button"
                    onClick={() => toggleSelectMode()}
                    aria-label={selectMode ? "退出选择" : "选择"}
                    aria-pressed={selectMode}
                    title={selectMode ? "退出选择" : "选择"}
                    className={cn(
                      "frost-pill flex h-8.5 w-8.5 items-center justify-center rounded-full text-xs cursor-pointer",
                      selectMode ? "bg-[#DADADB] text-[#080808] font-medium" : "text-foreground/90",
                    )}
                  >
                    <CheckSquare className="h-3.5 w-3.5" />
                  </button>

                  {selectMode && selectedIds.length > 0 && (
                    <Button
                      variant="accent"
                      size="sm"
                      onClick={onExportSelected}
                      aria-label="导出所选作品 ZIP"
                      className="px-2.5 sm:px-3"
                    >
                      <Download className="h-3.5 w-3.5" />
                      <span className="hidden sm:inline">导出 ZIP</span>
                    </Button>
                  )}

                  {/* Live Task Queue Capsule (Frosted white + single surgical #47C86D pulse dot!) */}
                  <button
                    type="button"
                    onClick={() => setTasksDrawerOpen(true)}
                    aria-label="任务队列"
                    title="队列"
                    className="frost-pill flex h-8.5 w-8.5 items-center justify-center rounded-full text-foreground/90 cursor-pointer"
                  >
                    <span
                      className={cn(
                        "h-2 w-2 rounded-full",
                        activeTaskCount > 0
                          ? "animate-pulse bg-[#47C86D] shadow-[0_0_8px_#47C86D]"
                          : "bg-[#DADADB]/45",
                      )}
                    />
                  </button>
                </>
              )}

              {/* Settings Modal Button */}
              <button
                type="button"
                aria-label="设置"
                title="设置"
                onClick={() => setSettingsOpen(true)}
                className="frost-pill flex h-8.5 w-8.5 items-center justify-center rounded-full text-foreground/90 cursor-pointer"
              >
                <Settings className="h-3.5 w-3.5" />
              </button>
            </>
          )}

          {IS_SHOWCASE_MODE && (
            <a
              href="https://github.com/itsaxon/lumen-studio"
              target="_blank"
              rel="noreferrer"
              aria-label="GitHub 仓库"
              title="GitHub 仓库"
              className="frost-pill hidden h-8.5 w-8.5 items-center justify-center rounded-full text-foreground/90 lg:flex"
            >
              <Github className="h-3.5 w-3.5" />
            </a>
          )}

          {/* Theme Toggle */}
          <button
            type="button"
            aria-label="切换主题"
            title="切换主题"
            onClick={handleToggleTheme}
            className="frost-pill hidden h-8.5 w-8.5 items-center justify-center rounded-full text-foreground/90 cursor-pointer lg:flex"
          >
            {theme === "dark" ? <Sun className="h-3.5 w-3.5" /> : <Moon className="h-3.5 w-3.5" />}
          </button>
        </div>

        {/* Mobile menu */}
        <Popover open={mobileMenuOpen} onOpenChange={setMobileMenuOpen}>
          <PopoverTrigger asChild>
            <button
              type="button"
              aria-label="打开菜单"
              title="菜单"
              className="frost-pill flex h-8.5 w-8.5 shrink-0 items-center justify-center rounded-full text-foreground/90 cursor-pointer lg:hidden"
            >
              <Menu className="h-4 w-4" />
            </button>
          </PopoverTrigger>
          <PopoverContent
            align="end"
            data-lenis-prevent
            className="max-h-[min(78dvh,40rem)] w-[min(22rem,calc(100vw-1.5rem))] space-y-4 overflow-y-auto overscroll-contain p-4"
          >
            <div className="space-y-2">
              <div className="text-[11px] font-medium text-muted-foreground">浏览</div>
              <div className="flex flex-wrap gap-1.5">
                {navItems.map((item) => {
                  const active = activeView === item.id;
                  return (
                    <button
                      key={item.id}
                      type="button"
                      onClick={() => {
                        setActiveView(item.id);
                        setMobileMenuOpen(false);
                      }}
                      className={cn(
                        "rounded-full border px-3.5 py-1.5 text-xs transition-colors cursor-pointer",
                        active
                          ? "border-[#DADADB] bg-[#DADADB] font-semibold text-[#080808]"
                          : "border-border text-foreground/75 hover:bg-[#DADADB]/10",
                      )}
                    >
                      {item.label}
                    </button>
                  );
                })}
              </div>
            </div>

            {hasItems && (
              <div className="space-y-2">
                <div className="text-[11px] font-medium text-muted-foreground">视图大小</div>
                <fieldset aria-label="图片视图大小" className="flex flex-wrap gap-1.5">
                  {densityOptions.map((opt) => {
                    const active = gridDensity === opt.id;
                    return (
                      <button
                        key={opt.id}
                        type="button"
                        title={opt.title}
                        aria-pressed={active}
                        onClick={() => {
                          setGridDensity(opt.id);
                          setMobileMenuOpen(false);
                        }}
                        className={cn(
                          "rounded-full border px-3.5 py-1.5 font-mono text-xs transition-colors cursor-pointer",
                          active
                            ? "border-[#DADADB] bg-[#DADADB] font-semibold text-[#080808]"
                            : "border-border text-foreground/75 hover:bg-[#DADADB]/10",
                        )}
                      >
                        {opt.label}
                      </button>
                    );
                  })}
                </fieldset>
              </div>
            )}
            <div className="flex flex-wrap items-center gap-2 border-t border-border pt-3">
              <button
                type="button"
                aria-label="搜索"
                title="搜索"
                onClick={() => {
                  setMobileMenuOpen(false);
                  setMobileSearchOpen(true);
                }}
                className="frost-pill flex h-8.5 w-8.5 items-center justify-center rounded-full text-foreground/90 cursor-pointer"
              >
                <Search className="h-3.5 w-3.5" />
              </button>
              {IS_SHOWCASE_MODE && (
                <a
                  href="https://github.com/itsaxon/lumen-studio"
                  target="_blank"
                  rel="noreferrer"
                  className="frost-pill inline-flex h-8.5 items-center gap-1.5 rounded-full px-3 text-xs font-medium text-foreground"
                >
                  <Github className="h-3.5 w-3.5" />
                  GitHub 仓库
                </a>
              )}
              <button
                type="button"
                aria-label="切换主题"
                onClick={() => {
                  setMobileMenuOpen(false);
                  handleToggleTheme();
                }}
                className="frost-pill inline-flex h-8.5 items-center gap-1.5 rounded-full px-3 text-xs text-foreground cursor-pointer"
              >
                {theme === "dark" ? (
                  <Sun className="h-3.5 w-3.5" />
                ) : (
                  <Moon className="h-3.5 w-3.5" />
                )}
                <span>{theme === "dark" ? "浅色主题" : "深色主题"}</span>
              </button>
            </div>
          </PopoverContent>
        </Popover>
      </div>

      {/* Mobile search row (opened from the mobile menu) */}
      {mobileSearchOpen && (
        <div
          id="lumen-mobile-search"
          className="frost-bar pointer-events-auto mx-auto mt-2 flex h-10 max-w-[1680px] items-center gap-2 rounded-full px-3.5 lg:hidden"
        >
          <Search className="h-3.5 w-3.5 shrink-0 text-muted-foreground" aria-hidden="true" />
          <input
            ref={mobileSearchInputRef}
            type="text"
            inputMode="search"
            enterKeyHint="search"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="搜索"
            aria-label="搜索作品"
            className="h-full w-full bg-transparent text-base text-foreground placeholder:text-muted-foreground focus:outline-none lg:text-sm"
          />
          {searchQuery && (
            <button
              type="button"
              aria-label="清空搜索"
              onClick={() => setSearchQuery("")}
              className="shrink-0 text-muted-foreground hover:text-foreground cursor-pointer"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          )}
          <button
            type="button"
            aria-label="收起搜索"
            onClick={() => setMobileSearchOpen(false)}
            className="shrink-0 text-muted-foreground hover:text-foreground cursor-pointer"
          >
            <X className="h-4 w-4" />
          </button>
        </div>
      )}
    </header>
  );
}

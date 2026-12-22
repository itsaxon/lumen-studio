import "@testing-library/jest-dom/vitest";

// jsdom lacks matchMedia; motion's useReducedMotion needs it. motion caches the
// result in a module-level singleton and only refreshes it on a "change" event,
// so the stub exposes dynamic `matches` plus a notifier tests can call after
// flipping globalThis.__LUMEN_REDUCED_MOTION__.
const changeListeners = new Set<(e: unknown) => void>();
(globalThis as Record<string, unknown>).__LUMEN_NOTIFY_MQ_CHANGE__ = () => {
  for (const fn of changeListeners) fn({ type: "change" });
};

if (typeof window !== "undefined" && !window.matchMedia) {
  Object.defineProperty(window, "matchMedia", {
    writable: true,
    value: (query: string) => ({
      get matches() {
        return query.includes("prefers-reduced-motion")
          ? (globalThis as Record<string, unknown>).__LUMEN_REDUCED_MOTION__ === true
          : false;
      },
      media: query,
      onchange: null,
      addListener: () => {},
      removeListener: () => {},
      addEventListener: (type: string, fn: (e: unknown) => void) => {
        if (type === "change") changeListeners.add(fn);
      },
      removeEventListener: (type: string, fn: (e: unknown) => void) => {
        if (type === "change") changeListeners.delete(fn);
      },
      dispatchEvent: () => false,
    }),
  });
}

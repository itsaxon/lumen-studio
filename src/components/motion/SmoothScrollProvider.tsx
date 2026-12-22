import Lenis from "lenis";
import { type ReactNode, useEffect } from "react";
import { useStudioStore } from "@/store/useStudioStore";

export function SmoothScrollProvider({ children }: { children: ReactNode }) {
  const modalOpen = useStudioStore(
    (s) => Boolean(s.selectedItemId) || s.settingsOpen || s.tasksDrawerOpen,
  );

  useEffect(() => {
    const reduced = window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;
    if (reduced) return;

    const lenis = new Lenis({
      duration: 1.05,
      easing: (t) => Math.min(1, 1.001 - 2 ** (-10 * t)),
      smoothWheel: true,
      touchMultiplier: 1.5,
    });

    if (modalOpen) {
      lenis.stop();
    }

    let rafId = 0;
    const raf = (time: number) => {
      lenis.raf(time);
      rafId = requestAnimationFrame(raf);
    };
    rafId = requestAnimationFrame(raf);

    return () => {
      cancelAnimationFrame(rafId);
      lenis.destroy();
    };
  }, [modalOpen]);

  return <>{children}</>;
}

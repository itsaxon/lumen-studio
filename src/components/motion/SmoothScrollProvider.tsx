import Lenis from "lenis";
import { type ReactNode, useEffect, useRef } from "react";
import { useStudioStore } from "@/store/useStudioStore";

export function SmoothScrollProvider({
  children,
  extraLocked = false,
}: {
  children: ReactNode;
  /** Additional lock sources not tracked in the store (e.g. confirm dialogs). */
  extraLocked?: boolean;
}) {
  const storeLocked = useStudioStore(
    (s) => Boolean(s.selectedItemId) || s.settingsOpen || s.tasksDrawerOpen,
  );
  const modalOpen = storeLocked || extraLocked;
  const lenisRef = useRef<Lenis | null>(null);

  useEffect(() => {
    const reduced = window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;
    // Touch devices use native momentum scrolling — Lenis only adds latency and fights iOS Safari.
    const coarse = window.matchMedia?.("(hover: none), (pointer: coarse)").matches;
    if (reduced || coarse) return;

    const lenis = new Lenis({
      duration: 1.05,
      easing: (t) => Math.min(1, 1.001 - 2 ** (-10 * t)),
      smoothWheel: true,
      syncTouch: false,
      touchMultiplier: 1,
    });
    lenisRef.current = lenis;

    let rafId = 0;
    const raf = (time: number) => {
      lenis.raf(time);
      rafId = requestAnimationFrame(raf);
    };
    rafId = requestAnimationFrame(raf);

    return () => {
      cancelAnimationFrame(rafId);
      lenis.destroy();
      lenisRef.current = null;
    };
  }, []);

  useEffect(() => {
    const lenis = lenisRef.current;
    if (!lenis) return;
    if (modalOpen) lenis.stop();
    else lenis.start();
  }, [modalOpen]);

  return <>{children}</>;
}

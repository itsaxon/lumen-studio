import { useLayoutEffect, useRef } from "react";
import { cn } from "@/lib/utils";

interface DotMatrixWordmarkProps {
  text: string;
  className?: string;
}

const PRINT_DURATION_MS = 1400;
const FONT_STACK = '"Geist", "Inter", "Helvetica Neue", Arial, sans-serif';
const TAU = Math.PI * 2;

function clamp(value: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, value));
}

/**
 * Halftone wordmark that prints in from the left and parts around the cursor.
 * The dot-type interaction is adapted from the REAL MEDIA home page.
 */
export function DotMatrixWordmark({ text, className }: DotMatrixWordmarkProps) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);

  useLayoutEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;

    const reducedQuery = window.matchMedia?.("(prefers-reduced-motion: reduce)");
    const fineQuery = window.matchMedia?.("(hover: hover) and (pointer: fine)");
    let reducedMotion = reducedQuery?.matches ?? false;
    let finePointer = fineQuery?.matches ?? false;

    let width = 0;
    let height = 0;
    let dpr = 1;
    let step = 6;
    let baseRadius = 2;
    let dotCount = 0;
    let dotX: Float32Array | null = null;
    let dotY: Float32Array | null = null;
    let offsetX: Float32Array | null = null;
    let offsetY: Float32Array | null = null;
    let dotScale: Float32Array | null = null;
    let seed: Float32Array | null = null;
    let fillColor = "#f2f2f3";
    let built = false;
    let startedAt = 0;
    let rafId = 0;
    let onScreen = true;
    const pointer = { x: -100000, y: -100000 };

    const stop = () => {
      if (rafId) cancelAnimationFrame(rafId);
      rafId = 0;
    };

    const frame = (now: number) => {
      rafId = 0;
      if (!built || !onScreen) return;
      if (!dotX || !dotY || !offsetX || !offsetY || !dotScale || !seed) return;

      const progress = reducedMotion ? 2 : (now - startedAt) / PRINT_DURATION_MS;
      const reach = step * 15;
      let moving = !reducedMotion && progress < 1.25;

      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctx.clearRect(0, 0, width, height);
      ctx.fillStyle = fillColor;
      ctx.beginPath();

      for (let i = 0; i < dotCount; i++) {
        const x = dotX[i]!;
        const y = dotY[i]!;
        const show = reducedMotion
          ? 1
          : clamp((progress - (x / width) * 0.75 - seed[i]! * 0.25) * 6, 0, 1);
        if (show <= 0) continue;

        let targetX = 0;
        let targetY = 0;
        let targetScale = 1;
        if (!reducedMotion && finePointer) {
          const dx = x - pointer.x;
          const dy = y - pointer.y;
          const distance = Math.hypot(dx, dy);
          if (distance < reach) {
            const force = (1 - distance / reach) ** 2;
            targetX = (dx / (distance || 1)) * force * reach * 0.45;
            targetY = (dy / (distance || 1)) * force * reach * 0.45;
            targetScale = 1 - force * 0.65;
          }
        }

        const prevX = offsetX[i]!;
        const prevY = offsetY[i]!;
        const prevScale = dotScale[i]!;
        const nextX = prevX + (targetX - prevX) * 0.16;
        const nextY = prevY + (targetY - prevY) * 0.16;
        const nextScale = prevScale + (targetScale - prevScale) * 0.16;
        offsetX[i] = nextX;
        offsetY[i] = nextY;
        dotScale[i] = nextScale;

        if (
          Math.abs(targetX - nextX) > 0.05 ||
          Math.abs(targetY - nextY) > 0.05 ||
          Math.abs(targetScale - nextScale) > 0.005
        ) {
          moving = true;
        }

        const radius = baseRadius * nextScale * show;
        if (radius <= 0.05) continue;
        const cx = x + nextX;
        const cy = y + nextY;
        ctx.moveTo(cx + radius, cy);
        ctx.arc(cx, cy, radius, 0, TAU);
      }

      ctx.fill();
      if (moving) rafId = requestAnimationFrame(frame);
    };

    const kick = () => {
      if (!built || rafId) return;
      rafId = requestAnimationFrame(frame);
    };

    const rebuild = (): boolean => {
      const nextWidth = Math.floor(canvas.clientWidth);
      if (!nextWidth) return false;

      const measure = document.createElement("canvas").getContext("2d");
      if (!measure) return false;

      // Measure at 100px, then scale the word to fill the available row.
      measure.font = `600 100px ${FONT_STACK}`;
      measure.letterSpacing = "-2px";
      const naturalWidth = measure.measureText(text).width || 100;
      const fontSize = (100 * nextWidth) / naturalWidth;
      const nextHeight = Math.max(1, Math.ceil(fontSize * 0.74));

      measure.canvas.width = nextWidth;
      measure.canvas.height = nextHeight;
      measure.font = `600 ${fontSize}px ${FONT_STACK}`;
      measure.letterSpacing = `${-fontSize * 0.02}px`;
      measure.fillStyle = "#ffffff";
      measure.fillText(text, 0, nextHeight - 1);
      const pixels = measure.getImageData(0, 0, nextWidth, nextHeight).data;

      const nextStep = clamp(fontSize / 24, 4, 10);
      const points: number[] = [];
      for (let y = nextStep / 2; y < nextHeight; y += nextStep) {
        for (let x = nextStep / 2; x < nextWidth; x += nextStep) {
          const alpha = pixels[(Math.floor(y) * nextWidth + Math.floor(x)) * 4 + 3] ?? 0;
          if (alpha > 120) points.push(x, y);
        }
      }
      if (points.length === 0) return false;

      // Glyph side bearings and font metrics can leave the ink slightly off-center.
      // Centre the sampled dot bounds explicitly on both axes.
      let minPointX = nextWidth;
      let maxPointX = 0;
      let minPointY = nextHeight;
      let maxPointY = 0;
      for (let i = 0; i < points.length; i += 2) {
        const px = points[i]!;
        const py = points[i + 1]!;
        minPointX = Math.min(minPointX, px);
        maxPointX = Math.max(maxPointX, px);
        minPointY = Math.min(minPointY, py);
        maxPointY = Math.max(maxPointY, py);
      }
      const centerShiftX = (minPointX + maxPointX) / 2 - nextWidth / 2;
      const centerShiftY = (minPointY + maxPointY) / 2 - nextHeight / 2;

      const nextCount = points.length / 2;
      const nextX = new Float32Array(nextCount);
      const nextY = new Float32Array(nextCount);
      const nextOffsetX = new Float32Array(nextCount);
      const nextOffsetY = new Float32Array(nextCount);
      const nextScale = new Float32Array(nextCount).fill(1);
      const nextSeed = new Float32Array(nextCount);
      for (let i = 0; i < nextCount; i++) {
        nextX[i] = points[i * 2]! - centerShiftX;
        nextY[i] = points[i * 2 + 1]! - centerShiftY;
        nextSeed[i] = Math.random();
      }

      const nextDpr = Math.min(window.devicePixelRatio || 1, 2);
      dotCount = nextCount;
      dotX = nextX;
      dotY = nextY;
      offsetX = nextOffsetX;
      offsetY = nextOffsetY;
      dotScale = nextScale;
      seed = nextSeed;
      width = nextWidth;
      height = nextHeight;
      dpr = nextDpr;
      step = nextStep;
      baseRadius = nextStep * 0.38;
      fillColor = getComputedStyle(canvas).color;

      canvas.width = Math.round(nextWidth * nextDpr);
      canvas.height = Math.round(nextHeight * nextDpr);
      canvas.style.height = `${nextHeight}px`;

      if (!built) startedAt = performance.now();
      built = true;
      kick();
      return true;
    };

    const onPointerMove = (event: PointerEvent) => {
      if (!built || reducedMotion || !finePointer || event.buttons !== 0) return;
      const rect = canvas.getBoundingClientRect();
      pointer.x = event.clientX - rect.left;
      pointer.y = event.clientY - rect.top;
      kick();
    };

    const resetPointer = () => {
      pointer.x = -100000;
      pointer.y = -100000;
      kick();
    };

    const onPointerDown = (event: PointerEvent) => {
      if (!built) return;
      const rect = canvas.getBoundingClientRect();
      if (
        event.clientX < rect.left ||
        event.clientX > rect.right ||
        event.clientY < rect.top ||
        event.clientY > rect.bottom
      ) {
        return;
      }
      // A click should not leave a permanent hole in the wordmark.
      pointer.x = -100000;
      pointer.y = -100000;
      offsetX?.fill(0);
      offsetY?.fill(0);
      dotScale?.fill(1);
      kick();
    };

    const onReducedMotionChange = () => {
      reducedMotion = reducedQuery?.matches ?? false;
      if (reducedMotion) {
        stop();
        offsetX?.fill(0);
        offsetY?.fill(0);
        dotScale?.fill(1);
        pointer.x = -100000;
        pointer.y = -100000;
      } else {
        startedAt = performance.now();
      }
      kick();
    };

    const onFinePointerChange = () => {
      finePointer = fineQuery?.matches ?? false;
      if (!finePointer) resetPointer();
    };

    window.addEventListener("pointermove", onPointerMove, { passive: true });
    window.addEventListener("pointerdown", onPointerDown);
    document.documentElement.addEventListener("pointerleave", resetPointer);
    window.addEventListener("blur", resetPointer);
    reducedQuery?.addEventListener("change", onReducedMotionChange);
    fineQuery?.addEventListener("change", onFinePointerChange);

    let resizeObserver: ResizeObserver | null = null;
    if (typeof ResizeObserver !== "undefined") {
      resizeObserver = new ResizeObserver(() => {
        if (!built) {
          if (canvas.clientWidth) rebuild();
          return;
        }
        if (Math.floor(canvas.clientWidth) === width) return;
        rebuild();
      });
      resizeObserver.observe(canvas);
    }

    let intersectionObserver: IntersectionObserver | null = null;
    if (typeof IntersectionObserver !== "undefined") {
      intersectionObserver = new IntersectionObserver(
        (entries) => {
          onScreen = entries[0]?.isIntersecting ?? true;
          if (onScreen) kick();
        },
        { threshold: 0 },
      );
      intersectionObserver.observe(canvas);
    }

    const colorObserver = new MutationObserver(() => {
      if (!built) return;
      const nextColor = getComputedStyle(canvas).color;
      if (nextColor === fillColor) return;
      fillColor = nextColor;
      kick();
    });
    colorObserver.observe(document.documentElement, {
      attributes: true,
      attributeFilter: ["class"],
    });

    let cancelled = false;
    rebuild();
    void document.fonts?.ready.then(() => {
      if (cancelled || !canvas.clientWidth) return;
      rebuild();
    });

    return () => {
      cancelled = true;
      stop();
      resizeObserver?.disconnect();
      intersectionObserver?.disconnect();
      colorObserver.disconnect();
      window.removeEventListener("pointermove", onPointerMove);
      window.removeEventListener("pointerdown", onPointerDown);
      document.documentElement.removeEventListener("pointerleave", resetPointer);
      window.removeEventListener("blur", resetPointer);
      reducedQuery?.removeEventListener("change", onReducedMotionChange);
      fineQuery?.removeEventListener("change", onFinePointerChange);
    };
  }, [text]);

  return (
    <span aria-hidden="true" className={cn("block", className)}>
      <canvas ref={canvasRef} className="block h-auto w-full" />
    </span>
  );
}

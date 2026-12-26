import { motion, useMotionValue, useReducedMotion, useSpring } from "motion/react";
import {
  type KeyboardEvent,
  type MouseEvent,
  type PointerEvent,
  type ReactNode,
  useEffect,
  useRef,
} from "react";
import { cn } from "@/lib/utils";

interface TiltCardProps {
  children: ReactNode;
  className?: string;
  maxTilt?: number;
  disableTilt?: boolean;
  onClick?: (e?: MouseEvent<HTMLDivElement>) => void;
  "aria-label"?: string;
  "aria-pressed"?: boolean;
}

/**
 * 3D tilt wrapper. When onClick is provided the card is a real keyboard
 * target (role=button, tabIndex, Enter/Space) with a neutral white focus ring.
 * Pointer work is rAF-throttled and the bounding rect is cached on enter to
 * avoid per-move forced layout.
 */
export function TiltCard({
  children,
  className,
  maxTilt = 6,
  disableTilt = false,
  onClick,
  "aria-label": ariaLabel,
  "aria-pressed": ariaPressed,
}: TiltCardProps) {
  const ref = useRef<HTMLDivElement | null>(null);
  const reduced = useReducedMotion();
  const rectRef = useRef<DOMRect | null>(null);
  const frameRef = useRef(0);
  const pendingRef = useRef<{ x: number; y: number } | null>(null);

  const rawRotateX = useMotionValue(0);
  const rawRotateY = useMotionValue(0);

  const rotateX = useSpring(rawRotateX, { stiffness: 260, damping: 24 });
  const rotateY = useSpring(rawRotateY, { stiffness: 260, damping: 24 });

  useEffect(() => () => cancelAnimationFrame(frameRef.current), []);

  useEffect(() => {
    if (!disableTilt) return;
    rawRotateX.set(0);
    rawRotateY.set(0);
  }, [disableTilt, rawRotateX, rawRotateY]);

  const handleEnter = (e: PointerEvent<HTMLDivElement>) => {
    if (disableTilt) return;
    if (e.pointerType === "mouse") {
      rectRef.current = ref.current?.getBoundingClientRect() ?? null;
    }
  };

  const handleMove = (e: PointerEvent<HTMLDivElement>) => {
    if (reduced || disableTilt || e.pointerType !== "mouse") return;
    const rect = rectRef.current ?? ref.current?.getBoundingClientRect();
    if (!rect || rect.width === 0 || rect.height === 0) return;
    pendingRef.current = {
      x: (0.5 - (e.clientY - rect.top) / rect.height) * maxTilt * 2,
      y: ((e.clientX - rect.left) / rect.width - 0.5) * maxTilt * 2,
    };
    if (!frameRef.current) {
      frameRef.current = requestAnimationFrame(() => {
        frameRef.current = 0;
        const p = pendingRef.current;
        if (p) {
          rawRotateX.set(p.x);
          rawRotateY.set(p.y);
        }
      });
    }
  };

  const handleLeave = () => {
    rectRef.current = null;
    pendingRef.current = null;
    if (frameRef.current) {
      cancelAnimationFrame(frameRef.current);
      frameRef.current = 0;
    }
    rawRotateX.set(0);
    rawRotateY.set(0);
  };

  const handleKeyDown = (e: KeyboardEvent<HTMLDivElement>) => {
    if (!onClick) return;
    if (e.key === "Enter" || e.key === " ") {
      e.preventDefault();
      onClick();
    }
  };

  return (
    <motion.div
      ref={ref}
      role={onClick ? "button" : undefined}
      tabIndex={onClick ? 0 : undefined}
      aria-label={ariaLabel}
      aria-pressed={ariaPressed}
      onClick={onClick}
      onKeyDown={onClick ? handleKeyDown : undefined}
      onPointerEnter={handleEnter}
      onPointerMove={handleMove}
      onPointerLeave={handleLeave}
      style={
        reduced
          ? undefined
          : {
              rotateX,
              rotateY,
              transformPerspective: 900,
              transformStyle: "preserve-3d",
            }
      }
      className={cn(
        "relative",
        onClick &&
          "cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white/70",
        className,
      )}
    >
      {children}
    </motion.div>
  );
}

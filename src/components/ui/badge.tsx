import type { HTMLAttributes } from "react";
import { cn } from "@/lib/utils";

export function Badge({
  className,
  variant = "default",
  ...props
}: HTMLAttributes<HTMLSpanElement> & {
  variant?: "default" | "accent" | "success" | "warning" | "danger" | "glass";
}) {
  const styles = {
    default: "bg-[#DADADB]/14 text-foreground/85 border-[#DADADB]/24",
    accent: "bg-[#47C86D]/16 text-[#47C86D] border-[#47C86D]/40",
    success: "bg-[#47C86D]/16 text-[#47C86D] border-[#47C86D]/40",
    warning: "bg-amber-400/14 text-amber-300 border-amber-400/35",
    danger: "bg-rose-500/16 text-rose-300 border-rose-400/35",
    glass:
      "bg-gradient-to-br from-[#DADADB]/26 to-[#DADADB]/12 text-[#F4F4F5] border-[#DADADB]/32 backdrop-blur-xl shadow-[inset_0_1px_0_rgba(255,255,255,0.28)]",
  };

  return (
    <span
      className={cn(
        "inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-[11px] font-medium leading-none tracking-tight",
        styles[variant],
        className,
      )}
      {...props}
    />
  );
}

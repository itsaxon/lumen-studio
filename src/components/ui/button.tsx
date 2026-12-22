import { Slot } from "@radix-ui/react-slot";
import { cva, type VariantProps } from "class-variance-authority";
import type { ButtonHTMLAttributes } from "react";
import { cn } from "@/lib/utils";

const buttonVariants = cva(
  "inline-flex items-center justify-center gap-2 whitespace-nowrap rounded-full text-sm font-medium transition-all duration-200 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring disabled:pointer-events-none disabled:opacity-45 cursor-pointer select-none",
  {
    variants: {
      variant: {
        default:
          "bg-[#DADADB] text-[#080808] hover:bg-[#EFEFF0] shadow-[inset_0_1px_0_rgba(255,255,255,0.6)] active:scale-[0.98] dark:bg-[#DADADB] dark:text-[#080808]",
        accent:
          "bg-[#47C86D] text-[#080808] font-semibold shadow-[0_6px_22px_rgba(71,200,109,0.34)] hover:brightness-105 hover:shadow-[0_8px_28px_rgba(71,200,109,0.48)] active:scale-[0.98]",
        frost: "frost-pill text-foreground hover:text-foreground active:scale-[0.98]",
        outline: "frost-pill text-foreground/90 hover:text-foreground active:scale-[0.98]",
        ghost: "text-muted-foreground hover:bg-[#DADADB]/14 hover:text-foreground",
        subtle: "bg-[#DADADB]/16 text-foreground hover:bg-[#DADADB]/24 border border-[#DADADB]/24",
        danger: "bg-rose-500/18 text-rose-300 hover:bg-rose-500/28 border border-rose-400/30",
      },
      size: {
        default: "h-9 px-4 py-2",
        sm: "h-8 px-3 text-xs",
        lg: "h-10.5 px-6 text-sm",
        icon: "h-9 w-9",
        "icon-sm": "h-8.5 w-8.5",
      },
    },
    defaultVariants: {
      variant: "default",
      size: "default",
    },
  },
);

export interface ButtonProps
  extends ButtonHTMLAttributes<HTMLButtonElement>,
    VariantProps<typeof buttonVariants> {
  asChild?: boolean;
}

export function Button({ className, variant, size, asChild = false, ...props }: ButtonProps) {
  const Comp = asChild ? Slot : "button";
  return <Comp className={cn(buttonVariants({ variant, size, className }))} {...props} />;
}

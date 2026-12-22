import * as DialogPrimitive from "@radix-ui/react-dialog";
import { X } from "lucide-react";
import { type ComponentProps, type MutableRefObject, useLayoutEffect, useRef } from "react";
import { cn } from "@/lib/utils";

export const Dialog = DialogPrimitive.Root;
export const DialogTrigger = DialogPrimitive.Trigger;
export const DialogClose = DialogPrimitive.Close;

/**
 * Radix Dialog restores focus to its <Trigger> on close, but these dialogs open
 * programmatically (no Trigger), so the default would drop focus to <body>.
 * Capture the opener element while the content mounts (before Radix moves focus
 * inward) and restore it on close.
 */
function CaptureOpener({ openerRef }: { openerRef: MutableRefObject<HTMLElement | null> }) {
  useLayoutEffect(() => {
    openerRef.current =
      document.activeElement instanceof HTMLElement ? document.activeElement : null;
  }, [openerRef]);
  return null;
}

export function DialogContent({
  className,
  children,
  hideClose = false,
  ...props
}: ComponentProps<typeof DialogPrimitive.Content> & { hideClose?: boolean }) {
  const openerRef = useRef<HTMLElement | null>(null);
  return (
    <DialogPrimitive.Portal>
      <DialogPrimitive.Overlay className="fixed inset-0 z-50 bg-[#050507]/82 transition-opacity" />
      <DialogPrimitive.Content
        data-lenis-prevent
        className={cn(
          "frost-panel fixed left-1/2 top-1/2 z-50 w-[min(94vw,45rem)] max-h-[min(88dvh,88vh)] -translate-x-1/2 -translate-y-1/2 overflow-y-auto overscroll-contain rounded-[22px] p-5 text-foreground outline-none sm:p-6",
          className,
        )}
        {...props}
        onCloseAutoFocus={(event) => {
          event.preventDefault();
          const opener = openerRef.current;
          if (opener?.isConnected) opener.focus({ preventScroll: true });
          props.onCloseAutoFocus?.(event);
        }}
      >
        <CaptureOpener openerRef={openerRef} />
        {children}
        {!hideClose && (
          <DialogPrimitive.Close className="frost-pill absolute right-5 top-5 flex h-8.5 w-8.5 items-center justify-center rounded-full text-foreground/80 hover:text-foreground cursor-pointer">
            <X className="h-4 w-4" />
            <span className="sr-only">关闭</span>
          </DialogPrimitive.Close>
        )}
      </DialogPrimitive.Content>
    </DialogPrimitive.Portal>
  );
}

export function DialogHeader({ className, ...props }: ComponentProps<"div">) {
  return <div className={cn("mb-5 flex flex-col gap-1", className)} {...props} />;
}

export function DialogTitle({ className, ...props }: ComponentProps<typeof DialogPrimitive.Title>) {
  return (
    <DialogPrimitive.Title
      className={cn("font-brand text-lg font-semibold tracking-tight text-foreground", className)}
      {...props}
    />
  );
}

export function DialogDescription({
  className,
  ...props
}: ComponentProps<typeof DialogPrimitive.Description>) {
  return (
    <DialogPrimitive.Description
      className={cn("text-xs leading-relaxed text-muted-foreground", className)}
      {...props}
    />
  );
}

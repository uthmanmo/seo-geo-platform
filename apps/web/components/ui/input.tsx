import type { InputHTMLAttributes } from "react";
import { cn } from "../../lib/cn";

// shadcn/ui style input (copied-in pattern, MIT). Prism border and radius tokens, violet focus
// ring. The text is at least 16px so mobile browsers do not zoom on focus.
export function Input({ className, ...props }: InputHTMLAttributes<HTMLInputElement>) {
  return (
    <input
      className={cn(
        "box-border h-11 font-[inherit] w-full rounded-prism-input border border-prism-border bg-prism-bg px-3 text-base text-prism-fg outline-offset-2 transition duration-200 ease-prism placeholder:text-prism-muted focus-visible:outline-2 focus-visible:outline-[var(--focus-ring)] motion-reduce:transition-none aria-[invalid=true]:border-prism-danger",
        className,
      )}
      {...props}
    />
  );
}

/** Label wrapper for a stacked field. */
export const FIELD_CLASS = "flex flex-col gap-1.5 text-sm font-medium text-prism-fg";

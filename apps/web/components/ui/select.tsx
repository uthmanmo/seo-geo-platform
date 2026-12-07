import type { SelectHTMLAttributes } from "react";
import { cn } from "../../lib/cn";

// Native select styled like Input. The browser keeps the menu, so keyboard and screen readers work.
export function Select({ className, ...props }: SelectHTMLAttributes<HTMLSelectElement>) {
  return (
    <select
      className={cn(
        "box-border h-11 font-[inherit] w-full rounded-prism-input border border-prism-border bg-prism-bg px-3 text-base text-prism-fg outline-offset-2 transition duration-200 ease-prism focus-visible:outline-2 focus-visible:outline-[var(--focus-ring)] motion-reduce:transition-none",
        className,
      )}
      {...props}
    />
  );
}

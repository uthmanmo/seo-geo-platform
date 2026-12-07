import type { HTMLAttributes, ReactNode } from "react";
import { cn } from "../../lib/cn";

/** Page frame: centred column with the page title. */
export function PageFrame({
  title,
  children,
  width = "3xl",
}: {
  title: string;
  children: ReactNode;
  width?: "2xl" | "3xl" | "5xl";
}) {
  const max = { "2xl": "max-w-2xl", "3xl": "max-w-3xl", "5xl": "max-w-5xl" }[width];
  return (
    <div className={cn("mx-auto flex w-full flex-col gap-6 text-prism-fg", max)}>
      <h1 className="text-2xl font-semibold">{title}</h1>
      {children}
    </div>
  );
}

/** A titled card section. `id` links the heading to the section for screen readers. */
export function Section({
  id,
  title,
  hint,
  children,
  className,
  ...rest
}: Omit<HTMLAttributes<HTMLElement>, "title"> & {
  id: string;
  title: string;
  hint?: string;
}) {
  return (
    <section
      aria-labelledby={`${id}-title`}
      className={cn(
        "flex flex-col gap-4 rounded-prism-card border border-prism-border bg-prism-bg p-5 shadow-prism-card sm:p-6",
        className,
      )}
      {...rest}
    >
      <div className="flex flex-col gap-1">
        <h2 id={`${id}-title`} className="text-lg font-semibold">
          {title}
        </h2>
        {hint === undefined ? null : <p className="text-sm text-prism-muted">{hint}</p>}
      </div>
      {children}
    </section>
  );
}

/** Inline message under a form: alert for errors, status for confirmations. */
export function Notice({ tone, children }: { tone: "error" | "ok"; children: ReactNode }) {
  return tone === "error" ? (
    <p role="alert" className="text-sm text-prism-danger">
      {children}
    </p>
  ) : (
    <p role="status" className="text-sm text-prism-accent">
      {children}
    </p>
  );
}

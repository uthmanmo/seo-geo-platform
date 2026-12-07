import type { HTMLAttributes } from "react";
import { cva, type VariantProps } from "class-variance-authority";
import { cn } from "../../lib/cn";

// Status pill. Text colours are the AA-safe tokens only: warn and accent-2 fail AA as
// text on white, so they are never used as a text colour here.
const badge = cva("inline-flex items-center rounded-prism-pill px-2.5 py-0.5 text-xs font-medium", {
  variants: {
    tone: {
      neutral: "bg-prism-track text-prism-muted",
      accent: "bg-prism-accent-soft text-prism-accent",
      danger: "bg-prism-track text-prism-danger",
    },
  },
  defaultVariants: { tone: "neutral" },
});

type BadgeVariants = VariantProps<typeof badge>;
export type BadgeProps = HTMLAttributes<HTMLSpanElement> & BadgeVariants;

export function Badge({ className, tone, ...props }: BadgeProps) {
  const merged = cn(badge({ tone }), className);
  return <span className={merged} {...props} />;
}

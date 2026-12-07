import type { ButtonHTMLAttributes, ReactNode } from "react";
import { Slot } from "@radix-ui/react-slot";
import { cva, type VariantProps } from "class-variance-authority";
import { cn } from "../../lib/cn";

// shadcn/ui style button (copied-in pattern, MIT). Primary is solid violet with white text: the
// gradient is for glow and decoration only (owner decision 2026-12-07), because white on the cyan
// end of the gradient fails WCAG AA. Logical properties only; press scale and transitions are
// off under prefers-reduced-motion.
const button = cva(
  "inline-flex items-center justify-center gap-2 font-[inherit] rounded-prism-pill font-medium whitespace-nowrap transition duration-200 ease-prism outline-offset-2 focus-visible:outline-2 focus-visible:outline-[var(--focus-ring)] active:scale-[0.96] motion-reduce:transition-none motion-reduce:active:scale-100 disabled:pointer-events-none disabled:opacity-50",
  {
    variants: {
      variant: {
        primary:
          "border border-transparent bg-prism-accent text-prism-on-accent hover:brightness-95",
        secondary: "border border-prism-border bg-prism-bg text-prism-fg hover:bg-prism-track",
        ghost: "border border-transparent text-prism-fg hover:bg-prism-track",
        danger:
          "border border-transparent bg-prism-danger text-prism-on-accent hover:brightness-95",
      },
      size: {
        sm: "h-9 px-4 text-sm",
        md: "h-11 px-6 text-base",
        lg: "h-12 px-8 text-base",
      },
    },
    defaultVariants: { variant: "primary", size: "md" },
  },
);

export type ButtonProps = ButtonHTMLAttributes<HTMLButtonElement> &
  VariantProps<typeof button> & {
    /** Render the child element (for example a link) with the button styles. */
    asChild?: boolean;
    children?: ReactNode;
  };

export function Button({
  className,
  variant,
  size,
  asChild = false,
  type = "button",
  ...props
}: ButtonProps): ReactNode {
  const classes = cn(button({ variant, size }), className);
  if (asChild) return <Slot className={classes} {...props} />;
  return <button type={type} className={classes} {...props} />;
}

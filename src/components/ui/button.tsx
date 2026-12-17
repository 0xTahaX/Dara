import * as React from "react";
import { cva, type VariantProps } from "class-variance-authority";
import { cn } from "@/lib/utils";

const buttonVariantsBase = cva(
  "inline-flex shrink-0 items-center justify-center gap-2 whitespace-nowrap rounded-lg text-sm font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-background disabled:pointer-events-none disabled:opacity-50",
  {
    variants: {
      variant: {
        default: "bg-primary hover:bg-primary-hover",
        secondary: "bg-elevated text-foreground hover:bg-muted",
        outline:
          "border border-border bg-transparent text-foreground hover:bg-muted",
        ghost: "text-foreground hover:bg-muted",
        danger: "bg-danger text-danger-foreground hover:opacity-90",
      },
      size: {
        default: "h-10 px-4",
        sm: "h-9 rounded-md px-3 text-caption",
        lg: "h-12 rounded-xl px-6",
        icon: "size-10 p-0",
      },
    },
    defaultVariants: { variant: "default", size: "default" },
  },
);

type ButtonVariantProps = VariantProps<typeof buttonVariantsBase> & {
  className?: string;
};

// Put the theme foreground after size utilities so `text-caption` cannot cause
// tailwind-merge to mistake the custom color token for a font-size utility.
export function buttonVariants({
  className,
  variant = "default",
  ...props
}: ButtonVariantProps = {}) {
  return cn(
    buttonVariantsBase({ variant, ...props }),
    className,
    variant === "default" && "text-primary-foreground",
  );
}

export type ButtonProps = React.ComponentProps<"button"> &
  VariantProps<typeof buttonVariantsBase>;

// Renders a keyboard-accessible button with consistent Dara variants and sizing.
export function Button({
  className,
  variant,
  size,
  type = "button",
  ...props
}: ButtonProps) {
  return (
    <button
      data-slot="button"
      className={buttonVariants({ variant, size, className })}
      type={type}
      {...props}
    />
  );
}

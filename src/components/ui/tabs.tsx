import * as React from "react";
import { cn } from "@/lib/utils";

type SegmentGroupContextValue = {
  value: string;
  onValueChange: (value: string) => void;
};

const SegmentGroupContext =
  React.createContext<SegmentGroupContextValue | null>(null);

function useSegmentGroup() {
  const context = React.useContext(SegmentGroupContext);
  if (!context) {
    throw new Error("TabsTrigger must be rendered inside Tabs.");
  }
  return context;
}

// These controls switch a filter/period, not a tab panel. Expose toggle buttons
// rather than tab semantics so every control has a valid, meaningful state.
export function Tabs({
  dir = "rtl",
  value,
  onValueChange,
  children,
  className,
}: {
  dir?: "ltr" | "rtl";
  value: string;
  onValueChange: (value: string) => void;
  children: React.ReactNode;
  className?: string;
}) {
  return (
    <SegmentGroupContext.Provider value={{ value, onValueChange }}>
      <div dir={dir} className={className}>
        {children}
      </div>
    </SegmentGroupContext.Provider>
  );
}

export function TabsList({
  className,
  variant = "default",
  ...props
}: React.ComponentProps<"div"> & {
  variant?: "default" | "pills";
}) {
  return (
    <div
      role="group"
      data-slot="tabs-list"
      data-variant={variant}
      className={cn(
        "bg-muted text-muted-foreground inline-flex min-h-10 items-center gap-1 rounded-xl p-1",
        variant === "pills" && "gap-2 rounded-full bg-transparent p-0",
        className,
      )}
      {...props}
    />
  );
}

export function TabsTrigger({
  className,
  value,
  disabled,
  onClick,
  ...props
}: Omit<React.ComponentProps<"button">, "value" | "aria-pressed"> & {
  value: string;
}) {
  const group = useSegmentGroup();
  const active = group.value === value;

  return (
    <button
      type="button"
      data-slot="tabs-trigger"
      data-state={active ? "active" : "inactive"}
      aria-pressed={active}
      disabled={disabled}
      className={cn(
        "hover:text-foreground focus-visible:ring-ring data-[state=active]:bg-card data-[state=active]:text-foreground inline-flex min-h-8 items-center justify-center rounded-lg px-3 text-sm font-medium transition-colors outline-none focus-visible:ring-2 disabled:pointer-events-none disabled:opacity-50 data-[state=active]:shadow-sm",
        className,
      )}
      onClick={(event) => {
        if (!disabled) group.onValueChange(value);
        onClick?.(event);
      }}
      {...props}
    />
  );
}

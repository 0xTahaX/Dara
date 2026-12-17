import {
  BriefcaseBusiness,
  CarFront,
  Coffee,
  Coins,
  CreditCard,
  HeartPulse,
  House,
  ShoppingBag,
  Sparkles,
} from "lucide-react";
import type { Category } from "@/features/categories/types";

const categoryIcons = {
  briefcase: BriefcaseBusiness,
  sparkles: Sparkles,
  coins: Coins,
  "shopping-bag": ShoppingBag,
  home: House,
  car: CarFront,
  heart: HeartPulse,
  coffee: Coffee,
  "credit-card": CreditCard,
} as const;

// Gives each category a color-token icon without embedding presentation in data.
export function CategoryIcon({
  category,
  className = "size-4",
}: {
  category: Category;
  className?: string;
}) {
  const Icon = categoryIcons[category.icon];

  return (
    <span
      className="grid size-9 shrink-0 place-items-center rounded-xl"
      style={{
        color: `var(${category.colorToken})`,
        backgroundColor: `color-mix(in srgb, var(${category.colorToken}) 16%, transparent)`,
      }}
      aria-label={category.name}
      role="img"
    >
      <Icon className={className} aria-hidden="true" />
    </span>
  );
}

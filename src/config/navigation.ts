import type { LucideIcon } from "lucide-react";
import {
  ArrowLeftRight,
  Boxes,
  CalendarDays,
  ChartNoAxesCombined,
  HandCoins,
  LayoutDashboard,
  NotebookPen,
  Target,
  TrendingUp,
  WalletCards,
} from "lucide-react";

export type NavigationItem = {
  id:
    | "dashboard"
    | "transactions"
    | "accounts"
    | "reports"
    | "goals"
    | "installments"
    | "assets"
    | "portfolio"
    | "debts"
    | "notes";
  label: string;
  href: `/${string}`;
  icon: LucideIcon;
  group: "روزمره" | "برنامه‌ریزی" | "سرمایه" | "ابزار";
};

// Defines the app's sidebar order and labels in one place.
export const NAVIGATION_ITEMS = [
  {
    id: "dashboard",
    label: "داشبورد",
    href: "/dashboard",
    icon: LayoutDashboard,
    group: "روزمره",
  },
  {
    id: "transactions",
    label: "تراکنش‌ها",
    href: "/transactions",
    icon: ArrowLeftRight,
    group: "روزمره",
  },
  {
    id: "accounts",
    label: "حساب‌ها",
    href: "/accounts",
    icon: WalletCards,
    group: "روزمره",
  },
  {
    id: "reports",
    label: "گزارش‌ها و تحلیل مالی",
    href: "/reports",
    icon: ChartNoAxesCombined,
    group: "روزمره",
  },
  {
    id: "goals",
    label: "پس‌انداز و اهداف",
    href: "/goals",
    icon: Target,
    group: "برنامه‌ریزی",
  },
  {
    id: "installments",
    label: "اقساط خرید",
    href: "/installments",
    icon: CalendarDays,
    group: "برنامه‌ریزی",
  },
  {
    id: "assets",
    label: "دارایی‌ها",
    href: "/assets",
    icon: Boxes,
    group: "سرمایه",
  },
  {
    id: "portfolio",
    label: "پورتفولیو معاملاتی",
    href: "/portfolio",
    icon: TrendingUp,
    group: "سرمایه",
  },
  {
    id: "debts",
    label: "بدهی‌ها",
    href: "/debts",
    icon: HandCoins,
    group: "برنامه‌ریزی",
  },
  {
    id: "notes",
    label: "یادداشت‌ها و اعلان‌ها",
    href: "/notes",
    icon: NotebookPen,
    group: "ابزار",
  },
] as const satisfies readonly NavigationItem[];

// Resolves links outside the sidebar from the same navigation source.
export function getNavigationHref(id: NavigationItem["id"]) {
  const item = NAVIGATION_ITEMS.find(
    (navigationItem) => navigationItem.id === id,
  );

  if (!item) {
    throw new Error(`Unknown navigation item: ${id}`);
  }

  return item.href;
}

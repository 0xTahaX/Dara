import type { LucideIcon } from "lucide-react";
import {
  ArrowLeftRight,
  Boxes,
  CalendarDays,
  ChartNoAxesCombined,
  HandCoins,
  LayoutDashboard,
  NotebookPen,
  ShieldCheck,
  Target,
  TrendingUp,
  UserRound,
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
    | "notes"
    | "profile"
    | "admin";
  label: string;
  href: `/${string}`;
  icon: LucideIcon;
};

// Defines the app's sidebar order and labels in one place.
export const NAVIGATION_ITEMS = [
  {
    id: "dashboard",
    label: "داشبورد",
    href: "/dashboard",
    icon: LayoutDashboard,
  },
  {
    id: "transactions",
    label: "تراکنش‌ها",
    href: "/transactions",
    icon: ArrowLeftRight,
  },
  {
    id: "accounts",
    label: "حساب‌ها",
    href: "/accounts",
    icon: WalletCards,
  },
  {
    id: "reports",
    label: "گزارش‌ها و تحلیل مالی",
    href: "/reports",
    icon: ChartNoAxesCombined,
  },
  {
    id: "goals",
    label: "پس‌انداز و اهداف",
    href: "/goals",
    icon: Target,
  },
  {
    id: "installments",
    label: "اقساط خرید",
    href: "/installments",
    icon: CalendarDays,
  },
  {
    id: "assets",
    label: "دارایی‌ها",
    href: "/assets",
    icon: Boxes,
  },
  {
    id: "portfolio",
    label: "پورتفولیو معاملاتی",
    href: "/portfolio",
    icon: TrendingUp,
  },
  {
    id: "debts",
    label: "بدهی‌ها",
    href: "/debts",
    icon: HandCoins,
  },
  {
    id: "notes",
    label: "یادداشت‌ها و اعلان‌ها",
    href: "/notes",
    icon: NotebookPen,
  },
  {
    id: "profile",
    label: "پروفایل کاربر",
    href: "/profile",
    icon: UserRound,
  },
  {
    id: "admin",
    label: "پنل مدیریت",
    href: "/admin",
    icon: ShieldCheck,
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

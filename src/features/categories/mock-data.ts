// MOCK DATA - replaced by Supabase in Phase 8
import type { Category } from "./types";

export const MOCK_CATEGORIES: Category[] = [
  {
    id: "salary",
    name: "حقوق و دستمزد",
    type: "income",
    icon: "briefcase",
    colorToken: "--chart-1",
  },
  {
    id: "freelance",
    name: "درآمد پروژه‌ای",
    type: "income",
    icon: "sparkles",
    colorToken: "--chart-2",
  },
  {
    id: "investment-income",
    name: "سایر درآمدها",
    type: "income",
    icon: "coins",
    colorToken: "--chart-3",
  },
  {
    id: "groceries",
    name: "خرید روزانه",
    type: "expense",
    icon: "shopping-bag",
    colorToken: "--chart-4",
  },
  {
    id: "housing",
    name: "مسکن و اجاره",
    type: "expense",
    icon: "home",
    colorToken: "--chart-5",
  },
  {
    id: "transport",
    name: "حمل‌ونقل",
    type: "expense",
    icon: "car",
    colorToken: "--chart-6",
  },
  {
    id: "health",
    name: "سلامت",
    type: "expense",
    icon: "heart",
    colorToken: "--chart-2",
  },
  {
    id: "leisure",
    name: "تفریح و کافه",
    type: "expense",
    icon: "coffee",
    colorToken: "--chart-3",
  },
  {
    id: "installment",
    name: "خرید قسطی",
    type: "expense",
    icon: "credit-card",
    colorToken: "--chart-5",
  },
];

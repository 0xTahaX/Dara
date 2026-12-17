export type CategoryType = "income" | "expense";
export type CategoryIconKey =
  | "briefcase"
  | "sparkles"
  | "coins"
  | "shopping-bag"
  | "home"
  | "car"
  | "heart"
  | "coffee"
  | "credit-card";

export type Category = {
  id: string;
  name: string;
  type: CategoryType;
  icon: CategoryIconKey;
  colorToken: `--chart-${1 | 2 | 3 | 4 | 5 | 6}`;
};

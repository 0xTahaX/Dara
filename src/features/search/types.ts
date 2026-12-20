export type GlobalSearchResult = {
  id: string;
  kind:
    | "account"
    | "transaction"
    | "goal"
    | "installment"
    | "debt"
    | "asset"
    | "trade"
    | "note";
  title: string;
  description: string;
  href: string;
};

export type GlobalSearchResponse =
  | { ok: true; results: GlobalSearchResult[]; partial: boolean }
  | { ok: false; message: string };

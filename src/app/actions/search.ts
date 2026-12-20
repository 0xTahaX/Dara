"use server";

import { z } from "zod";
import { getRepositories } from "@/features/shared/data-repositories";
import type { GlobalSearchResult } from "@/features/search/types";
import { isE2eAuthBypassEnabled } from "@/lib/auth/e2e-bypass";
import { getVerifiedAuthUser } from "@/lib/auth/server-user";
import { getGoalMonthWindow } from "@/features/goals/date-window";
import { getTodayIso } from "@/lib/format/today";

const querySchema = z.string().trim().min(2).max(80);

function normalize(value: string) {
  return value
    .toLocaleLowerCase("fa-IR")
    .replace(/[يى]/g, "ی")
    .replace(/ك/g, "ک")
    .replace(/[\u200c\u200d\u200e\u200f\uFEFF]/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

function matchingResults<T>(
  rows: T[],
  query: string,
  describe: (row: T) => GlobalSearchResult | null,
) {
  const normalizedQuery = normalize(query);
  return rows
    .map(describe)
    .filter((item): item is GlobalSearchResult => item !== null)
    .filter((item) =>
      normalize(`${item.title} ${item.description}`).includes(normalizedQuery),
    )
    .slice(0, 4);
}

// Searches only the signed-in user's existing repository read models.
export async function searchRecordsAction(input: unknown) {
  const parsed = querySchema.safeParse(input);
  if (!parsed.success)
    return {
      ok: false as const,
      message: "برای جستجو دست‌کم دو نویسه وارد کنید.",
    };

  try {
    if (!isE2eAuthBypassEnabled() && !(await getVerifiedAuthUser()))
      return { ok: false as const, message: "برای جستجو وارد حساب شوید." };

    const repositories = await getRepositories();
    const today = getTodayIso();
    const month = getGoalMonthWindow(today);
    const query = parsed.data;
    const sources: Array<Promise<GlobalSearchResult[]>> = [
      repositories.accounts.list().then((rows) =>
        matchingResults(rows, query, (row) => ({
          id: row.id,
          kind: "account",
          title: row.name,
          description: `حساب · ${
            row.type === "bank"
              ? "بانکی"
              : row.type === "wallet"
                ? "کیف پول"
                : "نقد"
          }`,
          href: "/accounts",
        })),
      ),
      repositories.transactions.list({ query }).then((rows) =>
        matchingResults(rows, query, (row) => ({
          id: row.id,
          kind: "transaction",
          title: row.description || "تراکنش بدون شرح",
          description: `تراکنش · ${row.date}`,
          href: `/transactions?focus=${encodeURIComponent(row.id)}`,
        })),
      ),
      repositories.goals
        .list({ today, monthStart: month.from, monthEnd: month.to })
        .then((rows) =>
          matchingResults(rows, query, (row) => ({
            id: row.id,
            kind: "goal",
            title: row.title,
            description: "هدف پس‌انداز",
            href: "/goals",
          })),
        ),
      repositories.installments.load(today).then(({ plans }) =>
        matchingResults(plans, query, (row) => ({
          id: row.id,
          kind: "installment",
          title: row.title,
          description: `خرید قسطی · ${row.store}`,
          href: "/installments",
        })),
      ),
      repositories.debts.list(today).then((rows) =>
        matchingResults(rows, query, (row) => ({
          id: row.id,
          kind: "debt",
          title: row.counterparty,
          description: row.direction === "i_owe" ? "بدهی" : "طلب",
          href: "/debts",
        })),
      ),
      repositories.assets.list(today).then((rows) =>
        matchingResults(rows, query, (row) => ({
          id: row.id,
          kind: "asset",
          title: row.name,
          description: `دارایی · ${row.category}`,
          href: "/assets",
        })),
      ),
      repositories.portfolio.listTrades().then((rows) =>
        matchingResults(rows, query, (row) => ({
          id: row.id,
          kind: "trade",
          title: `${row.name} (${row.symbol})`,
          description: "معاملهٔ پورتفولیو",
          href: "/portfolio",
        })),
      ),
      repositories.notes.listNotes(query).then((rows) =>
        matchingResults(rows, query, (row) => ({
          id: row.id,
          kind: "note",
          title: row.title || "یادداشت بدون عنوان",
          description: row.content.slice(0, 100),
          href: "/notes",
        })),
      ),
    ];
    const settled = await Promise.allSettled(sources);
    const results = settled.flatMap((source) =>
      source.status === "fulfilled" ? source.value : [],
    );
    const deduplicated = new Map<string, GlobalSearchResult>();
    for (const result of results) {
      const key = `${result.kind}:${result.id}`;
      if (!deduplicated.has(key)) deduplicated.set(key, result);
    }
    return {
      ok: true as const,
      results: [...deduplicated.values()].slice(0, 20),
      partial: settled.some((source) => source.status === "rejected"),
    };
  } catch {
    return {
      ok: false as const,
      message: "جستجو انجام نشد؛ اتصال را بررسی و دوباره تلاش کنید.",
    };
  }
}

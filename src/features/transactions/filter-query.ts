import { z } from "zod";
import { isIsoDate } from "@/lib/format/jalali-date";

export const transactionFilterSchema = z
  .object({
    from: z.string().refine(isIsoDate).optional(),
    to: z.string().refine(isIsoDate).optional(),
    type: z.enum(["income", "expense", "transfer"]).optional(),
    category: z.string().min(1).max(80).optional(),
    account: z.string().min(1).max(80).optional(),
    q: z.string().max(100).optional(),
    page: z.coerce.number().int().min(1).max(100000).catch(1),
  })
  .refine(
    (filters) => !filters.from || !filters.to || filters.from <= filters.to,
  );

export type TransactionFilterQuery = z.infer<typeof transactionFilterSchema>;

// Drops malformed and repeated query values instead of passing them to the RPC.
export function parseTransactionFilterQuery(
  input: Record<string, string | string[] | undefined>,
) {
  const one = (key: string) =>
    typeof input[key] === "string" ? input[key] : undefined;
  const result = transactionFilterSchema.safeParse({
    from: one("from"),
    to: one("to"),
    type: one("type"),
    category: one("category"),
    account: one("account"),
    q: one("q"),
    page: one("page"),
  });
  return result.success ? result.data : { page: 1 };
}

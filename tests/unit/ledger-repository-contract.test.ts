import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import ts from "typescript";
import { describe, expect, it, vi } from "vitest";
vi.mock("server-only", () => ({}));
vi.mock("next/cache", () => ({ revalidatePath: vi.fn() }));
vi.mock("@/lib/auth/server-user", () => ({ getVerifiedAuthUser: vi.fn() }));
vi.mock("@/features/shared/data-repositories", async () => {
  const actual = await vi.importActual<
    typeof import("@/features/shared/data-repositories")
  >("@/features/shared/data-repositories");
  return actual;
});
import {
  mapAccountRow,
  mapTransactionRow,
  repositorySchemas,
} from "@/features/shared/data-repositories";
import * as ledgerActions from "@/app/actions/ledger";
import { ledgerErrorMessages } from "@/lib/ledger/error-messages";

const id = "a8000000-1111-4111-8111-111111111111";
const sourceRoot = fileURLToPath(new URL("../../src", import.meta.url));

function sourceFiles(directory: string): string[] {
  return readdirSync(directory, { withFileTypes: true }).flatMap((entry) => {
    const path = join(directory, entry.name);
    return entry.isDirectory()
      ? sourceFiles(path)
      : /\.tsx?$/.test(entry.name)
        ? [path]
        : [];
  });
}

describe("Supabase ledger row validation", () => {
  it("accepts text money and known currency columns", () => {
    expect(
      repositorySchemas.accountBalanceSchema.parse([
        {
          account_id: id,
          currency_code: "IRT",
          balance_minor: "9007199254740991",
        },
      ]),
    ).toHaveLength(1);
  });

  it("maps decimal TEXT to exact UI money without changing its currency", () => {
    const account = mapAccountRow(
      repositorySchemas.accountRowSchema.parse({
        id,
        name: "USD",
        account_type: "bank",
        institution: null,
        currency_code: "USD",
      }),
    );
    expect(account.currency).toBe("USD");
    expect(account).not.toHaveProperty("openingBalance");
    const transaction = mapTransactionRow(
      repositorySchemas.transactionRowSchema.parse({
        id,
        type: "expense",
        status: "active",
        transaction_date: "2026-01-01",
        amount_minor: "987",
        currency_code: "IRT",
        description: "test",
        account_id: id,
        category_id: null,
        from_account_id: null,
        to_account_id: null,
        voided_at: null,
        void_reason: null,
        created_at: "2026-01-01T00:00:00Z",
        updated_at: "2026-01-01T00:00:00Z",
      }),
    );
    expect(transaction.amount).toEqual({ amount: 987, currency: "IRT" });
    expect(transaction).not.toHaveProperty("categoryId");
  });

  it("rejects JSON numeric money, unknown currencies, and malformed relationships", () => {
    expect(() =>
      repositorySchemas.accountBalanceSchema.parse([
        { account_id: id, currency_code: "IRT", balance_minor: 123 },
      ]),
    ).toThrow();
    expect(() =>
      repositorySchemas.transactionRowSchema.parse({
        id,
        type: "transfer",
        status: "active",
        transaction_date: "2026-01-01",
        amount_minor: "10",
        currency_code: "IRT",
        description: null,
        account_id: null,
        category_id: null,
        from_account_id: null,
        to_account_id: id,
        voided_at: null,
        void_reason: null,
        created_at: "2026-01-01T00:00:00Z",
        updated_at: "2026-01-01T00:00:00Z",
      }),
    ).toThrow();
  });
});

describe("ledger error mapping", () => {
  it("limits every use-server file under src to exported async functions", () => {
    const files = sourceFiles(sourceRoot);
    const serverFiles = files.filter((file) => {
      const source = ts.createSourceFile(
        file,
        readFileSync(file, "utf8"),
        ts.ScriptTarget.Latest,
        true,
      );
      return source.statements.some(
        (statement) =>
          ts.isExpressionStatement(statement) &&
          ts.isStringLiteral(statement.expression) &&
          statement.expression.text === "use server",
      );
    });

    expect(serverFiles.length).toBeGreaterThan(0);
    for (const file of serverFiles) {
      const source = ts.createSourceFile(
        file,
        readFileSync(file, "utf8"),
        ts.ScriptTarget.Latest,
        true,
      );
      const exportedStatements = source.statements.filter((statement) =>
        ts.canHaveModifiers(statement)
          ? (ts.getModifiers(statement) ?? []).some(
              (modifier) => modifier.kind === ts.SyntaxKind.ExportKeyword,
            )
          : false,
      );

      expect(exportedStatements.length, file).toBeGreaterThan(0);
      expect(
        exportedStatements.every(
          (statement) =>
            ts.isFunctionDeclaration(statement) &&
            Boolean(
              statement.modifiers?.some(
                (modifier) => modifier.kind === ts.SyntaxKind.AsyncKeyword,
              ),
            ),
        ),
        file,
      ).toBe(true);
    }
  });

  it("exports only functions from the use-server action module", () => {
    expect(
      Object.values(ledgerActions).every(
        (value) => typeof value === "function",
      ),
    ).toBe(true);
  });

  it("has safe Persian copy for every supported RPC business code", () => {
    const expected = [
      "UNAUTHORIZED",
      "INVALID_ACCOUNT",
      "INVALID_CATEGORY",
      "INVALID_AMOUNT",
      "ACCOUNT_NOT_FOUND",
      "CATEGORY_NOT_FOUND",
      "CATEGORY_TYPE_MISMATCH",
      "CURRENCY_MISMATCH",
      "CROSS_CURRENCY_TRANSFER_UNSUPPORTED",
      "TRANSFER_SAME_ACCOUNT",
      "INSUFFICIENT_FUNDS",
      "DUPLICATE_TRANSACTION_ID",
      "ALREADY_VOID",
      "INVALID_VOID_REASON",
      "INVALID_DATE",
      "INVALID_DATE_RANGE",
      "INVALID_DESCRIPTION",
      "INVALID_IDEMPOTENCY_KEY",
      "INVALID_TRANSACTION_TYPE",
      "TRANSACTION_NOT_FOUND",
      "UNKNOWN_CURRENCY",
      "INVALID_TITLE",
      "INVALID_STORE",
      "INVALID_NOTE",
      "INVALID_TOTAL",
      "INVALID_PREPAYMENT",
      "INVALID_INSTALLMENT_COUNT",
      "INVALID_INTERVAL",
      "INVALID_SCHEDULE",
      "MISSING_ACCOUNT",
      "INSTALLMENT_NOT_FOUND",
      "PLAN_NOT_FOUND",
      "PAYMENT_NOT_FOUND",
      "PAYMENT_TRANSACTION_MISMATCH",
      "PAYMENT_PLAN_MISMATCH",
      "OVERPAYMENT",
      "ZERO_AMOUNT",
      "PLAN_ALREADY_COMPLETED",
      "PLAN_CANCELLED",
      "IDEMPOTENCY_KEY_REUSED",
      "SCHEDULE_LOCKED_AFTER_PAYMENT",
      "SCHEDULE_HISTORY_PRESERVATION",
      "FINANCIAL_DELETE_FORBIDDEN",
      "IMMUTABLE_INSTALLMENT_PAYMENT",
      "INVALID_STATUS_TRANSITION",
      "INSTALLMENT_PAYMENT_REQUIRES_DEDICATED_VOID",
      "INVALID_CANCEL_REASON",
    ];
    expect(Object.keys(ledgerErrorMessages).sort()).toEqual(expect.arrayContaining(expected));
    expect(
      Object.values(ledgerErrorMessages).every(
        (copy) => !/P0001|SQL|postgres|exception/i.test(copy),
      ),
    ).toBe(true);
  });

  it("maps every database error code declared by installment RPCs", () => {
    const migrations = [
      "20261213200553_ledger_rpcs.sql",
      "20261214210200_installment_write_rpcs.sql",
      "20261214210300_installment_read_rpcs.sql",
      "20261214210400_block_generic_installment_void.sql",
    ];
    const declared = new Set(
      migrations.flatMap((name) => {
        const sql = readFileSync(
          join(process.cwd(), "supabase", "migrations", name),
          "utf8",
        );
        return [...sql.matchAll(/MESSAGE\s*=\s*'([A-Z][A-Z_]+)'/g)].map(
          (match) => match[1]!,
        );
      }),
    );
    expect([...declared].filter((code) => !ledgerErrorMessages[code])).toEqual(
      [],
    );
  });
});

import { readdir, readFile } from "node:fs/promises";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { ledgerErrorMessages } from "@/lib/ledger/error-messages";

const sourceRoot = path.join(process.cwd(), "src");
// Business dates use the Tehran helper; server-only market adapters also need
// an explicit UTC receipt timestamp for provider fetch metadata.
const currentTimeAllowlist = new Set([
  "src/lib/format/today.ts",
  "src/lib/market-data/providers.ts",
]);

async function sourceFiles(directory: string): Promise<string[]> {
  const entries = await readdir(directory, { withFileTypes: true });
  const nested = await Promise.all(
    entries.map(async (entry) => {
      const absolute = path.join(directory, entry.name);
      if (entry.isDirectory()) return sourceFiles(absolute);
      return /\.tsx?$/.test(entry.name) ? [absolute] : [];
    }),
  );
  return nested.flat();
}

describe("source hardening rules", () => {
  it("keeps no-argument current-time reads inside the Tehran helper", async () => {
    const violations: string[] = [];
    for (const file of await sourceFiles(sourceRoot)) {
      const relative = path
        .relative(process.cwd(), file)
        .split(path.sep)
        .join("/");
      if (currentTimeAllowlist.has(relative)) continue;
      const text = await readFile(file, "utf8");
      if (/\bnew\s+Date\s*\(\s*\)|\bDate\.now\s*\(/.test(text))
        violations.push(relative);
    }
    expect(violations).toEqual([]);
  });

  it("maps every persisted goals RPC and trigger error to Persian copy", async () => {
    const migrationFiles = (
      await readdir(path.join(process.cwd(), "supabase/migrations"))
    ).filter((name) => name.includes("goal") && name.endsWith(".sql"));
    const codes = new Set<string>();
    for (const name of migrationFiles) {
      const sql = await readFile(
        path.join(process.cwd(), "supabase/migrations", name),
        "utf8",
      );
      for (const match of sql.matchAll(/MESSAGE\s*=\s*'([A-Z_]+)'/g))
        codes.add(match[1]);
    }
    expect([...codes].filter((code) => !ledgerErrorMessages[code])).toEqual([]);
  });

  it("maps every persisted debt RPC and trigger error to Persian copy", async () => {
    const migrationFiles = (
      await readdir(path.join(process.cwd(), "supabase/migrations"))
    ).filter((name) => name.includes("debt") && name.endsWith(".sql"));
    const codes = new Set<string>();
    for (const name of migrationFiles) {
      const sql = await readFile(
        path.join(process.cwd(), "supabase/migrations", name),
        "utf8",
      );
      for (const match of sql.matchAll(/MESSAGE\s*=\s*'([A-Z_]+)'/g))
        codes.add(match[1]);
    }
    expect([...codes].filter((code) => !ledgerErrorMessages[code])).toEqual([]);
  });

  it("does not use native prompt, confirm, or alert APIs", async () => {
    const violations: string[] = [];
    const nativeDialogCall =
      /\b(?:(?:window|globalThis)\s*\.\s*)?(?:prompt|confirm|alert)\s*\(/;
    for (const file of await sourceFiles(sourceRoot)) {
      const relative = path
        .relative(process.cwd(), file)
        .split(path.sep)
        .join("/");
      const text = await readFile(file, "utf8");
      if (nativeDialogCall.test(text)) violations.push(relative);
    }
    expect(violations).toEqual([]);
  });
});

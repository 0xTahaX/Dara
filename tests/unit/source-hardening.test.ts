import { readdir, readFile } from "node:fs/promises";
import path from "node:path";
import { describe, expect, it } from "vitest";

const sourceRoot = path.join(process.cwd(), "src");
// UI modules may read current time only through this shared business-date helper.
const currentTimeAllowlist = new Set(["src/lib/format/today.ts"]);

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

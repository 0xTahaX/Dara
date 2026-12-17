import { readFileSync, readdirSync, statSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

const CLIENT_SURFACES = ["src/app", "src/components", "src/features"];
const PROVIDER_HOSTS = ["nerkh.jahankhahan.shop", "apiv2.nobitex.ir"];

function sourceFiles(path: string): string[] {
  return readdirSync(path).flatMap((entry) => {
    const fullPath = join(path, entry);
    if (statSync(fullPath).isDirectory()) return sourceFiles(fullPath);
    return /\.[cm]?[jt]sx?$/.test(fullPath) ? [fullPath] : [];
  });
}

describe("market-data server boundary", () => {
  it("keeps provider hosts and provider credentials out of app/client source", () => {
    const files = CLIENT_SURFACES.flatMap((path) => sourceFiles(path)).filter(
      (path) => !path.startsWith("src/app/api/"),
    );
    const violations = files.flatMap((path) => {
      const source = readFileSync(path, "utf8");
      return PROVIDER_HOSTS.filter((host) => source.includes(host)).map(
        (host) => `${path}: ${host}`,
      );
    });
    expect(violations).toEqual([]);

    const envExample = readFileSync(".env.example", "utf8");
    expect(envExample).not.toMatch(
      /NEXT_PUBLIC_\w*(NOBITEX|NERKHSANJ|MARKET)/i,
    );
    expect(envExample).not.toMatch(/(?:NOBITEX|NERKHSANJ|MARKET)_API_KEY/i);
  });

  it("marks provider/network modules server-only and routes through the server adapter", () => {
    expect(readFileSync("src/lib/market-data/providers.ts", "utf8")).toMatch(
      /^import ["']server-only["'];/,
    );
    expect(readFileSync("src/lib/market-data/server.ts", "utf8")).toMatch(
      /^import ["']server-only["'];/,
    );
    expect(
      readFileSync("src/app/api/market/quotes/route.ts", "utf8"),
    ).toContain("@/lib/market-data/server");
  });
});

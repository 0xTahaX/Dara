import { describe, expect, it } from "vitest";
import {
  normalizeAssetSearch,
  searchAssetOptions,
} from "@/features/assets/asset-picker";
import { calculateAssetValueFromQuote } from "@/features/assets/asset-pricing";

describe("asset provider picker catalog", () => {
  it("normalizes Persian variants, digits, spaces and half-spaces", () => {
    expect(normalizeAssetSearch("ي ك ۱۲۳ ۴۵۶ ٧٨٩ نیم‌سکه")).toBe(
      "ی ک 123 456 789 نیم سکه",
    );
  });

  it.each([
    ["دلار", "nerkhsanj:dollar"],
    ["USD", "nerkhsanj:dollar"],
    ["gold", "nerkhsanj:gold"],
    ["نقره", "nerkhsanj:silver"],
    ["نيم سكه", "nerkhsanj:half"],
    ["btc", "manual-crypto-btc"],
    ["ETH", "manual-crypto-eth"],
    ["تتر", "manual-crypto-usdt"],
  ])("finds %s by alias", (query, expectedId) => {
    expect(searchAssetOptions(query).map((option) => option.id)).toContain(
      expectedId,
    );
  });

  it("uses exact decimal multiplication for linked asset values", () => {
    const result = calculateAssetValueFromQuote("287500", "2.5");
    expect(result?.ok && result.value).toEqual({
      amount: 718_750n,
      currency: "IRT",
    });
    const fractionalRate = calculateAssetValueFromQuote("185.2", "0.5");
    expect(fractionalRate?.ok && fractionalRate.value.amount).toBe(93n);
  });

  it("enables live crypto links and separates the silver category", () => {
    const btc = searchAssetOptions("BTC").find(
      (option) => option.id === "manual-crypto-btc",
    );
    const silver = searchAssetOptions("silver").find(
      (option) => option.id === "nerkhsanj:silver",
    );
    expect(btc).toMatchObject({
      category: "crypto",
      live: true,
      unit: "واحد",
    });
    expect(silver).toMatchObject({ group: "نقره", live: true, unit: "گرم" });
  });
});

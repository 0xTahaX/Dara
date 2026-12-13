export const CURRENCY_REGISTRY = {
  IRT: { decimals: 0, name: "Toman", symbol: "تومان" },
  USD: { decimals: 2, name: "US dollar", symbol: "USD" },
  EUR: { decimals: 2, name: "Euro", symbol: "EUR" },
  AED: { decimals: 2, name: "UAE dirham", symbol: "AED" },
  USDT: { decimals: 6, name: "Tether USD", symbol: "USDT" },
  BTC: { decimals: 8, name: "Bitcoin", symbol: "BTC" },
  ETH: { decimals: 18, name: "Ether", symbol: "ETH" },
} as const;

export type CurrencyCode = keyof typeof CURRENCY_REGISTRY;

export function isCurrencyCode(value: unknown): value is CurrencyCode {
  return typeof value === "string" && Object.hasOwn(CURRENCY_REGISTRY, value);
}

export function currencyDefinition(currency: CurrencyCode) {
  return CURRENCY_REGISTRY[currency];
}

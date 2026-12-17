import { Badge } from "@/components/ui/badge";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { formatNumberFa } from "@/lib/format/numbers";
import type {
  MarketDataSnapshot,
  MarketQuote,
  ProviderMarketSnapshot,
} from "@/lib/market-data/types";

const NERKHSANJ_LABELS: Record<string, string> = {
  dollar: "دلار آمریکا",
  euro: "یورو",
  yuan: "یوان چین",
  aed: "درهم امارات",
  lira: "لیر ترکیه",
  pound: "پوند انگلیس",
  cad: "دلار کانادا",
  aud: "دلار استرالیا",
  chf: "فرانک سوئیس",
  sar: "ریال عربستان",
  qar: "ریال قطر",
  kwd: "دینار کویت",
  omr: "ریال عمان",
  iqd: "دینار عراق",
  afn: "افغانی",
  rub: "روبل روسیه",
  inr: "روپیه هند",
  gold: "هر گرم طلای ۱۸ عیار",
  gold24: "هر گرم طلای ۲۴ عیار",
  coin: "سکه امامی",
  bahar: "سکه بهار آزادی",
  half: "نیم‌سکه",
  quarter: "ربع‌سکه",
  gram: "سکه گرمی",
  mesghal: "مثقال طلا",
  silver: "هر گرم نقره ۹۹۹",
};

const NOBITEX_MARKETS = [
  { key: "btc-rls", label: "بیت‌کوین · BTC/RLS" },
  { key: "eth-rls", label: "اتریوم · ETH/RLS" },
  { key: "usdt-rls", label: "تتر · USDT/RLS" },
] as const;

const ERROR_COPY: Record<string, string> = {
  TIMEOUT: "پاسخ منبع در مهلت ۵ ثانیه نرسید.",
  RATE_LIMITED: "منبع محدودیت درخواست اعمال کرده است.",
  UPSTREAM_UNAVAILABLE: "منبع قیمت موقتاً در دسترس نیست.",
  INVALID_PROVIDER_PAYLOAD: "پاسخ منبع قیمت معتبر نداشت.",
};

function formatTehranTimestamp(value: string): string {
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return "زمان نامشخص";
  return new Intl.DateTimeFormat("fa-IR-u-ca-persian", {
    timeZone: "Asia/Tehran",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    hourCycle: "h23",
  }).format(date);
}

function statusBadge(snapshot: ProviderMarketSnapshot) {
  if (snapshot.status === "error")
    return <Badge variant="danger">خطای منبع</Badge>;
  if (snapshot.status === "stale")
    return <Badge variant="warning">قدیمی / پایانی</Badge>;
  return <Badge variant="success">پاسخ معتبر</Badge>;
}

function quoteTime(quote: MarketQuote, nobitex: boolean): string {
  if (nobitex) {
    return `زمان دریافت قیمت: ${formatTehranTimestamp(quote.fetchedAt)} به وقت تهران`;
  }
  return [
    quote.sourceUpdatedAt
      ? `زمان اعلام نرخ: ${quote.sourceUpdatedAt}`
      : undefined,
    `زمان دریافت: ${formatTehranTimestamp(quote.fetchedAt)} به وقت تهران`,
  ]
    .filter(Boolean)
    .join(" · ");
}

function PriceRow({
  label,
  quote,
  nobitex = false,
  missingMessage,
}: {
  label: string;
  quote?: MarketQuote;
  nobitex?: boolean;
  missingMessage?: string;
}) {
  return (
    <li className="border-border flex min-w-0 items-center justify-between gap-3 border-b py-3 last:border-b-0">
      <div className="min-w-0 space-y-1">
        <p className="text-sm font-medium">{label}</p>
        {quote ? (
          <p className="text-caption text-muted-foreground leading-5">
            {quoteTime(quote, nobitex)}
          </p>
        ) : (
          <p className="text-caption text-muted-foreground leading-5">
            {missingMessage ?? "قیمت معتبر در پاسخ منبع نبود."}
          </p>
        )}
      </div>
      {quote ? (
        <div className="flex shrink-0 flex-col items-end gap-1">
          <span className="text-sm font-semibold tabular-nums" dir="ltr">
            {formatNumberFa(quote.price)} تومان
          </span>
          {quote.stale && <Badge variant="warning">تازه نیست</Badge>}
        </div>
      ) : (
        <span className="text-caption text-muted-foreground">—</span>
      )}
    </li>
  );
}

function ProviderCard({
  snapshot,
  kind,
}: {
  snapshot: ProviderMarketSnapshot | undefined;
  kind: "assets" | "crypto";
}) {
  const nobitex = kind === "crypto";
  const providerName = nobitex ? "Nobitex" : "نرخ‌سنج";
  const quotes = snapshot?.quotes ?? [];
  const quoteByMarket = new Map(
    quotes.map((quote) => [quote.symbol.split(":").at(-1) ?? "", quote]),
  );
  const visibleQuotes = nobitex
    ? NOBITEX_MARKETS.map((market) => ({
        key: market.key,
        label: market.label,
        quote: quoteByMarket.get(market.key),
      }))
    : quotes
        .map((quote) => {
          const key = quote.symbol.split(":").at(-1) ?? "";
          return { key, label: NERKHSANJ_LABELS[key], quote };
        })
        .filter(
          (item): item is { key: string; label: string; quote: MarketQuote } =>
            Boolean(item.label),
        );

  return (
    <Card className="min-w-0 overflow-hidden">
      <CardHeader className="flex-row items-start justify-between gap-3">
        <div className="space-y-1">
          <CardTitle>{providerName}</CardTitle>
          <CardDescription>
            {nobitex
              ? "بازارهای ریالی رمزارز؛ مبلغ اصلی پاسخ ریال است و به تومان تبدیل شده."
              : "نرخ ارز، طلا، سکه و نقره؛ مبالغ منبع به تومان هستند."}
          </CardDescription>
        </div>
        {snapshot ? (
          statusBadge(snapshot)
        ) : (
          <Badge variant="neutral">دریافت نشد</Badge>
        )}
      </CardHeader>
      <CardContent>
        {snapshot?.error && (
          <p className="bg-warning/10 text-warning text-caption mb-3 rounded-xl p-3">
            {snapshot.status === "stale"
              ? `به‌روزرسانی ناموفق؛ نرخ قبلی فقط به‌صورت قدیمی نمایش داده می‌شود. ${ERROR_COPY[snapshot.error]}`
              : ERROR_COPY[snapshot.error]}
          </p>
        )}
        {visibleQuotes.length === 0 ? (
          <p className="text-muted-foreground rounded-xl border border-dashed p-4 text-sm">
            {snapshot?.error
              ? ERROR_COPY[snapshot.error]
              : "در حال حاضر قیمت معتبر از این منبع دریافت نشد."}
          </p>
        ) : (
          <ul className="grid min-w-0 gap-x-6 md:grid-cols-2">
            {visibleQuotes.map((item) => (
              <PriceRow
                key={item.key}
                label={item.label}
                quote={item.quote}
                nobitex={nobitex}
                missingMessage={
                  snapshot?.error
                    ? ERROR_COPY[snapshot.error]
                    : "برای این بازار قیمت معتبر در پاسخ نبود؛ منبع دیگری جایگزین نمی‌شود."
                }
              />
            ))}
          </ul>
        )}
      </CardContent>
    </Card>
  );
}

export function MarketQuoteBoard({
  snapshot,
  kind,
}: {
  snapshot: MarketDataSnapshot;
  kind: "assets" | "crypto";
}) {
  const providerSnapshot = snapshot.providers.find((provider) =>
    kind === "assets"
      ? provider.provider === "نرخ‌سنج"
      : provider.provider === "Nobitex",
  );

  return (
    <section
      aria-labelledby={`market-board-${kind}`}
      className="mx-auto w-full max-w-[1600px] space-y-4 px-4 pt-5 sm:px-6 lg:px-8"
    >
      <div className="flex flex-wrap items-end justify-between gap-2">
        <div>
          <h2
            id={`market-board-${kind}`}
            className="text-section-title font-semibold"
          >
            {kind === "assets"
              ? "نرخ مرجع ارز، طلا و سکه"
              : "قیمت مرجع رمزارزها"}
          </h2>
          <p className="text-caption text-muted-foreground mt-1">
            قیمت مرجع با منبع و زمان؛ این ارقام خودکار در ارزش دارایی یا معامله
            ثبت نمی‌شوند.
          </p>
        </div>
        <Badge variant="info">نمایش مرجع · تومان</Badge>
      </div>
      <ProviderCard snapshot={providerSnapshot} kind={kind} />
    </section>
  );
}

const PROVIDERS = [
  {
    id: "nerkhsanj",
    name: "نرخ‌سنج",
    url: "https://nerkh.jahankhahan.shop/data/live.json",
  },
  {
    id: "nobitex",
    name: "Nobitex",
    url: "https://apiv2.nobitex.ir/market/stats",
  },
] as const;

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const revalidate = 0;

function getSafeError(error: unknown) {
  if (error instanceof DOMException && error.name === "TimeoutError") {
    return "request_timeout";
  }

  if (error instanceof TypeError) return "network_or_redirect_error";
  return "request_failed";
}

async function checkProvider(provider: (typeof PROVIDERS)[number]) {
  const startedAt = performance.now();
  const region = process.env.VERCEL_REGION ?? null;

  try {
    const response = await fetch(provider.url, {
      method: "GET",
      headers: { accept: "application/json" },
      cache: "no-store",
      redirect: "error",
      signal: AbortSignal.timeout(8_000),
    });

    let error: string | null = response.ok ? null : `http_${response.status}`;
    let validJson: boolean | null = null;

    if (response.ok) {
      try {
        await response.json();
        validJson = true;
      } catch {
        validJson = false;
        error = "invalid_json_response";
      }
    }

    return {
      id: provider.id,
      name: provider.name,
      endpoint: provider.url,
      status: response.status,
      responseTimeMs: Math.round(performance.now() - startedAt),
      region,
      contentType: response.headers.get("content-type"),
      validJson,
      error,
    };
  } catch (error) {
    return {
      id: provider.id,
      name: provider.name,
      endpoint: provider.url,
      status: null,
      responseTimeMs: Math.round(performance.now() - startedAt),
      region,
      contentType: null,
      validJson: null,
      error: getSafeError(error),
    };
  }
}

// Exposes a no-store connectivity probe only on Vercel Preview deployments.
export async function GET() {
  if (process.env.VERCEL_ENV !== "preview") {
    return new Response(null, {
      status: 404,
      headers: { "Cache-Control": "private, no-store, max-age=0" },
    });
  }

  const results = await Promise.all(PROVIDERS.map(checkProvider));

  return Response.json(
    {
      environment: "preview",
      region: process.env.VERCEL_REGION ?? null,
      providers: results,
    },
    { headers: { "Cache-Control": "private, no-store, max-age=0" } },
  );
}

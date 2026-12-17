import { afterEach, describe, expect, it, vi } from "vitest";
import { GET } from "@/app/api/provider-check/route";

const endpoints = [
  "https://nerkh.jahankhahan.shop/data/live.json",
  "https://apiv2.nobitex.ir/market/stats",
];

afterEach(() => {
  vi.unstubAllGlobals();
  vi.unstubAllEnvs();
});

describe("GET /api/provider-check", () => {
  it("is disabled outside Vercel Preview and performs no upstream requests", async () => {
    vi.stubEnv("VERCEL_ENV", "production");
    const fetchMock = vi.fn();
    vi.stubGlobal("fetch", fetchMock);

    const response = await GET();

    expect(response.status).toBe(404);
    expect(response.headers.get("cache-control")).toContain("no-store");
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("probes only the two fixed endpoints and reports response metadata", async () => {
    vi.stubEnv("VERCEL_ENV", "preview");
    vi.stubEnv("VERCEL_REGION", "iad1");
    const fetchMock = vi
      .fn()
      .mockResolvedValueOnce(
        new Response(JSON.stringify({ rates: [] }), {
          status: 200,
          headers: { "content-type": "application/json" },
        }),
      )
      .mockResolvedValueOnce(
        new Response(JSON.stringify({ stats: {} }), {
          status: 200,
          headers: { "content-type": "application/json" },
        }),
      );
    vi.stubGlobal("fetch", fetchMock);

    const response = await GET();
    const result = await response.json();

    expect(response.status).toBe(200);
    expect(response.headers.get("cache-control")).toContain("no-store");
    expect(fetchMock.mock.calls.map(([url]) => url)).toEqual(endpoints);
    expect(fetchMock.mock.calls[0]?.[1]).toMatchObject({
      cache: "no-store",
      redirect: "error",
      method: "GET",
    });
    expect(result).toMatchObject({
      environment: "preview",
      region: "iad1",
      providers: [
        { id: "nerkhsanj", status: 200, region: "iad1", validJson: true },
        { id: "nobitex", status: 200, region: "iad1", validJson: true },
      ],
    });
    expect(result.providers).toHaveLength(2);
    expect(result.providers.every((provider: { responseTimeMs: number }) =>
      provider.responseTimeMs >= 0,
    )).toBe(true);
  });

  it("reports upstream failures without exposing exception details", async () => {
    vi.stubEnv("VERCEL_ENV", "preview");
    vi.stubEnv("VERCEL_REGION", "iad1");
    const fetchMock = vi
      .fn()
      .mockRejectedValueOnce(new TypeError("private low-level network detail"))
      .mockResolvedValueOnce(new Response("upstream unavailable", { status: 503 }));
    vi.stubGlobal("fetch", fetchMock);

    const response = await GET();
    const result = await response.json();

    expect(result.providers[0]).toMatchObject({
      status: null,
      region: "iad1",
      error: "network_or_redirect_error",
    });
    expect(result.providers[1]).toMatchObject({
      status: 503,
      region: "iad1",
      error: "http_503",
    });
    expect(JSON.stringify(result)).not.toContain("private low-level network detail");
  });
});

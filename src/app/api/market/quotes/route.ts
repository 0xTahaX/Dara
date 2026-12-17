import { getMarketDataSnapshot } from "@/lib/market-data/server";

export const dynamic = "force-dynamic";

export async function GET() {
  const snapshot = await getMarketDataSnapshot();
  return Response.json(snapshot, {
    headers: {
      "Cache-Control": "private, no-store",
    },
  });
}

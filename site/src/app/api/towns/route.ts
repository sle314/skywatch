import { crossSite, ERROR_STATUS, townsRequest } from "@/routing/api.helpers";
import { placeFinder } from "@/routing/provider";
import type { TownsResult } from "@/routing/types";

// POST, so nothing caches it; the browser keeps its own answers for the session.
export async function POST(request: Request): Promise<Response> {
  if (crossSite(request.headers)) return new Response(null, { status: 403 });
  const parsed = townsRequest(await request.json().catch(() => null));
  if (!parsed) return answer({ ok: false, error: "badInput" });
  return answer(await placeFinder().nearestTowns(parsed.samples, parsed.radiusKm));
}

const answer = (result: TownsResult) =>
  Response.json(result, { status: result.ok ? 200 : ERROR_STATUS[result.error] });

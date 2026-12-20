import {
  clientIp,
  crossSite,
  ERROR_STATUS,
  TOWNS_LOOKUP_LIMIT,
  townsAnswer,
  townsRequest,
} from "@/routing/api.helpers";
import { placeFinder } from "@/routing/provider";
import type { TownsAnswer } from "@/routing/types";
import { rateLimiter } from "@/shared/rate-limiter";

// Per server instance, like the route searches' limit.
const lookups = rateLimiter({
  limit: TOWNS_LOOKUP_LIMIT.lookups,
  windowMs: TOWNS_LOOKUP_LIMIT.windowMs,
});

// POST, so nothing caches it; the browser keeps its own answers for the session.
export async function POST(request: Request): Promise<Response> {
  if (crossSite(request.headers)) return new Response(null, { status: 403 });
  const parsed = townsRequest(await request.json().catch(() => null));
  if (!parsed) return answer({ ok: false, error: "badInput" });
  if (!lookups.allow(clientIp(request.headers), Date.now())) {
    return answer({ ok: false, error: "tooMany" });
  }
  return answer(townsAnswer(await placeFinder().nearestTowns(parsed.samples, parsed.radiusKm)));
}

const answer = (result: TownsAnswer) =>
  Response.json(result, { status: result.ok ? 200 : ERROR_STATUS[result.error] });

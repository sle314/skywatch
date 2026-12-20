import {
  clientIp,
  crossSite,
  ERROR_STATUS,
  ROUTE_ALTERNATIVES,
  ROUTE_SEARCH_LIMIT,
  routesRequest,
} from "@/routing/api.helpers";
import { routingProvider } from "@/routing/provider";
import type { RoutingResult } from "@/routing/types";
import { rateLimiter } from "@/shared/rate-limiter";

// Counted in memory per server instance, not globally: it slows one client down, GraphHopper's own
// daily limit (answered as quotaExceeded) caps the credits spent, and a firewall rule at the host
// can limit across instances.
const searches = rateLimiter({
  limit: ROUTE_SEARCH_LIMIT.searches,
  windowMs: ROUTE_SEARCH_LIMIT.windowMs,
});

// POST, so nothing caches it: each search costs the routing provider's credits, and the browser
// keeps its own answers for the session.
export async function POST(request: Request): Promise<Response> {
  if (crossSite(request.headers)) return new Response(null, { status: 403 });
  const parsed = routesRequest(await request.json().catch(() => null));
  if (!parsed) return answer({ ok: false, error: "badInput" });
  if (!searches.allow(clientIp(request.headers), Date.now())) {
    return answer({ ok: false, error: "tooMany" });
  }
  const result = await routingProvider().findRoutes({
    points: parsed.points,
    alternatives: ROUTE_ALTERNATIVES,
  });
  return answer(result);
}

const answer = (result: RoutingResult) =>
  Response.json(result, { status: result.ok ? 200 : ERROR_STATUS[result.error] });

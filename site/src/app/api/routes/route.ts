import {
  clientIp,
  crossSite,
  dailyBudget,
  ERROR_STATUS,
  ROUTE_ALTERNATIVES,
  ROUTE_SEARCH_DAILY_BUDGET,
  ROUTE_SEARCH_LIMIT,
  rateLimiter,
  routesRequest,
} from "@/routing/api.helpers";
import { routingProvider } from "@/routing/provider";
import type { RoutingResult } from "@/routing/types";

// Both count in memory per server instance: a restart or another instance starts again at zero,
// so the daily budget limits a burst rather than the day's credits, and GraphHopper's own limit
// (answered as quotaExceeded) is what holds beyond it. The limit per client keeps one client from
// taking the budget; a firewall rule at the host can limit across instances.
const searches = rateLimiter({
  limit: ROUTE_SEARCH_LIMIT.searches,
  windowMs: ROUTE_SEARCH_LIMIT.windowMs,
});
const today = dailyBudget(ROUTE_SEARCH_DAILY_BUDGET);

// POST, so nothing caches it: each search costs the routing provider's credits, and the browser
// keeps its own answers for the session.
export async function POST(request: Request): Promise<Response> {
  if (crossSite(request.headers)) return new Response(null, { status: 403 });
  const parsed = routesRequest(await request.json().catch(() => null));
  if (!parsed) return answer({ ok: false, error: "badInput" });
  const now = Date.now();
  // First, so a search the day's budget refuses doesn't use up the client's own. The browser
  // already says the planner has reached its limit for today.
  if (!today.allow(now)) return answer({ ok: false, error: "quotaExceeded" });
  if (!searches.allow(clientIp(request.headers), now)) {
    today.giveBack(now);
    return answer({ ok: false, error: "tooMany" });
  }
  const result = await routingProvider().findRoutes({
    points: parsed.points,
    alternatives: ROUTE_ALTERNATIVES,
  });
  // Counted before the call, so searches running at once can't all slip in under the budget.
  // Handed back only when no billed request was made: no key, or a key the provider refused.
  // A timeout, an outage, an answer that couldn't be read or the provider's own limit may
  // still have cost credits, so it stays spent.
  if (!result.ok && result.error === "notConfigured") today.giveBack(now);
  return answer(result);
}

const answer = (result: RoutingResult) =>
  Response.json(result, { status: result.ok ? 200 : ERROR_STATUS[result.error] });

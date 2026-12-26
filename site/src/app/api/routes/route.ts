import {
  ERROR_STATUS,
  ROUTE_ALTERNATIVES,
  ROUTE_CREDIT_LIMIT,
  routesRequest,
} from "@/routing/api.helpers";
import { routingProvider } from "@/routing/provider";
import type { RoutingResult } from "@/routing/types";
import { type RateLimiter, rateLimiter } from "@/shared/rate-limiter";
import { clientIp, crossSite } from "@/shared/request";

// A chained search through many places takes several requests; above the provider's 50 s
// deadline for one search, and within every Vercel plan's limit.
export const maxDuration = 60;

// Credits counted in memory per server instance, not globally: it slows one client down,
// GraphHopper's own daily limit (answered as quotaExceeded) caps the credits spent, and a
// firewall rule at the host can limit across instances.
const credits: RateLimiter = rateLimiter({
  limit: ROUTE_CREDIT_LIMIT.credits,
  windowMs: ROUTE_CREDIT_LIMIT.windowMs,
});

// POST, so nothing caches it: each search costs the routing provider's credits, and the browser
// keeps its own answers for the session.
export async function POST(request: Request): Promise<Response> {
  if (crossSite(request.headers)) return new Response(null, { status: 403 });
  const parsed = routesRequest(await request.json().catch(() => null));
  if (!parsed) return answer({ ok: false, error: "badInput" });
  const provider = routingProvider();
  const client = clientIp(request.headers);
  let charged = provider.credits(parsed.points.length);
  if (!(await credits.allow(client, Date.now(), charged))) {
    return answer({ ok: false, error: "tooMany" });
  }
  const { result, spent } = await provider.findRoutes({
    points: parsed.points,
    alternatives: ROUTE_ALTERNATIVES,
    signal: request.signal,
    canSpend: async (extra) => {
      if (!(await credits.allow(client, Date.now(), extra))) return false;
      charged += extra;
      return true;
    },
  });
  if (spent > charged) await credits.record(client, Date.now(), spent - charged);
  return answer(result);
}

const answer = (result: RoutingResult) =>
  Response.json(result, { status: result.ok ? 200 : ERROR_STATUS[result.error] });

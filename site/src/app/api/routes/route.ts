import { crossSite, ERROR_STATUS, ROUTE_ALTERNATIVES, routesRequest } from "@/routing/api.helpers";
import { routingProvider } from "@/routing/provider";
import type { RoutingResult } from "@/routing/types";

// POST, so nothing caches it: each search costs the routing provider's credits, and the browser
// keeps its own answers for the session.
export async function POST(request: Request): Promise<Response> {
  if (crossSite(request.headers)) return new Response(null, { status: 403 });
  const parsed = routesRequest(await request.json().catch(() => null));
  if (!parsed) return answer({ ok: false, error: "badInput" });
  const result = await routingProvider().findRoutes({
    points: parsed.points,
    alternatives: ROUTE_ALTERNATIVES,
  });
  return answer(result);
}

const answer = (result: RoutingResult) =>
  Response.json(result, { status: result.ok ? 200 : ERROR_STATUS[result.error] });

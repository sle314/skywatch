import "server-only";
import type { Env, RoutingProvider } from "@/routing/provider";
import {
  GRAPHHOPPER_URL,
  parseRoutes,
  routeRequestBody,
} from "@/routing/providers/graphhopper.helpers";
import type { RoutingError, RoutingResult } from "@/routing/types";

const TIMEOUT_MS = 30_000;

const ERRORS: Record<number, RoutingError> = {
  400: "badInput",
  401: "notConfigured",
  403: "notConfigured",
  429: "quotaExceeded",
};

/** GraphHopper's hosted Routing API; needs `GRAPHHOPPER_API_KEY` (each search costs credits). */
export function graphHopper(env: Env): RoutingProvider {
  const key = env.GRAPHHOPPER_API_KEY?.trim();
  return {
    async findRoutes({ points, alternatives }): Promise<RoutingResult> {
      if (!key) return { ok: false, error: "notConfigured" };
      // The key rides in the URL, so neither the URL nor the error text is ever logged.
      const url = `${GRAPHHOPPER_URL}?${new URLSearchParams({ key })}`;
      try {
        const response = await fetch(url, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(routeRequestBody(points, alternatives)),
          signal: AbortSignal.timeout(TIMEOUT_MS),
          cache: "no-store",
        });
        if (!response.ok) {
          console.warn("routing_request_failed", {
            provider: "graphhopper",
            status: response.status,
          });
          return { ok: false, error: ERRORS[response.status] ?? "unavailable" };
        }
        const routes = parseRoutes(await response.json(), points.length - 2);
        if (routes) return { ok: true, routes };
        console.warn("routing_parse_failed", { provider: "graphhopper" });
        return { ok: false, error: "unavailable" };
      } catch (error) {
        console.warn("routing_request_failed", {
          provider: "graphhopper",
          error: error instanceof Error ? error.name : "unknown",
        });
        return { ok: false, error: "unavailable" };
      }
    },
  };
}

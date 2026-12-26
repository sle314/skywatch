import "server-only";
import type { Env, RoutingProvider } from "@/routing/provider";
import {
  GRAPHHOPPER_URL,
  maxPointsOf,
  parseRoutes,
  routeRequestBody,
} from "@/routing/providers/graphhopper.helpers";
import {
  chainCredits,
  isWholeLeg,
  joinedPath,
  legCredits,
  legsOf,
  planLimitOf,
  refusesTooMany,
} from "@/routing/providers/graphhopper-legs.helpers";
import type { LatLon, RoutingError, RoutingResult } from "@/routing/types";
import { fetchJson } from "@/shared/fetch-json";
import { isRecord } from "@/shared/json";

const TIMEOUT_MS = 30_000;
/** A whole search, every leg included, ends by then: before the route handler's `maxDuration`
 * (60 s) and the browser's own timeout (100 s), so the visitor gets an answer. */
const CHAIN_DEADLINE_MS = 50_000;
/** Legs asked at once after the first, gentle on a rate limit the free plan doesn't publish. */
const LEGS_AT_ONCE = 3;
/** A search between two points asks for alternatives, which GraphHopper charges as 2 credits. */
const BETWEEN_CREDITS = 2;

const ERRORS: Record<number, RoutingError> = {
  400: "badInput",
  401: "notConfigured",
  403: "notConfigured",
  429: "quotaExceeded",
};

/** The points per request GraphHopper's answers showed the plan takes, when fewer than
 * `GRAPHHOPPER_MAX_POINTS` says: kept for the server instance's lifetime, as the plan doesn't
 * change between searches. */
export interface PlanLimits {
  points: number | null;
}

const planLimits: PlanLimits = { points: null };

type Failure = { error: RoutingError; status?: number; body?: string };
type Answer = { ok: true; json: unknown } | ({ ok: false } & Failure);
type Chain =
  | { ok: true; paths: Record<string, unknown>[] }
  | ({ ok: false; atFirstLeg: boolean } & Failure);
type Tally = { spent: number };

/** Aborts at `ms`, by a timer fake timers drive, unlike `AbortSignal.timeout`. */
function deadlineSignal(ms: number) {
  const controller = new AbortController();
  const timer = setTimeout(
    () => controller.abort(new DOMException("search deadline passed", "TimeoutError")),
    ms,
  );
  return { signal: controller.signal, clear: () => clearTimeout(timer) };
}

const firstPath = (json: unknown) =>
  isRecord(json) && Array.isArray(json.paths) && isRecord(json.paths[0]) ? json.paths[0] : null;

/** GraphHopper's hosted Routing API; needs `GRAPHHOPPER_API_KEY` (each search costs credits). A
 * search through more points than `GRAPHHOPPER_MAX_POINTS` goes in legs, stitched into one. */
export function graphHopper(env: Env, limits: PlanLimits = planLimits): RoutingProvider {
  const key = env.GRAPHHOPPER_API_KEY?.trim();
  const configured = maxPointsOf(env);
  const maxPoints = () => Math.min(configured, limits.points ?? configured);

  async function ask(body: object, signal: AbortSignal): Promise<Answer> {
    // The key rides in the URL, so neither the URL nor the error text is ever logged.
    const url = `${GRAPHHOPPER_URL}?${new URLSearchParams({ key: key ?? "" })}`;
    const fetched = await fetchJson(url, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body),
      signal,
      cache: "no-store",
    });
    if (fetched.ok) return { ok: true, json: fetched.json };
    switch (fetched.failed) {
      case "network":
        console.warn("routing_request_failed", {
          provider: "graphhopper",
          error: fetched.error instanceof Error ? fetched.error.name : "unknown",
        });
        return { ok: false, error: "unavailable" };
      case "unreadable":
        console.warn("routing_request_failed", { provider: "graphhopper", status: fetched.status });
        return { ok: false, error: "unavailable" };
      case "status": {
        const { status, response } = fetched;
        console.warn("routing_request_failed", { provider: "graphhopper", status });
        const text = status === 400 ? await response.text().catch(() => "") : "";
        return { ok: false, error: ERRORS[status] ?? "unavailable", status, body: text };
      }
    }
  }

  /** Every leg's path in order, the first leg alone and then a few at a time, or the first
   * failure in time: a leg failing cancels those in flight, whose aborts never replace it. */
  async function chain(
    points: LatLon[],
    legSize: number,
    deadline: AbortSignal,
    tally: Tally,
  ): Promise<Chain> {
    const search = new AbortController();
    const outcome: { failure: Failure | null } = { failure: null };
    const fail = (reason: Failure) => {
      outcome.failure ??= reason;
      search.abort();
    };
    const leg = async (legPoints: LatLon[]): Promise<Record<string, unknown> | null> => {
      if (deadline.aborted) fail({ error: "unavailable" });
      if (outcome.failure) return null;
      const signal = AbortSignal.any([deadline, search.signal, AbortSignal.timeout(TIMEOUT_MS)]);
      tally.spent += legCredits(legPoints.length);
      const answer = await ask(routeRequestBody(legPoints, 1), signal);
      if (!answer.ok) {
        fail(deadline.aborted ? { error: "unavailable" } : answer);
        return null;
      }
      const path = firstPath(answer.json);
      if (!path || !isWholeLeg(path)) {
        console.warn("routing_parse_failed", { provider: "graphhopper" });
        fail({ error: "unavailable" });
        return null;
      }
      return path;
    };
    const legs = legsOf(points, legSize);
    const rounds = [legs.slice(0, 1)];
    for (let start = 1; start < legs.length; start += LEGS_AT_ONCE) {
      rounds.push(legs.slice(start, start + LEGS_AT_ONCE));
    }
    const paths: Record<string, unknown>[] = [];
    for (const [index, round] of rounds.entries()) {
      const answers = await Promise.all(round.map(leg));
      if (outcome.failure) return { ok: false, ...outcome.failure, atFirstLeg: index === 0 };
      paths.push(...answers.filter((path) => path !== null));
    }
    return { ok: true, paths };
  }

  /** A failed first leg's 400 refusing too many points is the plan's limit: say so, and answer
   * the plan's number when the answer names one below the legs tried. */
  function learnedLimit(failure: Failure, legSize: number): number | null {
    if (failure.status !== 400 || !refusesTooMany(failure.body ?? "")) return null;
    const allowed = planLimitOf(failure.body ?? "");
    console.warn("routing_plan_limit_lower", {
      provider: "graphhopper",
      status: failure.status,
      allowed,
      configured,
    });
    return allowed !== null && allowed < legSize ? allowed : null;
  }

  async function throughVias(
    points: LatLon[],
    deadline: AbortSignal,
    canSpend: (extra: number) => Promise<boolean>,
    tally: Tally,
  ): Promise<RoutingResult> {
    const legSize = Math.min(maxPoints(), points.length);
    const price = chainCredits(points.length, legSize);
    let result = await chain(points, legSize, deadline, tally);
    if (!result.ok && result.atFirstLeg && legSize > 2) {
      const allowed = learnedLimit(result, legSize);
      if (allowed !== null) {
        const extra = tally.spent + chainCredits(points.length, allowed) - price;
        if (extra > 0 && !(await canSpend(extra))) return { ok: false, error: "tooMany" };
        result = await chain(points, allowed, deadline, tally);
        // Kept only once legs of that size went through, so a misread answer never lowers it.
        if (result.ok) limits.points = allowed;
      }
    }
    if (!result.ok) return { ok: false, error: result.error };
    const routes = parseRoutes({ paths: [joinedPath(result.paths)] }, points.length - 2);
    if (routes) return { ok: true, routes };
    console.warn("routing_parse_failed", { provider: "graphhopper" });
    return { ok: false, error: "unavailable" };
  }

  async function between(
    points: LatLon[],
    alternatives: number,
    deadline: AbortSignal,
    tally: Tally,
  ): Promise<RoutingResult> {
    const signal = AbortSignal.any([deadline, AbortSignal.timeout(TIMEOUT_MS)]);
    tally.spent += BETWEEN_CREDITS;
    const answer = await ask(routeRequestBody(points, alternatives), signal);
    if (!answer.ok) return { ok: false, error: answer.error };
    const routes = parseRoutes(answer.json);
    if (routes) return { ok: true, routes };
    console.warn("routing_parse_failed", { provider: "graphhopper" });
    return { ok: false, error: "unavailable" };
  }

  return {
    async findRoutes({ points, alternatives, signal, canSpend = async () => true }) {
      if (!key) return { result: { ok: false, error: "notConfigured" }, spent: 0 };
      const deadline = deadlineSignal(CHAIN_DEADLINE_MS);
      const stop = signal ? AbortSignal.any([deadline.signal, signal]) : deadline.signal;
      const tally: Tally = { spent: 0 };
      try {
        const result =
          points.length === 2
            ? await between(points, alternatives, stop, tally)
            : await throughVias(points, stop, canSpend, tally);
        return { result, spent: tally.spent };
      } finally {
        deadline.clear();
      }
    },
    credits: (pointCount) =>
      pointCount <= 2 ? BETWEEN_CREDITS : chainCredits(pointCount, maxPoints()),
  };
}

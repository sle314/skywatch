import { isRecord } from "@/shared/json";

// A search through more points than GraphHopper's plan takes in one request goes as several
// requests, legs that each start where the one before ended, stitched back into one path.

/** Consecutive legs of at most `maxPoints` points, each after the first starting at the last
 * point of the one before. */
export function legsOf<T>(points: T[], maxPoints: number): T[][] {
  const step = Math.max(maxPoints, 2) - 1;
  const legs: T[][] = [];
  for (let start = 0; start < points.length - 1; start += step) {
    legs.push(points.slice(start, start + step + 1));
  }
  return legs;
}

/** GraphHopper charges a request of up to this many points one credit, and more points their
 * count over this (https://www.graphhopper.com/faq/what-is-one-credit/). */
const POINTS_PER_CREDIT = 10;

/** The credits one request through `pointCount` points costs, rounded up so it stays whole. */
export const legCredits = (pointCount: number) =>
  Math.max(1, Math.ceil(pointCount / POINTS_PER_CREDIT));

/** The credits a search through `pointCount` points costs in legs of at most `maxPoints`. */
export function chainCredits(pointCount: number, maxPoints: number): number {
  const indices = Array.from({ length: pointCount }, (_, index) => index);
  return legsOf(indices, maxPoints).reduce((sum, leg) => sum + legCredits(leg.length), 0);
}

// GraphHopper's FAQ gives "Too many locations …: 100, allowed: 80." as an example, not a
// contract, so a few wordings are tried.
const LIMIT_PATTERNS = [
  /allowed:?\s*(\d+)/i,
  /max(?:imum)?\.?\s*(?:of\s*)?(\d+)/i,
  /limit\D{0,40}?(\d+)/i,
];

/** Only a refusal of too many points names the plan's limit: another 400 (a point not found, a
 * bad parameter) can carry a small number that is no limit at all. */
export const refusesTooMany = (message: string) =>
  /too many|exceed/i.test(message) && /\b(?:points?|locations?)\b/i.test(message);

/** The points per request named in GraphHopper's answer refusing too many, or null. */
export function planLimitOf(message: string): number | null {
  if (!refusesTooMany(message)) return null;
  for (const pattern of LIMIT_PATTERNS) {
    const limit = Number(pattern.exec(message)?.[1]);
    if (Number.isInteger(limit) && limit >= 2) return limit;
  }
  return null;
}

/** GraphHopper's sign for arriving at a request's last point, and for reaching one between. */
const FINISH = 4;
const REACHED_VIA = 5;

const lineOf = (value: unknown): unknown[] =>
  isRecord(value) && Array.isArray(value.coordinates) ? value.coordinates : [];

const numberOr = (value: unknown, fallback: number) =>
  typeof value === "number" ? value : fallback;

const isFiniteNumber = (value: unknown): value is number =>
  typeof value === "number" && Number.isFinite(value);

/** Whether a leg's path can be stitched: a line of two points or more, with its distance and
 * time, as a leg missing any of them would leave a gap or a wrong total in the route. */
export function isWholeLeg(path: Record<string, unknown>): boolean {
  return (
    lineOf(path.points).length >= 2 && isFiniteNumber(path.distance) && isFiniteNumber(path.time)
  );
}

/** An interval `[from, to, …]` moved `offset` points on; anything else as it was. */
function shifted(interval: unknown, offset: number): unknown {
  if (!Array.isArray(interval)) return interval;
  const [from, to, ...rest] = interval;
  return [numberOr(from, Number.NaN) + offset, numberOr(to, Number.NaN) + offset, ...rest];
}

/** The legs' paths stitched into one, as GraphHopper would answer it through every point: the
 * shared point at each join kept once, every index moved on by the points before it, each leg's
 * finish but the last a stop on the way. */
export function joinedPath(paths: Record<string, unknown>[]): Record<string, unknown> {
  const [only] = paths;
  if (paths.length === 1 && only) return only;
  const coordinates: unknown[] = [];
  const waypoints: unknown[] = [];
  const details: Record<string, unknown[]> = {};
  const instructions: unknown[] = [];
  let distance = 0;
  let time = 0;
  let offset = 0;
  paths.forEach((path, index) => {
    const line = lineOf(path.points);
    const join = index === 0 ? 0 : 1;
    coordinates.push(...line.slice(join));
    waypoints.push(...lineOf(path.snapped_waypoints).slice(join));
    distance += numberOr(path.distance, Number.NaN);
    time += numberOr(path.time, Number.NaN);
    if (isRecord(path.details)) {
      for (const [name, entries] of Object.entries(path.details)) {
        if (!Array.isArray(entries)) continue;
        details[name] = [...(details[name] ?? []), ...entries.map((e) => shifted(e, offset))];
      }
    }
    const last = index === paths.length - 1;
    for (const instruction of Array.isArray(path.instructions) ? path.instructions : []) {
      if (!isRecord(instruction)) continue;
      const sign = instruction.sign === FINISH && !last ? REACHED_VIA : instruction.sign;
      instructions.push({ ...instruction, sign, interval: shifted(instruction.interval, offset) });
    }
    offset += Math.max(line.length - 1, 0);
  });
  return {
    distance,
    time,
    points: { type: "LineString", coordinates },
    snapped_waypoints: { type: "LineString", coordinates: waypoints },
    details,
    instructions,
  };
}

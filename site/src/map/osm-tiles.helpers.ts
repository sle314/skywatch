/** How a tile asked for ended. */
export type TileOutcome = "loaded" | "failed";

/** How many of the latest tiles to answer the map's health is judged by, so a failure after
 * the first view loaded still shows, and a pan's few edge tiles don't decide it alone. */
export const RECENT_TILES = 8;

/** The latest outcomes, `outcome` last, at most `RECENT_TILES` of them. */
export const withOutcome = (recent: readonly TileOutcome[], outcome: TileOutcome): TileOutcome[] =>
  [...recent, outcome].slice(-RECENT_TILES);

/** Whether the map's background loads: failed only when none of the latest tiles loaded and
 * either every tile asked has answered or a full window of them failed, so the first error
 * before the rest load, or one stray tile missing at the world's edge, leaves it fine. */
export const tileHealth = ({
  pending,
  recent,
}: {
  /** Tiles asked for that haven't answered yet. */
  pending: number;
  recent: readonly TileOutcome[];
}) =>
  recent.length > 0 &&
  !recent.includes("loaded") &&
  (pending === 0 || recent.length >= RECENT_TILES)
    ? "failed"
    : "fine";

export type TileHealth = ReturnType<typeof tileHealth>;

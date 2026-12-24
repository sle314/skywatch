import { describe, expect, it } from "vitest";
import { OSM_COPYRIGHT_URL, OSM_MAX_ZOOM, OSM_TILE_URL, osmTileOptions } from "@/map/osm-tiles";
import { RECENT_TILES, type TileOutcome, tileHealth, withOutcome } from "@/map/osm-tiles.helpers";

const failed = (count: number): TileOutcome[] => Array.from({ length: count }, () => "failed");

describe("tileHealth", () => {
  it("is fine before any tile answers", () => {
    expect(tileHealth({ pending: 6, recent: [] })).toBe("fine");
  });

  it("is fine at a first error while the other tiles are still on their way", () => {
    expect(tileHealth({ pending: 5, recent: ["failed"] })).toBe("fine");
  });

  it("is fine when some recent tiles load though one failed", () => {
    expect(tileHealth({ pending: 0, recent: ["loaded", "loaded", "failed"] })).toBe("fine");
  });

  it("fails when every tile asked failed", () => {
    expect(tileHealth({ pending: 0, recent: failed(3) })).toBe("failed");
  });

  it("fails once a full window of tiles failed, though more are on their way", () => {
    expect(tileHealth({ pending: 4, recent: failed(RECENT_TILES) })).toBe("failed");
  });

  it("fails when tiles stop loading after the first view loaded", () => {
    let recent: TileOutcome[] = [];
    for (let tile = 0; tile < 12; tile++) recent = withOutcome(recent, "loaded");
    expect(tileHealth({ pending: 0, recent })).toBe("fine");
    for (let tile = 0; tile < RECENT_TILES; tile++) recent = withOutcome(recent, "failed");
    expect(tileHealth({ pending: 3, recent })).toBe("failed");
  });

  it("is fine again once a tile loads", () => {
    expect(tileHealth({ pending: 0, recent: withOutcome(failed(RECENT_TILES), "loaded") })).toBe(
      "fine",
    );
  });
});

describe("withOutcome", () => {
  it("keeps the latest outcomes, the newest last", () => {
    const recent = withOutcome(failed(RECENT_TILES), "loaded");
    expect(recent).toHaveLength(RECENT_TILES);
    expect(recent.at(-1)).toBe("loaded");
  });
});

describe("osmTileOptions", () => {
  it("carries the attribution and the server's deepest zoom, nothing raising the buffer", () => {
    expect(osmTileOptions("© OSM")).toEqual({ maxZoom: OSM_MAX_ZOOM, attribution: "© OSM" });
    expect(osmTileOptions("© OSM")).not.toHaveProperty("keepBuffer");
  });
});

describe("the tile server", () => {
  it("is the policy's one https host, with no subdomains", () => {
    const url = new URL(OSM_TILE_URL.replace("{z}/{x}/{y}", "1/2/3"));
    expect(url.protocol).toBe("https:");
    expect(url.host).toBe("tile.openstreetmap.org");
    expect(OSM_TILE_URL).not.toContain("{s}");
    expect(new URL(OSM_COPYRIGHT_URL).host).toBe("www.openstreetmap.org");
  });
});

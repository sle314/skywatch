// OpenStreetMap's tile server, as its usage policy asks to be used:
// https://operations.osmfoundation.org/policies/tiles/

/** The policy's one URL: the old a/b/c subdomains may be slowed or withdrawn without notice. */
export const OSM_TILE_URL = "https://tile.openstreetmap.org/{z}/{x}/{y}.png";

/** The deepest zoom the server renders. */
export const OSM_MAX_ZOOM = 19;

/** Where the attribution must link. */
export const OSM_COPYRIGHT_URL = "https://www.openstreetmap.org/copyright";

/** The tile layer's options, shaped as Leaflet's `TileLayerOptions` without depending on it. */
export interface OsmTileOptions {
  maxZoom: number;
  attribution: string;
}

/** Leaflet's defaults otherwise: tiles for the viewport only, as the policy counts any tile the
 * viewer isn't looking at as bulk fetching, so nothing raises `keepBuffer` or preloads. */
export const osmTileOptions = (attribution: string): OsmTileOptions => ({
  maxZoom: OSM_MAX_ZOOM,
  attribution,
});

// Class lookups for the lines Leaflet draws on the route map. Leaflet writes a line's colour as
// an SVG attribute, which any CSS class outranks, so the theme's colours come as classes.

export const ROUTE_LINE_LOOKS = {
  casing: { className: "stroke-background", weight: 8, opacity: 1 },
  selected: { className: "stroke-primary", weight: 5, opacity: 1 },
  alternative: {
    className: "stroke-muted-foreground",
    weight: 4,
    opacity: 0.6,
    dashArray: "6 8",
  },
} as const;

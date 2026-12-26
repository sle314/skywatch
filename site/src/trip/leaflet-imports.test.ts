import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";

const source = fileURLToPath(new URL("..", import.meta.url));

const files = readdirSync(source, { recursive: true, encoding: "utf8" })
  .filter((path) => /\.tsx?$/.test(path) && !/\.test\.tsx?$/.test(path))
  .map((path) => ({
    path: path.split("\\").join("/"),
    code: readFileSync(join(source, path), "utf8"),
  }));

/** The modules a file imports or re-exports at run time (an `import type` or `export type` is
 * erased, so it doesn't count). */
const staticImports = (code: string) =>
  [...code.matchAll(/^\s*(?:import|export)\s+(type\s+)?[^;]*?["']([^"']+)["']/gm)]
    .filter(([, type]) => !type)
    .map(([, , from]) => from ?? "");

/** Every module a file loads at run time, `require` and `import()` included. */
const loaded = (code: string) => [
  ...staticImports(code),
  ...[...code.matchAll(/\b(?:require|import)\(\s*["']([^"']+)["']\s*\)/g)].map(
    ([, from]) => from ?? "",
  ),
];

const filesWhere = (loads: (code: string) => string[], module: RegExp) =>
  files
    .filter(({ code }) => loads(code).some((from) => module.test(from)))
    .map(({ path }) => path)
    .sort();

const dynamicImporting = (module: string) =>
  files
    .filter(({ code }) => code.includes(`import("${module}")`))
    .map(({ path }) => path)
    .sort();

describe("Leaflet", () => {
  it("is imported only by the map's canvas, which reads window as it loads", () => {
    expect(filesWhere(loaded, /^leaflet(\/|$)/)).toEqual([
      "trip/map/route-map-canvas.tsx",
      "trip/map/use-route-map-canvas.ts",
    ]);
    expect(filesWhere(loaded, /^@\/trip\/map\/use-route-map-canvas$/)).toEqual([
      "trip/map/route-map-canvas.tsx",
    ]);
  });

  it("is caught however a file loads it", () => {
    for (const code of [
      'export { map } from "leaflet";',
      'export * from "leaflet";',
      'const L = require("leaflet");',
      'const L = await import("leaflet");',
      'import "leaflet/dist/leaflet.css";',
    ]) {
      expect(loaded(code)).toContain(code.includes("css") ? "leaflet/dist/leaflet.css" : "leaflet");
    }
    expect(loaded('import type { Map } from "leaflet";')).toEqual([]);
    expect(loaded('export type { Map } from "leaflet";')).toEqual([]);
  });

  it("reaches the page only through the panel's dynamic import, kept out of the server", () => {
    expect(filesWhere(staticImports, /^@\/trip\/map\/route-map-canvas$/)).toEqual([]);
    expect(dynamicImporting("@/trip/map/route-map-canvas")).toEqual(["trip/map/route-map.tsx"]);
    const panel = files.find(({ path }) => path === "trip/map/route-map.tsx")?.code ?? "";
    expect(panel).toMatch(/dynamic<\w+>\(\s*\(\) =>\s*import\("@\/trip\/map\/route-map-canvas"\)/);
    expect(panel).toContain("ssr: false");
  });
});

import { createTranslator } from "next-intl";
import { describe, expect, it } from "vitest";
import { messages } from "@/i18n/messages";
import type { RoutePoint } from "@/routing/types";
import { altitudeView } from "@/trip/graph/route-altitude.helpers";

const t = createTranslator({ locale: "en", messages });
const point = (km: number, altitude?: number): RoutePoint => ({
  latitude: 45,
  longitude: 15,
  km,
  seconds: km * 36,
  altitude,
});
const panel = { left: 48, right: 248, top: 0, bottom: 100 };
const xOf = (each: RoutePoint) => panel.left + each.km * 2;

describe("altitudeView", () => {
  it("draws the road's height on round metres, naming its highest point", () => {
    const view = altitudeView([point(0, 120), point(50, 1370), point(100, 300)], xOf, panel, t);
    expect(view?.ticks.map((tick) => tick.label)).toEqual(["0 m", "500 m", "1,000 m", "1,500 m"]);
    expect(view?.peak).toEqual({
      x: 148,
      y: 8.7,
      label: "1,370 m",
      labelX: 153,
      labelAnchor: "start",
    });
    expect(view?.line).toBe("M48 92 L148 8.7 L248 80");
    expect(view?.area).toBe("M48 92 L148 8.7 L248 80 L248 100 L48 100 Z");
    expect(view?.summary).toBe("The road runs between 120 and 1,370 m above sea level");
  });

  it("keeps the road's true top on a long road it draws only some points of", () => {
    const road = Array.from({ length: 1001 }, (_, km) => point(km / 10, km === 333 ? 2504 : 500));
    const view = altitudeView(road, xOf, panel, t);
    expect(view?.peak?.label).toBe("2,504 m");
    expect(view?.line.split(" L")).toHaveLength(335);
  });

  it("waits for the road's heights", () => {
    expect(altitudeView([point(0), point(100)], xOf, panel, t)).toBeNull();
  });
});

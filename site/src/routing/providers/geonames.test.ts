import { describe, expect, it, vi } from "vitest";
import { geoNames, TOWNS_FILE } from "@/routing/providers/geonames";

const FIXTURE = new URL("../fixtures/geonames-towns.tsv", import.meta.url).pathname;
const names = (result: Awaited<ReturnType<ReturnType<typeof geoNames>["nearestTowns"]>>) =>
  result.ok ? result.towns.map((town) => town?.name ?? null) : result.error;

describe("geoNames", () => {
  it("answers each sample's nearest town from the file", async () => {
    const result = await geoNames({}, FIXTURE).nearestTowns(
      [
        { latitude: 45.9, longitude: 15.6 },
        { latitude: 46.05, longitude: 14.51 },
        { latitude: 44, longitude: 10 },
      ],
      15,
    );
    expect(names(result)).toEqual(["Brežice", "Ljubljana", null]);
  });

  it("answers unavailable when the file can't be read", async () => {
    const error = vi.spyOn(console, "error").mockImplementation(() => {});
    const result = await geoNames({}, `${FIXTURE}.missing`).nearestTowns(
      [{ latitude: 45, longitude: 15 }],
      15,
    );
    expect(result).toEqual({ ok: false, error: "unavailable" });
    expect(error).toHaveBeenCalledWith("towns_file_unreadable", expect.any(Object));
    error.mockRestore();
  });

  it("finds the right towns in the bundled file, quickly", async () => {
    const started = performance.now();
    const result = await geoNames({}, TOWNS_FILE).nearestTowns(
      [
        { latitude: 45.81, longitude: 15.98 }, // Zagreb's centre, not its district "Centar"
        { latitude: 46.05, longitude: 14.5 },
        { latitude: 39.5, longitude: -8.6 }, // the A1 near Torres Novas
        { latitude: 40, longitude: -35 }, // mid-Atlantic
      ],
      15,
    );
    expect(performance.now() - started).toBeLessThan(2000);
    if (!result.ok) throw new Error(result.error);
    const [zagreb, ljubljana, portugal, atlantic] = result.towns;
    expect(zagreb?.name).toBe("Zagreb");
    expect(ljubljana?.name).toBe("Ljubljana");
    expect(portugal?.name).toBe("Torres Novas");
    expect(atlantic).toBeNull();
  });
});

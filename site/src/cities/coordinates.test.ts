import { describe, expect, it } from "vitest";
import { coordinates } from "@/cities/coordinates";

describe("coordinates", () => {
  it("rounds to the asked digits", () => {
    expect(coordinates({ latitude: 38.71667, longitude: -9.13333 })).toBe("38.7167, -9.1333");
    expect(coordinates({ latitude: 38.71667, longitude: -9.13333 }, 2)).toBe("38.72, -9.13");
  });
});

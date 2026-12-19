import { describe, expect, it } from "vitest";
import { sliderValue } from "@/shared/slider-value";

describe("sliderValue", () => {
  it("reads one number either way", () => {
    expect(sliderValue(7, 10)).toBe(7);
    expect(sliderValue([4], 10)).toBe(4);
    expect(sliderValue([], 10)).toBe(10);
  });
});

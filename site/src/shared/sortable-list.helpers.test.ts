import { describe, expect, it } from "vitest";
import { dragTransform } from "@/shared/sortable-list.helpers";

describe("dragTransform", () => {
  it("moves whole pixels and leaves a resting row alone", () => {
    expect(dragTransform({ x: 0.4, y: 12.6 })).toBe("translate3d(0px, 13px, 0)");
    expect(dragTransform(null)).toBeUndefined();
  });
});

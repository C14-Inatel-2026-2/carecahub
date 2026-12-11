import { describe, expect, it } from "vitest";
import { getFluidGridDimensions } from "./fluid-background.engine";

describe("getFluidGridDimensions", () => {
  it("caps high-density displays at the configured performance resolution", () => {
    expect(getFluidGridDimensions(1600, 900, 1)).toEqual({
      width: 512,
      height: 288,
    });
    expect(getFluidGridDimensions(1600, 900, 2)).toEqual({
      width: 512,
      height: 288,
    });
  });
});

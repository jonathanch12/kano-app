import fc from "fast-check";
import { describe, expect, it } from "vitest";
import {
  clampDragTilt,
  MAX_TILT_DEG,
  shouldAnimateDrag,
  VELOCITY_TILT_FACTOR,
} from "@/lib/dragPhysics";

describe("Buoyant drag physics helpers (Task 92.2)", () => {
  // Feature: kano, Property 96: Buoyant drag velocity tilt clamping
  it("Property 96: clampDragTilt clamps finite velocities to [-10, 10] and preserves sign", () => {
    fc.assert(
      fc.property(fc.double({ noNaN: true, noDefaultInfinity: true }), (vx) => {
        const tilt = clampDragTilt(vx);
        const expected = Math.max(
          -MAX_TILT_DEG,
          Math.min(MAX_TILT_DEG, vx * VELOCITY_TILT_FACTOR)
        );
        expect(Number.isFinite(tilt)).toBe(true);
        expect(tilt).toBeGreaterThanOrEqual(-MAX_TILT_DEG);
        expect(tilt).toBeLessThanOrEqual(MAX_TILT_DEG);
        expect(tilt).toBe(expected === 0 ? 0 : expected);
        if (vx > 0) expect(tilt).toBeGreaterThanOrEqual(0);
        if (vx < 0) expect(tilt).toBeLessThanOrEqual(0);
      }),
      { numRuns: 100 }
    );
  });

  it("returns 0 for non-finite inputs and respects reduced motion", () => {
    expect(clampDragTilt(Number.NaN)).toBe(0);
    expect(clampDragTilt(Number.POSITIVE_INFINITY)).toBe(0);
    expect(clampDragTilt(Number.NEGATIVE_INFINITY)).toBe(0);
    expect(clampDragTilt(0)).toBe(0);
    expect(shouldAnimateDrag(true)).toBe(false);
    expect(shouldAnimateDrag(false)).toBe(true);
  });
});

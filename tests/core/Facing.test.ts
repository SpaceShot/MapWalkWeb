import { describe, expect, it } from "vitest";
import { clamp, forward, lookDirection, right, toRadians, wrapAngle } from "../../src/core/Facing";

// MapWalk's compass: yaw 0 faces north (-Z), +90 degrees faces east (+X). These tests pin that down,
// because getting a sign wrong here mirrors the whole world (and the map wouldn't match the 3D view).
describe("Facing", () => {
  const close = (actual: { x: number; z: number }, x: number, z: number) => {
    expect(actual.x).toBeCloseTo(x, 6);
    expect(actual.z).toBeCloseTo(z, 6);
  };

  it.each([
    [0, 0, -1], // north
    [90, 1, 0], // east
    [180, 0, 1], // south
    [-90, -1, 0], // west
  ])("yaw %i degrees walks forward toward (%i, %i)", (degrees, x, z) => {
    close(forward(toRadians(degrees)), x, z);
  });

  it("right is a quarter turn clockwise from forward", () => {
    for (let degrees = -180; degrees <= 180; degrees += 15) {
      const yaw = toRadians(degrees);
      close(right(yaw), forward(yaw + Math.PI / 2).x, forward(yaw + Math.PI / 2).z);
    }
  });

  it("the look direction is always 1 long and tilts up with positive pitch", () => {
    for (const pitch of [-1.4, -0.5, 0, 0.5, 1.4]) {
      const look = lookDirection(toRadians(30), pitch);
      expect(Math.hypot(look.x, look.y, look.z)).toBeCloseTo(1, 6);
      expect(Math.sign(look.y)).toBe(Math.sign(pitch));
    }
  });

  it("wrapAngle keeps angles in (-PI, PI] like MonoGame's MathHelper.WrapAngle", () => {
    expect(wrapAngle(0)).toBe(0);
    expect(wrapAngle(3 * Math.PI)).toBeCloseTo(Math.PI, 9);
    expect(wrapAngle(-Math.PI)).toBeCloseTo(Math.PI, 9);
    expect(wrapAngle(toRadians(270))).toBeCloseTo(toRadians(-90), 9);
    expect(wrapAngle(toRadians(-450))).toBeCloseTo(toRadians(-90), 9);
  });

  it("clamp", () => {
    expect(clamp(5, -1, 1)).toBe(1);
    expect(clamp(-5, -1, 1)).toBe(-1);
    expect(clamp(0.5, -1, 1)).toBe(0.5);
  });
});

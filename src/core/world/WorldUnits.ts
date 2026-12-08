/**
 * How the 2D grid maps into 3D space. C#: `WorldUnits.cs`. One grid cell is a 1 x 1 square on the ground.
 * Grid x becomes world X, grid y becomes world Z, and world Y points up.
 */
export const WorldUnits = {
  // 1.25 = 12.5 ft. A multiple of 0.25 (one row of bricks in the wall texture), so every wall ends on a whole row.
  wallHeight: 1.25,
  doorHeight: 0.8,
  lintelHeight: 0.1, // the wooden beam over a door; stone wall fills the rest above it
  eyeHeight: 0.55,
  pitDepth: 1.0,
} as const;

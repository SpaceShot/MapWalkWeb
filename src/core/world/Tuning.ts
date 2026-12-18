/** Numbers that change how the game feels. C#: `Tuning.cs` (copy changes from there). */
export const Tuning = {
  // Camera
  fieldOfViewDegrees: 60, // vertical; about 90 degrees across on a 16:9 window
  fogStart: 1.5, // cells: no fog closer than this
  fogEnd: 9, // cells: fully dark beyond this
  torchFlicker: 0.06, // how much the torch brightness wavers (0 = steady)

  // Head bob (only while walking; players can turn it off in ControlSettings)
  headBobHeight: 0.018, // cells up and down per step
  headBobSway: 0.008, // cells side to side per stride
  strideLength: 1.1, // cells walked per left+right pair of steps

  // Movement (cells per second, radians per second)
  walkSpeed: 2.2,
  runSpeed: 4.5, // with Shift
  keyTurnSpeed: 2.2, // arrow keys
  maxPitch: 1.3, // radians up or down (about 75 degrees)

  // Player body
  playerRadius: 0.2, // half the width of the player's collision square, in cells
  reachDistance: 1.3, // how far away a door or chest can be used, from its cell's centre

  // Props
  chestWidth: 0.4, // the chest's longer side, in cells (about 4 ft)
  barrelWidth: 0.22, // across the belly (about 2 ft); the model is 1.5 times as tall
  tableLength: 0.53, // the long side (about 5 ft); the model is half as deep
  altarWidth: 0.46, // the long side (about 5 ft)
  statueWidth: 0.23, // its square foot; the model is nearly three times as tall (about 7 ft)
  crateWidth: 0.35, // the crate is a cube, so this is its height too (about as tall as the chest)

  // Doors
  doorOpenSeconds: 0.45,
  secretDoorOpenSeconds: 1.2,
} as const;

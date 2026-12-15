import { CellType } from "../dungeon/CellType";
import type { DungeonGrid } from "../dungeon/DungeonGrid";
import type { GridPoint } from "../dungeon/GridPoint";
import type { Vector3Like } from "../Facing";
import { boxFromCorners, type Box2 } from "./Box2";

/** Where the moving part of a door is: turn by rotationY (radians, around +Y), then move to position. */
export interface DoorPose {
  readonly rotationY: number;
  readonly position: Vector3Like;
}

const Post = 0.12; // width of each door post, across the passage
const FrameDepth = 0.1; // half the frame's thickness, along the passage
const PanelThickness = 0.05;
const SlabThickness = 0.04; // secret door: thin, so the dead end it makes is nearly a full cell deep
const SlabRecess = 0.05; // how far the slab first pushes back before sliding
const SlabTravel = 0.98; // how far the secret slab then slides into the wall
const RecessPart = 0.2; // first 20% of the opening motion is the push back

/**
 * Where a door sits in its cell and how it moves. C#: `DoorLayout.cs`. Shared by the mesh builder (frames),
 * the renderer (moving panels) and collision, so all three agree.
 *
 * Positions inside the cell use two local axes: "along" runs with the passage (0..1) and "across" runs from one
 * side wall to the other (0..1). A normal door stands in the middle (along = 0.5), hinged on the post at
 * across = 0. A secret door's slab sits at the cell edge that faces the room, flush with the room's wall.
 * ```
 *        east-west passage (EastWest)          north-south passage
 *          across=0 ──────── x                    across=0 ─── x
 *          │ post                                 │
 *   along  │ ║ <- panel (along = 0.5)        along │  ══ panel
 *     ──>  │ post                              v   │
 *          z (across=1)                            z
 * ```
 */
export class DoorLayout {
  static readonly post = Post;
  static readonly frameDepth = FrameDepth;
  static readonly panelWidth = 1 - 2 * Post;
  static readonly panelThickness = PanelThickness;
  static readonly slabThickness = SlabThickness;

  constructor(
    readonly cell: GridPoint,
    readonly secret: boolean,
    readonly eastWest: boolean,
    readonly swingBack: boolean,
    readonly slabAtStart: boolean,
  ) {}

  static for(grid: DungeonGrid, cell: GridPoint): DoorLayout {
    const x = cell.x, z = cell.y;
    const eastWest = grid.isOpen(x - 1, z) && grid.isOpen(x + 1, z);
    const roomSide = grid.doorRoomSide(cell);
    return new DoorLayout(
      cell,
      grid.at(cell) === CellType.SecretDoor,
      eastWest,
      // An open door lies flat against the hinge-side wall of the previous cell if that wall exists.
      // For either passage direction, that wall is backed by grid cell (x-1, z-1).
      !grid.isOpen(x - 1, z - 1),
      // Put the secret slab on the room's side (the same rule the map uses to draw its wall line).
      roomSide.x < x || roomSide.y < z,
    );
  }

  /** World direction of +along and +across (unit vectors on the floor). */
  get alongDir(): Vector3Like { return this.eastWest ? { x: 1, y: 0, z: 0 } : { x: 0, y: 0, z: 1 }; }
  get acrossDir(): Vector3Like { return this.eastWest ? { x: 0, y: 0, z: 1 } : { x: 1, y: 0, z: 0 }; }

  /** Secret slab: the face toward the room (at the cell edge) and the back face, in along units. */
  get slabFront(): number { return this.slabAtStart ? 0 : 1; }
  get slabBack(): number { return this.slabAtStart ? SlabThickness : 1 - SlabThickness; }

  /** Local (along, height, across) to a world position. */
  toWorld(along: number, y: number, across: number): Vector3Like {
    return this.eastWest
      ? { x: this.cell.x + along, y, z: this.cell.y + across }
      : { x: this.cell.x + across, y, z: this.cell.y + along };
  }

  private box(along0: number, across0: number, along1: number, across1: number): Box2 {
    const a = this.toWorld(f(along0), 0, f(across0)), b = this.toWorld(f(along1), 0, f(across1));
    return boxFromCorners(f(a.x), f(a.z), f(b.x), f(b.z)); // collision in float, like C# (replays depend on it)
  }

  // ---- Movement (for drawing) ----

  // A rotation of `a` around +Y turns local +X toward (cos a, 0, -sin a), in MonoGame and in three.js alike.
  // These angles point the panel's local +X (its width) across the passage when closed, and along it when open.
  private get closedAngle(): number { return this.eastWest ? -Math.PI / 2 : 0; }
  private get openAngle(): number {
    if (this.eastWest) return this.swingBack ? -Math.PI : 0; // toward -X or +X
    return this.swingBack ? Math.PI / 2 : -Math.PI / 2; // toward -Z or +Z
  }

  /**
   * The moving part's pose for an openness (0 = closed, 1 = open). C#: `WorldMatrix(openness)`, which builds
   * `CreateRotationY(angle) * CreateTranslation(...)`. Here core code stays free of three.js, so it returns the
   * two parts and the renderer sets `mesh.rotation.y` and `mesh.position` (three applies rotation, then position).
   * The secret slab is built in place (closed), so it only moves.
   */
  pose(openness: number): DoorPose {
    if (this.secret) {
      // Two phases: push back away from the room, then slide sideways into the wall. Pushing back first stops
      // the moving slab sitting exactly on the room wall's plane, where the two would z-fight.
      const recess = clamp01(openness / RecessPart);
      const slide = clamp01((openness - RecessPart) / (1 - RecessPart));
      const away = this.slabAtStart ? 1 : -1;
      const a = this.alongDir, c = this.acrossDir;
      const push = away * recess * SlabRecess, travel = slide * SlabTravel;
      return { rotationY: 0, position: { x: a.x * push + c.x * travel, y: 0, z: a.z * push + c.z * travel } };
    }
    const angle = this.closedAngle + (this.openAngle - this.closedAngle) * openness;
    return { rotationY: angle, position: this.toWorld(0.5, 0, Post) };
  }

  // ---- Collision ----

  private openBlockers: readonly Box2[] | undefined;
  private closedBlockers: readonly Box2[] | undefined;

  /**
   * Adds this door's solid rectangles, given whether it is (logically) open, to `into`: a list the caller reuses
   * every frame (C#: `AddBlockers`). A C# Box2 is a struct, so making one costs nothing; here every `{ ... }` is an
   * object for the garbage collector. A door's boxes never change, so each set is made once and kept.
   */
  addBlockers(open: boolean, into: Box2[]): void {
    const boxes = open ? (this.openBlockers ??= this.blockers(true)) : (this.closedBlockers ??= this.blockers(false));
    for (const b of boxes) into.push(b);
  }

  private blockers(open: boolean): Box2[] {
    const half = 0.05;
    if (this.secret) return open ? [] : [this.box(this.slabFront, 0, this.slabBack, 1)];

    const boxes = [
      // The posts are always there.
      this.box(0.5 - FrameDepth, 0, 0.5 + FrameDepth, Post),
      this.box(0.5 - FrameDepth, 1 - Post, 0.5 + FrameDepth, 1),
    ];
    if (!open) boxes.push(this.box(0.5 - half, 0, 0.5 + half, 1));
    else {
      // The open panel lies along the wall, beside the hinge.
      const from = this.swingBack ? 0.5 - DoorLayout.panelWidth : 0.5, to = this.swingBack ? 0.5 : 0.5 + DoorLayout.panelWidth;
      boxes.push(this.box(from, Post - PanelThickness / 2, to, Post + PanelThickness / 2));
    }
    return boxes;
  }

  /** The space the door fills when closed; you can't close a door while standing in it. */
  get closedSpace(): Box2 {
    return this.secret ? this.box(this.slabFront, 0, this.slabBack, 1) : this.box(0.5 - FrameDepth, 0, 0.5 + FrameDepth, 1);
  }

  /** Where you'd bump into the closed door coming from the start side (for tests). */
  get closedNearAlong(): number {
    return this.secret ? Math.min(this.slabFront, this.slabBack) : 0.5 - 0.05;
  }
}

const f = Math.fround;

function clamp01(v: number): number {
  return Math.min(1, Math.max(0, v));
}

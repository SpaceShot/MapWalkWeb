import type { BufferGeometry } from "three";
import { CellType, isOpen } from "../core/dungeon/CellType";
import type { DungeonGrid } from "../core/dungeon/DungeonGrid";
import { pointKey } from "../core/dungeon/GridPoint";
import type { Vector3Like } from "../core/Facing";
import { DoorLayout } from "../core/world/DoorLayout";
import { WorldUnits } from "../core/world/WorldUnits";
import { Backward, Down, Forward, Left, MeshBuilder, negate, Right, Up } from "./MeshBuilder";

/** The dungeon's geometry, one per texture (one texture per draw call, as in MonoGame). C#: `DungeonMeshes`. */
export interface DungeonMeshes {
  readonly stone: BufferGeometry | undefined; // walls, pit and stair sides, secret doors
  readonly floor: BufferGeometry | undefined;
  readonly ceiling: BufferGeometry | undefined;
  readonly wood: BufferGeometry | undefined; // door frames
  /** One stone slab per secret door (keyed by pointKey), built in its closed position. */
  readonly secretSlabs: Map<string, BufferGeometry>;
}

const H = WorldUnits.wallHeight;
const v = (x: number, y: number, z: number): Vector3Like => ({ x, y, z });
const up = (p: Vector3Like, h: number): Vector3Like => ({ x: p.x, y: p.y + h, z: p.z });

/**
 * Turns the grid into 3D geometry. C#: `DungeonMeshBuilder.cs`. Only faces you could ever see are made:
 * a wall quad only where an open cell meets rock, facing into the open cell.
 */
export function buildDungeonMeshes(grid: DungeonGrid): DungeonMeshes {
  const stone = new MeshBuilder(), floor = new MeshBuilder(), ceiling = new MeshBuilder(), wood = new MeshBuilder();
  const secretSlabs = new Map<string, BufferGeometry>();

  for (let z = 0; z < grid.height; z++) {
    for (let x = 0; x < grid.width; x++) {
      const type = grid.get(x, z);
      if (!isOpen(type)) continue;

      // Ceiling: faces down.
      ceiling.addQuad(v(x, H, z), v(x + 1, H, z), v(x + 1, H, z + 1), v(x, H, z + 1), Down);

      // Floor (or a hole in it).
      switch (type) {
        case CellType.Pit:
          addShaft(stone, floor, x, z, WorldUnits.pitDepth);
          break;
        case CellType.StairsDown:
          addShaft(stone, floor, x, z, 0.5);
          addSteps(stone, x, z, -0.5);
          break;
        case CellType.StairsUp:
          addFloor(floor, x, z, 0);
          addSteps(stone, x, z, 0);
          break;
        default:
          addFloor(floor, x, z, 0);
      }

      // Walls: one per side that touches rock, facing into this cell.
      if (!grid.isOpen(x, z - 1)) addWall(stone, v(x, 0, z), v(x + 1, 0, z), 0, H, Backward); // north side, faces +Z
      if (!grid.isOpen(x, z + 1)) addWall(stone, v(x, 0, z + 1), v(x + 1, 0, z + 1), 0, H, Forward); // south, faces -Z
      if (!grid.isOpen(x - 1, z)) addWall(stone, v(x, 0, z), v(x, 0, z + 1), 0, H, Right); // west side, faces +X
      if (!grid.isOpen(x + 1, z)) addWall(stone, v(x + 1, 0, z), v(x + 1, 0, z + 1), 0, H, Left); // east, faces -X

      const cell = { x, y: z };
      if (type === CellType.Door) addDoorFrame(wood, stone, DoorLayout.for(grid, cell));
      if (type === CellType.SecretDoor) {
        const slab = buildSecretSlab(DoorLayout.for(grid, cell));
        if (slab) secretSlabs.set(pointKey(cell), slab);
      }
    }
  }
  return { stone: stone.build(), floor: floor.build(), ceiling: ceiling.build(), wood: wood.build(), secretSlabs };
}

function addFloor(floor: MeshBuilder, x: number, z: number, y: number): void {
  floor.addQuad(v(x, y, z), v(x + 1, y, z), v(x + 1, y, z + 1), v(x, y, z + 1), Up);
}

/** A vertical wall from p0 to p1 (both on the ground plane) between two heights. */
function addWall(mesh: MeshBuilder, p0: Vector3Like, p1: Vector3Like, bottom: number, top: number, normal: Vector3Like): void {
  mesh.addQuad(up(p0, bottom), up(p1, bottom), up(p1, top), up(p0, top), normal);
}

/** A square hole: four walls going down, facing inward, and a floor at the bottom. */
function addShaft(stone: MeshBuilder, floor: MeshBuilder, x: number, z: number, depth: number): void {
  addWall(stone, v(x, 0, z), v(x + 1, 0, z), -depth, 0, Backward);
  addWall(stone, v(x, 0, z + 1), v(x + 1, 0, z + 1), -depth, 0, Forward);
  addWall(stone, v(x, 0, z), v(x, 0, z + 1), -depth, 0, Right);
  addWall(stone, v(x + 1, 0, z), v(x + 1, 0, z + 1), -depth, 0, Left);
  addFloor(floor, x, z, -depth);
}

/** Four steps rising toward +X, starting at height `bottom`, 0.1 per step. */
function addSteps(stone: MeshBuilder, x: number, z: number, bottom: number): void {
  const Steps = 4;
  for (let i = 0; i < Steps; i++) {
    const x0 = x + 0.1 + (0.8 * i) / Steps, x1 = x + 0.9;
    stone.addBox(v(x0, bottom, z + 0.15), v(x1, bottom + 0.1 * (i + 1), z + 0.85));
  }
}

/** Two wooden posts and a lintel beam across the middle of the cell, with stone wall above it up to the ceiling. */
function addDoorFrame(wood: MeshBuilder, stone: MeshBuilder, door: DoorLayout): void {
  const box = (along0: number, y0: number, across0: number, along1: number, y1: number, across1: number, bottom = false, mesh = wood): void => {
    const a = door.toWorld(along0, y0, across0), b = door.toWorld(along1, y1, across1);
    mesh.addBox(v(Math.min(a.x, b.x), Math.min(a.y, b.y), Math.min(a.z, b.z)), v(Math.max(a.x, b.x), Math.max(a.y, b.y), Math.max(a.z, b.z)), bottom);
  };
  const Post = DoorLayout.post, Depth = DoorLayout.frameDepth;
  box(0.5 - Depth, 0, 0, 0.5 + Depth, WorldUnits.doorHeight, Post);
  box(0.5 - Depth, 0, 1 - Post, 0.5 + Depth, WorldUnits.doorHeight, 1);
  const BeamTop = WorldUnits.doorHeight + WorldUnits.lintelHeight;
  box(0.5 - Depth, WorldUnits.doorHeight, 0, 0.5 + Depth, BeamTop, 1, true); // lintel beam
  box(0.5 - Depth, BeamTop, 0, 0.5 + Depth, H, 1, false, stone); // wall above it
}

/**
 * One door panel, built at the origin: width along +X (from the hinge), height up +Y, thickness centred on Z = 0.
 * Every door shares this geometry; each door's Mesh has its own rotation and position (MonoGame: World matrix).
 */
export function buildDoorPanel(): BufferGeometry {
  const mesh = new MeshBuilder();
  const t = DoorLayout.panelThickness / 2;
  mesh.addBox(v(0.005, 0.01, -t), v(DoorLayout.panelWidth, WorldUnits.doorHeight - 0.01, t), true);
  const geometry = mesh.build();
  if (!geometry) throw new Error("the door panel is empty");
  return geometry;
}

/**
 * A secret door's stone slab, built where it sits when closed. Its room-side face lies exactly on the room wall's
 * plane and is made with the same addWall call as a real wall (same corner order, so the same texture coordinates
 * and lighting): the closed slab can't be told from the wall around it.
 */
function buildSecretSlab(door: DoorLayout): BufferGeometry | undefined {
  const mesh = new MeshBuilder();
  const floorAt = (along: number, across: number): Vector3Like => door.toWorld(along, 0, across);
  const towardRoom = door.slabAtStart ? negate(door.alongDir) : door.alongDir;

  // Like every wall, p0 is the end with the smaller world coordinate (across = 0).
  addWall(mesh, floorAt(door.slabFront, 0), floorAt(door.slabFront, 1), 0, H, towardRoom); // room side
  addWall(mesh, floorAt(door.slabBack, 0), floorAt(door.slabBack, 1), 0, H, negate(towardRoom)); // corridor side
  // The edge that trails behind as it slides toward across = 1 (hidden inside the wall when closed).
  addWall(mesh, floorAt(door.slabFront, 0), floorAt(door.slabBack, 0), 0, H, negate(door.acrossDir));
  return mesh.build();
}

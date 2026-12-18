import { CellType } from "../dungeon/CellType";
import { DoorSet } from "../dungeon/DoorSet";
import type { DungeonGrid } from "../dungeon/DungeonGrid";
import { Facing, PropKind, RoomTheme } from "../dungeon/Prop";
import type { Vector3Like } from "../Facing";
import { DoorLayout } from "./DoorLayout";

/**
 * Where things are in a dungeon, in world coordinates, with ready-made spawn points for looking at doors.
 * C#: `DungeonReport.cs` (`dotnet run -- 42 --describe`). Here: `grid.html` shows it, and the test compares it
 * with the C# report word for word. C# prints `--spawnat X Z deg`; the browser takes `?spawnat=X,Z,deg`.
 */
export function describeDungeon(grid: DungeonGrid, spawnFormat: "cs" | "web" = "cs"): string {
  const lines: string[] = [];
  lines.push(`Seed ${grid.seed}: ${grid.width} x ${grid.height} cells.`);
  lines.push("World X = grid x, world Z = grid y. Cell (x, y) spans X x..x+1, Z y..y+1; its centre is (x+0.5, y+0.5).");
  lines.push("Facing is a compass bearing: 0 = north (-Z), 90 = east (+X), 180 = south, 270 = west.");
  lines.push("");

  lines.push("Rooms:");
  for (const r of grid.rooms) {
    const theme = grid.themeOf(r);
    lines.push(`  ${String(r.number).padStart(2)}  cells x ${r.x}..${r.right - 1}, y ${r.y}..${r.bottom - 1}   centre X ${F(r.x + r.width / 2)} Z ${F(r.y + r.height / 2)}` +
      (theme === RoomTheme.None ? "" : `   ${RoomTheme[theme].toLowerCase()}`));
  }
  lines.push("");

  lines.push("Doors (spawn = stand back from it, facing it):");
  const cells = new DoorSet(grid).doors.sort((a, b) => (a.y !== b.y ? a.y - b.y : a.x - b.x));
  for (const cell of cells) {
    const layout = DoorLayout.for(grid, cell);
    // Normal door: centre of the previous cell. Secret door: in the room, 1.5 cells from the wall it hides in.
    const [stand, facing]: [Vector3Like, Vector3Like] = layout.secret
      ? layout.slabAtStart ? [layout.toWorld(-1.5, 0, 0.5), layout.alongDir] : [layout.toWorld(2.5, 0, 0.5), negate(layout.alongDir)]
      : [layout.toWorld(-0.5, 0, 0.5), layout.alongDir];
    const kind = layout.secret ? "secret door" : "door";
    const spawn = spawnFormat === "cs"
      ? `--spawnat ${F(stand.x)} ${F(stand.z)} ${F(bearing(facing))}`
      : `?spawnat=${F(stand.x)},${F(stand.z)},${F(bearing(facing))}`;
    lines.push(`  ${kind.padEnd(11)} cell (${cell.x}, ${cell.y})   spawn: ${spawn}`);
  }
  lines.push("");

  lines.push("Features:");
  const names: Partial<Record<CellType, string>> = {
    [CellType.StairsUp]: "StairsUp", [CellType.StairsDown]: "StairsDown", [CellType.Trap]: "Trap", [CellType.Pit]: "Pit",
  };
  for (let y = 0; y < grid.height; y++)
    for (let x = 0; x < grid.width; x++) {
      const name = names[grid.get(x, y)];
      if (name !== undefined) lines.push(`  ${name.padEnd(11)} cell (${x}, ${y})   centre X ${F(x + 0.5)} Z ${F(y + 0.5)}`);
    }
  lines.push("");

  lines.push("Furniture (count x kind, variant, facing):");
  for (const p of [...grid.props].sort((a, b) => a.cell.y - b.cell.y || a.cell.x - b.cell.x))
    lines.push(`  ${p.count} x ${PropKind[p.kind].padEnd(6)} v${p.variant}  cell (${p.cell.x}, ${p.cell.y})   facing ${Facing[p.facing].toLowerCase()}`);
  return lines.join("\n") + "\n";
}

/** Compass bearing in degrees for a direction on the floor (forward = (sin b, -cos b)). */
function bearing(direction: Vector3Like): number {
  const degrees = (Math.atan2(direction.x, -direction.z) * 180) / Math.PI;
  return degrees < 0 ? degrees + 360 : degrees;
}

/** C#'s `ToString("0.##")`: at most two decimals, no trailing zeros. */
function F(value: number): string {
  const s = String(Math.round(value * 100) / 100);
  return s === "-0" ? "0" : s;
}

function negate(v: Vector3Like): Vector3Like {
  return { x: -v.x, y: -v.y, z: -v.z };
}

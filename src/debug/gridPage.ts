import { DungeonGenerator } from "../core/dungeon/DungeonGenerator";
import { drawGridText } from "../core/dungeon/GridText";

/**
 * grid.html: a debug page that shows one dungeon as text (W2). Compare it with the C# game's
 * `dotnet run --project src/MapWalk -- 42 --describe` or its seed 42 grid snapshot: they must be identical.
 */
const params = new URLSearchParams(location.search);
const seed = Number.parseInt(params.get("seed") ?? "42", 10) || 42;
const grid = new DungeonGenerator(seed).generate();

const show = (id: string, text: string): void => {
  const element = document.getElementById(id);
  if (element) element.textContent = text;
};
show("title", `Seed ${seed}: ${grid.width} x ${grid.height}, ${grid.rooms.length} rooms`);
show("grid", drawGridText(grid));
show("rooms", grid.rooms.map((r) => `room ${r.number}: x ${r.x}..${r.right - 1}, y ${r.y}..${r.bottom - 1}`).join("   "));

for (const [id, other] of [["prev", seed - 1], ["next", seed + 1]] as const) {
  const link = document.getElementById(id);
  if (link instanceof HTMLAnchorElement) link.href = `?seed=${other}`;
}

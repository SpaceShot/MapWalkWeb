import { CellType } from "../CellType";
import { Room } from "../Room";
import type { GenerationContext } from "./GenerationContext";

/** Tries random rectangles and keeps the ones that don't crowd an earlier room, then floors them. */
export function roomStage(context: GenerationContext): void {
  const { grid, settings: s, random } = context;

  const rooms: Room[] = [];
  for (let attempt = 0; attempt < s.roomAttempts && rooms.length < s.maxRooms; attempt++) {
    // The four draws in the C# order: width, height, x, y.
    const w = random.nextRange(s.minRoomWidth, s.maxRoomWidth + 1);
    const h = random.nextRange(s.minRoomHeight, s.maxRoomHeight + 1);
    // Keep at least one ring of rock around the whole map.
    const x = random.nextRange(1, grid.width - w - 1);
    const y = random.nextRange(1, grid.height - h - 1);
    const candidate = new Room(0, x, y, w, h);
    if (!rooms.some((r) => r.isTooCloseTo(candidate, s.minRoomGap))) rooms.push(candidate);
  }

  // Number rooms in reading order (top to bottom, then left to right), like a hand-drawn map.
  // (No two rooms share a top-left corner, so this order is total and any sort gives the same result.)
  rooms.sort((a, b) => (a.y !== b.y ? a.y - b.y : a.x - b.x));
  rooms.forEach((r, i) => {
    const room = r.withNumber(i + 1);
    context.rooms.push(room);
    for (let cy = room.y; cy < room.bottom; cy++)
      for (let cx = room.x; cx < room.right; cx++) grid.set(cx, cy, CellType.Floor);
  });
}

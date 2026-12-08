import { CellType } from "../CellType";
import type { GenerationContext } from "./GenerationContext";

/**
 * Turns `secretDoors` random doors into secret doors, always leaving at least one ordinary door
 * (so a dungeon with very few doors may get fewer secret doors than asked for).
 */
export function secretDoorStage(context: GenerationContext): void {
  const ordinary = [...context.doors];
  for (let i = 0; i < context.settings.secretDoors && ordinary.length >= 2; i++) {
    const pick = context.random.nextMax(ordinary.length);
    const [door] = ordinary.splice(pick, 1); // C#: RemoveAt(pick)
    if (door !== undefined) context.grid.setAt(door, CellType.SecretDoor);
  }
}

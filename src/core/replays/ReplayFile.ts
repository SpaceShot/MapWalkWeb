import type { GridPoint } from "../dungeon/GridPoint";
import { pointKey } from "../dungeon/GridPoint";
import type { FloorVector } from "../Facing";
import { sameInput, type PlayerInput } from "../world/PlayerInput";
import { floatText, parseFloatText } from "./FloatText";
import { FramesPerSecond, Replay } from "./Replay";
import type { ReplayState } from "./ReplayState";

/*
 * Reads and writes replays as plain text, so you can read one, diff two, or write one by hand. C#: `ReplayFile.cs`,
 * and it's the same format to the byte: a file recorded in the browser plays in the C# game, and the other way round.
 *
 *   # anything after a # is a comment
 *   mapwalk-replay 1                       format version
 *   seed 42
 *   npcs 5                                 how many characters wander (left out when there are none)
 *   start 38.5 8.5 4.712389 0              x z yaw pitch [open doors "x,y" ...] [open chests "chest:x,y" ...]
 *   frame 60  1 0 0 0 0 0 0                repeat | forward strafe turn look-yaw look-pitch run act
 *   frame 1   0 0 0 0 0 0 1                (60 frames walking forward, then one frame pressing Space)
 *   end 37.2 8.5 4.712389 0 36,8 npc:10.5,4.25 ...   where it must end up, characters too (written when recording stops)
 *
 * Identical frames in a row are written once with a repeat count, so standing still for a minute is one line, not 3,600.
 */

const Magic = "mapwalk-replay";
const Version = 1;
const ChestPrefix = "chest:"; // added after version 1 shipped; older files simply have none
const NpcPrefix = "npc:"; // the same: added with the "npcs" line

export function writeReplay(replay: Replay): string {
  const { frames } = replay;
  const lines = [
    `# MapWalk replay: ${frames.length} frames at ${FramesPerSecond} a second (${replay.lengthSeconds.toFixed(1)} s).`,
    "# Format: docs/HOW-IT-WORKS.md section 10.4. Frame columns: repeat forward strafe turn look-yaw look-pitch run act",
    `${Magic} ${Version}`,
    `seed ${replay.seed}`,
    ...(replay.npcs > 0 ? [`npcs ${replay.npcs}`] : []),
    `start ${stateText(replay.start)}`,
  ];
  for (let i = 0; i < frames.length;) {
    const frame = frames[i] as PlayerInput;
    let repeat = 1;
    for (let next = frames[i + 1]; next && sameInput(next, frame); next = frames[i + repeat]) repeat++;
    const numbers = [frame.forward, frame.strafe, frame.turn, frame.lookYaw, frame.lookPitch].map(floatText).join(" ");
    lines.push(`frame ${repeat} ${numbers} ${frame.run ? 1 : 0} ${frame.act ? 1 : 0}`);
    i += repeat;
  }
  if (replay.end) lines.push(endLine(replay.end));
  return lines.join("\n") + "\n";
}

/** Reads a replay. Throws an Error naming the line if the text isn't one. */
export function readReplay(text: string, name = "replay"): Replay {
  let seed: number | undefined, version: number | undefined;
  let npcs = 0;
  let start: ReplayState | undefined, end: ReplayState | undefined;
  const frames: PlayerInput[] = [];

  const readLine = (words: string[]): void => {
    const [keyword, value = ""] = words;
    switch (keyword) {
      case Magic:
        version = parseInteger(value);
        if (version !== Version) throw new Error(`version ${value} isn't supported (this game reads version ${Version})`);
        break;
      case "seed": seed = parseInteger(value); break;
      case "npcs":
        npcs = parseInteger(value);
        if (npcs < 0) throw new Error("there can't be fewer than 0 npcs");
        break;
      case "start": start = parseState(words); break;
      case "end": end = parseState(words); break;
      case "frame": {
        if (words.length !== 9) throw new Error('a frame has 8 numbers after "frame"');
        const [forward = 0, strafe = 0, turn = 0, lookYaw = 0, lookPitch = 0] = words.slice(2, 7).map(parseFloatText);
        const input = { forward, strafe, turn, lookYaw, lookPitch, run: words[7] === "1", act: words[8] === "1" };
        for (let n = parseInteger(value); n > 0; n--) frames.push(input);
        break;
      }
      default: throw new Error(`unknown line "${keyword}"`);
    }
  };

  text.split(/\r?\n/).forEach((line, index) => {
    const words = (line.split("#")[0] ?? "").split(/\s+/).filter((w) => w !== "");
    if (words.length === 0) return;
    try {
      readLine(words);
    } catch (e) {
      throw new Error(`${name}, line ${index + 1}: ${e instanceof Error ? e.message : String(e)}`, { cause: e });
    }
  });

  if (version === undefined) throw new Error(`${name} isn't a MapWalk replay (no "${Magic}" line)`);
  if (seed === undefined || start === undefined) throw new Error(`${name} needs a "seed" and a "start" line`);
  const replay = new Replay(seed, start, npcs);
  for (const frame of frames) replay.frames.push(frame);
  replay.end = end;
  return replay;
}

/** The "end ..." line for a state, as `writeReplay` writes it. */
export function endLine(end: ReplayState): string {
  return `end ${stateText(end)}`;
}

function stateText(s: ReplayState): string {
  return [
    ...[s.x, s.z, s.yaw, s.pitch].map(floatText), ...s.openDoors.map(pointKey), ...s.openChests.map((c) => ChestPrefix + pointKey(c)),
    ...s.characters.map((c) => `${NpcPrefix}${floatText(c.x)},${floatText(c.z)}`),
  ].join(" ");
}

function parseState(words: string[]): ReplayState {
  if (words.length < 5) throw new Error(`"${words[0]}" needs x z yaw pitch`);
  const [x = 0, z = 0, yaw = 0, pitch = 0] = words.slice(1, 5).map(parseFloatText);
  const openDoors: GridPoint[] = [], openChests: GridPoint[] = [], characters: FloorVector[] = [];
  for (const word of words.slice(5)) {
    if (word.startsWith(NpcPrefix)) {
      const [x = "", z = ""] = word.slice(NpcPrefix.length).split(",");
      characters.push({ x: parseFloatText(x), z: parseFloatText(z) });
      continue;
    }
    const isChest = word.startsWith(ChestPrefix);
    const [cellX = "", cellY = ""] = (isChest ? word.slice(ChestPrefix.length) : word).split(",");
    (isChest ? openChests : openDoors).push({ x: parseInteger(cellX), y: parseInteger(cellY) });
  }
  return { x, z, yaw, pitch, openDoors, openChests, characters };
}

/** C#: `int.Parse`, which refuses "4.2", "x" and numbers that don't fit. (`Number.parseInt("12abc")` would say 12.) */
function parseInteger(text: string): number {
  const value = /^[+-]?\d+$/.test(text) ? Number(text) : Number.NaN;
  if (!(Math.abs(value) <= 2147483647)) throw new Error(`"${text}" isn't a whole number`);
  return value;
}

/** A start position in world coordinates (X, Z on the floor) and a compass facing in degrees. */
export interface SpawnPoint { readonly x: number; readonly z: number; readonly facingDegrees: number }

/**
 * Start choices from the page's address. C#: the command line (`Program.cs`) and `StartOptions`. A web page has no
 * command line, but it has a URL, and anyone can share one:
 * ```
 *   C# command line                          browser address
 *   dotnet run -- 42                         ?seed=42
 *   --spawnat 38.5 8.5 270                   &spawnat=38.5,8.5,270
 *   --overhead  --map                        &overhead  &map
 *   --opendoors  --openchests                &opendoors  &openchests
 *   --shot file.png                          &shot   (one settled frame, for golden.html)
 *   --record walk.replay                     &record   (the pause screen then has "Save recording")
 *   --replay walk.replay                     ?replay=walk   (plays /replays/walk.replay from this site)
 *   --soak 60                                &soak=60
 *   --npcs 3                                 &npcs=3  (the knight, then zombies)
 *   (settings screen only)                   &invert=0, &invert=1  (mouse Y for this visit)
 * ```
 * Pure: it takes the query string, so the tests can call it without a browser.
 */
export interface StartOptions {
  readonly seed: number | undefined;
  readonly spawnAt: SpawnPoint | undefined;
  readonly overhead: boolean;
  readonly showMap: boolean;
  readonly openDoors: boolean;
  readonly openChests: boolean;
  /** Keep every frame played, to save as a replay file. */
  readonly record: boolean;
  /** The name of a replay file in this site's `replays` folder, without ".replay". */
  readonly replay: string | undefined;
  /** Seconds a monkey plays flat out while every frame is timed; 0 = normal play. */
  readonly soakSeconds: number;
  readonly shot: boolean;
  /** How many characters wander about: the knight, then zombies. */
  readonly npcs: number;
  /**
   * Web only: mouse Y inverted (true) or not (false) for this visit, over the saved setting; undefined = not given.
   * `&invert` alone means inverted. A shared link, or a quick test, can pick the look direction without the settings.
   */
  readonly invertMouseY: boolean | undefined;
}

export function parseStartOptions(query: string): StartOptions {
  const params = new URLSearchParams(query);
  const seedText = params.get("seed");
  const seed = seedText !== null && /^-?\d+$/.test(seedText.trim()) ? Number(seedText) : undefined;

  let spawnAt: SpawnPoint | undefined;
  const spawn = params.get("spawnat")?.split(",").map((s) => Number.parseFloat(s));
  // X and Z are required; the facing is optional. Numbers use "." for decimals, like the C# invariant culture.
  if (spawn && spawn.length >= 2 && Number.isFinite(spawn[0]) && Number.isFinite(spawn[1])) {
    const facing = spawn[2];
    spawnAt = { x: spawn[0] ?? 0, z: spawn[1] ?? 0, facingDegrees: facing !== undefined && Number.isFinite(facing) ? facing : 0 };
  }

  const record = params.has("record"), replay = replayName(params.get("replay")), shot = params.has("shot");
  return {
    seed: seed !== undefined && Number.isSafeInteger(seed) && Math.abs(seed) <= 2147483647 ? seed : undefined,
    spawnAt,
    overhead: params.has("overhead"),
    showMap: params.has("map"),
    openDoors: params.has("opendoors"),
    openChests: params.has("openchests"),
    record,
    replay,
    soakSeconds: /^\d{1,5}$/.test(params.get("soak") ?? "") ? Number(params.get("soak")) : 0,
    shot,
    // They open doors, and a replay file knows nothing about them, so a recording or replay has none. A still picture
    // has them only when asked, so the golden images show just the dungeon.
    npcs: record || replay !== undefined ? 0 : npcCount(params.get("npcs")) ?? (shot ? 0 : 5),
    invertMouseY: onOff(params.get("invert")),
  };
}

/**
 * Only a plain file name: letters, digits, - and _. The address can come from anyone, so it may pick one of this site's
 * own replays, but not send the game to fetch something from somewhere else ("../", "https://...").
 */
function replayName(text: string | null): string | undefined {
  const name = text?.trim().replace(/\.replay$/, "");
  return name !== undefined && /^[\w-]+$/.test(name) ? name : undefined;
}

/** A whole number, 0 to 50 (web only: the limit, so a shared link can't bury the page in zombies); undefined = not given. */
function npcCount(text: string | null): number | undefined {
  return text !== null && /^-?\d+$/.test(text.trim()) ? Math.min(50, Math.max(0, Number(text))) : undefined;
}

/** A yes/no option: present with no value, or 1/true/on/yes, is true; 0/false/off/no is false; anything else, undefined. */
function onOff(text: string | null): boolean | undefined {
  if (text === null) return undefined;
  const value = text.trim().toLowerCase();
  if (["", "1", "true", "on", "yes"].includes(value)) return true;
  if (["0", "false", "off", "no"].includes(value)) return false;
  return undefined;
}

/** A start position in world coordinates (X, Z on the floor) and a compass facing in degrees. */
export interface SpawnPoint { readonly x: number; readonly z: number; readonly facingDegrees: number }

/**
 * Start choices from the page's address. C#: the command line (`Program.cs`) and `StartOptions`. A web page has no
 * command line, but it has a URL, and anyone can share one:
 * ```
 *   C# command line                          browser address
 *   dotnet run -- 42                         ?seed=42
 *   --spawnat 38.5 8.5 270                   &spawnat=38.5,8.5,270
 *   --overhead  --map  --opendoors           &overhead  &map  &opendoors
 *   --shot file.png                          &shot   (one settled frame, for golden.html)
 * ```
 * Pure: it takes the query string, so the tests can call it without a browser.
 */
export interface StartOptions {
  readonly seed: number | undefined;
  readonly spawnAt: SpawnPoint | undefined;
  readonly overhead: boolean;
  readonly showMap: boolean;
  readonly openDoors: boolean;
  readonly shot: boolean;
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

  return {
    seed: seed !== undefined && Number.isSafeInteger(seed) && Math.abs(seed) <= 2147483647 ? seed : undefined,
    spawnAt,
    overhead: params.has("overhead"),
    showMap: params.has("map"),
    openDoors: params.has("opendoors"),
    shot: params.has("shot"),
  };
}

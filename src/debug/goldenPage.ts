/**
 * golden.html (dev only): draws the C# golden-image views in this port and compares them with the C# pictures.
 * C#: `tests/MapWalk.Rendering.Tests/GoldenImageTests.cs`. Each view runs the real game in a hidden 1280 x 720
 * <iframe> with `&shot`; when the game says the frame is ready, its two canvases (3D + HUD) are combined and diffed.
 */
const Approved = "/tools/.csharp/golden/tests/MapWalk.Rendering.Tests/Approved"; // put there by `npm run golden:images`;
const views: [name: string, query: string][] = [
  ["Start", "seed=42"],
  ["Door_Closed", "seed=42&spawnat=40.5,8.5,90"],
  ["SecretDoor_Closed", "seed=42&spawnat=38.5,8.5,270"],
  ["SecretDoor_Open", "seed=42&spawnat=38.5,8.5,270&opendoors"],
  ["Overhead_DoorsOpen", "seed=42&overhead&opendoors"],
  ["FullMap", "seed=42&map"],
  ["Chest_Closed", "seed=42&spawnat=39.5,6.4,0"],
  ["Chest_Open", "seed=42&spawnat=39.5,6.4,0&openchests"],
  ["Crate", "seed=42&spawnat=45.6,25.5,90"],
  ["Storeroom", "seed=42&spawnat=16.5,16.4,320"],
  ["Shrine", "seed=42&spawnat=12,4.5,270"],
  ["Character", "seed=42&spawnat=50.2,3.5,90&npcs=1"],
];
const W = 1280, H = 720;

function canvas(width = W, height = H): [HTMLCanvasElement, CanvasRenderingContext2D] {
  const c = document.createElement("canvas");
  c.width = width;
  c.height = height;
  const ctx = c.getContext("2d", { willReadFrequently: true });
  if (!ctx) throw new Error("no 2D canvas");
  return [c, ctx];
}

/** Runs the game in a hidden <iframe> until it writes `data-<signal>` on its body (or 30 s pass). */
async function runGame(query: string, signal: "shot" | "replay"): Promise<{ frame: HTMLIFrameElement; doc: Document }> {
  const frame = document.createElement("iframe");
  frame.src = `./?${query}`;
  document.body.append(frame);
  const doc = await new Promise<Document>((resolve, reject) => {
    const started = performance.now();
    const poll = (): void => {
      const d = frame.contentDocument; // no body yet while the page is loading
      if ((d?.body as HTMLElement | null | undefined)?.dataset[signal] !== undefined && d) resolve(d);
      else if (performance.now() - started > 30_000) reject(new Error(`the game never said it was done (${signal})`));
      else setTimeout(poll, 100);
    };
    poll();
  });
  return { frame, doc };
}

async function shoot(query: string): Promise<HTMLCanvasElement> {
  const { frame, doc } = await runGame(`${query}&shot`, "shot");
  const [result, ctx] = canvas();
  for (const id of ["game", "hud"]) {
    // Not "instanceof HTMLCanvasElement": the iframe is another window, with its own copy of every class,
    // so its canvas is an instance of *its* HTMLCanvasElement, not ours. Check the tag name instead.
    const layer = doc.getElementById(id);
    if (layer?.tagName === "CANVAS") ctx.drawImage(layer as HTMLCanvasElement, 0, 0, W, H);
  }
  frame.remove();
  return result;
}

async function golden(name: string): Promise<HTMLCanvasElement> {
  const image = new Image();
  image.src = `${Approved}/GoldenImageTests.${name}.approved.png`;
  await image.decode();
  const [result, ctx] = canvas(image.width, image.height);
  ctx.drawImage(image, 0, 0);
  return result;
}

function compare(a: HTMLCanvasElement, b: HTMLCanvasElement): { diff: HTMLCanvasElement; mean: number; close: number } {
  const pa = a.getContext("2d")?.getImageData(0, 0, W, H).data, pb = b.getContext("2d")?.getImageData(0, 0, W, H).data;
  const [diff, ctx] = canvas();
  const out = ctx.createImageData(W, H);
  let sum = 0, close = 0;
  for (let i = 0; pa && pb && i < pa.length; i += 4) {
    const d = Math.max(Math.abs((pa[i] ?? 0) - (pb[i] ?? 0)), Math.abs((pa[i + 1] ?? 0) - (pb[i + 1] ?? 0)), Math.abs((pa[i + 2] ?? 0) - (pb[i + 2] ?? 0)));
    sum += d;
    if (d <= 8) close++;
    out.data[i] = out.data[i + 1] = out.data[i + 2] = Math.min(255, d * 4);
    out.data[i + 3] = 255;
  }
  ctx.putImageData(out, 0, 0);
  return { diff, mean: sum / (W * H), close: close / (W * H) };
}

const rows = document.getElementById("rows");
for (const [name, query] of views) {
  const row = document.createElement("tr");
  row.innerHTML = `<td>${name}<br><a href="./?${query}">play</a></td><td></td><td></td><td></td><td>drawing...</td>`;
  rows?.append(row);
  const cells = row.querySelectorAll("td");
  try {
    const [expected, actual] = [await golden(name), await shoot(query)];
    const { diff, mean, close } = compare(expected, actual);
    cells[1]?.append(expected);
    cells[2]?.append(actual);
    cells[3]?.append(diff);
    const good = close > 0.9;
    if (cells[4]) cells[4].innerHTML = `<span class="${good ? "good" : "bad"}">${(close * 100).toFixed(1)}% of pixels within 8/255<br>mean difference ${mean.toFixed(2)}/255</span>`;
  } catch (e) {
    if (cells[4]) cells[4].textContent = String(e);
  }
}

// The smoke test: the real game, loop, renderer and all, plays a recording and must end where it was made.
// C#: `SmokeTests.cs`, which starts MapWalk.exe with --replay and looks at the exit code.
const smoke = document.getElementById("smoke");
if (smoke) {
  try {
    const { frame, doc } = await runGame("replay=seed42-secret-door", "replay");
    smoke.textContent = doc.getElementById("status")?.textContent ?? "";
    smoke.className = doc.body.dataset.replay === "ok" ? "good" : "bad";
    frame.remove();
  } catch (e) {
    smoke.textContent = String(e);
    smoke.className = "bad";
  }
}

export {}; // a module, so top-level await is allowed

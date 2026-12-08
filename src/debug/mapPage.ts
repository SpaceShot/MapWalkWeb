import { DungeonGenerator } from "../core/dungeon/DungeonGenerator";
import { renderMapCanvas } from "../map/CanvasMapSink";

/** map.html: one seed's pencil map at full resolution, like the C# `--savemap` (W6). */
const params = new URLSearchParams(location.search);
const seed = Number.parseInt(params.get("seed") ?? "42", 10) || 42;
const started = performance.now();
const canvas = renderMapCanvas(new DungeonGenerator(seed).generate());
const ms = Math.round(performance.now() - started);

const holder = document.getElementById("map");
if (holder) {
  if (params.has("full")) holder.id = "full";
  holder.append(canvas);
}
const title = document.getElementById("title");
if (title) title.textContent = `Seed ${seed}: ${canvas.width} x ${canvas.height} pixels, drawn in ${ms} ms`;
const download = document.getElementById("download");
if (download instanceof HTMLAnchorElement) {
  download.download = `map-${seed}.png`; // the C# game's file name
  download.href = canvas.toDataURL("image/png");
}

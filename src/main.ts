import { runGameLoop } from "./game/GameLoop";
import { Keyboard } from "./game/Keyboard";
import { PointerLook } from "./game/PointerLook";
import { DungeonGame } from "./game/DungeonGame";
import { ControlSettings } from "./ui/ControlSettings";
import { HudSettings } from "./ui/HudSettings";

/**
 * The entry point: MonoGame's Program.cs. index.html loads this file; it finds the page's
 * elements, wires up input, and starts the game loop.
 */
function element<T extends HTMLElement>(id: string, type: new () => T): T {
  // The type is checked at run time too: a typo in index.html fails here, with a clear message.
  const found = document.getElementById(id);
  if (!(found instanceof type)) throw new Error(`index.html needs a <${type.name}> with id "${id}"`);
  return found;
}

const canvas = element("game", HTMLCanvasElement);
const hud = element("hud", HTMLCanvasElement);
const overlay = element("overlay", HTMLElement);
const status = element("status", HTMLElement);
const lockProblem = element("lock-problem", HTMLElement);

const gameKeys = ["KeyW", "KeyA", "KeyS", "KeyD", "ArrowUp", "ArrowDown", "ArrowLeft", "ArrowRight", "Space", "Tab", "F2"];
const keyboard = new Keyboard(gameKeys);
const mouse = new PointerLook(canvas);
const settings = new ControlSettings();

// "Click to play": the click is what lets us lock the pointer. While unlocked (Esc), the overlay is
// back, keys are ignored and nothing is held down, so the game waits.
overlay.addEventListener("click", () => {
  void mouse.lock().then((problem) => {
    // Pages shown inside another page (an <iframe>) may be refused the lock. Say so, rather than
    // leave the player clicking with nothing happening.
    if (problem) lockProblem.textContent = `The browser wouldn't lock the mouse here (${problem}). Try opening the game in its own tab.`;
  });
});
mouse.onChange = (locked) => {
  overlay.classList.toggle("hidden", locked);
  keyboard.enabled = locked;
  if (!locked) keyboard.clear();
};

const seed = Number.parseInt(new URLSearchParams(location.search).get("seed") ?? "", 10);
const services = { canvas, hud, status, keyboard, mouse, settings, hudSettings: new HudSettings() };
runGameLoop(new DungeonGame(services, Number.isNaN(seed) ? 42 : seed));

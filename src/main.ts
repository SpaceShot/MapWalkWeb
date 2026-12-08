import { DungeonGame } from "./game/DungeonGame";
import { runGameLoop } from "./game/GameLoop";
import { Keyboard } from "./game/Keyboard";
import { PointerLook } from "./game/PointerLook";
import { parseStartOptions } from "./game/StartOptions";
import { loadSettings, saveSettings } from "./ui/SavedSettings";

/**
 * The entry point: MonoGame's Program.cs. index.html loads this file; it reads the start options from the
 * address (the web's command line), finds the page's elements, wires up input and settings, and starts the loop.
 */
function element<T extends HTMLElement>(id: string, type: new () => T): T {
  // The type is checked at run time too: a typo in index.html fails here, with a clear message.
  const found = document.getElementById(id);
  if (!(found instanceof type)) throw new Error(`index.html needs a <${type.name}> with id "${id}"`);
  return found;
}

const options = parseStartOptions(location.search);
const canvas = element("game", HTMLCanvasElement);
const hud = element("hud", HTMLCanvasElement);
const overlay = element("overlay", HTMLElement);
const status = element("status", HTMLElement);
const lockProblem = element("lock-problem", HTMLElement);

const gameKeys = ["KeyW", "KeyA", "KeyS", "KeyD", "ArrowUp", "ArrowDown", "ArrowLeft", "ArrowRight", "Space", "Tab", "F2"];
const keyboard = new Keyboard(gameKeys);
const mouse = new PointerLook(canvas);

// Settings survive closing the tab (localStorage). A still shot uses the defaults, so it's the same for everyone.
const storage = options.shot ? undefined : window.localStorage;
const { controls: settings, hud: hudSettings } = loadSettings(storage);
// `&invert=0` / `&invert=1` picks the mouse Y for this visit only: the saved choice is kept unless the player
// changes the box in the settings.
let invertToSave = settings.invertMouseY;
if (options.invertMouseY !== undefined) settings.invertMouseY = options.invertMouseY;
const save = (): void => { saveSettings(storage, settings, hudSettings, invertToSave); };

const game = new DungeonGame({ canvas, hud, status, keyboard, mouse, settings, hudSettings }, options);

// ---- The overlay: "Click to play", which is also the pause screen (Esc) and the settings screen. ----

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
  if (!locked) {
    keyboard.clear();
    save(); // Tab / Shift+Tab may have changed the minimap
  }
};

// Clicks on the settings must not start the game.
element("settings", HTMLElement).addEventListener("click", (e) => { e.stopPropagation(); });

const invert = element("invert", HTMLInputElement);
const headBob = element("headbob", HTMLInputElement);
const sensitivity = element("sensitivity", HTMLInputElement);
invert.checked = settings.invertMouseY;
headBob.checked = settings.headBob;
sensitivity.value = String(settings.mouseSensitivity);
const settingsChanged = (): void => {
  settings.invertMouseY = invert.checked;
  settings.headBob = headBob.checked;
  settings.mouseSensitivity = Number(sensitivity.value);
  save();
};
for (const input of [headBob, sensitivity]) input.addEventListener("input", settingsChanged);
invert.addEventListener("input", () => { invertToSave = invert.checked; settingsChanged(); });

element("download-map", HTMLButtonElement).addEventListener("click", () => { game.downloadMap(); });

// Switching tabs: the browser stops calling requestAnimationFrame (the game sleeps) and takes the pointer lock
// back, which brings up the pause overlay. Keys held while leaving would never see their keyup: forget them.
document.addEventListener("visibilitychange", () => {
  if (document.hidden) keyboard.clear();
});

if (options.shot) overlay.classList.add("hidden"); // a still shot has no overlay
runGameLoop(game);

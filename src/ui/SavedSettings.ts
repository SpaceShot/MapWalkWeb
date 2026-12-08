import { ControlSettings } from "./ControlSettings";
import { HudSettings, type ScreenCorner } from "./HudSettings";

/**
 * Settings that survive closing the tab, in the browser's `localStorage`: a small string store per website.
 * The C# game will save to a file once it has an options screen; the browser has no files, so this is the web's
 * equivalent. Everything read back is checked, because anything may be in there (an old version, a hand edit).
 */
const Key = "mapwalk.settings.v1";

export interface Storage { getItem(key: string): string | null; setItem(key: string, value: string): void }

interface Saved { invertMouseY?: unknown; headBob?: unknown; mouseSensitivity?: unknown; minimapVisible?: unknown; minimapCorner?: unknown }

export function loadSettings(storage: Storage | undefined): { controls: ControlSettings; hud: HudSettings } {
  const controls = new ControlSettings(), hud = new HudSettings();
  let saved: Saved = {};
  try {
    const parsed: unknown = JSON.parse(storage?.getItem(Key) ?? "{}");
    if (typeof parsed === "object" && parsed !== null) saved = parsed;
  } catch {
    // Unreadable: keep the defaults.
  }
  if (typeof saved.invertMouseY === "boolean") controls.invertMouseY = saved.invertMouseY;
  if (typeof saved.headBob === "boolean") controls.headBob = saved.headBob;
  if (typeof saved.mouseSensitivity === "number" && saved.mouseSensitivity > 0 && saved.mouseSensitivity < 0.05)
    controls.mouseSensitivity = saved.mouseSensitivity;
  if (typeof saved.minimapVisible === "boolean") hud.minimapVisible = saved.minimapVisible;
  const corners: readonly unknown[] = ["BottomRight", "TopRight", "TopLeft", "BottomLeft"] satisfies ScreenCorner[];
  if (corners.includes(saved.minimapCorner)) hud.minimapCorner = saved.minimapCorner as ScreenCorner;
  return { controls, hud };
}

/**
 * `invertToSave` is normally the setting itself. It differs when the address chose the mouse Y for this visit
 * (`&invert=0`): the game uses that, but the player's saved choice stays as it was, unless they change it here.
 */
export function saveSettings(storage: Storage | undefined, controls: ControlSettings, hud: HudSettings, invertToSave = controls.invertMouseY): void {
  try {
    const saved: Saved = {
      invertMouseY: invertToSave, headBob: controls.headBob, mouseSensitivity: controls.mouseSensitivity,
      minimapVisible: hud.minimapVisible, minimapCorner: hud.minimapCorner,
    };
    storage?.setItem(Key, JSON.stringify(saved));
  } catch {
    // Storage full or blocked (private browsing in some browsers): settings just won't be kept.
  }
}

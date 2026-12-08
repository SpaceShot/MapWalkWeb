import { ColorManagement, LinearSRGBColorSpace, PerspectiveCamera, WebGLRenderer } from "three";
import { DoorSet } from "../core/dungeon/DoorSet";
import { DungeonGenerator } from "../core/dungeon/DungeonGenerator";
import type { DungeonGrid } from "../core/dungeon/DungeonGrid";
import { cellInFrontOf } from "../core/world/Crowd";
import { DoorAnimator } from "../core/world/DoorAnimator";
import { FirstPersonCamera } from "../core/world/FirstPersonCamera";
import { Player } from "../core/world/Player";
import { TorchLight } from "../core/world/TorchLight";
import { Tuning } from "../core/world/Tuning";
import { renderMapCanvas } from "../map/CanvasMapSink";
import type { ControlSettings } from "../ui/ControlSettings";
import { drawFullMap } from "../ui/FullMap";
import type { HudSettings } from "../ui/HudSettings";
import { context, Minimap, minimapSizeFor } from "../ui/Minimap";
import { Characters } from "../world/Characters";
import { DungeonRenderer, FogColor } from "../world/DungeonRenderer";
import type { Game } from "./GameLoop";
import type { Keyboard } from "./Keyboard";
import { PlayerController } from "./PlayerController";
import type { PointerLook } from "./PointerLook";
import type { StartOptions } from "./StartOptions";

// Colour numbers go to the screen unchanged, as in MonoGame (DECISIONS.md, 2026-12-07).
ColorManagement.enabled = false;

/** A new random seed, like the C# `Random.Shared.Next(1, 1_000_000)`. Unseeded, so Math.random is fine. */
export function newSeed(): number {
  return 1 + Math.floor(Math.random() * 999_999);
}

/** The page elements and services the game uses (MonoGame: the Game's window, GraphicsDevice and input). */
export interface GameServices {
  readonly canvas: HTMLCanvasElement; // the 3D view (WebGL)
  readonly hud: HTMLCanvasElement; // the 2D layer on top (minimap, full map)
  readonly status: HTMLElement;
  readonly keyboard: Keyboard;
  readonly mouse: PointerLook;
  readonly settings: ControlSettings;
  readonly hudSettings: HudSettings;
}

/**
 * The game: the dungeon, the player and the doors, updated and drawn every frame. C#: `Game1.cs`.
 * Game state (grid, doors, player) is kept apart from drawing (renderer, animator, map) and input (controller).
 */
export class DungeonGame implements Game {
  private readonly renderer: WebGLRenderer;
  private readonly camera: PerspectiveCamera;
  private readonly hudContext: CanvasRenderingContext2D;
  private readonly dungeonRenderer = new DungeonRenderer();
  private readonly controller: PlayerController;
  private readonly view = new FirstPersonCamera(); // C#: _camera (here "camera" is three's PerspectiveCamera)
  private readonly torch = new TorchLight();
  private readonly minimap = new Minimap();
  private readonly characters: Characters; // prototype: wandering animated characters (C# branch proto/models)
  private charactersReady = false;

  // Game state.
  private dungeon!: DungeonGrid;
  private doors!: DoorSet;
  private player!: Player;

  // Drawing and view state.
  private doorAnimator!: DoorAnimator;
  private map!: HTMLCanvasElement; // the pencil map, drawn once per dungeon (C#: _mapTexture)
  private showMap: boolean;
  private pixelRatio = 1;
  private spawnUsed = false;

  constructor(private readonly services: GameServices, private readonly options: StartOptions) {
    // preserveDrawingBuffer only for a still shot, so golden.html can read the picture back after it's shown.
    this.renderer = new WebGLRenderer({ canvas: services.canvas, antialias: false, preserveDrawingBuffer: options.shot });
    this.renderer.outputColorSpace = LinearSRGBColorSpace;
    this.renderer.setClearColor(FogColor); // C#: Clear(DungeonRenderer.ClearColor)
    this.camera = new PerspectiveCamera(Tuning.fieldOfViewDegrees, 1, 0.02, 200);
    this.hudContext = context(services.hud);
    this.controller = new PlayerController(services.settings, services.keyboard, services.mouse);
    this.characters = new Characters(this.dungeonRenderer.scene, this.dungeonRenderer.lighting);
    this.characters.ready.then(() => { this.charactersReady = true; },
      (error: unknown) => { services.status.textContent = `Characters failed to load: ${String(error)}`; this.charactersReady = true; });
    this.showMap = options.showMap;
    this.view.overhead = options.overhead;
    this.newDungeon(options.seed ?? newSeed());
    this.resize();
    window.addEventListener("resize", () => { this.resize(); });
  }

  /** Generates a dungeon, places the player, draws its pencil map (once) and builds the 3D scene. C#: `NewDungeon`. */
  private newDungeon(seed: number): void {
    this.dungeon = new DungeonGenerator(seed).generate();
    this.doors = new DoorSet(this.dungeon);
    if (this.options.openDoors) for (const door of this.doors.doors) this.doors.setOpen(door, true);
    this.player = Player.startInFirstRoom(this.dungeon, this.doors);
    let message = `seed ${seed}`;
    const spawn = this.options.spawnAt;
    if (spawn && !this.spawnUsed) { // only the first dungeon, not after R
      this.spawnUsed = true;
      const placed = Player.trySpawnAt(this.dungeon, this.doors, spawn.x, spawn.z, spawn.facingDegrees);
      if (typeof placed === "string") message += ` - spawn ignored: ${placed}`;
      else this.player = placed;
    }
    this.doorAnimator = new DoorAnimator(this.dungeon, this.doors);
    this.map = renderMapCanvas(this.dungeon);
    this.dungeonRenderer.load(this.dungeon, this.doors.doors);
    this.characters.populate(this.dungeon, this.doors, this.options.npcs, cellInFrontOf(this.dungeon, this.player));
    this.services.status.textContent = message;
    document.title = `MapWalk - seed ${seed}`;
  }

  get seed(): number {
    return this.dungeon.seed;
  }

  /** The pencil map as a PNG file, named like the C# game's --savemap output. C#: `SaveMap()` (F12). */
  downloadMap(): void {
    this.map.toBlob((blob) => {
      if (!blob) return;
      const link = document.createElement("a");
      link.href = URL.createObjectURL(blob);
      link.download = `map-${this.dungeon.seed}.png`;
      link.click(); // a click on a download link saves the file
      setTimeout(() => { URL.revokeObjectURL(link.href); }, 10_000);
    }, "image/png");
  }

  update(seconds: number): void {
    const keys = this.services.keyboard, hud = this.services.hudSettings;
    if (this.options.shot) {
      // A still shot must be the same every run: no input, no time passing (so no torch flicker or head bob),
      // and doors already where they are heading. C#: the --shot branch of Update.
      this.characters.update(0); // poses the crowd where it starts, standing
      this.doorAnimator.settle();
      this.view.update(this.player, 0, this.services.settings.headBob);
      const [start, end] = this.view.overhead ? [60, 120] : [Tuning.fogStart, Tuning.fogEnd];
      this.dungeonRenderer.update(start, end, (cell) => this.doorAnimator.eased(cell), 1);
      return;
    }
    if (keys.pressed("KeyR")) this.newDungeon(newSeed());
    if (keys.pressed("KeyM")) this.showMap = !this.showMap;
    if (keys.pressed("Tab")) {
      if (keys.isDown("ShiftLeft") || keys.isDown("ShiftRight")) {
        hud.nextMinimapCorner(); // Shift+Tab: move it to the next corner
        hud.minimapVisible = true; // (and show it, if it was hidden)
      } else hud.minimapVisible = !hud.minimapVisible; // Tab: show or hide
    }
    if (keys.pressed("F2")) this.view.overhead = !this.view.overhead; // debug aid: look down on the player

    // While the full map is up, the player stands still. (C# also frees the mouse; here Esc does that.)
    if (this.showMap) this.services.mouse.takeMovement();
    else {
      const result = this.controller.update(this.player, seconds);
      if (result === "FoundSecretDoor") this.services.status.textContent = "A secret door!";
    }
    keys.endFrame();

    this.characters.update(seconds); // before the door animator: a wanderer may have just opened a door
    this.doorAnimator.update(seconds);
    this.torch.update(seconds);
    this.view.update(this.player, seconds, this.services.settings.headBob);
    // From above, push the fog far away so the whole neighbourhood shows.
    const [fogStart, fogEnd] = this.view.overhead ? [60, 120] : [Tuning.fogStart, Tuning.fogEnd];
    this.dungeonRenderer.update(fogStart, fogEnd, (cell) => this.doorAnimator.eased(cell), this.torch.brightness);
  }

  draw(): void {
    const ctx = this.hudContext, hud = this.services.hudSettings;
    const width = this.services.hud.clientWidth, height = this.services.hud.clientHeight;
    ctx.setTransform(this.pixelRatio, 0, 0, this.pixelRatio, 0, 0); // draw in CSS pixels, sharp on HiDPI
    ctx.clearRect(0, 0, width, height);

    if (this.showMap) {
      drawFullMap(ctx, width, height, this.map, this.minimap, this.player);
      this.shotTaken();
      return; // the map covers the screen: no need to draw the 3D
    }

    const { eye, target } = this.view;
    this.camera.position.set(eye.x, eye.y, eye.z);
    this.camera.lookAt(target.x, target.y, target.z);
    this.renderer.render(this.dungeonRenderer.scene, this.camera);

    if (hud.minimapVisible) {
      this.minimap.prepare(this.map, this.player, Math.round(minimapSizeFor(height) * this.pixelRatio));
      this.minimap.draw(ctx, width, height, hud.minimapCorner, this.pixelRatio);
    }
    this.shotTaken();
  }

  /** In shot mode, tells golden.html the frame is ready to read. */
  private shotTaken(): void {
    // The characters arrive over the network: wait for them (or for none, with &npcs=0) before saying so.
    if (this.options.shot && (this.charactersReady || this.options.npcs === 0)) document.body.dataset.shot = "ready";
  }

  /** Match the drawing sizes to the window. C#: `OnClientSizeChanged`. */
  private resize(): void {
    const { canvas, hud } = this.services;
    // A HiDPI screen has more pixels than CSS pixels; draw at the real count, but no more than 2x.
    this.pixelRatio = this.options.shot ? 1 : Math.min(window.devicePixelRatio, 2); // a shot is always 1:1
    this.renderer.setPixelRatio(this.pixelRatio);
    this.renderer.setSize(canvas.clientWidth, canvas.clientHeight, false);
    this.camera.aspect = canvas.clientWidth / canvas.clientHeight;
    this.camera.updateProjectionMatrix();
    hud.width = Math.round(hud.clientWidth * this.pixelRatio);
    hud.height = Math.round(hud.clientHeight * this.pixelRatio);
  }
}

import { ColorManagement, LinearSRGBColorSpace, PerspectiveCamera, WebGLRenderer } from "three";
import { ChestSet } from "../core/dungeon/ChestSet";
import { DoorSet } from "../core/dungeon/DoorSet";
import { DungeonGenerator } from "../core/dungeon/DungeonGenerator";
import type { Replay, ReplayWorld } from "../core/replays/Replay";
import { writeReplay } from "../core/replays/ReplayFile";
import { describeState, replayStateOf } from "../core/replays/ReplayState";
import { inFrontOf, populate } from "../core/world/Crowd";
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
import { saveFile } from "../ui/saveFile";
import { Characters } from "../world/Characters";
import { FogColor } from "../world/DungeonLighting";
import { DungeonRenderer } from "../world/DungeonRenderer";
import { Props } from "../world/Props";
import type { Game } from "./GameLoop";
import type { Keyboard } from "./Keyboard";
import { KeyboardMouseInput } from "./KeyboardMouseInput";
import type { PointerLook } from "./PointerLook";
import { checkReplayEnd, Session, type ReplayVerdict } from "./Session";
import type { SpawnPoint, StartOptions } from "./StartOptions";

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
 * Game state (grid, doors, chests, player) is kept apart from drawing (renderer, props, animator, map) and from who is
 * playing (session: a person, a replay or a monkey).
 */
export class DungeonGame implements Game {
  private readonly renderer: WebGLRenderer;
  private readonly camera: PerspectiveCamera;
  private readonly hudContext: CanvasRenderingContext2D;
  private readonly dungeonRenderer = new DungeonRenderer();
  private readonly props = new Props(this.dungeonRenderer.scene, this.dungeonRenderer.lighting);
  private readonly characters = new Characters(this.dungeonRenderer.scene, this.dungeonRenderer.lighting); // the knight and the zombies
  private readonly person: KeyboardMouseInput;
  private readonly view = new FirstPersonCamera(); // C#: _camera (here "camera" is three's PerspectiveCamera)
  private readonly torch = new TorchLight();
  private readonly minimap = new Minimap();

  // Game state.
  private world!: ReplayWorld; // the dungeon, its doors and chests, and the player (C#: four fields)
  private session: Session;

  // Drawing and view state.
  private doorAnimator!: DoorAnimator;
  private map!: HTMLCanvasElement; // the pencil map, drawn once per dungeon (C#: _mapTexture)
  private showMap: boolean;
  private pixelRatio = 1;
  private modelsReady = false;
  private readonly pixel = new Uint8Array(4);

  /** Called when a replay has played its last frame and the end has been compared. */
  onReplayEnd: (verdict: ReplayVerdict) => void = () => undefined;

  constructor(private readonly services: GameServices, private readonly options: StartOptions) {
    // preserveDrawingBuffer only for a still shot, so golden.html can read the picture back after it's shown.
    this.renderer = new WebGLRenderer({ canvas: services.canvas, antialias: false, preserveDrawingBuffer: options.shot });
    this.renderer.outputColorSpace = LinearSRGBColorSpace;
    this.renderer.setClearColor(FogColor); // C#: Clear(DungeonRenderer.ClearColor)
    this.camera = new PerspectiveCamera(Tuning.fieldOfViewDegrees, 1, 0.02, 200);
    this.hudContext = context(services.hud);
    this.person = new KeyboardMouseInput(services.settings, services.keyboard, services.mouse);
    this.showMap = options.showMap;
    this.view.overhead = options.overhead;
    this.session = Session.play(this.person);
    this.newDungeon(options.seed ?? newSeed(), options.spawnAt); // the start position is for this dungeon only, not after R
    if (options.record) {
      this.session = Session.record(this.person, this.world);
      this.say(`seed ${this.seed} - recording (Esc, then "Save recording")`);
    }
    Promise.all([this.props.ready, this.characters.ready]).then(
      () => { this.modelsReady = true; },
      (error: unknown) => { console.error(error); this.say("Some 3D models couldn't be loaded (see the console)."); },
    );
    this.resize();
    window.addEventListener("resize", () => { this.resize(); });
  }

  /** Generates a dungeon and places the player. C#: `NewDungeon`. */
  private newDungeon(seed: number, spawn?: SpawnPoint): void {
    const grid = new DungeonGenerator(seed).generate();
    const doors = new DoorSet(grid), chests = new ChestSet(grid);
    if (this.options.openDoors) for (const door of doors.doors) doors.setOpen(door, true);
    if (this.options.openChests) for (const { cell } of chests.chests) chests.setOpen(cell, true);
    let player = Player.startInFirstRoom(grid, doors, chests);
    let message = `seed ${seed}`;
    if (spawn) {
      const placed = Player.trySpawnAt(grid, doors, spawn.x, spawn.z, spawn.facingDegrees, chests);
      if (typeof placed === "string") message += ` - spawn ignored: ${placed}`;
      else player = placed;
    }
    this.enter({ grid, doors, chests, player }, message, this.options.npcs);
  }

  /** Makes `world` the one being played, with `npcs` characters: draws its pencil map (once) and builds the 3D scene. */
  private enter(world: ReplayWorld, message: string, npcs: number): void {
    const { grid, doors, chests, player } = this.world = world;
    this.doorAnimator = new DoorAnimator(grid, doors);
    this.map = renderMapCanvas(grid);
    this.dungeonRenderer.load(grid, doors.doors);
    this.props.place(grid.props, chests);
    this.characters.populate(populate(grid, doors, npcs, inFrontOf(player, grid)));
    this.say(message);
    document.title = `MapWalk - seed ${grid.seed}`;
  }

  private say(message: string): void {
    this.services.status.textContent = message;
  }

  get seed(): number {
    return this.world.grid.seed;
  }

  get fixedTimestep(): boolean {
    return this.session.fixedTimestep;
  }

  /** Watch a replay: it brings its own dungeon, start position, open doors and open chests. C#: `--replay`. */
  playReplay(replay: Replay): void {
    this.enter(replay.createWorld(), `replay of seed ${replay.seed} (${replay.lengthSeconds.toFixed(1)} s)`, 0); // no characters: the file doesn't know about them
    this.showMap = false; // the map would pause it
    this.session = Session.playBack(replay);
  }

  /** `&soak`: hands the keys to a monkey. C#: `--soak`. */
  startSoak(): void {
    this.session = Session.soak();
  }

  /** `&record`: everything played so far, as a replay file. C#: `SaveRecording`, when the game closes. */
  saveRecording(): void {
    const recording = this.session.kind === "record" ? this.session.replay : undefined;
    if (!recording) return;
    const { player, doors, chests } = this.world;
    recording.end = replayStateOf(player, doors, chests);
    saveFile(`seed${this.seed}.replay`, writeReplay(recording));
    this.say(`Recorded ${recording.frames.length} frames (${recording.lengthSeconds.toFixed(1)} s), ending ${describeState(recording.end)}.`);
  }

  /** The pencil map as a PNG file, named like the C# game's --savemap output. C#: `SaveMap()` (F12). */
  downloadMap(): void {
    this.map.toBlob((blob) => { if (blob) saveFile(`map-${this.seed}.png`, blob); }, "image/png");
  }

  /** True while the player must stand still: the full map is up, or a recording waits on the pause screen. */
  private get paused(): boolean {
    return this.showMap || (this.session.kind === "record" && !this.services.mouse.locked);
  }

  update(seconds: number): void {
    const keys = this.services.keyboard, hud = this.services.hudSettings, { session } = this;
    const { player } = this.world;
    if (this.options.shot) {
      // A still shot must be the same every run: no input, no time passing (so no torch flicker or head bob),
      // and doors already where they are heading. C#: the --shot branch of Update.
      this.doorAnimator.settle();
      this.view.update(player, 0, this.services.settings.headBob);
      this.updateScene(1);
      return;
    }
    if (keys.pressed("KeyR") && !session.fixedTimestep) { // a recording or replay is about one dungeon
      this.newDungeon(newSeed());
      keys.endFrame();
      return;
    }
    if (keys.pressed("KeyM")) this.showMap = !this.showMap;
    if (keys.pressed("Tab")) {
      if (keys.isDown("ShiftLeft") || keys.isDown("ShiftRight")) {
        hud.nextMinimapCorner(); // Shift+Tab: move it to the next corner
        hud.minimapVisible = true; // (and show it, if it was hidden)
      } else hud.minimapVisible = !hud.minimapVisible; // Tab: show or hide
    }
    if (keys.pressed("F2")) this.view.overhead = !this.view.overhead; // debug aid: look down on the player

    // While the full map is up, the player stands still. (C# also frees the mouse; here Esc does that.) A replay
    // pauses too: no frame is played, so none is skipped.
    if (this.paused) this.services.mouse.takeMovement();
    else {
      const result = player.apply(session.input.nextFrame(), seconds);
      if (result === "FoundSecretDoor") this.say("A secret door!");
      if (session.kind === "replay" && session.input.isFinished) this.endReplay();
    }
    keys.endFrame();

    // Like the player, the characters stand still while you read the map. Web only: and behind the pause screen.
    if (!this.showMap && (this.services.mouse.locked || session.kind !== "play"))
      this.characters.update(seconds); // before the door animator: one may have just opened a door
    this.doorAnimator.update(seconds);
    this.torch.update(seconds);
    this.view.update(player, seconds, this.services.settings.headBob);
    this.updateScene(this.torch.brightness);
  }

  private updateScene(brightness: number): void {
    // From above, push the fog far away so the whole neighbourhood shows.
    const [fogStart, fogEnd] = this.view.overhead ? [60, 120] : [Tuning.fogStart, Tuning.fogEnd];
    this.dungeonRenderer.update(fogStart, fogEnd, this.doorAnimator.eased, brightness);
    this.props.update();
  }

  /** Compares where the replay ended with where it was recorded. C#: `CheckReplayEnd`, which then quits. */
  private endReplay(): void {
    const { replay } = this.session;
    if (!replay) return;
    const verdict = checkReplayEnd(replay, this.world);
    this.session = Session.play(this.person); // a page can't quit: whoever watched may play on from here
    this.say(verdict.text);
    this.onReplayEnd(verdict);
  }

  draw(): void {
    const ctx = this.hudContext, hud = this.services.hudSettings;
    const width = this.services.hud.clientWidth, height = this.services.hud.clientHeight;
    ctx.setTransform(this.pixelRatio, 0, 0, this.pixelRatio, 0, 0); // draw in CSS pixels, sharp on HiDPI
    ctx.clearRect(0, 0, width, height);

    if (this.showMap) {
      drawFullMap(ctx, width, height, this.map, this.minimap, this.world.player);
      this.shotTaken();
      return; // the map covers the screen: no need to draw the 3D
    }

    const { eye, target } = this.view;
    this.camera.position.set(eye.x, eye.y, eye.z);
    this.camera.lookAt(target.x, target.y, target.z);
    this.renderer.render(this.dungeonRenderer.scene, this.camera);

    if (hud.minimapVisible) {
      this.minimap.prepare(this.map, this.world.player, Math.round(minimapSizeFor(height) * this.pixelRatio));
      this.minimap.draw(ctx, width, height, hud.minimapCorner, this.pixelRatio);
    }
    this.shotTaken();
  }

  /**
   * Waits until the graphics card has really drawn the frame. WebGL only queues up work; asking for one pixel back
   * makes it finish first. Only a soak run wants that: it would count half a frame otherwise.
   */
  waitForGpu(): void {
    const gl = this.renderer.getContext();
    gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, this.pixel);
  }

  /** In shot mode, tells golden.html the frame is ready to read. */
  private shotTaken(): void {
    if (this.options.shot && this.modelsReady) document.body.dataset.shot = "ready"; // not before the models are there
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

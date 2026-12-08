import { ColorManagement, LinearSRGBColorSpace, PerspectiveCamera, WebGLRenderer } from "three";
import { DoorSet } from "../core/dungeon/DoorSet";
import { DungeonGenerator } from "../core/dungeon/DungeonGenerator";
import type { DungeonGrid } from "../core/dungeon/DungeonGrid";
import { FirstPersonCamera } from "../core/world/FirstPersonCamera";
import { TorchLight } from "../core/world/TorchLight";
import { DoorAnimator } from "../core/world/DoorAnimator";
import { Player } from "../core/world/Player";
import { Tuning } from "../core/world/Tuning";

import type { ControlSettings } from "../ui/ControlSettings";
import { DungeonRenderer, FogColor } from "../world/DungeonRenderer";
import type { Game } from "./GameLoop";
import type { Keyboard } from "./Keyboard";
import { PlayerController } from "./PlayerController";
import type { PointerLook } from "./PointerLook";

// Colour numbers go to the screen unchanged, as in MonoGame (DECISIONS.md, 2026-12-07).
ColorManagement.enabled = false;

/** A new random seed, like the C# `Random.Shared.Next(1, 1_000_000)`. Unseeded, so Math.random is fine. */
export function newSeed(): number {
  return 1 + Math.floor(Math.random() * 999_999);
}

/**
 * The game: the dungeon, the player and the doors, updated and drawn every frame. C#: `Game1.cs`.
 * Game state (grid, doors, player) is kept apart from drawing (renderer, animator) and input (controller).
 */
export class DungeonGame implements Game {
  private readonly renderer: WebGLRenderer;
  private readonly camera: PerspectiveCamera;
  private readonly dungeonRenderer = new DungeonRenderer();
  private readonly controller: PlayerController;
  private readonly view = new FirstPersonCamera(); // C#: _camera (here "camera" is three's PerspectiveCamera)
  private readonly torch = new TorchLight();

  // Game state.
  private dungeon!: DungeonGrid;
  private doors!: DoorSet;
  private player!: Player;
  private doorAnimator!: DoorAnimator;

  constructor(
    private readonly canvas: HTMLCanvasElement,
    private readonly keyboard: Keyboard,
    mouse: PointerLook,
    private readonly settings: ControlSettings,
    private readonly status: HTMLElement,
    seed: number,
  ) {
    this.renderer = new WebGLRenderer({ canvas, antialias: false });
    this.renderer.outputColorSpace = LinearSRGBColorSpace;
    this.renderer.setClearColor(FogColor); // C#: Clear(DungeonRenderer.ClearColor)
    this.camera = new PerspectiveCamera(Tuning.fieldOfViewDegrees, 1, 0.02, 200);
    this.controller = new PlayerController(settings, keyboard, mouse);
    this.newDungeon(seed);
    this.resize();
    window.addEventListener("resize", () => { this.resize(); });
  }

  /** Generates a dungeon, places the player and builds the 3D scene. C#: `NewDungeon(seed)`. */
  private newDungeon(seed: number): void {
    this.dungeon = new DungeonGenerator(seed).generate();
    this.doors = new DoorSet(this.dungeon);
    this.player = Player.startInFirstRoom(this.dungeon, this.doors);
    this.doorAnimator = new DoorAnimator(this.dungeon, this.doors);
    this.dungeonRenderer.load(this.dungeon, this.doors.doors);
    this.status.textContent = `seed ${seed}`;
    document.title = `MapWalk - seed ${seed}`;
  }

  update(seconds: number): void {
    if (this.keyboard.pressed("KeyR")) this.newDungeon(newSeed());
    if (this.keyboard.pressed("F2")) this.view.overhead = !this.view.overhead; // debug aid: look down on the player
    const result = this.controller.update(this.player, seconds);
    if (result === "FoundSecretDoor") this.status.textContent = "A secret door!";
    this.keyboard.endFrame();

    this.doorAnimator.update(seconds);
    this.torch.update(seconds);
    this.view.update(this.player, seconds, this.settings.headBob);
    // From above, push the fog far away so the whole neighbourhood shows.
    const [fogStart, fogEnd] = this.view.overhead ? [60, 120] : [Tuning.fogStart, Tuning.fogEnd];
    this.dungeonRenderer.update(fogStart, fogEnd, (cell) => this.doorAnimator.eased(cell), this.torch.brightness);
  }

  draw(): void {
    const { eye, target } = this.view;
    this.camera.position.set(eye.x, eye.y, eye.z);
    this.camera.lookAt(target.x, target.y, target.z);
    this.renderer.render(this.dungeonRenderer.scene, this.camera);
  }

  private resize(): void {
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
    this.renderer.setSize(this.canvas.clientWidth, this.canvas.clientHeight, false);
    this.camera.aspect = this.canvas.clientWidth / this.canvas.clientHeight;
    this.camera.updateProjectionMatrix();
  }
}

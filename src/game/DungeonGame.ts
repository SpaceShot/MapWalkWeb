import { ColorManagement, LinearSRGBColorSpace, MathUtils, PerspectiveCamera, WebGLRenderer } from "three";
import { DungeonGenerator } from "../core/dungeon/DungeonGenerator";
import type { DungeonGrid } from "../core/dungeon/DungeonGrid";
import { allDoors } from "../core/dungeon/DungeonChecks";
import { clamp, forward, lookDirection, right, wrapAngle } from "../core/Facing";
import { Tuning } from "../core/world/Tuning";
import { WorldUnits } from "../core/world/WorldUnits";
import type { ControlSettings } from "../ui/ControlSettings";
import { DungeonRenderer, FogColor } from "../world/DungeonRenderer";
import type { Game } from "./GameLoop";
import type { Keyboard } from "./Keyboard";
import type { PointerLook } from "./PointerLook";

// Colour numbers go to the screen unchanged, as in MonoGame (DECISIONS.md, 2026-12-07).
ColorManagement.enabled = false;

/**
 * W3: walk around a real dungeon (no collision yet: you can walk through walls). C#: `Game1.cs`, in part.
 */
export class DungeonGame implements Game {
  private readonly renderer: WebGLRenderer;
  private readonly camera: PerspectiveCamera;
  private readonly dungeonRenderer = new DungeonRenderer();
  private dungeon!: DungeonGrid;
  private position = { x: 0, z: 0 };
  private yaw = 0;
  private pitch = 0;

  constructor(
    private readonly canvas: HTMLCanvasElement,
    private readonly keyboard: Keyboard,
    private readonly mouse: PointerLook,
    private readonly settings: ControlSettings,
    private readonly status: HTMLElement,
    seed: number,
  ) {
    this.renderer = new WebGLRenderer({ canvas, antialias: false });
    this.renderer.outputColorSpace = LinearSRGBColorSpace;
    this.renderer.setClearColor(FogColor); // C#: Clear(DungeonRenderer.ClearColor)
    this.camera = new PerspectiveCamera(Tuning.fieldOfViewDegrees, 1, 0.02, 200);
    this.newDungeon(seed);
    this.resize();
    window.addEventListener("resize", () => { this.resize(); });
  }

  private newDungeon(seed: number): void {
    this.dungeon = new DungeonGenerator(seed).generate();
    this.dungeonRenderer.load(this.dungeon, allDoors(this.dungeon));
    const stairs = this.dungeon.rooms[0]?.center ?? { x: 1, y: 1 };
    this.position = { x: stairs.x - 0.5, z: stairs.y + 0.5 }; // next to the stairs, facing them
    this.yaw = Math.PI / 2;
    this.pitch = 0;
    this.status.textContent = `seed ${seed}`;
    document.title = `MapWalk - seed ${seed}`;
  }

  update(seconds: number): void {
    const keys = this.keyboard;
    const { dx, dy } = this.mouse.takeMovement();
    const s = this.settings.mouseSensitivity;
    this.yaw = wrapAngle(this.yaw + dx * s);
    this.pitch = clamp(this.pitch + (this.settings.invertMouseY ? dy : -dy) * s, -Tuning.maxPitch, Tuning.maxPitch);
    let turn = 0;
    if (keys.isDown("ArrowLeft")) turn -= 1;
    if (keys.isDown("ArrowRight")) turn += 1;
    this.yaw = wrapAngle(this.yaw + turn * Tuning.keyTurnSpeed * seconds);

    const ahead = forward(this.yaw), side = right(this.yaw);
    let x = 0, z = 0;
    if (keys.isDown("KeyW") || keys.isDown("ArrowUp")) { x += ahead.x; z += ahead.z; }
    if (keys.isDown("KeyS") || keys.isDown("ArrowDown")) { x -= ahead.x; z -= ahead.z; }
    if (keys.isDown("KeyD")) { x += side.x; z += side.z; }
    if (keys.isDown("KeyA")) { x -= side.x; z -= side.z; }
    const length = Math.hypot(x, z);
    if (length > 0) {
      const speed = keys.isDown("ShiftLeft") || keys.isDown("ShiftRight") ? Tuning.runSpeed : Tuning.walkSpeed;
      this.position.x += (x / length) * speed * seconds;
      this.position.z += (z / length) * speed * seconds;
    }
    if (keys.pressed("KeyR")) this.newDungeon(MathUtils.randInt(1, 999_999));
    keys.endFrame();
    this.dungeonRenderer.update(Tuning.fogStart, Tuning.fogEnd, () => 0);
  }

  draw(): void {
    const look = lookDirection(this.yaw, this.pitch);
    this.camera.position.set(this.position.x, WorldUnits.eyeHeight, this.position.z);
    this.camera.lookAt(this.position.x + look.x, WorldUnits.eyeHeight + look.y, this.position.z + look.z);
    this.renderer.render(this.dungeonRenderer.scene, this.camera);
  }

  private resize(): void {
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
    this.renderer.setSize(this.canvas.clientWidth, this.canvas.clientHeight, false);
    this.camera.aspect = this.canvas.clientWidth / this.canvas.clientHeight;
    this.camera.updateProjectionMatrix();
  }
}

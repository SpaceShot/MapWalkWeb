import { BackSide, ColorManagement, FrontSide, LinearSRGBColorSpace, PerspectiveCamera, Scene, Vector3, WebGLRenderer } from "three";
import { clamp, forward, lookDirection, right, wrapAngle } from "../core/Facing";
import type { ControlSettings } from "../ui/ControlSettings";
import { createFirstRoom, type FirstRoom } from "../world/FirstRoom";
import type { Game } from "./GameLoop";
import type { Keyboard } from "./Keyboard";
import type { PointerLook } from "./PointerLook";

// Numbers from the C# sample World 2 (LookAndWalk).
const StartPosition = { x: 4.3, z: 7 }; // X and Z on the floor, near the south wall
const EyeHeight = 1.6;
const TurnSpeed = Math.PI / 2; // radians per second, for the arrow keys
const WalkSpeed = 2.5;
const RunSpeed = 5; // units per second
const MaxPitch = 1.4; // about 80 degrees up or down

// Turn off three.js's colour management, before any colour is made: colour numbers then go to the
// screen unchanged, as in MonoGame. (See DECISIONS.md, 2026-12-07.)
ColorManagement.enabled = false;

/**
 * World samples 1 + 2 in the browser: the coloured room, mouse look and WASD walking (no collision yet),
 * and the teaching toggles. One class, like the C# sample's `RoomGame : Game`.
 *
 * ```
 *  MonoGame                          three.js
 *  GraphicsDevice + back buffer  ->  WebGLRenderer + <canvas>
 *  BasicEffect                   ->  a Material (here MeshBasicMaterial)
 *  VertexBuffer + IndexBuffer    ->  BufferGeometry
 *  DrawIndexedPrimitives         ->  a Mesh (geometry + material) added to a Scene
 *  View + Projection matrices    ->  a Camera (PerspectiveCamera)
 *  World matrix                  ->  each Mesh's position / rotation / scale
 * ```
 */
export class RoomGame implements Game {
  private readonly renderer: WebGLRenderer;
  private readonly scene = new Scene();
  private readonly camera: PerspectiveCamera;
  private readonly room: FirstRoom;

  // The player: a spot on the floor plus two angles (see core/Facing.ts).
  private position = { ...StartPosition };
  private yaw = 0;
  private pitch = 0;

  // Teaching toggles.
  private wireframe = false;
  private cullReversed = false;
  private depthOff = false;

  constructor(
    private readonly canvas: HTMLCanvasElement,
    private readonly keyboard: Keyboard,
    private readonly mouse: PointerLook,
    private readonly settings: ControlSettings,
    private readonly status: HTMLElement,
  ) {
    // antialias: false, like MapWalk's back buffer (no multisampling), so edges look the same.
    this.renderer = new WebGLRenderer({ canvas, antialias: false });
    this.renderer.outputColorSpace = LinearSRGBColorSpace; // no conversion on output either
    this.renderer.setClearColor(0x000000);

    // The lens: 60 degrees vertical field of view, near and far planes. MonoGame's
    // Matrix.CreatePerspectiveFieldOfView, but three takes degrees and keeps the matrix up to date.
    this.camera = new PerspectiveCamera(60, 1, 0.05, 100);

    this.room = createFirstRoom();
    this.scene.add(this.room.pillar, this.room.room);

    this.resize();
    window.addEventListener("resize", () => {
      this.resize();
    });
    this.applyToggles();
  }

  update(seconds: number): void {
    const keys = this.keyboard;

    // --- Mouse look: how far the mouse moved since last frame (the pointer is locked). ---
    const { dx, dy } = this.mouse.takeMovement();
    const sensitivity = this.settings.mouseSensitivity;
    this.yaw += dx * sensitivity;
    // Screen y grows DOWNWARD, so moving the mouse up gives a negative dy.
    // Normal look: mouse up raises the pitch, so use -dy. Inverted: use dy as it is.
    this.pitch += (this.settings.invertMouseY ? dy : -dy) * sensitivity;

    // Arrow keys turn too.
    if (keys.isDown("ArrowLeft")) this.yaw -= TurnSpeed * seconds;
    if (keys.isDown("ArrowRight")) this.yaw += TurnSpeed * seconds;
    this.yaw = wrapAngle(this.yaw);
    this.pitch = clamp(this.pitch, -MaxPitch, MaxPitch); // never straight up, where "up" stops making sense

    // --- Walking: add up the directions of the keys held, relative to where we face. ---
    const ahead = forward(this.yaw), side = right(this.yaw);
    let x = 0, z = 0;
    if (keys.isDown("KeyW") || keys.isDown("ArrowUp")) { x += ahead.x; z += ahead.z; }
    if (keys.isDown("KeyS") || keys.isDown("ArrowDown")) { x -= ahead.x; z -= ahead.z; }
    if (keys.isDown("KeyD")) { x += side.x; z += side.z; }
    if (keys.isDown("KeyA")) { x -= side.x; z -= side.z; }
    const length = Math.hypot(x, z);
    if (length > 0) {
      const speed = keys.isDown("ShiftLeft") || keys.isDown("ShiftRight") ? RunSpeed : WalkSpeed;
      // Divide by the length (normalize) so walking diagonally isn't 41% faster than walking straight.
      this.position.x += (x / length) * speed * seconds;
      this.position.z += (z / length) * speed * seconds;
    }

    let toggled = false;
    if (keys.pressed("KeyI")) { this.settings.invertMouseY = !this.settings.invertMouseY; toggled = true; }
    if (keys.pressed("KeyF")) { this.wireframe = !this.wireframe; toggled = true; }
    if (keys.pressed("KeyC")) { this.cullReversed = !this.cullReversed; toggled = true; }
    if (keys.pressed("KeyZ")) { this.depthOff = !this.depthOff; toggled = true; }
    if (keys.pressed("KeyR")) {
      this.position = { ...StartPosition };
      this.yaw = this.pitch = 0;
    }
    if (toggled) this.applyToggles();

    keys.endFrame();
  }

  draw(): void {
    // The camera: stand at the eye, look along the look direction. MonoGame's
    // Matrix.CreateLookAt(eye, eye + look, Vector3.Up); three's camera.up is +Y by default.
    const look = lookDirection(this.yaw, this.pitch);
    const eye = new Vector3(this.position.x, EyeHeight, this.position.z); // floor (X, Z) -> 3D (X, height, Z)
    this.camera.position.copy(eye);
    this.camera.lookAt(eye.x + look.x, eye.y + look.y, eye.z + look.z);

    // Clears colour and depth, then draws every mesh in the scene: Clear + Draw in one call.
    this.renderer.render(this.scene, this.camera);
  }

  /** Match the drawing size to the canvas's size on screen (MonoGame: OnClientSizeChanged + ApplyChanges). */
  private resize(): void {
    // A HiDPI screen (Windows scaling 150%, a Retina Mac) has more pixels than CSS pixels; draw at
    // the real pixel count so it's sharp, but no more than 2x (a 4K laptop at 3x costs a lot for little).
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
    // false: don't touch the canvas's CSS size; the stylesheet already makes it fill the window.
    this.renderer.setSize(this.canvas.clientWidth, this.canvas.clientHeight, false);
    this.camera.aspect = this.canvas.clientWidth / this.canvas.clientHeight;
    this.camera.updateProjectionMatrix(); // the projection depends on the aspect: rebuild it
  }

  /**
   * Render states live on the material in three.js (MonoGame: RasterizerState and DepthStencilState
   * on the GraphicsDevice). Changing them here changes how both meshes draw from the next frame.
   */
  private applyToggles(): void {
    const material = this.room.material;
    material.wireframe = this.wireframe;
    // FrontSide = cull back faces (normal). BackSide = draw only back faces: "cull the other way".
    material.side = this.cullReversed ? BackSide : FrontSide;
    material.depthTest = !this.depthOff;
    material.depthWrite = !this.depthOff;

    const onOff = (b: boolean) => (b ? "on" : "off");
    this.status.textContent =
      `[I] invert mouse Y: ${onOff(this.settings.invertMouseY)}   ` +
      `[F] wireframe: ${onOff(this.wireframe)}   ` +
      `[C] culling: ${this.cullReversed ? "reversed" : "normal"}   ` +
      `[Z] depth test: ${onOff(!this.depthOff)}`;
  }
}

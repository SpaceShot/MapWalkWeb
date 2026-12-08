# MapWalk on the web: options and implementation plan

> **Research note, kept for the record.** Chris chose option A (TypeScript + three.js) on 2026-12-07, with the
> C# game as the reference, a separate repo, and a TheDevTalkShow series. Hosting is parked. The live plan is
> [PLAN.md](PLAN.md); this file is the background for episode 1 ("why three.js?").

Drafted 2026-12-07 from the MonoGame game in `C:\Source\Games\MapWalk` (v1 + T2, about 3,200 lines of C#).

## 1. What the game actually uses

The port is small because the game uses very little of MonoGame:

| MonoGame feature | Where | Web equivalent |
|---|---|---|
| `BasicEffect`: texture, 1 directional light, ambient, linear fog | `World/DungeonRenderer.cs` | three.js `MeshLambertMaterial` + `AmbientLight` + `DirectionalLight` + `scene.fog = new Fog(...)` |
| `VertexBuffer`/`IndexBuffer` of quads | `World/MeshBuilder.cs`, `DungeonMeshBuilder.cs` | `BufferGeometry` with position/normal/uv/index attributes |
| Textures made in code with `SetData` (+ hand-made mipmaps) | `ProceduralTextures.cs`, `PaperTexture.cs`, `HudTextures.cs` | `DataTexture` / `CanvasTexture` from an `ImageData` pixel array |
| `SpriteBatch` + `RenderTarget2D` (pencil map drawn once) | `Map/*` | Canvas 2D on an `OffscreenCanvas`: `drawImage` with rotate/scale is the same trick as `SpriteBatch.Draw` |
| Custom `BlendState` "CutOut" for the torn minimap | `UI/Minimap.cs` | Canvas 2D `globalCompositeOperation = "destination-in"` (exactly that blend) |
| `Mouse.SetPosition` to recentre the mouse | `UI/PlayerController.cs` | Pointer Lock API (`movementX/Y`), the browser's way to do mouse look |
| Command-line flags (`42 --spawnat X Z deg --map ...`) | `Program.cs` | URL parameters (`?seed=42&spawnat=38.5,8.5,270&map`) |
| No content pipeline, no shaders, no audio, no models | | Nothing to convert: the whole game is code |

Determinism is the one thing that needs care. The dungeon **and** the pencil wobble both come from
`new System.Random(seed)`. .NET's seeded `Random` is a documented, stable algorithm (Knuth's subtractive
generator, kept for compatibility), about 60 lines to port. With it, seed 42 makes the same dungeon and the
same pencil map in both versions. The generator is otherwise order-safe (door candidates are sorted, no
hash-order dependence), so a faithful port is realistic.

## 2. The options

| | **A. three.js + TypeScript** (recommended) | B. Babylon.js + TypeScript | C. KNI (MonoGame fork) Blazor WebAssembly |
|---|---|---|---|
| Code | Rewrite ~3,200 lines in TS | Rewrite ~3,200 lines in TS | Keep the C#; swap MonoGame for KNI's BlazorGL platform |
| Fit | A rendering library, not an engine: maps one-to-one onto what MonoGame gives you (buffers, a lit material, fog, textures) | A full engine (scene graph, GUI, physics, inspector). More than this game needs; more to learn | Same API, so the closest to "the same game" |
| Download / startup | Small (a few hundred KB), instant | Larger (~1 MB+) | Large .NET WASM runtime (several MB), slower first load |
| Risk | Low; huge community, many examples | Low | Medium-high: third-party fork; the newest port I found targets .NET 10, this game is on .NET 11 / C# 15; mouse look still needs a pointer-lock change; harder debugging in the browser |
| Tests | Port to Vitest; CsCheck properties to fast-check | Same | Keep xUnit as is |
| Two codebases? | Yes (C# stays the reference; see the conformance tests in phase 1) | Yes | No |

Official MonoGame web support is not available yet: a "MonoGame.Web" WebGL platform is being tracked
(GitHub issue #9515, opened August 2026) but has no release date.

**Recommendation: A.** The game's renderer is tiny and three.js covers each piece directly. Babylon's extras
would go unused. KNI is the only way to keep one codebase, so it is worth a half-day spike *if* that matters
more than load time and risk (see Decision 1).

## 3. Implementation plan (option A)

Stack: **Vite + TypeScript (strict) + three.js**, Vitest + fast-check for tests, ESLint. `npm run build` gives a
`dist/` folder of plain static files: no server needed to host it.

Layout mirrors the C# one, so the two read side by side:

```
src/core/      dungeon, generation stages, player, doors, camera maths (no DOM, no WebGL: testable in Node)
src/game/      main loop, input, URL options
src/world/     three.js meshes, textures, lights, fog
src/map/       pencil map (Canvas 2D), stroke font, symbols, paper
src/ui/        minimap, full map, HUD, start overlay
tests/         Vitest unit + property tests, conformance fixtures from the C# game
```

**Phase 0: scaffold and a hosting test (½ day).** Vite project, strict TS, lint, test runner. A spinning cube
with pointer lock, built and published to the chosen host, to prove mouse look works there before porting
anything.

**Phase 1: port `MapWalk.Core` (1-2 days).** `SystemRandom` first, then grid, cell types, rooms, generator
stages, `GeneratorSettings` (+ validation), `GridText`, `DoorSet`, `DoorLayout`, `Box2`, `Player` (collision),
`FirstPersonCamera` maths, `DoorAnimator`, `TorchLight`, `Tuning`, `WorldUnits`.
*Conformance tests:* a tiny C# exporter (references `MapWalk.Core`, read-only) writes `Random(seed)` sequences
and the `GridText` of seeds 1-500 to JSON fixtures; Vitest asserts the TS generator matches every one. Then
port `DungeonChecks`/`PlayerChecks` and the CsCheck properties to fast-check. Matrix/vector maths: use three's
`Vector3`/`Matrix4` in core too (plain maths, no WebGL), or a small own module; either keeps core GPU-free.

**Phase 2: the 3D dungeon (1-2 days).** Port `MeshBuilder`/`DungeonMeshBuilder` to `BufferGeometry`
(watch the winding: MonoGame's front faces are clockwise, three's are counter-clockwise, so the "flip" test
inverts). `ProceduralTextures` to `DataTexture` with RepeatWrapping and mipmaps. Lambert material, ambient +
directional light, near-black linear fog, torch flicker scaling light and fog end. Door panels and secret
slabs as separate meshes whose matrices come from `DoorLayout`. Overhead debug camera.

**Phase 3: the pencil map (1-2 days).** `PaperTexture` into `ImageData`; `PencilPen` as `drawImage` of the 1x3
stroke texture with translate/rotate/scale (the same technique, so the look carries over); `StrokeFont`,
`MapSymbols`, hatching, walls, room numbers, seed. Drawn once per dungeon into an offscreen canvas.
Note: SpriteBatch uses premultiplied colours, Canvas doesn't, so the graphite colour/alpha is converted.
*Look check:* compare seed 42's canvas with the C# `--savemap` PNG (image diff with a tolerance). The map style
must not change.

**Phase 4: HUD (1 day).** Minimap: crop around the player, arrow, rim, then cut the torn shape with
`destination-in`; drawn on a 2D canvas layered over the WebGL canvas, tilted, with shadow, in one of four
corners. Full map view (M) fitted to the window with the "you are here" arrow. Paper-scrap textures from
`HudTextures`.

**Phase 5: browser shell and input (1 day).**
- Click-to-play overlay (browsers only allow pointer lock after a click). Esc releases the mouse (browser rule)
  and shows the overlay, so Esc no longer quits.
- Keys: WASD/arrows, Shift, Space, M, Tab / Shift+Tab (stop the browser moving focus), R. F2 and F12 belong
  to the browser: move overhead camera and "save map" to other keys (e.g. O and P).
- Fixed max time step as in C#, pause on tab hidden, resize + devicePixelRatio, `ControlSettings` /
  `HudSettings` (inverted mouse Y by default) saved in `localStorage`.
- URL options replace the CLI flags, and the seed is always in the URL, so a playtester's bug report is a link.
- "Download map PNG" replaces `--savemap`.

**Phase 6: publish and playtest (½ day).** Build, deploy, smoke-check in Chrome, Firefox, Edge (and Safari if a
Mac is around), then hand out the link with a short playtest checklist (mouse feel, bob, flicker, minimap,
finding the secret door on seed 42).

Rough total: **6-9 working days** for a faithful port at today's feature level.

## 4. Hosting the static build

| Host | Notes |
|---|---|
| Private preview link | Some tools publish the `dist/` files directly: a private link at once, shareable later. Pointer lock inside its frame is not verified yet (phase 0 tests it; fallback is drag-to-look). |
| itch.io | Made for game playtests: HTML5 upload, can be restricted or password-protected, pointer lock works. Needs your account. |
| Cloudflare Pages / Netlify | Free, deploy from a private repo or a folder. Needs your account. |
| GitHub Pages | Free for public repos only (paid plan for a private one); MapWalk is private. |

## 5. Decisions for Chris

1. **Rewrite in TypeScript + three.js (recommended), or spike KNI first to keep one C# codebase?**
2. **Which version is the source of truth?** Suggested: the C# game stays the reference for now; the web build
   is a playtest mirror kept in step by the conformance fixtures. (If the web version becomes the main game,
   the C# one should freeze rather than both growing.)
3. **Where it lives:** this folder (`MapWalkWeb`) as its own git repo (suggested), or a `web/` folder inside MapWalk.
4. **Host:** a private preview link for a first playtest (no accounts), then itch.io for outside testers?
5. **Is this a TheDevTalkShow series?** If yes, the port keeps the C# repo's habits (teachable steps,
   a HOW-IT-WORKS doc, one commit per step); if it's just for playtesting, it can go faster in bigger steps.

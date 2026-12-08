# MapWalkWeb plan

**Current step: overnight port W1-W8 on branch `port/w1-w8`, waiting for Chris to look.** W0 is done (2026-12-07).

Kept short on purpose: what's needed to work on the current step. Background: `PORT-OPTIONS.md` (why three.js),
`DECISIONS.md` (dated log), `HOW-IT-WORKS.md` (the teaching writeup, one section per step).

## The series

Each step is one episode of TheDevTalkShow's web game development series and ports one idea from the C# game.
The early steps mirror the C# **World samples**, so viewers who saw that series recognise each scene.

**Every step ends with:** `npm run check` clean → Chris looks in the browser → tick the box → update
`HOW-IT-WORKS.md` (with **Episode notes**: the before and after, the lesson, the "in MonoGame you'd..." comparison)
→ move the marker → a line in `DECISIONS.md` (with the C# commit it mirrors) → commit.

- [x] **W0. "Hello, browser."** Done 2026-12-07 (Chris played it in a browser tab). Tooling (Vite, TypeScript, Vitest, ESLint), the game loop, a first three.js scene,
  pointer-lock mouse look. The scene is World samples 1+2: the coloured room and pillar, WASD walking with no
  collision, and the F / C / Z teaching toggles (wireframe, culling, depth test).
- [x] **W1. "Same seed, same dungeon" (part 1): randomness.** Done 2026-12-08 overnight, waiting for Chris to look. Port .NET's seeded `System.Random`; a small C#
  exporter (in `tools/`, reading the C# repo's `MapWalk.Core`) writes fixtures; Vitest proves the sequences match.
- [x] **W2. The generator.** Done 2026-12-08 overnight, waiting for Chris to look. Grid, cell types, rooms, generator stages, settings + validation, `GridText`.
  Conformance: the ASCII grids of seeds 1-500 match the C# ones. `DungeonChecks` and the CsCheck properties
  ported to fast-check. A debug page shows the grid as text.
- [x] **W3. Grid to walls.** Done 2026-12-08 overnight, waiting for Chris to look. `MeshBuilder`/`DungeonMeshBuilder` as `BufferGeometry`, procedural textures as
  `DataTexture`s with mipmaps, `BasicEffect`-style light and fog.
- [x] **W4. Walking for real.** Done 2026-12-08 overnight, waiting for Chris to look. `Player` with collision, `DoorSet`, `DoorLayout`, `DoorAnimator`, doors and
  secret doors (Space), `ControlSettings`.
- [x] **W5. Feel.** Done 2026-12-08 overnight, waiting for Chris to look. Torch flicker, head bob, overhead debug camera.
- [x] **W6. The pencil map.** Done 2026-12-08 overnight, waiting for Chris to look. Paper, pen, stroke font, symbols on Canvas 2D, drawn once per dungeon. Compared with
  the C# `--savemap` PNG for seed 42: the style must not change.
- [x] **W7. Minimap and full map.** Done 2026-12-08 overnight, waiting for Chris to look. Torn scrap with `destination-in`, corners, Tab / Shift+Tab, M.
- [x] **W8. A proper browser game.** Done 2026-12-08 overnight, waiting for Chris to look. URL options (seed, spawnat, map, overhead, opendoors), settings saved in
  `localStorage`, HiDPI, pause when the tab is hidden, download the map PNG.
- Later: hosting and a playtest link (parked by Chris, 2026-12-07).

## Status

W0–W8 ported overnight 2026-12-08 on branch `port/w1-w8` (one commit per step), mirroring C# `0cd2f3d` (T3). `main` is still at W0 until Chris has looked. 79 tests; all six C# golden views match (`golden.html`).

## Tips

- `npm run dev` serves on http://localhost:5173 with hot reload. `npm run check` = typecheck + lint + tests.
- The C# game's numbers: `src/MapWalk.Core/World/Tuning.cs` (feel) and `WorldUnits.cs` (sizes) in the C# repo.
- `dist/` must be served over http (`npm run preview`, port 4173): opened from disk (`file://`), module scripts are blocked.
- An editor's preview pane refuses pointer lock (it's a frame): screenshots work there, but mouse look and keys need the game in its own browser tab.
- Browsers keep some keys: F5, F11, F12, Ctrl+W, Ctrl+T can't be used. Tab must call `preventDefault`.
  Esc always releases pointer lock, so Esc can't mean "quit".
- `npm run fixtures` re-exports the conformance fixtures from the C# repo (needs the .NET SDK); run it when the C# game changes, then `npm run check`.
- `/golden.html` (dev server only) compares the six C# golden images with the port: run it after any rendering change.

## Ideas for later

- (none yet)

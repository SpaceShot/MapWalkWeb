# MapWalkWeb

[MapWalk](../MapWalk), the MonoGame dungeon prototype, ported to the browser with **TypeScript** and
**[three.js](https://threejs.org/)**, one step at a time, as a TheDevTalkShow series on web game development.
The C# game is the reference: this port follows it as it grows.

How the code works, step by step: [docs/HOW-IT-WORKS.md](docs/HOW-IT-WORKS.md).
The plan and the current step: [docs/PLAN.md](docs/PLAN.md).

## What you need

- **[Node.js](https://nodejs.org/)** (it comes with npm).

## Run it

```sh
npm install        # once: downloads three.js, Vite, TypeScript and the test tools into node_modules/
npm run dev        # serves the game at http://localhost:5173, reloading as you edit
```

Open the address, click the page, and play. Esc gives the mouse back.

| Command | What it does |
|---|---|
| `npm run dev` | Development server with hot reload |
| `npm run check` | Type-check, lint and test (all must pass, no warnings) |
| `npm test` | Tests only (Vitest) |
| `npm run build` | Plain static files in `dist/`, ready for any web host |
| `npm run preview` | Serves `dist/` at http://localhost:4173, to try the build |

**Double-clicking `dist/index.html` won't work.** A page opened from disk (`file://`) isn't allowed to load
JavaScript modules, so the game never starts. `dist/` needs a web server, even a local one: `npm run preview`,
or any static server such as `npx serve dist`. Any web host works the same way.

## Controls (step W0: the first room)

| Key | Action |
|---|---|
| Mouse | Look (vertical look is inverted by default) |
| W A S D (or Up / Down arrows) | Walk |
| Left / Right arrows | Turn |
| Shift | Run |
| I | Invert mouse Y on / off |
| F / C / Z | Wireframe, reversed culling, depth test |
| R | Back to the start |
| Esc | Give the mouse back (pause) |

## Repo layout

| Folder | What's in it |
|---|---|
| `src/core` | Game state and rules. No DOM, no WebGL, so it can be tested in Node. |
| `src/game` | The game loop, input, the game class. |
| `src/world` | The 3D scene: geometry, materials. |
| `src/ui` | Player settings (later: minimap, HUD). |
| `tests` | Vitest tests. |
| `docs` | How it works, the plan, decisions, and why three.js. |

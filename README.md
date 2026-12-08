# MapWalkWeb

MapWalk, a MonoGame dungeon prototype (C#, a separate repo), ported to the browser with **TypeScript** and
**[three.js](https://threejs.org/)**, one step at a time, as a TheDevTalkShow series on web game development.
The C# game is the reference: this port follows it as it grows.

**Play it:** https://spaceshot.github.io/MapWalkWeb/ (GitHub Actions publishes whatever the `pages` branch holds, on every push to it; `pages` may point at `main` or at a branch being shown).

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

## Controls

| Key | Action |
|---|---|
| Mouse | Look (vertical look is inverted by default; change it on the pause screen) |
| W A S D (or Up / Down arrows) | Walk |
| Left / Right arrows | Turn |
| Shift | Run |
| Space | Open or close the door in front of you. Secret doors look like wall: try the walls. |
| M | The whole map |
| Tab / Shift+Tab | Show or hide the minimap / move it to the next corner |
| R | A new dungeon (random seed) |
| F2 | Overhead camera (a debug aid) |
| Esc | Give the mouse back and pause. The pause screen has the settings (saved in this browser) and "Download this map". |

## Start options (the C# command line, as a web address)

| Address | C# command line | What it does |
|---|---|---|
| `/?seed=42` | `dotnet run -- 42` | Seed 42 (without a seed: a random one) |
| `&spawnat=38.5,8.5,270` | `--spawnat 38.5 8.5 270` | Start at world X, Z facing a compass bearing (0 = north, 90 = east) |
| `&overhead` | `--overhead` | Start with the camera above the player |
| `&map` | `--map` | Start on the full map |
| `&opendoors` | `--opendoors` | Every door starts open |
| `&shot` | `--shot file.png` | One still frame (doors settled, no flicker), used by `golden.html` |
| `&invert=0` / `&invert=1` | (none) | Mouse Y not inverted / inverted for this visit; the saved setting is kept |
| `&npcs=3` | `--npcs 3` | (branch `proto/models`) How many wandering characters; default 5, 0 for none |

## Debug pages (with `npm run dev`)

| Page | What it shows |
|---|---|
| `/grid.html?seed=42` | The dungeon as text, like the C# `GridText` |
| `/map.html?seed=42` | The full-resolution pencil map (the C# `--savemap`), with a download link |
| `/golden.html` | The C# golden-image views drawn by this port, next to the C# pictures, with the difference (run `npm run golden:images` once first: it copies the pictures from C# `main` with `git archive`) |
| `/models.html` | (branch `proto/models`) The C# `--modelinfo` report for each character, and each one turning in the torchlight, playing any of its clips |

## Conformance fixtures

The tests compare this port with the C# game using fixtures in `tests/fixtures/`, written by the C# game's own code:
`tools/FixtureExporter` (random numbers, dungeons, textures) and `tools/MapRecorder` (every stroke of the pencil
map). They compile the C# sources from `../MapWalk` without writing anything there. After the C# game changes:

```sh
npm run fixtures   # needs the .NET SDK and the MapWalk repo next to this one
```

On branch `proto/models`, `tools/ModelFixtures` writes `models.json` (what the C# glTF loader reads, and skinned poses)
and `wanderers.json` (where the C# wanderers walk). It compiles a copy of the C# branch `proto/models` that
`tools/extract-csharp.mjs` takes with `git archive` (so it works whatever branch the C# checkout is on):

```sh
npm run fixtures:models
```

## Asset licences

| Asset | Source | Licence |
|---|---|---|
| `public/models/kenney-mini/` (knight, zombie, `Textures/colormap.png`) | Kenney, Mini Characters 2.0 (https://kenney.nl/assets/mini-characters), copied from the C# repo's `assets/` | CC0 1.0 (credit "Kenney" appreciated, not required; see `License.txt` there) |

## Repo layout

| Folder | What's in it |
|---|---|
| `src/core` | Game state and rules: random numbers, the dungeon generator, the player, doors, wanderers, and the model maths (`src/core/models`: glTF reader, skeleton, clips, animator). No DOM, no WebGL, so it is tested in Node. |
| `src/game` | The game loop, input, start options, the game class. |
| `src/world` | The 3D scene: meshes, textures, the BasicEffect and SkinnedEffect shaders, the characters. |
| `src/map` | The pencil map. |
| `src/ui` | Minimap, full map, settings. |
| `src/debug` | The debug pages. |
| `tests` | Vitest tests and the C# fixtures. |
| `tools` | The C# fixture exporters. |
| `public` | Files served as they are: the character models. |
| `docs` | How it works, the plan, decisions, and why three.js. |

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
| Space | Open or close the door or chest in front of you. Secret doors look like wall: try the walls. |
| M | The whole map |
| Tab / Shift+Tab | Show or hide the minimap / move it to the next corner |
| R | A new dungeon (random seed) |
| F2 | Overhead camera (a debug aid) |
| Esc | Give the mouse back and pause. The pause screen has the settings (saved in this browser) and "Download this map", and opens replay files. |

## Start options (the C# command line, as a web address)

| Address | C# command line | What it does |
|---|---|---|
| `/?seed=42` | `dotnet run -- 42` | Seed 42 (without a seed: a random one) |
| `&spawnat=38.5,8.5,270` | `--spawnat 38.5 8.5 270` | Start at world X, Z facing a compass bearing (0 = north, 90 = east) |
| `&overhead` | `--overhead` | Start with the camera above the player |
| `&map` | `--map` | Start on the full map |
| `&opendoors` | `--opendoors` | Every door starts open |
| `&openchests` | `--openchests` | Every chest starts open |
| `&npcs=3` | `--npcs 3` | How many wandering characters: a knight, a goblin rogue, fighter, mage and archer, then zombies and more goblins (default 5, at most 50, 0 for none). None with `&shot` unless you ask. A recording remembers how many there were, so `?replay=` ignores this |
| `&record` | `--record walk.replay` | Keep every frame you play; the pause screen then has "Save recording" |
| `/?replay=seed42-chest` | `--replay walk.replay` | Watch a replay from `public/replays/` (also there: `seed42-secret-door`) and check where it ends |
| `&soak=60` | `--soak 60` | A monkey plays for 60 seconds as fast as the PC can, then a report on the frame times |
| `&shot` | `--shot file.png` | One still frame (doors settled, no flicker), used by `golden.html` |
| `&invert=0` / `&invert=1` | (none) | Mouse Y not inverted / inverted for this visit; the saved setting is kept |

## Debug pages (with `npm run dev`)

| Page | What it shows |
|---|---|
| `/grid.html?seed=42` | The dungeon as text, like the C# `GridText` |
| `/map.html?seed=42` | The full-resolution pencil map (the C# `--savemap`), with a download link |
| `/golden.html` | The C# golden-image views drawn by this port, next to the C# pictures, with the difference, then a replay as a smoke test. Run `npm run golden:images` once first |

## Conformance fixtures

The tests compare this port with the C# game using fixtures in `tests/fixtures/`, written by the C# game's own code:
`tools/FixtureExporter` (random numbers, dungeons, textures, walking characters), `tools/MapRecorder` (every stroke of
the pencil map) and `tools/ModelFixtures` (the characters' models and animations). They compile the C# sources from `../MapWalk` without writing anything there. After the C# game changes:

```sh
npm run fixtures        # the expected numbers: needs the .NET SDK and the MapWalk repo next to this one
npm run models          # the 3D models: FBX to .glb, through MonoGame's own importer
npm run golden:images   # the C# game's golden images, for golden.html
```

What every test protects: [docs/TESTS.md](docs/TESTS.md).

## Found a bug?

Open an issue with the form on GitHub; [docs/qa/BUG-REPORT.md](docs/qa/BUG-REPORT.md) shows what makes a good report.
For a planned playtest there's [a checklist](docs/qa/PLAYTEST-CHECKLIST.md).

## Asset licences

| Files in `public/models/` | By | Licence |
|---|---|---|
| `props/Chest_Closed.glb`, `props/Chest_Open.glb` | [Quaternius](https://quaternius.com/packs/ultimaterpg.html), "Ultimate RPG Pack" | CC0 (public domain) |
| `props/`: `Crate.glb`, `Barrel.glb`, `Table.glb`, `Altar.glb`, `Statue.glb` | Chris Gomez, made in Blender for this project | part of this project |
| `kenney-mini/`: the knight and the zombie | [Kenney](https://kenney.nl/assets/mini-characters), "Mini Characters 2.0" | CC0 (public domain) |
| `goblin/`: the rogue, fighter, mage and archer | Chris Gomez, made for MapWalk by Blender scripts | part of this project |

Every other picture in the game is drawn by its code.

## Repo layout

| Folder | What's in it |
|---|---|
| `src/core` | Game state and rules: random numbers, the dungeon generator, the player, doors and chests, wandering characters, skeletons and animation, replays, frame budgets. No DOM, no WebGL, so it is tested in Node. |
| `src/game` | The game loop, input, start options, who is playing (a person, a replay, a monkey), the game class. |
| `src/world` | The 3D scene: meshes, textures, props, characters, the BasicEffect and SkinnedEffect shaders. |
| `src/map` | The pencil map. |
| `src/ui` | Minimap, full map, settings. |
| `src/debug` | The debug pages. |
| `tests` | Vitest tests and the C# fixtures. |
| `public` | Files served as they are: 3D models and replays. |
| `tools` | The C# fixture and model exporters. |
| `docs` | How it works, the test map, the playtest checklist, the plan, decisions, and why three.js. |

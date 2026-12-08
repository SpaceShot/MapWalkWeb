# MapWalkWeb plan

**Current step: none. W0-W8 are on `main`, mirroring C# `0cd2f3d` (T3). Next: follow the C# game as it gains
features.** Kept short on purpose. History: `DECISIONS.md` (dated log, names the C# commit each step mirrors);
teaching writeup: `HOW-IT-WORKS.md` (one section per step); why three.js: `PORT-OPTIONS.md`.

**Branch `proto/models`** (waiting for Chris to look): mirrors the C# prototype branch of the same name
(`9526c42`), Kenney characters with skinned animation wandering the dungeon. Not on `main`, like the C# one.
`HOW-IT-WORKS.md` section 10.

## The series

Each step is one episode of TheDevTalkShow's web game development series and ports one idea from the C# game.
Done: W0 Hello, browser · W1 Randomness · W2 The generator · W3 Grid to walls · W4 Walking for real · W5 Feel ·
W6 The pencil map · W7 Minimap and full map · W8 A proper browser game.

**Every step ends with:** `npm run check` clean → Chris looks in the browser → `HOW-IT-WORKS.md` section with
**Episode notes** → this file's marker moved → a line in `DECISIONS.md` with the C# commit mirrored → commit.

Online: https://spaceshot.github.io/MapWalkWeb/, built from the `pages` branch by `.github/workflows/pages.yml`.
To show a branch: `git push --force-with-lease origin <branch>:pages`.

## Tips

- `npm run dev` (http://localhost:5173); `npm run preview` serves `dist/` (http only: `file://` blocks modules).
- C# numbers: `src/MapWalk.Core/World/Tuning.cs` (feel) and `WorldUnits.cs` (sizes) in the C# repo.
- When the C# game changes: `npm run fixtures` (C# checkout must be on `main`), then `npm run check`.
  `npm run fixtures:models` uses `git archive` and works from any checkout.
- After a rendering change: `npm run golden:images` once, then `/golden.html` on the dev server.
- Mouse look and keys need the game in its own browser tab (frames refuse pointer lock).

## Ideas for later

- (none yet)

# MapWalkWeb plan

**Current step: W12, furniture on the pencil map. W0-W11 done; catching up with C# `631fea2` (C1).** Kept short on purpose. History: `DECISIONS.md` (dated log, names the C# commit each step mirrors);
teaching writeup: `HOW-IT-WORKS.md` (one section per step); why three.js: `PORT-OPTIONS.md`.

## The series

Each step is one episode of TheDevTalkShow's web game development series and ports one idea from the C# game.
Done: W0 Hello, browser · W1 Randomness · W2 The generator · W3 Grid to walls · W4 Walking for real · W5 Feel ·
W6 The pencil map · W7 Minimap and full map · W8 A proper browser game · W9 Let the computer play (C# T4-T6) ·
W10 Props: the chest and the crate (C# P1, P1b, P2) · W11 Furniture: storerooms, shrines, treasure (C# R1, R2, R2b;
2026-12-18).

Next:
- **W12 The map shows the furniture** (C# R1-R2b, the map part): `MapMarks`, the symbols, `tools/MapRecorder` fixed.
- **W13 Characters** (C# C1): a knight and four zombies. First the rules (routes, doors) with fixtures, then the
  animated models. They exist from the first frame, not from when their models have loaded.

**Every step ends with:** `npm run check` clean → Chris looks in the browser → `HOW-IT-WORKS.md` section with
**Episode notes** → this file's marker moved → a line in `DECISIONS.md` with the C# commit mirrored → commit.

Online: https://spaceshot.github.io/MapWalkWeb/, built from the `pages` branch by `.github/workflows/pages.yml`.
To show a branch: `git push --force-with-lease origin <branch>:pages`.

## Tips

- `npm run dev` (http://localhost:5173); `npm run preview` serves `dist/` (http only: `file://` blocks modules).
- C# numbers: `src/MapWalk.Core/World/Tuning.cs` (feel) and `WorldUnits.cs` (sizes) in the C# repo.
- When the C# game changes: `npm run fixtures` (needs the .NET SDK), then `npm run check`. If its models change:
  `npm run models`. If its pictures change: `npm run golden:images`.
- After a rendering change: `/golden.html` on the dev server compares the C# golden images, then plays a replay.
- Try a replay: `/?replay=seed42-chest`. Record one: `/?seed=42&record`. Measure: `/?seed=42&soak=60`.
- What each test protects: `TESTS.md`. Before showing the game to someone: `qa/PLAYTEST-CHECKLIST.md`.
- A hidden tab gets no frames: `golden.html` and replays only run while you can see them.
- Mouse look and keys need the game in its own browser tab (frames refuse pointer lock).

## Ideas for later

- Other browsers and phones: nothing has been checked outside Chrome.

# Reporting a bug in MapWalkWeb

A good report lets someone else **see the bug on their own screen in under a minute**. In a browser that's easy: the
address holds the dungeon and the exact spot, so the best repro is a link. A replay file adds exactly what you did.

Use this template (the issue form on GitHub has the same fields). A [worked example](#worked-example) is at the end.

**Is it a bug in this port, or in the game?** The C# game leads. If the same thing happens there, report it in the C#
repo: this one copies it on purpose.

## Template

```markdown
### Summary
One sentence: what goes wrong, where. ("Player walks through a closed door from the north side", not "doors broken".)

### Browser and PC
- Browser and version:
- Operating system, graphics card, monitor refresh rate:
- Online version, or your own (which commit: git rev-parse --short HEAD):

### Where
- Link: https://spaceshot.github.io/MapWalkWeb/?seed=42&spawnat=38.5,8.5,270
  (the seed is bottom left and in the tab's title; spawnat is X,Z,facing: 0 = north, 90 = east)
- Replay file attached: yes / no   (add &record, reproduce it, press Esc, Save recording)

### Steps to reproduce
1. Open the link and click to play
2. ...

### Expected
What should happen.

### Actual
What happens instead. A screenshot helps. So does the console (F12): copy anything in red.

### How often
Every time / sometimes (N of M tries) / once

### Severity
Crash · Blocker · Major · Minor · Cosmetic
```

## Severity and priority

**Severity** says how bad it is for the player; **priority** says how soon to fix it. They aren't the same: a typo on the
title screen can be urgent before a show. The person reporting sets the severity, the person planning sets the priority.

| Severity | Meaning | Example |
|---|---|---|
| **Crash** | The page freezes or goes black | an error when pressing R |
| **Blocker** | You can't go on | the mouse won't lock, so you can't start |
| **Major** | Something important is wrong, there's a way around it | walking through a closed door |
| **Minor** | Wrong, but it barely matters | the minimap arrow a few degrees off |
| **Cosmetic** | Looks wrong, works fine | a texture seam on one wall |

## Tips

- **Find the smallest repro.** Can you start closer (`&spawnat`)? With the doors open (`&opendoors`)? In another seed?
- **Attach the replay.** It plays back exactly what you did (pause screen, "Open a replay file..."), and once it's fixed it
  can go in `public/replays/`, where `npm test` checks it for good.
- **Try a second browser.** "Only in Firefox" is half the diagnosis.
- **One bug per report.** Two problems in one report get half-fixed.
- **Say what you expected.** "Works as intended" is a possible answer.

## Worked example

> ### Summary
> The crate is much darker than in the C# game.
>
> ### Browser and PC
> - Chrome 156 · Windows 11, 144 Hz monitor · own build
>
> ### Where
> - Link: `http://localhost:5173/?seed=42&spawnat=49.3,4.5,90`
>
> ### Steps to reproduce
> 1. Open the link. The crate is straight ahead.
> 2. Compare with the C# game: `dotnet run --project src/MapWalk -- 42 --spawnat 49.3 4.5 90`
>
> ### Expected
> The same brown wood. The `Crate` row in `golden.html` should say about 99.5%.
>
> ### Actual
> Almost black wood. The walls and the chest look right.
>
> ### How often
> Every time.
>
> ### Severity
> Cosmetic

(This one is made up, but the bug is real: it's what you get without the `NoColorSpace` line, HOW-IT-WORKS 11.3.)

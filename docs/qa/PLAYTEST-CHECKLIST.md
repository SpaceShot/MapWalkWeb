# MapWalkWeb playtest checklist

Automated tests (`docs/TESTS.md`) check what a machine can judge: rules, determinism, "did it change?", speed. This checklist
is for what **only a person can judge**: does the mouse feel right, is the head bob comfortable, can you read the
minimap, would a new player find a secret door? Studios call this a **test plan**. QA testers work through it
step by step and write down what they see. A playtest also watches someone play *without* a plan (part C).

Copy this file for each session (for example `playtest-2026-12-12-guest.md`), fill it in, and file anything wrong as
a bug with [the bug report template](BUG-REPORT.md).

## Before you start

| | |
|---|---|
| Date | |
| Tester | (name, and: new to MapWalk? plays first-person games often, sometimes, never?) |
| Version | the online one, or the commit: `git rev-parse --short HEAD` |
| Browser and PC | (browser and version, monitor size and refresh rate, mouse) |
| Recording | open `/?seed=42&record`; at the end press Esc and **Save recording** (keep the file: it replays the whole session). Don't reload the page before that: the recording would be gone |

**Rating scale** for each item: **1** broken · **2** bad · **3** OK · **4** good · **5** great. A 1 or 2 is a bug report;
a 3 is worth a note. Write *why* in the notes: "too fast when I turn quickly" helps, "felt off" doesn't.

**If you're running the session for someone else:** don't explain the game first, and don't help unless they're
stuck for more than a minute. Ask them to **think aloud** ("I'm looking for... I expected..."). The moments where they
hesitate are the findings.

## A. Confirmed in the C# game: are they the same here?

These were confirmed by playing the C# game. The numbers were copied, but a browser delivers the mouse and the frames its
own way, so *feel* has to be checked again here. Fill in "Same as C#?" with the two side by side if you can.

| # | Item | How | Look for | Same as C#? | Rating | Notes |
|---|---|---|---|---|---|---|
| A1 | Mouse look, **inverted Y by default** | Look up and down, left and right | Pushing the mouse forward looks *down*. Speed feels natural, nothing jumps | | | |
| A2 | Head bob | Walk (W) for 30 s, then run (Shift+W) | Gentle, in step with walking; stops when you stop; no queasiness | | | |
| A3 | Torch flicker | Stand still in a room for 30 s | The light breathes a little; not distracting. (Known: feels slightly cyclic, parked until torches are visible) | | | |
| A4 | Minimap keys | Tab, Tab, then Shift+Tab four times | Tab hides and shows it; Shift+Tab moves it round all four corners | | | |
| A5 | Opening a secret door with Space | Open `/?seed=42&spawnat=38.5,8.5,270`, walk to the wall ahead, press Space | The wall slides aside slowly; you can walk through | | | |

## B. The rest of the game, item by item

| # | Item | How | Look for | Rating | Notes |
|---|---|---|---|---|---|
| B1 | Walking and running | WASD, Shift, arrows to turn | Speeds feel right; diagonal isn't faster; arrow turning speed is usable | | |
| B2 | Sliding along walls | Walk into a wall at an angle, and into corners | You slide along it, never stick or jitter; never see through a wall | | |
| B3 | Doors | Open and close five ordinary doors with Space | Space works from a natural distance; you can't close a door you're standing in; nothing pushes you through a wall | | |
| B4 | Minimap readability | Walk through three rooms glancing only at the minimap | You can tell where you are and which way you face; doors and stairs are recognisable | | |
| B5 | Full map (M) | Press M in a few places | The arrow is where you are and points the right way; the map is readable at your window size | | |
| B6 | Window resize | Drag the window edge, maximise, full screen (F11), zoom the page (Ctrl +) | The 3D view and minimap adapt; nothing stretches or breaks | | |
| B7 | New dungeon (R) | Press R a few times | A new dungeon each time, you start next to stairs, no long freeze | | |
| B8 | Comfort over time | Play for 10 minutes | No eye strain, motion sickness or annoyance building up | | |
| B9 | The chest | Open `/?seed=42&spawnat=39.5,6.4,0`; open and close it with Space, from a few sides | Space works from a natural distance; the chest's body doesn't jump when the lid changes | | |
| B10 | A crate | Open `/?seed=42&spawnat=45.6,25.5,90`; walk around the crate, near and far | The wood grain looks right on every side and doesn't shimmer from a distance; the size suits the room | | |
| B11 | Starting and pausing | Click to play, Esc, click again, several times quickly | The mouse locks and comes back every time; no jump in the view; no key stays stuck | | |
| B12 | Switching tabs | Hold W, switch tab with Ctrl+Tab, come back | The game waited on the pause screen; you aren't still walking | | |
| B13 | Settings | Change all three on the pause screen, reload the page | They work at once and are still set after the reload | | |
| B14 | A slow connection | Dev tools (F12), Network, "Slow 4G", reload | You can play before the furniture and the characters appear; nothing jumps when they do | | |
| B15 | Record and replay | `/?seed=42&record`, walk about, Esc, Save recording, Open a replay file | It does what you did, the characters take the same route, and it says *Replay OK* | | |
| B16 | The characters | Open `/?seed=42`; follow the knight for a few minutes, through a door, and look at one close up | Feet don't slide; walk and idle melt into each other; they walk around furniture, open ordinary doors, never a secret one, and face the way they walk | | |

## C. A first-time player (no plan)

Give the tester seed 42 with **no hints** (`/?seed=42&record`) and say only:
*"Explore. There's a hidden door somewhere; see if you can find it."* Then watch, and note:

| Question | Answer |
|---|---|
| How long until they move confidently? | |
| Did they find the controls without help? Which did they miss? | |
| Did they use the minimap? The full map (M)? | |
| Did they find the secret door? How long did it take? What gave it away (the map's **S**? a dead-end corridor?) | |
| Where did they hesitate, get lost or get stuck? | |
| What did they try that the game doesn't do (jump, crouch, click to open)? | |
| In their words: was it fun? What would make them keep playing? | |

If they get stuck, give hints one at a time and note which one worked: (1) "The map is a real map: look at it
closely." (2) "Corridors that end in nothing are suspicious." (3) "Space on a wall searches it."

## After the session

- [ ] Every 1 or 2 rating has a bug report (`docs/qa/BUG-REPORT.md`), with the replay file attached if it shows the problem.
- [ ] Notes on "feel" items go to Chris to decide. If it feels wrong in the C# game too, it's changed there first (`Tuning.cs`)
      and copied here; if only here, it's ours.
- [ ] Anything a test *could* have caught gets a test (then it can't come back unnoticed).

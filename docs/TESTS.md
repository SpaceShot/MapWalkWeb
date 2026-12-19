# The test map: what MapWalkWeb's tests protect

`npm test` reports **231 tests** in about 20 seconds. This page groups them by the promise they keep, so you can review
the suite without opening the code. Section 3 records what happened when the game was **broken on purpose**, one way at
a time: the fastest way to understand a test is to watch it catch something.

Counts are from 2026-12-19, with the goblin squad; the breaks in section 3 from 2026-12-15, after W10. The C# game has the same page (`MapWalk/docs/TESTS.md`) with
about 2,400 cases for the same rules. Its tests count every seed as a case; here one test loops over all the seeds and
lists the ones that failed.

## 1. Kinds of test

| Kind | What it asks | Where the expected answer comes from |
|---|---|---|
| **Conformance** | Is it *exactly* what the C# game makes? | Fixtures in `tests/fixtures/`, written by the C# code (`npm run fixtures`, `npm run models`) |
| Rule × seeds | Does this rule hold in each of 200 or 500 real dungeons? | The rule itself |
| Property | Does it hold for random seeds *and settings*? A failure is shrunk to a simple case (fast-check) | The rule itself |
| Example | One hand-built situation, one answer | A person |
| Replay | Same recorded input, same end? | The `end` line in the file |
| In the browser | Does the real page still look and run right? | C# golden images, and a replay (`golden.html`, by hand) |

Conformance is the kind a port lives on. The C# game leads, so "what it does" is the right answer by definition.

```sh
npm test                          # everything
npx vitest run Replays            # only the files with "Replays" in the name
npx vitest run -t "secret door"   # only the tests with that in their title
```

## 2. Every group, by what it protects

### 2.1 Same seed, same dungeon (`tests/core/DotNetRandom`, `tests/core/dungeon`)

| Test | Kind | Keeps |
|---|---|---|
| DotNetRandom matches .NET's seeded System.Random | Conformance | Every random choice in the game: one wrong draw changes the whole dungeon |
| Refuses a seed that isn't a 32-bit integer; `next` stays in range | Example | No silent nonsense from a bad seed |
| Seeds 1-500 cell for cell; seed 42 in full | Conformance | A seed is the same dungeon in both games. Seed 42 prints a readable difference |
| 300 random (seed, settings) pairs | Conformance | The same for settings other than the defaults |
| Every seed passes every lasting rule (1-500) | Rule × seeds | Enough rooms, everything reachable, repeatable |
| Reachable; same twice; doors join two areas; secret doors lead somewhere; settings respected | Property | The same rules for *any* settings |
| GeneratorSettings (defaults fine; bad ones refused) | Example | Impossible settings give a message, not a broken dungeon |
| GridText | Example | The text drawing used by `grid.html` and failure messages |

### 2.2 Moving around (`tests/core/Facing`, `tests/core/world`)

| Test | Kind | Keeps |
|---|---|---|
| Facing (compass bearings, right, look direction, wrapAngle, clamp) | Example | North is -Z and yaw is a bearing, everywhere |
| Every door blocks when closed and lets you through when open (seeds 1-200) | Rule × seeds | Doors work, all of them |
| A random walk never ends inside rock (seeds 1-200) | Rule × seeds | You can't get into a wall |
| Start not blocked; spawn refused with a reason; seed 42's secret door spawn | Example | `&spawnat` can't trap you, and the links in the docs work |
| Sliding along a wall | Example | You don't stick when you walk into it at an angle |
| Box2: **touching isn't overlapping** | Example | The same, and the only test that notices this break (3.1) |
| DoorSet, DoorAnimator | Example | Doors start closed, open, and swing over their time |
| Head bob, overhead camera, torch | Example | The bob stays in range and can be turned off; the torch stays near full brightness |
| The seed 42 report | Conformance | `describeDungeon` is word for word the C# `--describe` |

### 2.3 Furniture and chests (`tests/core/dungeon/Furniture`, `tests/core/world/Chests`, `tests/world/PropRenderer`)

| Test | Kind | Keeps |
|---|---|---|
| Space opens and closes a chest, also pressed right up against it; not facing away or out of reach; the nearer of chest and door wins | Example | One key, one clear target |
| Every piece and room theme of seeds 1-500; every item's place, turn and collision box, to the last bit | Conformance | The same furniture in both games, and you bump into it in the same place |
| Furniture never blocks the way; it stands only where it may; shrines are symmetrical | Property | The same rules for *any* settings. Also checked for seeds 1-500 |
| Furniture never changes a cell; shrines never move a storeroom; loose crates never move a chest | Rule × seeds | Each decorating stage has its own random stream, so a new one can't disturb an old one |
| The name hash gives two pinned numbers | Example | If it changed, all the furniture would move |
| Every chest can be stood in front of and used; you can't walk through furniture (200 dungeons) | Rule × seeds | Nothing is out of reach, nothing is a ghost |
| Copies of a model share its vertices and material | Example | Thirty pieces cost the memory of seven models |
| Each `.glb` has the C# model's triangles, vertices, colours, box, feet and scale | Conformance | The exporter and the loader lose nothing |
| The open chest has the closed one's size, feet on the same spot | Example | The chest doesn't jump or shrink when it opens |
| Every part uses the dungeon's light; pictures aren't converted from sRGB | Example | Props look as if they stand *in* the dungeon |

### 2.4 Replays (`tests/core/replays`, `tests/game/Session`)

| Test | Kind | Keeps |
|---|---|---|
| A monkey and five characters walk the same 20 seconds in 200 dungeons, to the last bit | Conformance | The maths is the C# maths, and everyone moves in the same order. The strictest test here |
| The replay file is the same text, byte for byte; a C# file plays back here | Conformance | Files cross between the games |
| Floats written the way .NET writes them | Conformance | The same, for awkward numbers |
| Every file in `public/replays/` ends where it was recorded | Replay | `?replay=` links keep working |
| Characters change how a replay ends | Example | *Why* a replay file says how many there are |
| The smoke replay gets through the secret door; the chest replay ends with it open | Replay | The *rule* behind the numbers, so it survives a change of walking speed |
| One second covers the walk speed; diagonal isn't faster | Example | Movement goes by time, not by frame |
| Uneven frame times end somewhere else | Example | *Why* there's a fixed timestep: a lesson written as a test |
| The file format: round trip, counts, comments, bad files named by line | Example | Files can be written by hand |
| Input sources; Session | Example | Recording changes nothing; a changed replay is reported |
| FixedTimestep on 30, 60, 144 and 165 Hz | Example | Ten seconds is 600 steps on any screen |

### 2.5 Performance (`tests/core/performance`)

| Test | Kind | Keeps |
|---|---|---|
| The game logic stays under 4 KB a frame | Example | Little garbage. C# demands zero; HOW-IT-WORKS 10.8 says why we can't |
| Percentile, summary, capacity, budget, report | Example | The soak report's maths, and that a run that measured nothing doesn't pass |

### 2.6 Pictures made by code (`tests/map`, `tests/core/dungeon/MapMarks`, `tests/ui`, `tests/world/TexturePainters`)

| Test | Kind | Keeps |
|---|---|---|
| The pencil map of seeds 42 and 7: paper, stroke count, every stroke | Conformance | **The map's hand-drawn style** |
| Which furniture gets a symbol, in which order (seeds 1-500) | Conformance | The same map in both games |
| A symbol always sits on a real piece, and every piece has one near it in its room (200 dungeons) | Rule × seeds | The map leaves things out, but never lies |
| One symbol for the barrels around a spot, not across rooms | Example | The summing up, small enough to check by eye |
| Torn edges, arrow, mask and rim | Conformance | The minimap scrap |
| The wall, floor, ceiling and door textures; a full mip chain | Conformance | The stone and wood, pixel for pixel |

### 2.7 The page (`tests/game/StartOptions`, `tests/ui`)

| Test | Kind | Keeps |
|---|---|---|
| Start options from the URL, junk included; `?replay=` takes a name, never a path | Example | Shared links work, and can't make the game fetch something else |
| Saved settings: defaults, round trip, junk ignored, `&invert` not saved | Example | Your preferences survive, whatever is in storage |
| Minimap corners | Example | Shift+Tab goes all the way round |

### 2.8 In the real browser (`/golden.html` with `npm run dev`)

Not part of `npm test`: it needs WebGL and the C# pictures (`npm run golden:images`). Run it after a rendering change, and keep the
page visible: the browser gives a hidden page no frames, and the replay never finishes.

| Check | Keeps |
|---|---|
| Twelve views next to the C# golden images (97.5% to 99.7% of pixels within 8/255) | The port looks like the original |
| The smoke test: the real page plays a replay to the recorded end | The loop, WebGL, the models and the replay code work *together* |
| `/?seed=42&soak=60` | p99 frame time within 16.6 ms on this PC |

### 2.9 Characters (`tests/core/world/Wanderer`, `tests/core/models`, `tests/world/Characters`)

| Test | Kind | Keeps |
|---|---|---|
| The knight and four zombies walk for two minutes in 200 dungeons: same starts, same places to the last bit, same doors opened | Conformance | The same crowd in both games |
| The first starts in your room, the rest elsewhere, nobody inside furniture (200 dungeons) | Rule × seeds | There's someone to see at the start |
| A path is a chain of neighbouring open cells; walled off is -1, already there is 0 | Rule × seeds, Example | Nobody walks through a wall |
| Only stands where it may, never in a closed door, never opens a secret one (200 dungeons) | Rule × seeds | A character can't give a secret door away |
| Ten minutes in seed 42 does open doors | Example | The rule above would also hold for someone who never moves |
| The knight, the zombie and the four goblins: triangles, skeleton, clips, and the pose of every bone in idle, walk and the fade between them | Conformance | The same models, moving the same way |
| Every model has a skeleton, a walk, an idle, and a person's height | Example | A new model that can't work fails here, not in the dungeon |
| Keyframes blend, hold at the ends and step; a turned shoulder carries the elbow; clips loop and fade | Example | The animation maths, small enough to work out on paper |
| They walk the same way however late the models arrive | Example | A slow connection can't change the game (web only) |
| The knight first, then the goblin squad, then zombies | Example | The same cast as the C# game |
| The archer changes weapons at the same frames as in C# (20 dungeons, five minutes), in the same poses, and never has to walk off halfway | Conformance | A small state machine, proved on real pauses |
| A clip played once holds its last frame, also while fading out; short pauses are no time to switch; no weapon jumps where one clip follows another | Example | No flash of the wrong weapon |
| A wanderer stands still for as long as it says (200 dungeons) | Rule × seeds | What the archer counts on before he starts |
| A new dungeon reuses the meshes; an empty one hides them | Example | Pressing R all day doesn't fill the graphics card |

## 3. Break it on purpose

Each row is a one-line change made on 2026-12-15, followed by `npm test`, then undone.

### 3.1 What each break tripped

| Break | Tests that failed | What you'd see |
|---|---|---|
| **No corridors** (`corridorStage` removed) | 16: conformance, the rules, the pencil map, replays, doors | Every seed listed; for the map, `expected 10542 to be 16637` strokes |
| **Closed doors don't block** (`DoorLayout.addBlockers`) | 4: every door, the 200 monkey walks, the smoke replay | `X should be 30.6001 but is 29.7` |
| **The player's maths in doubles** (`const f = (x) => x` in `Player.ts`) | 2: the 200 monkey walks and their files | Last digits differ. No rule notices: only the comparison with C# does |
| **Replay numbers rounded** to 4 decimals | 5: the walks, the files, the round trips | `expected '-0' to be '-5.684897E-33'` |
| **Walk speed 2.2 → 2.4** | 5: everything recorded at the old speed | `X should be 30.6001 but is 29.9999` |
| **Touching boxes overlap** (`<` → `<=`) | 1: the Box2 test | `expected true to be false` |
| **Text keys in the collision check** (`cellKey`) | 1: the garbage test | `expected 4839 to be less than 4096` |
| **The open chest fitted by its own box** | 1: the size and feet test | `expected 0.00401 to be 0.00421` |
| **The middle of the box taken for the feet** | 2: the closed and the open chest against C# | `expected 0 to be close to 0.0493` |
| **The crate's picture left as sRGB** | 1, *after we added it* | Nothing failed the first time, so now there's a test |
| **Torch flicker 0.06 → 0.5** (a strobe light) | **0** | |
| **Box2 without float rounding** | **0** | |

### 3.2 What the results teach

- **Breaking things finds missing tests.** The sRGB break is the mistake everyone makes with a loaded model, and no
  unit test saw it. It took five lines to close that gap.
- **Conformance notices everything and explains nothing.** "Seeds 1 to 500 differ" says *that* something changed; a rule
  says *what*. Read the rule failures first.
- **Walk speed isn't a bug.** If the C# game changes it, copy the new `Tuning`, run `npm run fixtures`, and take the new
  `.replay` files from there. Five red tests are the port telling you it's behind.
- **Gap: a strobe light passes.** The torch test follows the setting. Whether a value *feels* right is a question for the
  playtest checklist. The C# game has the same gap, on purpose.
- **Gap: the rounding in `Box2` isn't proved necessary.** In 200 walks it never changed a result. It stays, because it's
  what the C# code does, and the 201st walk might care.

## 4. What the tests don't protect

| Not covered | Handled by |
|---|---|
| Whether anything **feels** right: mouse speed, head bob, flicker | The playtest checklist |
| The real mouse and keyboard, and Pointer Lock | Playing. A test can't click for real |
| Other browsers (Firefox, Safari), phones | Nobody yet |
| Frame times on other PCs | `&soak=60` there |
| The pause screen, downloads, the file picker | Playing |

## Keeping this page current

When a step adds or removes tests, update the count at the top and the rows in section 2. Repeat a few breaks now and
then: commit first, change one line, `npm test`, read the messages, undo.

# How MapWalkWeb works

A learning guide to the browser port of MapWalk, written for someone who knows **C# and 2D MonoGame** and
has seen the C# MapWalk series, but hasn't made a web game. One section per step of `PLAN.md`, each with
**Episode notes** for TheDevTalkShow.

The C# game's own guide (`MapWalk/docs/HOW-IT-WORKS.md`) explains the 3D ideas themselves (vertices, winding,
matrices, the depth buffer). This guide doesn't repeat them: it explains **what changes in a browser**.

## Contents
0. The big picture: MonoGame words, web words
1. Step W0: Hello, browser
2. Step W1: Same seed, same dungeon (randomness)
3. Step W2: The generator
4. Step W3: Grid to walls
5. Step W4: Walking for real
6. Step W5: Feel
7. Step W6: The pencil map
8. Step W7: Minimap and full map
9. Step W8: A proper browser game
10. Step W9: Let the computer play (recording, replays, budgets, QA)
11. Step W10: Props, the chest and the crate
12. Step W11: Furniture: storerooms, shrines and treasure
13. Step W12: The map shows the furniture
14. Step W13: Characters
15. Step W14: Characters in replays

---

## 0. The big picture: MonoGame words, web words

A web game is a web page. The browser downloads a few files (HTML, JavaScript, CSS), runs the JavaScript,
and the JavaScript draws into a `<canvas>` element with **WebGL**, the browser's version of OpenGL ES.
three.js is a library on top of WebGL, about as far above it as MonoGame's `GraphicsDevice` +
`BasicEffect` are above OpenGL.

| In the C# repo | Here | Notes |
|---|---|---|
| .NET SDK, `dotnet` | Node.js, `npm` | Node runs the *tools* (build, tests). The game itself runs in the browser, not in Node. |
| `MapWalk.csproj` + NuGet | `package.json` + npm | `npm install` = restore. Packages land in `node_modules/` (never committed). |
| C# compiler | TypeScript (`tsc`) | TypeScript is JavaScript with types. Browsers only run JavaScript, so the types are checked, then removed. |
| `Nullable`, analyzers, warnings as errors | `"strict": true` in `tsconfig.json`, ESLint with `--max-warnings 0` | Same idea: catch bugs before running. |
| xUnit, `dotnet test` | Vitest, `npm test` | Very similar shape: `describe` / `it` / `expect`. |
| `dotnet run` | `npm run dev` (Vite) | Vite serves the game to your browser and reloads it when you save a file. |
| `dotnet publish` | `npm run build` (Vite) | Bundles everything into a few static files in `dist/`. No server code: any web host can serve them. |
| `Program.cs` | `src/main.ts` (loaded by `index.html`) | The entry point. |
| `Game.Run()`: Update, Draw, repeat | `requestAnimationFrame` loop (`GameLoop.ts`) | We write the loop ourselves; it's 15 lines. |
| `GraphicsDevice` + window | `WebGLRenderer` + `<canvas>` | |
| `Keyboard.GetState()` | `keydown` / `keyup` events (`Keyboard.ts`) | The browser pushes events; we keep the state. |
| `Mouse.SetPosition` (recentre) | Pointer Lock API (`PointerLook.ts`) | A page may not move your cursor. |
| `SpriteFont` text for a HUD | HTML elements over the canvas | The page is a free UI layer: text, layout, fonts. |

The **layout mirrors the C# repo**, so a file here can be read next to its C# original:

```
 src/core/    game state and rules     <-> src/MapWalk.Core/   (no DOM, no WebGL: tested in Node)
 src/game/    loop, input, the game    <-> Program.cs, Game1.cs
 src/world/   the 3D scene             <-> src/MapWalk/World/
 src/map/     the pencil map           <-> src/MapWalk/Map/
 src/ui/      settings, HUD            <-> src/MapWalk/UI/
 tests/       Vitest                   <-> tests/MapWalk.Tests/
```

---

## 1. Step W0: Hello, browser

**The scene is the C# World samples 1 and 2:** the coloured room with a pillar, mouse look, WASD walking with no
collision, and the same teaching toggles. Viewers know exactly what it should look like, so the episode can be
all about the browser.

### 1.1 The toolchain, file by file

```
 package.json      the project file: name, scripts (npm run ...), dependencies
 package-lock.json exact versions of every package, so everyone gets the same ones (commit it)
 tsconfig.json     TypeScript settings ("strict" and friends)
 vite.config.ts    the dev server and bundler; also the test runner's settings
 eslint.config.js  lint rules
 index.html        the page: a canvas, an overlay, and one <script> tag
 src/              the game (TypeScript)
 tests/            the tests (TypeScript)
```

`package.json` has two lists. **dependencies** ship with the game: only `three`. **devDependencies** are tools
used while building and never reach the player: TypeScript, Vite, Vitest, ESLint, and `@types/three` (three.js
is written in JavaScript; this package describes its types to TypeScript, so you get IntelliSense and errors).

The `scripts` are named commands. `npm run check` runs three of them in a row and stops at the first failure:

```
 npm run check  =  tsc --noEmit         (type errors?)
                && eslint --max-warnings 0 .   (lint problems?)
                && vitest run           (tests failing?)
```

TypeScript's `strict` mode is the closest thing to C#'s nullable reference types. A few extra flags make it
stricter still. The one you'll notice is `noUncheckedIndexedAccess`: `array[i]` has type `T | undefined`, because
JavaScript returns `undefined` (rather than throwing) for a missing index. C# would throw
`IndexOutOfRangeException`; TypeScript makes you say what happens instead.

### 1.2 The page

`index.html` is tiny: a `<canvas id="game">` for three.js to draw in, a `<div id="overlay">` with the title and
controls, a `<div id="status">` for the toggle states, and `<script type="module" src="/src/main.ts">`.

The browser can't run `.ts` files. While developing, **Vite** translates each file to JavaScript as the browser
asks for it (that's why `npm run dev` starts instantly). For `npm run build`, Vite **bundles** everything (our code
and three.js) into one minified `.js` file in `dist/assets/`, and rewrites the `<script>` tag to point at it.

**`dist/` needs a web server; double-clicking `index.html` shows the page but the game never starts.** The built
files are plain JavaScript (no TypeScript is left), but Vite emits `<script type="module" crossorigin>`.
Browsers load module scripts under the same rules as a request to another website (CORS), and a page opened
from disk has the origin `null`, which those rules refuse. The console says something like "blocked by CORS
policy". Served over `http://` (`npm run preview`, `npx serve dist`, or any web host), the same files work. In
MonoGame terms: `dotnet publish` output runs anywhere; a web build runs on anything that *serves* it.

The overlay and status line are plain HTML on top of the canvas (`position: fixed` in `style.css`). In MonoGame,
text on screen means a `SpriteFont` and `SpriteBatch.DrawString`. In a browser, the page already knows text,
fonts and layout, so a HUD can be HTML. (The pencil map and minimap stay drawn by code, as in C#.)

`main.ts` finds those elements by id. Its `element("game", HTMLCanvasElement)` helper checks the type at run
time too: TypeScript types are erased when the code runs, so a typo in `index.html` would otherwise only show up
later as a confusing `undefined`.

### 1.3 The game loop (`src/game/GameLoop.ts`)

MonoGame owns the loop and calls you. In a browser you ask for each frame yourself:

```
 requestAnimationFrame(frame)
         |
         v   (just before the browser next paints the screen: usually 60 times a second,
 frame(now)   or 120/144 on a fast monitor)
         |
         +--> seconds = min(now - last, 0.05 s)     MonoGame: gameTime.ElapsedGameTime, capped as in Game1
         +--> game.update(seconds)
         +--> game.draw()
         +--> requestAnimationFrame(frame)          ask for the next frame
```

There's no fixed 60 Hz here (MonoGame's `IsFixedTimeStep`): the loop runs at the monitor's rate, and everything
that moves is multiplied by `seconds`, so speed is per second, not per frame. When the tab is hidden the browser
stops calling `frame` altogether, which is why the 0.05 s cap matters even more than on the desktop.

### 1.4 The keyboard (`src/game/Keyboard.ts`)

You can't ask a browser "is W down?". It sends **events**: `keydown` (repeated while held) and `keyup`.
`Keyboard` keeps a `Set` of keys that are down, and the game reads it once a frame, exactly like
`KeyboardState`. `pressed()` compares with last frame's set, like MapWalk's `Pressed()` helper.

Three browser-only details:

1. **`event.code`, not `event.key`.** `code` names the key's *position* (`"KeyW"`), `key` names the letter it
   types. With `code`, WASD stays under your left hand on a French AZERTY keyboard, where those keys type ZQSD.
2. **`preventDefault()` for game keys.** Space scrolls the page, arrows scroll, Tab moves the focus. Cancelling
   the event stops the browser doing that.
3. **Stuck keys.** If you hold W and click another window, the `keyup` goes to that window. Without care, the
   player walks on forever. `Keyboard` forgets every key when the window loses focus (`blur`) or the game pauses.

### 1.5 Mouse look with Pointer Lock (`src/game/PointerLook.ts`)

MapWalk's mouse look recentres the hidden cursor every frame (`Mouse.SetPosition`) and turns by how far it
moved. **A web page isn't allowed to move your cursor**, for good reason. Instead, the page asks the browser to
**lock** the pointer to the canvas:

```
 "Click to play" --click--> requestPointerLock() --> LOCKED: cursor hidden, never hits a screen edge,
        ^                                                    each mousemove has movementX / movementY
        |                                                    (= MapWalk's "distance from the centre")
        +------------ overlay back <-- UNLOCKED <-- Esc (always: a browser rule, can't be changed)
```

- **The click is required.** The browser grants the lock only during a real user click, so a page can't grab
  your mouse on its own. That's why there's a "Click to play" overlay, and why it comes back after Esc.
- **Esc belongs to the browser.** It always releases the lock, so in the web version Esc means "pause", never
  "quit" (and a web page can't close its own tab anyway).
- **Add up the moves.** Several `mousemove` events can arrive between two frames; `PointerLook` adds them up
  and `takeMovement()` hands over the total and starts again from zero.
- **Skip the first move.** Some browsers report one big jump right after locking. MapWalk skips its first frame
  for the same reason (`_mouseCentered`).
- **`unadjustedMovement: true`** asks for raw mouse counts without the operating system's pointer
  acceleration, so the same hand movement always turns the same amount. Browsers that don't support it throw
  `NotSupportedError`, and we ask again without it.
- **It can be refused.** A page shown inside another page (an `<iframe>`) may not be allowed the lock; the
  overlay then says so instead of doing nothing. (An editor's built-in preview pane is often such a frame, so mouse
  look is best tried in a real browser tab.)

The look and walk maths is the C# sample's, in `src/core/Facing.ts`: yaw is a compass bearing (0 = north = -Z,
+90° = east = +X), `forward = (sin yaw, -cos yaw)`, `right = (cos yaw, sin yaw)`, and the look direction adds
the pitch. In C# those lived on a `Vector2` whose `.Y` meant the world's **Z**; here the floor vector is
`{ x, z }`, so the name says what it is.

### 1.6 three.js for a MonoGame developer (`src/game/RoomGame.ts`, `src/world/FirstRoom.ts`)

```
  MonoGame                                      three.js
  GraphicsDevice + back buffer              ->  WebGLRenderer + <canvas>
  VertexBuffer + IndexBuffer                ->  BufferGeometry (attributes + index)
  BasicEffect (+ its render states)         ->  a Material
  DrawIndexedPrimitives(...) each frame     ->  a Mesh (geometry + material), added to a Scene once
  World matrix                              ->  each Mesh's position / rotation / scale
  View + Projection matrices                ->  a Camera
  Clear + all the Draw calls                ->  renderer.render(scene, camera)
```

The biggest change in thinking: MonoGame is **immediate**. Every frame, `Draw` says "draw this buffer with
this effect, now". three.js is **retained**: you build a **scene** of meshes once, and every frame you say
"render the scene from this camera". three works out the draw calls. Moving something means changing its
`position`, not drawing it somewhere else.

**Geometry.** `FirstRoom.ts` builds the room exactly as the C# sample does: a `quad(a, b, c, d, normal, colour)`
helper pushes 4 corners and 6 indices into plain number arrays, then `build()` wraps them in a `BufferGeometry`:

```ts
geometry.setAttribute("position", new Float32BufferAttribute(positions, 3)); // x, y, z per vertex
geometry.setAttribute("color",    new Float32BufferAttribute(colors, 3));    // r, g, b per vertex
geometry.setIndex(indices);
```

That's `VertexPositionColor[]` + `short[]`, with each vertex field in its own flat array (an *attribute*).
three uploads them to the GPU the first time the mesh is drawn.

**Winding is the other way round.** Same axes as MonoGame (right-handed, +Y up, forward is -Z), so every corner
position is copied unchanged. But:

```
  MonoGame:  front face = corners CLOCKWISE on screen         (default CullCounterClockwise)
  three.js:  front face = corners COUNTER-CLOCKWISE on screen (OpenGL's and WebGL's default)
```

So `quad()` keeps the C# test, `cross(b - a, c - a) · normal`, and does the opposite with the answer. Forget
this and the room is inside-out: you'd see it from outside and nothing from inside. (Press **C** to see that.)

**Materials hold the render states.** `MeshBasicMaterial({ vertexColors: true })` is `BasicEffect` with
`VertexColorEnabled` and no lighting. What MonoGame keeps on the `GraphicsDevice` (`RasterizerState`,
`DepthStencilState`), three keeps on the material, so the toggles change material properties:

| Key | C# sample | three.js |
|---|---|---|
| F | `FillMode.WireFrame` | `material.wireframe = true` |
| C | `CullMode.CullClockwiseFace` | `material.side = BackSide` (draw only back faces) |
| Z | `DepthStencilState.None` | `material.depthTest = false`, `depthWrite = false` |

**Draw order.** three sorts solid meshes front to back on its own (it saves the GPU work). The Z toggle only
teaches something if the pillar is drawn *first* and the room second, as in the C# sample, so `renderOrder`
fixes that order. With the depth test off, the room's far wall then paints over the pillar.

**The camera.** `PerspectiveCamera(60, aspect, 0.05, 100)` is `CreatePerspectiveFieldOfView` with the field of
view in **degrees**. Each frame, `camera.position.copy(eye)` and `camera.lookAt(eye + look)` do what
`Matrix.CreateLookAt(eye, eye + look, Vector3.Up)` did.

**Window size.** The canvas fills the page (CSS). On every `resize` event, `RoomGame.resize()` sets the drawing
size and the camera's aspect, like `OnClientSizeChanged` + `ApplyChanges()` in Game1. One web extra:
`devicePixelRatio`. With Windows display scaling at 150%, a 1000-pixel-wide window is really 1500 screen
pixels. Drawing at the real pixel count keeps edges sharp; it's capped at 2x so a 3x laptop screen doesn't
cost 9 times the pixels.

### 1.7 Colours: switching off three.js's colour management

three.js assumes you want physically based rendering: it treats colours you give it as **sRGB**, converts them
to **linear** values to do lighting maths, and converts back to sRGB on the way to the screen. That's the right
thing for realistic scenes, and it's not what MonoGame's `BasicEffect` does. `BasicEffect` takes the colour numbers
as they are, does its maths on them, and writes the result straight to the screen.

To make the web version look like the C# one, `RoomGame.ts` turns both conversions off:

```ts
ColorManagement.enabled = false;                       // colours you give three stay as they are
renderer.outputColorSpace = LinearSRGBColorSpace;      // no conversion on the way to the screen
```

Numbers in, same numbers out. The screenshot of the browser version and the C# sample show the same colours.
This will matter more in W3, when lights and fog arrive: with three's defaults, every light level would need retuning.
(Logged in DECISIONS.md.)

### 1.8 Tests

`tests/core/Facing.test.ts` pins down the compass: yaw 0 walks north (-Z), 90° east (+X), right is a quarter turn
clockwise from forward, the look vector is always 1 long, and `wrapAngle` behaves like MonoGame's
`MathHelper.WrapAngle`. A sign error here would mirror the world, and from W6 on the map would disagree with the
3D view. These tests are cheap insurance. They run in Node, without a browser: that's why `src/core` must
never touch the DOM or WebGL, the same rule as `MapWalk.Core` having no `GraphicsDevice`.

### 1.9 Try this

- Press **C** inside the room, then walk out through a wall (no collision yet) and look back. Then press C again.
- In `FirstRoom.ts`, swap the two `indices.push` lines in `quad()`. What do you see, and why is it the same
  thing the C# sample's **C** key shows?
- Comment out `ColorManagement.enabled = false` and `outputColorSpace`. Which colours change most, and why are
  the dark bottoms of the walls affected more than the bright tops?
- Hold W and Alt+Tab to another window. Come back. Now remove the `blur` listener from `Keyboard.ts` and try again.
- In the browser's developer tools (F12), open the Network tab and reload. How big is the page? Then run
  `npm run build` and look at `dist/`.

### 1.10 Episode notes

**Title idea:** "Hello, browser: MapWalk's first room on the web."

**Before:** a MonoGame game that needs the .NET SDK and a download. **After:** the same first room, the same
colours and the same controls, in a browser tab, from a folder of static files (about 130 KB of JavaScript,
gzipped, nearly all of it three.js).

**The lesson:** a browser is a game platform with its own rules. You write the game loop yourself
(`requestAnimationFrame`). Input arrives as events, not as state. The page may not move the mouse, so mouse
look needs Pointer Lock, and a click to start. Esc belongs to the browser. three.js is *retained* (a scene) where
MonoGame is *immediate* (draw calls), but the vertex and index buffers underneath are the same. Its defaults
also differ from MonoGame's (winding, colour management): find each one and decide on purpose.

**Show running order (suggestion):**
1. The C# World 2 sample next to the browser tab: "spot the difference".
2. `npm install`, `npm run dev`, edit a colour in `FirstRoom.ts`, watch it reload while still playing.
3. The loop: `GameLoop.ts` next to MonoGame's `Update`/`Draw`.
4. Click to play, Esc, and why (Pointer Lock and user gestures).
5. Winding: press C, then show the one reversed line in `quad()`.
6. Colour management on and off, side by side.
7. `npm run build`: the whole game is a folder of files. Next episode: making seed 42 the same dungeon on both sides.

---

## 2. Step W1: Same seed, same dungeon (part 1: randomness)

**Goal:** `new Random(42)` in C# and `new DotNetRandom(42)` here give the same numbers, in the same order,
forever. The dungeon generator (W2) makes every choice with one `Random`, so if the numbers match, the dungeons
match. This episode has no new picture on screen; it's about *proof*.

### 2.1 Why not `Math.random()`?

JavaScript's `Math.random()` can't be seeded: every page load gives a different sequence, and the algorithm
differs between browsers (V8, SpiderMonkey and JavaScriptCore each have their own). A seeded random generator
is a small, self-contained algorithm, so we bring our own: the one .NET uses.

### 2.2 What .NET actually does (`src/core/DotNetRandom.ts`)

`new Random(seed)` in modern .NET uses the original .NET 1.0 algorithm (kept for compatibility, in a class
called `Net5CompatSeedImpl`): **Knuth's subtractive generator**. It keeps 55 numbers; each draw subtracts one
from another 21 places further on and stores the result back:

```
  seedArray:  [ 1 ][ 2 ][ 3 ] ... [ 22 ] ... [ 55 ]
                ^ inext            ^ inextp        (both step forward and wrap 55 -> 1)
  draw:       seedArray[inext] = seedArray[inext] - seedArray[inextp]   (+ int.MaxValue if negative)
```

The C# methods we need are thin layers over one `Sample()` (a double in 0..1):

| C# | Here | How |
|---|---|---|
| `Next()` | `next()` | the raw draw |
| `Next(max)` | `nextMax(max)` | `(int)(Sample() * max)` |
| `Next(min, max)` | `nextRange(min, max)` | `(int)(Sample() * (max - min)) + min` |
| `NextDouble()` | `nextDouble()` | `Sample()` |
| `NextSingle()` | `nextSingle()` | `(float)Sample()`, i.e. `Math.fround(...)` |

JavaScript has no overloads, so the three `Next`s get three names.

### 2.3 Two traps: `int` overflow and `float`

**`int` wraps; JavaScript numbers don't.** Every JavaScript number is a 64-bit double. C#'s `int` maths silently
wraps around at 2^31 (`unchecked`). The seeding loop overflows for extreme seeds (`int.MaxValue`,
`int.MinValue`); the first version of the port got those two seeds wrong, and the fixtures caught it. The fix is
JavaScript's idiom for "make this a 32-bit int": `(a - b) | 0`. Bitwise operators work on 32-bit integers,
so `| 0` wraps exactly like C#.

**`float` is not `double`.** C#'s `float` (MonoGame's `Vector2`, `MathF`) rounds every result to 32 bits.
`Math.fround(x)` does that rounding in JavaScript. Where the C# game does float maths that decides *how many
random numbers get drawn* (the pencil map, W6), the port rounds the same way, or the sequence would drift.

### 2.4 Conformance fixtures: let the C# code write the expected answers

Hand-typed expected values prove nothing. Instead, `tools/FixtureExporter` is a tiny C# console program that
compiles the C# game's own `MapWalk.Core` source files (straight from `../MapWalk`, read only; its build output
stays in this repo) and writes the expected answers to `tests/fixtures/`:

```
  ../MapWalk/src/MapWalk.Core/*.cs ──compile──> tools/FixtureExporter ──run──> tests/fixtures/*.json, *.txt
                                                                                 │
  src/core/*.ts ─────────────────────────────── Vitest ──── compare ─────────────┘
```

`npm run fixtures` re-exports them (needs the .NET SDK). Today it writes:

- `random.json`: for 9 seeds (including 0, negatives and the extremes), a mixed run of every method, in order.
- `grids-default-1-500.txt`, `grids-varied.json`, `describe-42.txt`: the dungeons (W2).
- `textures.json`, `torn-edges-200.json`: the procedural textures and the minimap's torn edges (W3, W7).

When the C# game changes its generator, re-run the exporter: a failing test then says exactly which seeds moved.

**In MonoGame you'd...** write an xUnit test with `[InlineData]`. Here the "inline data" comes from the other
language's real implementation, which is the only way to be sure two implementations agree.

### 2.5 Tests

`tests/core/DotNetRandom.test.ts` replays each fixture line against `DotNetRandom` and compares. Vitest imports the
JSON file directly (`import cases from "../fixtures/random.json"`), typed and all.

### 2.6 Episode notes

**Title idea:** "Same seed, same dungeon: porting System.Random."

**Before:** no shared randomness. **After:** a 100-line TypeScript class that matches .NET draw for draw, proven
against numbers exported from real .NET.

**The lesson:** determinism across languages comes down to three things: the same algorithm, the same integer
behaviour (`| 0` for C#'s wrapping `int`), and the same float rounding (`Math.fround`). And don't trust
yourself: let the reference implementation write the test data.

**Show running order (suggestion):**
1. `new Random(42).Next()` in C# Interactive and in the browser console: different numbers with `Math.random`.
2. Walk through Knuth's 55-number array (the diagram above).
3. Run the tests with the `| 0` removed: watch exactly two seeds fail. Put it back.
4. The exporter: C# writing tests for TypeScript.

---

## 3. Step W2: The generator

**Goal:** the C# dungeon generator, line for line, in `src/core/dungeon/`. Proof: seeds 1 to 500 with the
default settings, and 300 random (seed, settings) pairs, give the same grid and the same rooms as the C# code.
**Try it:** `npm run dev`, then open http://localhost:5173/grid.html?seed=42 and compare it with the C# repo's
`tests/MapWalk.Tests/Snapshots/Approved/SnapshotTests.Seed42_Grid.approved.txt`.

### 3.1 The files, next to their C# originals

```
 src/core/dungeon/                      C# src/MapWalk.Core/Dungeon/
   CellType.ts         enum + isOpen/isDoor   CellType.cs (enum + extension members)
   GridPoint.ts        {x, y} + pointKey      Room.cs (record struct GridPoint)
   Room.ts             class Room             Room.cs (record Room)
   DungeonGrid.ts      cells + rooms          DungeonGrid.cs
   GeneratorSettings.ts interface + defaults  GeneratorSettings.cs + .Validation.cs
   DungeonGenerator.ts the list of stages     DungeonGenerator.cs
   generation/*.ts     one function per stage Generation/*Stage.cs
   GridText.ts         the grid as text       GridText.cs
   DungeonChecks.ts    the lasting rules      DungeonChecks.cs
```

### 3.2 C# features and their TypeScript stand-ins

| C# | TypeScript | Watch out for |
|---|---|---|
| `record GeneratorSettings` with `init` | `interface` with `readonly` fields + a frozen `DefaultSettings` | `with { X = 1 }` becomes `{ ...DefaultSettings, x: 1 }` (object spread). |
| `record struct GridPoint` as a `HashSet` key | `{x, y}` plus `pointKey(p)` = `"x,y"` | **JS `Map`/`Set` compare objects by reference.** Two `{x:1,y:2}` are different keys. Key by a string. |
| `CellType[,]` | one flat array, index `y * width + x` | No 2D arrays in JS. (Arrays of arrays work but are slower and easy to get backwards.) |
| `enum CellType : byte` + extension members | `enum CellType` + plain functions `isOpen(cell)` | TS enums are fine; free functions replace C# 14 extension blocks. |
| `interface IGenerationStage` + 6 classes | `type GenerationStage = (context) => void` + 6 functions | A stage has one method and no state, so a function *is* the stage. |
| `IEnumerable` + `yield return` | `function*` + `yield` | Same idea, same keyword. |
| `int / 2` | `Math.trunc(x / 2)` | JS `/` gives fractions. |
| `List.RemoveAt(i)` | `array.splice(i, 1)` | |
| `Rooms[^1]` | `rooms.at(-1)` | |
| `Room?` (null) | `Room \| undefined` | `noUncheckedIndexedAccess` makes `rooms[0]` possibly `undefined`, like a nullable warning. |

### 3.3 Where determinism can quietly break

Same algorithm isn't enough: the **order of random draws** and the **order of iteration** must match too.

- `RoomStage` draws width, height, x, y, in that order, every attempt, even for rejected rooms.
- `CorridorStage`'s minimum spanning tree loops over a `HashSet<Room>`. A .NET `HashSet` that's only ever added to
  iterates in insertion order, and so does a JS `Set`, so ties between equal distances are broken the same way.
- `DoorStage` sorts its candidates by (y, x) first. The C# code does this on purpose ("fixed order keeps it
  deterministic") because hash order is not something to rely on. A nice detail to point at in the episode.
- `List.Sort` in C# isn't stable, JS `sort` is. It doesn't matter here: no two rooms share a top-left corner,
  so the order is total and every sort gives the same answer.

### 3.4 Tests

- `tests/core/dungeon/Conformance.test.ts`: the 500 default grids and room lists, then 300 random settings
  pairs (compared by SHA-256 hash of the grid text, computed with the browser-standard `crypto.subtle`).
- `tests/core/dungeon/Generator.test.ts`: `DungeonChecks` over seeds 1-500 (the C# `--selftest`), the five CsCheck
  property tests ported to **fast-check** (same idea: random inputs, a rule, shrinking on failure), and the
  settings validation.

Vitest loads the 1.6 MB text fixture with Vite's `?raw` import (`import text from "...txt?raw"`), no file
system code needed. `.gitattributes` marks the fixtures `-text` so Git on Windows never turns their `\n` into
`\r\n`.

### 3.5 Episode notes

**Title idea:** "Seed 42 on both sides: porting a dungeon generator and proving it."

**Before:** a random number generator that matches. **After:** the whole generator, and 800 dungeons that match
the C# ones cell for cell, checked in about a second.

**The lesson:** a port is only as good as its proof. Most of the generator translates mechanically; the
interesting parts are the C# features JS doesn't have (value equality, 2D arrays, integer division) and the
quiet places where iteration order decides the outcome.

**Show running order (suggestion):**
1. The C# game's seed 42 next to `grid.html?seed=42`.
2. One stage side by side (`RoomStage.cs` / `RoomStage.ts`).
3. The `HashSet<GridPoint>` trap: a JS `Set` of `{x, y}` objects that never finds anything.
4. Break determinism on purpose (swap two random draws in `RoomStage`): 500 seeds fail at once. Undo.
5. fast-check shrinking a broken rule to a tiny dungeon.

---

## 4. Step W3: Grid to walls

**Goal:** the generated dungeon in 3D, looking like the C# game: the same stone, flagstones, ceiling and doors
(pixel for pixel), the same warm light and the same fog. No collision yet: you can walk through walls (W4 fixes
that). **Try it:** `npm run dev`, http://localhost:5173/?seed=42, and compare with the C# golden image
`tests/MapWalk.Rendering.Tests/Approved/GoldenImageTests.Start.approved.png`.

### 4.1 Grid to geometry (`src/world/MeshBuilder.ts`, `DungeonMeshBuilder.ts`)

A straight port of the C# builders. For every open cell: a ceiling quad facing down, a floor quad facing up (or
a shaft for pits and stairs down), and a wall quad on each side that touches rock, facing into the cell.
`DoorLayout` (now in `src/core/world/`) says where door frames, panels and secret slabs go, so the 3D, the
collision (W4) and the map agree.

`MeshBuilder.addQuad` is the C# one with the winding test reversed (three.js front faces are counter-clockwise,
see 1.6). It collects plain number arrays and `build()` turns them into a `BufferGeometry` with three
attributes, `position`, `normal` and `uv`: MonoGame's `VertexPositionNormalTexture`, split into three lists.

One trap: **XNA's `Vector3.Forward` is (0, 0, -1)**, and `Backward` is +Z. The port defines the same named
directions in `MeshBuilder.ts` so the wall code reads exactly like the C#.

### 4.2 Procedural textures (`src/world/TexturePainters.ts`, `DungeonTextures.ts`)

The painters are pure functions from a `DotNetRandom(1)` to RGBA bytes, tested against the C# painters' own
output (the exporter calls the private C# methods by reflection). They match **pixel for pixel**, which takes
care: C#'s `float` maths is rounded with `Math.fround` at every step, `(int)` is `Math.trunc`, and MonoGame's
`MathHelper.SmoothStep` turns out to compute in `double` before casting to `float` (reading MonoGame's source
was the only way to know).

Uploading: MonoGame's `Texture2D` + `SetData` per mip level becomes a three.js `DataTexture` whose `mipmaps`
list holds the C#-style box-filtered levels. `RepeatWrapping` + `LinearMipmapLinearFilter` = MonoGame's
`SamplerState.LinearWrap`. `flipY = false`, because MonoGame and our pixel arrays both start at the top row.

### 4.3 BasicEffect, written out (`src/world/BasicEffectMaterial.ts`)

MonoGame's `BasicEffect` hides a shader. three.js's built-in materials hide different ones (physically based
lights, sRGB maths), so to get MapWalk's exact look we write BasicEffect's few lines ourselves as a
`ShaderMaterial` in GLSL, WebGL's shader language:

```
  light  = ambient + diffuse * max(0, dot(normal, -lightDirection))
  colour = texture * light
  fog    = clamp((depth - fogStart) / (fogEnd - fogStart), 0, 1)     depth = view-space z, like BasicEffect
  out    = mix(colour, fogColor, fog)
```

**In MonoGame you'd...** set `effect.AmbientLightColor`, `DirectionalLight0`, `FogStart`... on one effect.
Here each texture has its own material, but they all share one *uniforms* object (the light and fog values),
so changing it once per frame changes every surface.

### 4.4 Immediate vs retained (`src/world/DungeonRenderer.ts`)

The C# `DungeonRenderer.Draw` issues draw calls every frame. The port builds a three.js `Scene` once per dungeon
(four big meshes plus one `Mesh` per door) and `update()` only changes what moves: door poses and the
light/fog uniforms. Door panels share **one** geometry; each door is its own `Mesh` with its own
`rotation.y` and `position`, which is exactly MonoGame's "same vertex buffer, different World matrix".
`DoorLayout.pose(openness)` returns that rotation and position (C#: `WorldMatrix`), keeping `src/core` free of
three.js.

When a new dungeon replaces the old one, `geometry.dispose()` frees the GPU buffers: the same job as `Dispose()`
on a `VertexBuffer`. JavaScript's garbage collector frees the JS objects but not GPU memory.

### 4.5 Episode notes

**Title idea:** "From a grid to a dungeon: geometry, textures and a hand-written BasicEffect."

**Before:** a grid of characters. **After:** the C# game's dungeon in the browser, the same down to the texture
pixels.

**The lesson:** most of 3D ports straight across (vertex lists, winding, mipmaps). What doesn't is the shading:
engines bake in a lighting model, so to keep a look, write the shader. And `float` vs `double` matters even for
textures.

**Show running order (suggestion):**
1. The golden image `Start` next to the browser: spot the difference (the minimap is W7).
2. `Forward` is -Z: the XNA naming trap.
3. The texture test failing with the `Math.fround`s removed (count the differing pixels), then passing.
4. The BasicEffect shader: 12 lines of GLSL. Change the fog to radial distance and see the difference.

---

## 5. Step W4: Walking for real

**Goal:** the C# player: collision with walls (sliding along them), doors that swing open with Space, secret
doors that look like wall until you try to open them. **Try it:** walk to the door ahead of the start, press
Space. Seed 42's secret door is in the west wall of room 3 (see `grid.html?seed=42`, the `S`).

### 5.1 The files

```
 src/core/dungeon/DoorSet.ts      which doors are open (game state)          C# Dungeon/DoorSet.cs
 src/core/world/Box2.ts           collision rectangles on the floor          C# World/Box2.cs
 src/core/world/DoorLayout.ts     where door parts are, how they move        C# World/DoorLayout.cs   (W3)
 src/core/world/DoorAnimator.ts   how open each door *looks* (0..1, eased)   C# World/DoorAnimator.cs
 src/core/world/Player.ts         position, facing, Move (collision), Act    C# World/Player.cs
 src/core/world/DungeonReport.ts  the --describe report                      C# World/DungeonReport.cs
 src/game/PlayerController.ts     keys + mouse -> Player commands            C# UI/PlayerController.cs
                                  (since W9: KeyboardMouseInput.ts, in both games; see 10.1)
```

Three layers, as in the C# game: **state** (`DoorSet`: is the door open?), **rules** (`Player.act` toggles it,
`Player.move` collides with what `DoorLayout.blockers` says is solid) and **looks** (`DoorAnimator` eases the
picture toward the state; `DungeonRenderer` poses the meshes). A door is open for collision the moment you press
Space; the swing is only drawing.

### 5.2 Axis-separated collision

`Player.move` moves along X, pushes out of anything it now overlaps, then does the same along Z. Because each
push is along one axis, walking diagonally into a wall keeps the sideways part: you slide. The C# HOW-IT-WORKS
explains it with diagrams; the port is line for line. One difference at this step: C# does it in `float`, JavaScript
in `double`. That changes positions in the 7th decimal place, which no one can see and no rule depends on, so
unlike the generator, the player doesn't need `Math.fround`. (That changed in step W9: a *replay* does depend on it, see
10.3.)

### 5.3 What a C# developer notices

- **No `out` parameters.** `Player.TrySpawnAt(..., out string? problem)` becomes `trySpawnAt(...)` returning
  `Player | string`: the player, or the reason. TypeScript narrows it with `typeof result === "string"`.
- **Enums vs string unions.** `ActionResult` is a union of string literals (`"OpenedDoor" | "ClosedDoor" | ...`):
  readable in the debugger and in `console.log`, and still checked by the compiler.
- **Properties.** `get position()` is a C# getter-only property; the private field behind it is `pos`.

### 5.4 Tests (`tests/core/world/`)

The C# `PlayerChecks` are ported as test helpers: for every door of seeds 1-200, walk at it closed (must stop),
press Space, walk on (must pass); and a 4000-step random walk per seed that must never end inside rock (its
random choices come from `DotNetRandom(seed)`, like the C# one). Plus Box2, DoorSet, DoorAnimator, and the seed 42
`--describe` report compared word for word with the C# output.

### 5.5 Episode notes

**Title idea:** "Walls you can't walk through, doors you can open."

**Before:** a ghost walking through walls. **After:** collision, sliding, doors and secret doors, the same rules
as the C# game, with the C# test suite ported.

**The lesson:** keep state, rules and looks apart, and the port is mechanical: `Player.ts` doesn't know three.js
exists, so it runs in Node under Vitest, walking through 1,400 doors in about a second.

**Show running order (suggestion):**
1. Walk into a wall at an angle: sliding. Show `move()`.
2. Open a door; open the secret one (find the `S` on `grid.html` first).
3. The door test: what it does, and that it's the C# test, ported.
4. `Player | string` vs `out string?`.

---

## 6. Step W5: Feel

**Goal:** the C# game's polish: the torch flickers (light and fog breathe a little), the view bobs gently as you
walk (off with `ControlSettings.headBob = false`), and F2 lifts the camera above the player, a debug aid.

### 6.1 Torch flicker (`src/core/world/TorchLight.ts`)

A brightness around 1.0: three sine waves at unrelated speeds plus a random wobble pulled back toward zero. The
renderer multiplies the ambient and directional light colours by it, and the fog end too, so the darkness creeps
in and out. It only changes two uniforms per frame (see 4.3): no geometry is touched.

The C# torch uses an unseeded `new Random()`; flicker doesn't need to match between the games, so this one takes
any `() => number`, defaulting to `Math.random`.

### 6.2 Head bob and the overhead camera (`src/core/world/FirstPersonCamera.ts`)

The bob follows **distance walked, not time**: two dips per stride (`sin(2 * phase)`) and one sway
(`sin(phase)`), eased in and out over about a quarter of a second, so it stops when you walk into a wall.

**In MonoGame you'd...** build `View` with `Matrix.CreateLookAt(eye, target, up)`. The C# camera class does
that; the port's camera returns `eye` and `target`, and `DungeonGame.draw` calls three's
`camera.position.set(eye)` and `camera.lookAt(target)`, which builds the same matrix. That keeps the camera maths
in `src/core` (tested in Node) and three.js out of it.

F2 is a game key, so `preventDefault` stops the browser from doing anything with it. (Most browsers don't use F2,
but F1, F3, F5, F11 and F12 are all taken.)

### 6.3 Tests

`tests/core/world/CameraAndTorch.test.ts`: the C# `CheckHeadBob` (within its height while walking, settles when
still, nothing when turned off), `CheckTorch` (flickers, never far from 1.0), and the overhead camera's position.

### 6.4 Episode notes

**Title idea:** "Feel: torchlight and footsteps."

**Before:** a correct but dead dungeon. **After:** it breathes. Two small classes, no new rendering.

**The lesson:** "feel" is mostly tiny numbers applied every frame. Keep them in `Tuning.ts` and in testable
classes; test the rules ("stops when you stop"), and leave "does it feel right" to playtesting.

**Show running order (suggestion):**
1. Side by side: `torchFlicker: 0` vs `0.06`. Then head bob off and on.
2. Why distance, not time: walk into a wall, the bob stops.
3. F2: the overhead view, and why its fog is pushed back to 60-120.

---

## 7. Step W6: The pencil map

**Goal:** the C# game's hand-drawn map, **unchanged in style**: the same paper, the same 16,000-odd wobbly pencil
pieces, in the same places. **Try it:** http://localhost:5173/map.html?seed=42 (add `&full` for 1:1), next to
the C# golden image `GoldenImageTests.PencilMap_Seed42.approved.png`.

### 7.1 The files

```
 src/map/Float32.ts        C# float maths for Vector2 (Math.fround everywhere)
 src/map/MapSink.ts        "SpriteBatch.Draw" as an interface: where the strokes go
 src/map/PaperTexture.ts   the graph paper's pixels                      C# Map/PaperTexture.cs
 src/map/PencilPen.ts      wobbly lines made of stroke pieces             C# Map/PencilPen.cs
 src/map/StrokeFont.ts     the handwriting font                           C# Map/StrokeFont.cs
 src/map/MapSymbols.ts     doors, stairs, traps, pits, hatching           C# Map/MapSymbols.cs
 src/map/PencilMap.ts      the whole map, in the C# order                 C# Map/PencilMapRenderer.cs
 src/map/CanvasMapSink.ts  draws the strokes on a Canvas 2D
```

### 7.2 Separate *what* is drawn from *how*

The C# pen calls `SpriteBatch.Draw` directly. The port's pen calls a `MapSink` instead, a one-method interface.
Two sinks exist: `CanvasMapSink` draws on a canvas, and the tests' recorder writes each piece down. That one
decision makes the pencil map testable in Node, with no browser.

### 7.3 Proving the drawing is the same: a C# SpriteBatch that writes things down

The pen's random numbers depend on its lengths (a 15-pixel line has three wobbly pieces, a 14-pixel one two), so
if one length rounds differently, every later random number lands somewhere else and the whole map changes. How
do you check 16,000 strokes?

`tools/MapRecorder` compiles the C# game's real map code (read from `../MapWalk`) against **stand-in classes
named `SpriteBatch`, `Texture2D` and `GraphicsDevice`** (`FakeGraphics.cs`). When a source file defines a type
with the same name as one in a referenced assembly, the C# compiler uses the source one (warning CS0436). So
the C# map code runs unchanged, but `SpriteBatch.Draw` writes each piece (position, angle, length, thickness,
colour) to `tests/fixtures/pencilmap-42.txt`, and `Texture2D.SetData` keeps the paper's pixels for a hash.
No GPU needed.

`tests/map/PencilMap.test.ts` then checks, for seeds 42 and 7: the paper's SHA-256 is identical, the number of
pieces is identical, and every piece is in the same place to a thousandth of a pixel with exactly the same
colour. They are, on the first run, because `Float32.ts` rounds every `Vector2` operation to a 32-bit float
(`Math.fround`) as C# does.

### 7.4 SpriteBatch on a canvas (`src/map/CanvasMapSink.ts`)

```
  MonoGame                                        Canvas 2D
  SpriteBatch.Draw(stroke, position, null, colour, ctx.setTransform(cos, sin, -sin, cos, x, y)
      rotation, origin, scale, ...)               ctx.fillRect(0, -thickness/2, length, thickness)
  the 1x3 stroke texture, linear filtering        a linear gradient: alpha 0.3 / 1 / 0.3 at 1/6, 1/2, 5/6
  premultiplied colour (AlphaBlend)               straight colour: rgb divided by alpha
  RenderTarget2D drawn once per dungeon           a canvas element drawn once, then drawImage'd
```

Compared with the C# golden image, 92% of the pixels are identical (all of the paper) and the mean difference
is under 1 out of 255. The rest is anti-aliasing: the GPU and the canvas cover a stroke's edge pixels a little
differently. Side by side and zoomed in, the strokes are the same.

To make that comparison in the browser, the dev server may read the C# repo's golden-image folder
(`server.fs.allow` in `vite.config.ts`; Vite serves files outside the project only when told to).

### 7.5 Episode notes

**Title idea:** "16,000 pencil strokes, proven identical."

**Before:** a map only the C# game could draw. **After:** the same map in a canvas, in about a quarter of a
second, proven stroke by stroke.

**The lesson:** to port something visual *exactly*, test the drawing *instructions*, not just the pixels. And a
trick worth knowing in C#: types in your own source win over referenced ones, which lets a test harness swap
out SpriteBatch without touching the code under test.

**Show running order (suggestion):**
1. The two maps side by side, zoomed.
2. Remove one `Math.fround` from `PencilPen.ts`: the test says which piece is the first to differ.
3. `FakeGraphics.cs`: a SpriteBatch that writes instead of draws.
4. The 1x3 stroke texture as a canvas gradient.

---

## 8. Step W7: Minimap and full map

**Goal:** the C# HUD: a torn scrap of the pencil map in a corner, centred on you, with a red arrow (Tab hides it,
Shift+Tab moves it round the corners), and M for the whole map with a "you are here" arrow.

### 8.1 Two canvases, one on top of the other

```
  index.html:  <canvas id="game">   three.js, WebGL: the 3D dungeon
               <canvas id="hud">    Canvas 2D, transparent, pointer-events: none: minimap and full map
               <div id="overlay">   HTML: "Click to play"
```

**In MonoGame you'd...** draw the 3D, then `SpriteBatch.Begin` and draw the HUD on top, in one back buffer. A
web page can simply stack elements: the browser composites the WebGL canvas, the 2D canvas and the HTML on
top of each other for free. Each canvas has its own drawing API, so the 3D never has to know about the HUD.

### 8.2 The torn scrap (`src/ui/Minimap.ts`, `HudTextures.ts`)

Each frame, like the C# render target, an off-screen canvas gets: the part of the map around the player, the
arrow, the dark rim, then the torn shape **cut out**:

```
  MonoGame                                          Canvas 2D
  custom BlendState CutOut:                         ctx.globalCompositeOperation = "destination-in"
    colour = source * 0 + destination * source.a    (keep what's there, where the new drawing is opaque)
  SpriteBatch.Draw(scrap, ..., rotation: tilt)      ctx.translate + ctx.rotate + drawImage
  Color.Black * 0.5 tint (the shadow)               a black copy of the mask, drawn with globalAlpha 0.5
```

The arrow, the mask and the rim are painted by pure functions that match the C# pixels exactly (hashes from the
MapRecorder, and the torn edges number for number). SpriteBatch wants **premultiplied** colours (rgb already
multiplied by alpha); `ImageData` wants straight ones, so `toCanvas` divides by alpha on the way in.

### 8.3 HiDPI

The HUD canvas has `devicePixelRatio` times as many pixels as CSS pixels (at most 2x, like the 3D). Drawing
code works in CSS pixels after `ctx.setTransform(ratio, 0, 0, ratio, 0, 0)`, and the scrap is prepared at full
resolution, so the pencil lines stay sharp on a laptop screen at 150% or 200%.

### 8.4 One difference from the C# game

In C#, the full map frees the mouse cursor. Here the pointer stays locked and the player just stands still; Esc
frees the mouse as always. (Unlocking would bring up "Click to play", which is the pause screen.)

### 8.5 Episode notes

**Title idea:** "A scrap of paper: HUDs with Canvas 2D."

**Before:** a 3D view with no way to know where you are. **After:** the C# minimap and full map, pixel-for-pixel
textures, in a second canvas layered over the first.

**The lesson:** the web's layering is free: stack canvases and HTML instead of drawing everything into one
buffer. And Canvas 2D's compositing modes are blend states with names: `destination-in` *is* the C# CutOut.

**Show running order (suggestion):**
1. Tab, Shift+Tab, M, in both games side by side.
2. The CutOut blend state next to `destination-in`.
3. Premultiplied vs straight alpha: draw the arrow without converting, see the dark fringe.

---

## 9. Step W8: A proper browser game

**Goal:** the things a browser game needs that a desktop game gets from its OS: start options, saved settings,
sharp HiDPI drawing, pausing politely, saving a file. Plus a page that checks every C# golden image.

### 9.1 The URL is the command line (`src/game/StartOptions.ts`)

```
  dotnet run -- 42 --spawnat 38.5 8.5 270 --opendoors      C#
  http://localhost:5173/?seed=42&spawnat=38.5,8.5,270&opendoors     web
```

`parseStartOptions(location.search)` is a pure function over `URLSearchParams`, tested in Node. A URL has a
bonus a command line doesn't: you can **send it to someone**, and it opens the same dungeon at the same spot.
The C# `--describe` report gives ready-made spawn points; `describeDungeon(grid, "web")` writes them as URLs.

### 9.2 Settings that survive (`src/ui/SavedSettings.ts`)

`localStorage` is a small string store per website (per *origin*: scheme + host + port, so
`localhost:5173` and `localhost:4173` have separate settings). Settings are saved as JSON and **checked when
read**: anything could be in there (an older version, a hand edit in the dev tools), so each value is used only
if it has the right type and range. Some browsers block storage in private windows; then settings just aren't
kept.

The pause screen (the "Click to play" overlay) now has the settings: invert mouse Y, head bob, mouse speed. The
C# game has no options screen yet; it's a web addition, because a browser player can't edit a source file.

**`&invert=0` / `&invert=1`** sets mouse Y from the address, a web addition with no C# flag. It's for one
visit: the game uses it, but `localStorage` keeps the player's own choice (`saveSettings` takes the value to
save separately), so opening someone's `&invert=0` link doesn't change your setting. Ticking the box on the
pause screen does: that's a choice you made.

```
  saved: inverted ──► loadSettings ──► settings.invertMouseY = true
  address: &invert=0 ─────────────────► settings.invertMouseY = false   (the game uses this)
  saveSettings(..., invertToSave = true)  ──► saved: still inverted
```

In MonoGame you'd do the same with a command-line flag that overrides the config file for one run without
writing it back.

### 9.3 Pausing, the browser's way

- **Esc** frees the mouse (the browser insists), which shows the overlay: that's the pause screen.
- **Switching tabs**: the browser stops calling `requestAnimationFrame`, so the game simply stops; it also takes
  the pointer lock back, so you come back to the pause screen. The loop caps a frame at 0.05 s, so the long gap
  doesn't throw the player through a wall. Keys are cleared on `visibilitychange`, because a key held while
  leaving never sends its keyup to us.

### 9.4 Saving a file: "Download this map"

The C# game writes `map-42.png` with `--savemap` or F12 (F12 belongs to the browser's dev tools here). A page
can't write to your disk; it can offer a **download**: `canvas.toBlob` makes the PNG, `URL.createObjectURL`
gives it a temporary address, and clicking a link with a `download` attribute saves it. Same file name as C#.

### 9.5 Golden images in the browser (`golden.html`)

`?shot` is the C# `--shot`: one frame with doors settled, no torch flicker and no head bob, at 1280 x 720,
1:1 pixels. `golden.html` loads each C# golden view in a hidden `<iframe>` with `&shot`, waits for the game to
say it has drawn (`document.body.dataset.shot = "ready"`), combines its two canvases and compares them with the
C# picture.

| View | Pixels within 8/255 of the C# picture | Mean difference |
|---|---|---|
| Start, Door_Closed, SecretDoor_Closed, SecretDoor_Open | 99.6% | 0.15/255 |
| Overhead_DoorsOpen | 99.6% | 0.16/255 |
| FullMap | 97.6% | 1.33/255 (the shrunk map's filtering) |

Two web details it needed:

- **`preserveDrawingBuffer: true`** (shot mode only). Normally WebGL may clear the canvas after it's shown, so
  reading it later gives black. Keeping it costs a little speed, so only shots ask for it.
- **`instanceof` fails across windows.** The iframe is another window with its own `HTMLCanvasElement` class,
  so `canvas instanceof HTMLCanvasElement` is false for its canvases. The page checks `tagName` instead. (The
  first run showed an empty column until this was fixed.)

### 9.6 Episode notes

**Title idea:** "A proper browser game: URLs, storage, downloads, and proof."

**Before:** a game that only runs with its defaults. **After:** shareable links to any spot in any dungeon,
remembered settings, a download button, and a page proving all six C# golden views match.

**The lesson:** the browser replaces the OS: the URL is your command line, `localStorage` your settings file,
a download your `File.Create`, and visibility events your "window lost focus". And a picture-comparison page
turns "looks the same to me" into a number.

**Show running order (suggestion):**
1. Paste a `spawnat` link into a new tab: same view. Send it to a co-host.
2. Change a setting, close the tab, come back: still set. Show it in the dev tools' Application tab.
3. Switch tabs mid-walk: the game waits.
4. `golden.html`, then break something on purpose (the fog colour) and watch the numbers.

---

## 10. Step W9: Let the computer play (recording, replays, budgets, QA)

**Goal:** what the C# game learned in its testing milestone (steps T4 to T6). Any walk can be saved to a small text
file and played back exactly, **in either game**: a file recorded in the browser plays in the C# one, and the other
way round. A monkey plays while we measure every frame. And there's a checklist for what only a person can judge.

The C# guide's section 10 explains the ideas (timesteps, determinism, p99, smoke tests). This section is about what a
browser changes.

### 10.1 Input as data (`src/core/world/PlayerInput.ts`, `src/core/replays/`)

Until now `PlayerController` read the keys and moved the player. Now there's a seam between *what the player wants* and
*doing it*:

```
  KeyboardMouseInput (src/game) ─┐                        only this class knows about keys
  ReplayInput        (src/core) ─┼─► PlayerInput ─► player.apply(input, seconds)
  RandomInput        (src/core) ─┘   plain numbers        turn, walk with collision, press Space
            ▲
  RecordingInput wraps any of them and keeps a copy of every frame
```

| C# | Here | Difference |
|---|---|---|
| `record struct PlayerInput(...)` | `interface PlayerInput { readonly ... }` | no value equality in JavaScript: `sameInput(a, b)` compares the fields |
| `interface IInputSource` | `interface InputSource` | a TypeScript interface is only a *shape*: any object with `nextFrame` and `isFinished` fits |
| `_player.Apply(_input.NextFrame(), seconds)` | `player.apply(session.input.nextFrame(), seconds)` (since step W14 `world.step(...)`, which moves the characters too) | `Session` (in `src/game`) says who is playing and on which clock |

The frame records **intent, not keys**: forward = 1, not "W is down". So a replay still works after someone changes the
mouse speed, and it doesn't matter that one game read the mouse with `Mouse.GetState` and the other with Pointer Lock.

### 10.2 A clock that ticks the same everywhere (`src/game/FixedTimestep.ts`)

MonoGame runs `Update` 60 times a second whatever the monitor does (`IsFixedTimeStep = true`, its default). A browser
has no such setting: `requestAnimationFrame` calls once per screen refresh, so 60, 144 or 165 times a second. Same
keys, different step sizes, different path. The C# guide measured two one-minute walks that ended 10 cells apart.

So recording and replaying use an **accumulator**: save up real time, and spend it in whole steps of 1/60 s.

```
   144 Hz screen:  |  7 ms |  7 ms |  7 ms |  7 ms |  7 ms |
   saved up:          7      14      21->4    11     18->1
   updates:           0       0       1       0       1
```

Normal play still uses however long the frame took, because it's smoother on a fast monitor. That's a real difference
from the C# game, and a common choice: variable for feel, fixed for anything that must repeat.

### 10.3 The same floats as C# (`Math.fround`)

Step W4 did the player's sums in JavaScript's ordinary numbers (64-bit `double`), because no rule depended on the last
digits. A replay does. C# uses 32-bit `float`, and rounds after **every** operation. `Math.fround(x)` does that
rounding, so `f(f(a * b) * c)` is C#'s `a * b * c`:

```ts
const f = Math.fround;
this.move({ x: f(f(f(x * perLength) * speed) * s), z: ... });   // C#: direction * speed * seconds
```

It isn't pretty, and it's only needed where the numbers must agree to the last bit. Is it worth it? The proof is the
test: a monkey walks 20 seconds in each of **200 dungeons**, in C# and here, and all 200 replay files come out the same
text, byte for byte. (`tools/FixtureExporter` runs the C# monkey and stores a hash of each file.)

**Writing a float as text** has its own trap. .NET writes the shortest text that reads back as the same *float*;
JavaScript writes the shortest for a *double*:

```
   C#:          4.712389f.ToString()              "4.712389"
   JavaScript:  String(Math.fround(4.712389))     "4.71238899230957"
```

Both read back fine, but the files wouldn't match. `FloatText.ts` finds the fewest digits that still round to the same
float. Two details came from comparing with .NET on a list of awkward numbers: it switches to `1E-05` style for very
small ones, and it settles ties on the even digit where JavaScript rounds up.

### 10.4 The replay file (`src/core/replays/ReplayFile.ts`)

Plain text: you can read it, compare two, or write one by hand. This is `public/replays/seed42-secret-door.replay`,
the smoke test's replay, which was written by hand:

```
mapwalk-replay 1
seed 42
start 38.5 8.5 4.712389 0          # room 3, facing west toward the wall at x = 37
frame 60  1 0 0 0 0 0 0            # walk forward for 1 s: stops against the wall
frame 1   0 0 0 0 0 0 1            # press Space: the "wall" is a secret door
frame 60  0 0 0 0 0 0 0            # stand still for 1 s while it slides aside
frame 180 1 0 0 0 0 0 0            # walk forward for 3 s, through the doorway and down the corridor
end 30.600063 8.5 -1.5707965 0 36,8
```

- `start` and `end` are `x z yaw pitch`, then the open doors as `x,y` and the open chests as `chest:x,y`.
- `frame` is `repeat forward strafe turn look-yaw look-pitch run act`. Identical frames in a row are written once with a
  count, so a minute of standing still is one line, not 3,600.
- `end` is where the player must finish, within 0.001. JavaScript doesn't promise that `Math.sin` gives the same last
  digit in every browser, just as .NET doesn't promise it on every CPU. A real drift is far bigger.
- Since step W14 an `npcs 5` line says how many characters there are, and `end` lists where each one stands (15.1).

### 10.5 Recording and replaying in a page

The C# game does this from the command line and quits at the end. A page has no files and can't quit:

| C# | In the browser |
|---|---|
| `42 --record walk.replay`, then close the game | `/?seed=42&record`, play, Esc, **Save recording**: a download |
| `--replay walk.replay` | Pause screen, **Open a replay file...**: a file picker, and we may read just that one file |
| `--replay tests/.../seed42-chest.replay` | `/?replay=seed42-chest`: a file from this site's `public/replays/`, so you can **send someone a link to a walk** |
| `--checkreplay` (no window) | `npm test`: it checks every file in `public/replays/` |
| exit code 0 or 1 | the verdict bottom left, and `data-replay="ok"` on the page's `<body>` for `golden.html` |

Two things to notice:

- **`?replay=` takes a name, never a path.** An address can come from anyone. `replayName` allows letters, digits, `-`
  and `_`, so a link can pick one of our files but can't make the game fetch something else. Treat a URL like any input
  from outside.
- **Folders.** Files in `public/` are copied to the site as they are, like `CopyToOutputDirectory`. Vite doesn't touch
  them.

While recording or replaying, R does nothing (a replay is about one dungeon), and the map (M) pauses. The pause screen
pauses a recording too.

### 10.6 The smoke test

`golden.html` ends with one: it runs the real game in an `<iframe>` with `?replay=seed42-secret-door` and waits for the
verdict. Loop, WebGL, models, replay: if that line is green, the build is worth a person's time. Studios call it a build
verification test.

### 10.7 How fast is fast enough? (`&soak=60`)

At 60 frames a second everything must fit in **16.6 ms**. The budget is on the 99th percentile, because one slow frame
a second disappears in an average and is exactly what a player notices. `/?seed=42&soak=60` lets a monkey play for a
minute and shows a report:

```
 Frames measured:   4876 (after the warm-up)
 Frame time:        average 0.98 ms (1020 fps), p95 1.10 ms, p99 1.30 ms, max 5.90 ms
 Budget: p99 frame time <= 16.67 ms
 Verdict: WITHIN BUDGET                          (a 5 second run, December 2026)
```

Measuring that in a browser took three tricks:

| Problem | C# | Browser |
|---|---|---|
| Frames wait for the screen, so every one "takes" 16.6 ms | vsync off | `requestAnimationFrame` always waits, so don't use it: post yourself a message (`runFlatOut`) and the browser calls straight back |
| The GPU works later than the CPU | `Present` waits when it's behind | WebGL only *queues* work. Reading one pixel back (`gl.readPixels`) makes it finish inside the measured time |
| The first frames are slow | the JIT compiles methods | the same: V8 starts by interpreting JavaScript and compiles what runs often. Skip 2 seconds |

One more: in a **hidden tab** `requestAnimationFrame` isn't called at all. If a page seems frozen while you look at
something else, that's why.

### 10.8 Garbage, and why the budget isn't zero

The C# game allocates **0 bytes** a frame while playing, and a test keeps it there. Here that isn't possible without
giving up readable code: JavaScript has no structs, so every `{ x, z }` is an object on the heap. So the aim is *little*
garbage, not none. A browser doesn't tell a page how much it allocates, but Node runs the same engine as Chrome and does
(`v8.getHeapStatistics()`), so a test can measure the game logic:

| Seed 42, bytes a frame | Game logic |
|---|---|
| Before this step | 6,098 |
| Collision looks cells up by number, not by text | 2,651 |
| Rock boxes made once and kept; the body's box made again only when it moves | **1,385** |

The first fix is the interesting one. JavaScript compares objects by reference, so `Map` and `Set` can't find
`{ x: 3, y: 4 }` by its values, and the usual answer is a text key, `"3,4"` (step W2's `pointKey`). Fine while
generating. But the collision check looks up about 50 cells a frame, and that was 50 new strings. `cellKey` packs the
cell into one number instead, `y * 65536 + x`, and numbers cost nothing. (In C# a `record struct` is a value: no key
needed.)

The test's budget is 4 KB, with room for other versions of the engine. Put the strings back and it fails at 4.8 KB.

### 10.9 Humans still matter

- **[TESTS.md](TESTS.md)** lists every test and the promise it keeps, and what happened when we broke the game on
  purpose. It's the fastest way into the test suite.
- **[qa/PLAYTEST-CHECKLIST.md](qa/PLAYTEST-CHECKLIST.md)**: what no assert can answer. Does the mouse feel right?
- **[qa/BUG-REPORT.md](qa/BUG-REPORT.md)** and an issue form on GitHub. In a browser the perfect repro is a **link**.

### 10.10 Episode notes

**Title idea:** "Let the computer play: one replay, two engines."

**Before:** tests called game code directly; nothing played the game; "it feels fast". **After:** walks saved as small
text files that play back exactly in both games, a monkey in 200 dungeons on every test run, a frame budget, and a
smoke test.

**The lessons:**
1. *The timestep is part of the input.* A browser gives you the monitor's rate; cut it into equal steps yourself.
2. *Two languages can agree to the last bit*, if you know where they round. The fixture tells you when they don't.
3. *Record intent, not keys.* That's why the file crosses from one engine to the other.
4. *Garbage is quieter than you think.* Innocent text keys were more than half of it.

**Industry parallel:** strategy games send only the players' commands and trust every PC to simulate the same
(deterministic lockstep); browser versions of them meet exactly this float problem. **Business parallel:** record and
replay of HTTP traffic, event sourcing, p99 latency targets.

**Show running order (suggestion):**
1. Open `/?replay=seed42-chest`: the game plays itself. Then open the file in an editor and read it together.
2. `/?seed=42&record`: walk to a door, Esc, Save recording. Play the same file in the **C# game** with `--replay`.
3. In `Player.ts` change `const f = Math.fround;` to `const f = (x: number) => x;` and run `npm test`: the 200 walks
   stop matching. Undo.
4. `/?seed=42&soak=10`: the report. Explain p99, and why we can't use `requestAnimationFrame` here.
5. Make `cellKey` return text again and watch the garbage test fail.

---

## 11. Step W10: Props, the chest and the crate

**Goal:** the first real art: a treasure chest that Space opens and closes, and a wooden crate with a picture on it,
on either side of the stairs where you start. It mirrors the C# steps P1, P1b and P2.

### 11.1 From an artist's file to the screen: who converts it?

Artists' tools save files that are easy to edit; a game wants files that are fast to load. MonoGame converts at build
time and calls it the content pipeline. The web has no pipeline of its own, but it has a **standard format** that's
already fast to load: **glTF**, often called "the JPEG of 3D". A `.glb` is glTF in one file: a little JSON that
describes the scene, then the vertices as raw bytes that go straight to the graphics card, then any pictures.

```
              BUILD TIME                                          RUN TIME
  C#    Crate.fbx ─► FbxImporter ─► ModelProcessor ─► Crate.xnb ─► Content.Load<Model>("Models/Crate")
                                          │
  web                                     └─► GlbWriter ─► Crate.glb ─► GLTFLoader.loadAsync("models/props/Crate.glb")
              (tools/PropExporter, npm run models)
```

**Why not load the FBX?** three.js has an `FBXLoader`, but then every player would download the converter along with the
model, and a second program would be reading the file its own way. `tools/PropExporter` runs **MonoGame's own importer
and processor** on the C# game's files and writes down what came out. So both games draw the same triangles. Blender can
also export `.glb` directly, and for a web-only game that's what you'd do.

| `.xnb` | `.glb` |
|---|---|
| MonoGame's own format, made for one platform | an open standard; Blender and most engines read it |
| `Content.Load` blocks until it's read | `loadAsync` returns a promise: it comes over the network |
| the crate's picture is a second `.xnb` | the picture (a PNG) is inside the file |

### 11.2 What the loader gives you (`src/world/PropRenderer.ts`)

```
   MonoGame                                    three.js
   Model                                       Group ("scene")
    ├─ Bones: transforms, parent to child       └─ Object3D: each has a transform and children
    └─ Meshes ─► MeshParts                           └─ Mesh: one geometry + one material
         └─ Effects: a BasicEffect per part               └─ material: MeshStandardMaterial
```

Files disagree about units and about where the origin is, so, as in C#, we measure the model once and fit it: a given
width, standing on the floor, its feet centred on its spot. The measuring (`PropFit.ts`) is plain arithmetic, and a test
compares every result with what the C# `PropRenderer` worked out.

The C# code multiplies three matrices per mesh per frame: `bone * fit * placement`. In a retained library the **tree**
does it. The model goes in a group that fits it, inside a group that places it, and three.js multiplies on the way down.

### 11.3 Four traps

| Trap | What you'd see | What we do |
|---|---|---|
| **sRGB.** `GLTFLoader` marks pictures as sRGB, and the GPU then converts them to linear | wood far too dark | `map.colorSpace = NoColorSpace`: numbers in, numbers out, as everywhere in this port (1.7) |
| **Material.** The loader makes physically based materials | a prop that looks pasted in, and glows at the end of a dark corridor | take only the colour and the picture, and put them in our own BasicEffect with the dungeon's light and fog (`DungeonLighting.ts`) |
| **Winding.** MonoGame's front faces are clockwise, glTF's counter-clockwise | the model inside out | the exporter swaps two corners of every triangle |
| **Wrapping.** The crate's UVs run past the picture's edge on purpose | smeared wood | the `.glb` says "repeat" (C#: `SamplerState.LinearWrap`) |

**Sharing the light.** In C#, `DungeonLighting.Setup(effect)` is called on the walls' effect and on each part of each
model. Here all materials point at the *same* uniform objects, so changing the torch's brightness once changes it for
the walls, the chest and the crate.

### 11.4 Opening the chest: state first, picture second

```
  src/core (rules)                                       src/world (drawing)
  Space ─► PlayerInput.act ─► player.act()               every frame, props.update():
             nearest door or chest in front?               chests.isOpen(cell)?
             chests.setOpen(cell, !open)  ─── state ───►     yes: show Chest_Open,  hide Chest_Closed
             returns "OpenedChest" / "ClosedChest"           no:  the other way round
```

Nobody tells the renderer that the chest opened. It looks at the state every frame and shows what's true now. If you
know React: the screen is a function of the state.

Both models are in the scene all the time, and only one is `visible`. The two must line up, or the chest jumps when you
press Space. The C# game found two traps, and both came along: the open chest **copies the closed one's size** (its raised lid
makes its box bigger, so fitting it by itself would shrink it), and each is placed by its **own feet** (the two files put
the origin in different places, and the feet are the part that doesn't move).

### 11.5 Loading takes time

`Content.Load` blocks, which is fine for a disk. A page must never block: while a file travels the browser would freeze.
So `Props` starts all three downloads at once (`Promise.all`) and the game starts without waiting. The chest appears a
moment later. Two consequences:

- **The rules don't wait.** `ChestSet` knows where the chest is from the first frame, whatever has been downloaded.
- **A still picture must wait.** `&shot` says it's ready only once the props are in the scene. Otherwise a golden image
  would sometimes have a chest and sometimes not, depending on the network.

### 11.6 Checking it

- `/?seed=42&spawnat=39.5,6.4,0` stands in front of a chest: press Space a few times. `45.6,25.5,90` is a crate. (Until
  W11 both stood in the first room.)
- `/?replay=seed42-chest` opens, closes and opens it. `&openchests` starts with it open.
- `golden.html` has two new views. After `npm run golden:images`:

| View | Pixels within 8/255 of the C# picture | Mean difference |
|---|---|---|
| Start, the doors, Overhead (now with the props) | 99.6% | 0.15 to 0.17/255 |
| Chest_Open | 99.6% | 0.46/255 |
| Crate | 99.5% | 0.48/255 |

Known gaps, the same as in the C# game (closed in W11 and W12): you can walk through both props, they aren't on the map, and their place is a
fixed rule and not part of the generator.

### 11.7 Episode notes

**Title idea:** "Real art on the web: glTF, and why the crate came out too dark."

**Before:** every picture was made by code. **After:** an artist's chest and a Blender crate, the same triangles as in
the C# game, lit by the same torch.

**The lessons:**
1. *glTF is the web's `.xnb`*, and you can open it in any viewer.
2. *Never trust a model's units, origin or colours.* Measure it, fit it, and decide yourself what the numbers mean.
3. *Loading is asynchronous*, so decide what the game does in the meantime.
4. *State first, picture second.* Opening a chest changes one boolean.

**Industry parallel:** every engine has an import step (Unity's import settings, Unreal's cooking). On the web, studios
add compression (Draco or meshopt for shapes, KTX2 for pictures), because players download the game every visit.

**Show running order (suggestion):**
1. Drop `public/models/props/Crate.glb` into a glTF viewer, then open it in a text editor: there's the JSON.
2. Load it and add it to the scene untouched: wrong size, wrong light. Fit it, then light it.
3. Delete the `NoColorSpace` line and compare with the C# game. Run `npm test`: a test has an opinion too.
4. Open the chest with Space. Then make the open model fit its own box, and watch the chest shrink.
5. `golden.html`: the numbers next to the C# pictures.

---

## 12. Step W11: Furniture: storerooms, shrines and treasure

**Goal:** rooms that tell a story. Two storerooms with crates and barrels, one shrine with an altar and statues, one to
three chests and a couple of crates someone left behind. All of it comes from the seed, and you bump into it. It
mirrors the C# steps R1, R2 and R2b.

### 12.1 Furniture isn't part of the walls

A cell is still rock, floor, door and so on. Furniture is a second list next to the cells: `grid.props`.

```
  DungeonGrid
   ├─ cells    what the dungeon is made of      rock, floor, door, stairs, trap, pit
   ├─ rooms    where the rooms are
   ├─ themes   what a room is for               5 -> Storeroom, 2 -> Shrine
   └─ props    what stands in it                { kind: Barrel, cell: (14, 13), facing: East, count: 3, variant: 0 }
```

One `Prop` is one *cell* of furniture: `count` says how many barrels stand there in a row. It holds no sizes and no
models. `PropLayout.ts` turns it into places and one collision box, and both the rules and the 3D world ask that one
file. So the barrel you see and the barrel you bump into can't drift apart.

### 12.2 One seed, several streams of random numbers

Until now every stage drew from one `DotNetRandom`. If the generator rolls one more number for a barrel, every roll
after it changes, and so does every dungeon. The furniture stages get their own numbers:

```
  seed 42 ─┬─► DotNetRandom(42) ─────────────────► rooms, corridors, doors, stairs, hazards
           ├─► stableHash(42, "dressing") ───────► storerooms
           ├─► stableHash(42, "chests") ─────────► chests
           ├─► stableHash(42, "loose crates") ───► loose crates
           └─► (nothing: the shrine rolls no dice) the room's shape decides
```

Changing how barrels are rolled can't move a wall or a chest, because they never see each other's numbers. Tests hold us
to it: 200 dungeons have the same cells with and without furniture, and six loose crates leave every chest in place.

**The trap: multiplying like C#.** `stableHash` is FNV-1a, which multiplies 32-bit numbers and lets them wrap around. In
C# that's just `uint`. A JavaScript number is a double, exact to 53 bits, so the product would lose its last digits, the
very ones the hash needs. `Math.imul(a, b)` multiplies as a 32-bit processor does, and `| 0` is the cast to `int`. Two
pinned values, the same as in the C# test, would catch it.

### 12.3 Three stages

| Stage | What it does |
|---|---|
| `DressingStage.ts` | picks two rooms, shuffles the places along their walls and fills about 40% with crates or barrels; maybe a table in the middle |
| `ShrineStage.ts` | takes the biggest room left that can be symmetrical: an altar in the middle of a wall, statues in mirrored pairs |
| `TreasureStage.ts` | chests (one per room, never in a shrine), then loose crates in rooms that are still empty |

The rules they share are in `Furnishing.ts`: plain floor only, never in front of a door, never on the corner where the
map writes the room's number.

**Furniture must never lock you in.** The way to be sure is to try it: place the piece, flood-fill the dungeon, and take
the piece back if some floor can't be reached any more.

```
  tryPlace:   add ─► flood fill ─► all floor still reached?  yes: keep it    no: take it back
```

That's two fills of an 80 x 60 grid for each piece tried, thousands of cells each. The first version here kept visited
cells in a `Set` of text keys like `"14,13"`, and a dungeon took 8.5 ms. With one number per cell in a `Uint8Array` it
takes about 3 ms. Text keys are fine for something you do once; in an inner loop, use an array and an index.

### 12.4 Bumping into it

`Player.blockersNear` already collected a box for each rock cell around you. Now an open cell can add a box too, the
furniture's footprint, and the rest of the collision code doesn't know the difference: you slide along a row of barrels
as you slide along a wall.

A chest stands against its wall, not in the middle of its cell. So Space measures to where the chest *stands*. Measured to
the middle of the cell, a player pressed right up against the chest would have it "behind" them, and nothing would open.

### 12.5 Thirty barrels, one model

```
   MonoGame (immediate)                          three.js (retained)
   foreach (var spot in spots)                   once per dungeon:
       barrel.Draw(spot, yaw)   every frame        group.add(barrel.stand(spot, yaw))     a copy of the *tree*
                                                          │
                                                          └─► the same geometry, the same material, a new position
```

In C# one `Model` is drawn thirty times a frame with a different World matrix. In three.js an object can be in only one
place, so each barrel needs its own. `clone()` copies the small objects that hold the transforms and *shares* the heavy
parts, the vertices and the picture. (Thousands of them would call for `InstancedMesh`: one draw call for all.)

Pressing R calls `group.clear()` and builds new copies. Nothing is disposed, because the models stay loaded.

### 12.6 Checking it

- `/?seed=42&spawnat=16.5,16.4,320` a storeroom, `12,4.5,270` the shrine, `39.5,6.4,0` a chest, `45.6,25.5,90` a loose crate.
- `furniture-1-500.txt` lists every piece of 500 dungeons, written by the C# generator, in the order it was placed.
  `prop-layout.txt` has every item's place, turn and collision box, compared to the last bit.
- 200 monkeys still walk the same path in both games. 53 of them end somewhere else than before, because they now
  bump into things. In both games it's the same somewhere else.
- `golden.html`: the storeroom and the shrine have 99.4% of pixels within 8/255 of the C# pictures. Keep that page
  visible: a hidden page gets no frames, so its replay never ends.

### 12.7 Episode notes

**Title idea:** "Same seed, same barrels."

**Before:** bare rooms, with one chest and one crate by the stairs. **After:** rooms with a purpose, and you can't walk
through them.

**The lessons:**
1. *Give each job its own random numbers.* Then tomorrow's change can't move yesterday's walls.
2. *Try it, check it, take it back* is often simpler than working out in advance what's allowed.
3. *One source for sizes.* What you see and what you bump into come from the same file.
4. *In a retained library you copy the placement, not the model.*

**The MonoGame comparison:** the same `Model` drawn in a loop, against a tree of copies that share their vertices.

**Industry parallel:** Minecraft gives its world features separate random streams for the same reason, and "place, test,
undo" is how many level generators keep a level solvable.

**Try it:** press R a few times and look for the shrine. Then break it: in `GenerationContext.ts` make `stream` return
`this.random`, run `npm test`, and see which tests notice.

**Show running order (suggestion):**
1. The bare dungeon from last time, then the storeroom and the shrine.
2. `grid.props` next to the cells: furniture is a list, not a kind of wall.
3. One extra `random.next()` in an early stage: every wall moves. Then the same in the storeroom stage: none does.
4. The slow flood fill and the fast one, with the numbers.
5. `golden.html`, and the 500 dungeons that match the C# game.

---

## 13. Step W12: The map shows the furniture

**Goal:** the pencil map and the minimap show what stands in the rooms, the way a person at the table would draw it. It
mirrors the map part of the C# steps R1, R2 and R2b.

### 13.1 A map is not a photo (`src/core/dungeon/MapMarks.ts`)

A storeroom can hold twenty barrels. A mapper doesn't draw twenty barrels, they write "barrels around here". So the map
gets fewer symbols than the dungeon has pieces:

```
      the dungeon            the map
     ###########           ###########
     #B.BB..C.C#           #..b.....c#      b = "barrels here", c = "crates here"
     #.........#    ->     #.........#
     #....T....#           #....T....#
     ###########           ###########
```

One symbol speaks for all the barrels (or crates) within two squares, in the same room. Tables, altars, statues and
chests are landmarks, so each keeps its own. To choose, take the piece that speaks for the most others, draw it, cross
those off, and repeat until nothing is left. That's a **greedy** choice: not always the fewest symbols possible, but
simple, and the same every time.

The rule the tests hold it to: **the map leaves things out, but never lies.** A symbol always sits on a real piece, and
every piece has its symbol nearby. Nothing is stored either: the marks are worked out when the map is drawn.

### 13.2 Drawing them (`src/map/MapSymbols.ts`)

| Symbol | Drawn as |
|---|---|
| Barrels | three round lids huddled together (one circle could be a well) |
| Crates | a boarded square lying askew on another |
| Table | two boards and a strip across each end, turned the way the table stands |
| Altar | a wide block with two dots, its candles |
| Statue | a filled star in a circle |
| Chest | a box with a C in it |

They use the pen from step W6, so they wobble like everything else. Two pencil problems: a pencil can't cover
what's already there, so only the visible part of the lower crate is drawn; and it can't fill an area, so the star is
four outlines, each smaller than the last.

### 13.3 Why the furniture is drawn last

The pen takes its wobble from one stream of random numbers. Each stroke uses some up, so a new stroke in the middle would
change every stroke after it. Drawn last, the furniture leaves the rest of the map exactly as it was. You can see
it in the fixtures: the recordings of seeds 42 and 7 only gained lines.

In W11 the answer to the same problem was a stream for each job. Here, with one drawing that is already finished, going
last is enough.

### 13.4 Checking it

- `/map.html?seed=42`: room 2 is the shrine, room 5 a storeroom.
- `map-marks-1-500.txt` has the symbols the C# game chooses for 500 dungeons, in drawing order. `pencilmap-42.txt` and
  `pencilmap-7.txt` have every stroke; between them they use all six symbols.
- `golden.html`: the full map has 97.5% of pixels within 8/255 of the C# picture. The strokes are the same; a canvas
  smooths their edges a little differently than the graphics card does (step W6).

**Why not trust the picture alone?** Furniture is thin pencil work. A map without a single barrel scored 97.3%, nearly the
same as the right one. A percentage of a whole picture can't see small things, so the strokes themselves are compared.

### 13.5 Episode notes

**Title idea:** "The map leaves things out, but never lies."

**Before:** empty rooms on the map. **After:** you can plan a route to a chest.

**The lessons:**
1. *A map is a summary.* Deciding what to leave out is a rule, so it lives in `src/core` and has tests.
2. *With one shared stream of random numbers, new things go last.*
3. *Know what your test can't see.* 97.3% looked fine with all the furniture missing.

**The MonoGame comparison:** none of the symbol code knows about `SpriteBatch` or a canvas. It calls the pen, and the pen
calls a `MapSink`. That's why the same strokes can be drawn or written to a file.

**Industry parallel:** mapmakers call it *generalisation*. Online maps do it at every zoom level: one label for a
shopping street, and all the shops once you zoom in.

**Try it:** in `MapMarks.ts` let `reach` return 0 for everything and reload `/map.html?seed=42`: that's every barrel. Then
5. Which one would you draw?

**Show running order (suggestion):**
1. The storeroom in 3D, then its empty room on last episode's map.
2. Draw a symbol for every piece: a mess. Then sum them up.
3. Move `drawFurniture` to the top of `drawPencilMap`, run `npm test`, and watch every stroke change.
4. The close-up next to the C# one.

---

## 14. Step W13: Characters

**Goal:** a knight and some zombies wander the dungeon, with a walk and an idle animation. It mirrors the C# step C1
(`631fea2`).

A character is two things that know little about each other:

```
  Wanderer (src/core/world)                     Picture (src/world/Characters.ts)
  where it is, where it's going, its door  -->  a model, an Animator and a mesh
  rules, a random seed, no graphics             "walking? play walk. If not, play idle."
```

### 14.1 Someone who walks about (`Wanderer.ts`, `GridPath.ts`, `Crowd.ts`)

A wanderer stands for a moment, picks a random spot in a random room, finds a path, walks it from cell centre to cell
centre, and stands again. That is the whole "AI". The path comes from a search over the grid (`GridPath`) that asks
`canEnter` about every cell, so the rules are in one place: floor, stairs and ordinary doors, yes; rock, traps, pits and
furniture, no. **A secret door is wall to them**, even one you have opened, so they never give one away.

`Crowd.ts` decides who starts where: the knight a few steps ahead of you, the zombies in other rooms. In C# that is part
of `Characters.Populate`, next to the drawing. Here it is in core, so a test can reach it.

### 14.2 How a skeleton moves a model (`src/core/models`)

In 2D you animate by showing the next picture of a sprite sheet. Here there is one model and a **skeleton**: a tree of
bones. A clip stores where each bone is at a few moments (**keyframes**), and the code works out the rest:

```
  time       0.0 s         0.25 s        0.5 s
  arm        -30 deg  ...   0 deg  ...   +30 deg     stored at the ends, worked out in between
```

Each frame takes three steps:

1. **`Animator`** finds the two keyframes around the current time and blends them. When the clip changes it plays both
   for a quarter of a second and blends from one to the other, so walk melts into idle instead of snapping.
2. **`Skeleton.computeSkin`** goes down the tree: a hand's place is its own turn *and* its arm's *and* its body's. That is
   why parents come before children in the list.
3. **The shader** (`SkinnedEffectMaterial.ts`) moves every vertex by its bones. A vertex can follow up to four, each with
   a weight, so a joint bends rather than breaks.

The "inverse bind matrix" in step 2 sounds worse than it is. The model was made standing in a T-pose. That matrix says
where a vertex is *as seen from its bone*; then the bone's place today puts it back in the world.

**In MonoGame you'd...** use `SkinnedEffect` and `SetBoneTransforms`. Our shader is that effect written out: the walls'
light and fog, plus one sum for the bones. WebGL takes MonoGame's matrices unchanged, although MonoGame writes `v * M` and
WebGL `M * v`: MonoGame stores a matrix row by row, WebGL reads it column by column, and the two differences cancel.

**What about three.js?** It can do all this: `SkinnedMesh` has the skeleton and `AnimationMixer` plays and fades clips. For
a new web game, use those. We ported the C# code so the poses can be checked against the C# game's, in Node, without a
browser.

### 14.3 Reading the file (`GltfLoader.ts`)

The models are `.glb` files: a small header, a description in JSON, then the raw numbers. C# uses the SharpGLTF library;
here about 300 lines read the parts we need. Two traps:

- **Two skins.** In Kenney's files the body and the head each have their own list of bones. Read only the first, and you
  get a knight without a head. The loader merges them.
- **Winding.** MonoGame wants a front face's corners clockwise, glTF and three.js counter-clockwise. The C# loader swaps
  two corners of every triangle; this one must not.

### 14.4 They don't wait for their models

In C# the models are on the disk, loaded before the first frame. Here they arrive over the network, half a second later
or ten:

```
  bodies     o---------walking---------------------->    from the first frame
  pictures              (models loaded) o----------->    join in, wherever the bodies are by then
```

If the characters waited, the same seed would have different doors open on a slow connection. So the rules start at once
and the pictures join in. A test delivers the models fifteen seconds late and checks that everyone is in the same place.

Two smaller choices. There were no characters while recording or replaying, as in C# at the time: they open doors, and a
replay file knew nothing about them. Step W14 fixes that. And they stand still behind the pause screen, which C# doesn't have.

### 14.5 Checking it

- `crowds.txt`: five characters walk for two minutes in 200 dungeons. Same places to the last bit, same doors open.
- `models.json`, written by `tools/ModelFixtures` with the C# loader and Animator: the triangles, the skeletons, the clips,
  and every bone's matrix in idle, in walk, and halfway between.
- `golden.html` has a twelfth view, the knight close up: 99.6% of pixels within 8/255 of the C# picture.
- `/?seed=42&soak=15`: an average frame takes 0.96 ms with five characters and 0.78 ms with none.

No test can say whether it *looks* like walking: that the feet don't slide, for instance. That's row B16 of the playtest
checklist.

### 14.6 Episode notes

**Title idea:** "Somebody lives here."

**Before:** an empty dungeon. **After:** a knight walks past you and opens a door.

**The lessons:**
1. *Keep who they are apart from how they look.* The wanderer works without a model, so it can be tested without one.
2. *An animation is a few poses and a lot of blending.*
3. *On the web, things arrive late.* Decide what may wait for them (pictures) and what may not (rules).

**The MonoGame comparison:** `SkinnedEffect` and our shader side by side. They are the same sum.

**Industry parallel:** games everywhere split the simulation from the picture. An online game's server moves characters it
never draws.

**Try it:** `/?seed=42&npcs=50` for a crowded dungeon. Then set `fadeSeconds` in `Animator.ts` to 0.001 and watch the
knight snap between walking and standing.

**Show running order (suggestion):**
1. The empty dungeon, then the knight.
2. The T-pose, and one bone turned by hand.
3. Keyframes and the blend between them; then without the fade.
4. "Slow 4G" in the dev tools: doors open before anyone can be seen.
5. `golden.html`, and the 200 dungeons that match the C# game.

---

## 15. Step W14: Characters in replays

**Goal:** record a game with characters in it and play it back with everyone taking the same route. It mirrors the C# step
C2 (`485d32a`).

In step W13 a recording had no characters. A replay holds only *your* input, and theirs isn't in it. So how do you record
a zombie?

### 15.1 You don't. You make it happen again

A wanderer has no keyboard. Everything it does follows from three things:

```
  the seed        which room next? how long to stand around?    same seed, same dice
  the world       is this door open? where is the furniture?    same dungeon, same player input
  the timestep    how far is one step?                          always 1/60 s in a recording
```

If all three are the same, the zombie walks the same route, frame for frame. So the file needs one new line, and its last
line gets longer (shortened here):

```
mapwalk-replay 1
seed 42
npcs 5                              <- new: how many characters
start 48.5 3.5 1.5707964 0
frame ...
end 48.5 3.5 1.5682963 -0.0025 49,5 41,8 npc:49.5,8.287488 npc:46.050034,8.5 ...
```

The `npc:` spots aren't instructions. They're the answer to check against, like the rest of that line. A file without an
`npcs` line has no characters, so the older replays still work.

### 15.2 One world, one `step` (`src/core/world/GameWorld.ts`)

`GameWorld` holds everything that can change: the player, the doors, the chests and the characters. There is one way to
move it forward:

```
  normal play     ─┐
  &record          ├─►  world.step(input, seconds)  ─►  1. the player moves
  ?replay=         │                                    2. each character in turn
  npm test        ─┘
```

**Order is a rule.** Say a zombie opens a door on the very frame you walk into it. If it goes first, you walk through. If
you go first, you bump into the door. Neither is wrong, but a replay has to do the same every time.

Before this step the page moved the player in one place and the characters in another, and a test had a loop of its own.
Copies of a rule drift apart. The page's copy had a trap waiting: it checked where the replay ended *before* the
characters took their last step, so they would have been one frame behind.

**What stays out:** swinging doors, torch flicker, head bob and walking legs. For the rules a door is open or closed; the
swing is for the eye. `Characters.ts` shrank to that job: give each wanderer a body, and play its animation.

### 15.3 A recording starts with a fresh world

The file says how many characters there are, not where they have got to, so you can't start recording halfway through a
game. That would need every character's place, route and dice: a **save game**, which is a different feature.

On the page the pause screen now stops everyone together, the player and the characters, because they share one `step`.

### 15.4 Checking it

- `monkey-walks.txt`: a monkey plays 20 seconds among five characters in 200 dungeons, here and in C#. The replay files
  are the same, byte for byte.
- Stand still for two minutes in seed 42. With characters, doors are open at the end; without them, none of those are. That test
  says *why* the `npcs` line has to be there.
- The two older replays in `public/replays/` still end where they did.
- A minute of real play, recorded in the C# game, played back here to the same end.

### 15.5 Episode notes

**Title idea:** "How do you record a zombie?"

**Before:** an empty dungeon in every replay. **After:** the knight takes the same walk again.

**The lessons:**
1. *If it can be worked out again, don't store it.* Store the seed and the input.
2. *Determinism is all or nothing.* One thing that acts on its own, and the replay is wrong.
3. *One way to move the world.* Two copies of the order will disagree one day.

**The MonoGame comparison:** `GameWorld.cs` and `GameWorld.ts` are nearly the same file. The rules don't know what draws
them.

**Industry parallel:** many strategy games send only the players' commands over the network, and every computer works out
the same battle. It's called *lockstep*.

**Try it:** `/?seed=42&record`, follow the knight, press Esc, save, then open the file from the pause screen. Then swap the
two lines in `GameWorld.step` and run `npm test`: which tests notice?

**Show running order (suggestion):**
1. A replay from last time: the dungeon is empty.
2. Guess how big the file gets with five characters. Then show it: one more line.
3. The door that opens just as you walk into it: who goes first?
4. Record, play back, and then play the same file in the C# game.

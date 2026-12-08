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
10. Prototype (branch `proto/models`): animated characters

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
 src/map/     the pencil map (later)   <-> src/MapWalk/Map/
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
```

Three layers, as in the C# game: **state** (`DoorSet`: is the door open?), **rules** (`Player.act` toggles it,
`Player.move` collides with what `DoorLayout.blockers` says is solid) and **looks** (`DoorAnimator` eases the
picture toward the state; `DungeonRenderer` poses the meshes). A door is open for collision the moment you press
Space; the swing is only drawing.

### 5.2 Axis-separated collision

`Player.move` moves along X, pushes out of anything it now overlaps, then does the same along Z. Because each
push is along one axis, walking diagonally into a wall keeps the sideways part: you slide. The C# HOW-IT-WORKS
explains it with diagrams; the port is line for line. One difference: C# does it in `float`, JavaScript in
`double`. That changes positions in the 7th decimal place, which no one can see and no rule depends on, so
unlike the generator, the player doesn't need `Math.fround`.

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

## 10. Prototype (branch `proto/models`): animated characters

**Goal:** what the C# prototype branch does, in the browser: Kenney's knight and zombie, loaded from `.glb` files,
skinned and animated, wandering from room to room and opening doors. It's a prototype on a branch in both repos;
it may be thrown away. The C# guide for it is `MapWalk/docs/PROTO-MODELS.md` (on that branch).

### 10.1 How it fits together

```
 .glb file ──fetch──> ArrayBuffer ──loadGlb (ours)──> ModelData: typed arrays, parts, images,
                                                     Skeleton (nodes, joints, inverse binds), clips
                                                          │
 per character:  Wanderer (where, facing, walking?) ──> Animator (clip, time, crossfade) ──> pose
                                                                                             │
 GPU:  CharacterModel (BufferGeometry + textures)  +  SkinnedEffectMaterial  <── Skeleton.computeSkin(pose)
                                                                                 one matrix per joint
```

Everything above the line `GPU` is in `src/core` (no three.js, no DOM), so Node tests can hold it against the C#
game's own numbers.

### 10.2 Reading a .glb without a library

C# uses SharpGLTF. The obvious web choice is three.js's `GLTFLoader`, but it hands back three.js objects (a
`SkinnedMesh`, `AnimationClip`s in three's format), not the C# game's data, and it needs a browser. So
`src/core/models/GltfLoader.ts` reads the file itself, about 250 lines:

```
  bytes 0-11   "glTF", version 2, total length
  chunk 0      length, "JSON", then text: { "nodes": [...], "meshes": [...], "accessors": [...], ... }
  chunk 1      length, "BIN\0", then raw bytes: vertex positions, keyframes...
```

An **accessor** says how to read some of those bytes: "970 items of type VEC3, floats, from byte 0 of buffer view 0".
In C# you'd use `BinaryReader`; in JavaScript it's a `DataView` (`getFloat32(offset, true)`, `true` = little-endian).

The loader then does what the C# one does, step for step: nodes in breadth-first order (parents before children),
**all** skins merged into one joint list (Kenney gives the head its own skin: take only the first skin and the
head vanishes, the C# prototype's own lesson), meshes into one set of arrays, and the clips into keyframe tracks.

One difference in shape: C# keeps an array of `ModelVertex` structs. Here each field is its own typed array
(`positions`, `normals`, `uvs`, `joints`, `weights`), because that is exactly what WebGL wants: one buffer per
attribute. In MonoGame terms, it's a VertexBuffer per field instead of one interleaved buffer.

### 10.3 Skinning in one picture

```
            bind pose (T-pose, how the mesh was modelled)          a frame of "walk"
                       O                                                O
                   ----+----                                           /|\
                       |                                              / | \
                      / \                                              / \
                                                                      /   |
    skin matrix (per joint) = inverseBind (model -> joint, as bound) * world (joint -> model, now)
    vertex = sum of (skin matrix of each of its 4 joints * weight)          weights add up to 1
```

`Skeleton.computeSkin` makes the matrices on the CPU (7 joints: nothing), and the vertex shader does the per-vertex
blend on the GPU. That's MonoGame's split too: `SetBoneTransforms` + `SkinnedEffect`.

**Matrices without tears.** MonoGame multiplies a row vector from the left (`v * M`); WebGL a column vector from the
right (`M * v`). Those two matrices are each other's transpose, and WebGL reads a matrix's 16 numbers column by
column. So the 16 numbers MonoGame stores row by row, read by WebGL, *are* the transpose: the C# maths works
unchanged and the result goes straight to the shader. `src/core/models/XnaMath.ts` copies MonoGame's formulas
(`CreateFromQuaternion`, `Quaternion.Slerp`) so the numbers match.

### 10.4 The Animator and the crossfade

`Animator` is a line-by-line port: a clock per character, looped with `%`, and for 0.25 s after `play(newClip)` two
poses are sampled and blended (lerp for positions, slerp for rotations). three.js has the same idea built in
(`AnimationMixer`, `action.crossFadeTo`); porting ours keeps the C# numbers, which the tests check: after idle 0.3 s,
mid-crossfade, and 40 frames into the walk, every skin matrix matches the C# Animator's to 4 decimals.

### 10.5 SkinnedEffect as a ShaderMaterial

`src/world/SkinnedEffectMaterial.ts` is `BasicEffectMaterial` plus four lines in the vertex shader:

```glsl
mat4 skin = bones[int(joints.x)] * weights.x + bones[int(joints.y)] * weights.y
          + bones[int(joints.z)] * weights.z + bones[int(joints.w)] * weights.w;
vec4 viewPosition = modelViewMatrix * (skin * vec4(position, 1.0));
```

Its light and fog uniforms are **the dungeon's own objects** (`DungeonRenderer.lighting`): JavaScript objects are
shared by reference, so when the torch flickers, the walls and the knight change together, with no extra code.
In MonoGame the C# version copies the same numbers into a second effect each frame.

Each character gets its own materials (its own `bones` array). three.js notices the shader source is the same and
compiles it once.

The texture is Kenney's palette of flat colour swatches: `NearestFilter`, no mipmaps (MonoGame's `PointClamp`),
decoded with `createImageBitmap(blob, { colorSpaceConversion: "none", premultiplyAlpha: "none" })`: numbers in,
numbers out, as everywhere in this port.

**Placing a character:** C# builds a World matrix (`feet up * scale * turn * move`). three.js objects have
`position`, `rotation` and `scale`, applied as scale, then turn, then move. The "feet up" offset only moves along Y,
which neither the scale's direction nor a turn about Y changes, so it folds into `position.y` (times the scale).

### 10.6 Wanderers: the same walk, to the last bit

`Wanderer` (core) picks a random cell in a random room, finds a path with a breadth-first search (`GridPath`),
walks cell centre to cell centre at 0.75 cells/s, opens closed ordinary doors and waits 0.45 s for them to swing,
then idles 1.5-5 s. The C# version does its sums in `float`; with `Math.fround` after each step, the TypeScript one
lands on exactly the same numbers. The fixture records 20 wanderers for two minutes each, every half second: all
2,400 positions match **bit for bit**, and so do the doors they opened.

The crowd (`Crowd.ts`) is seeded from the dungeon: the first character two steps in front of the player in room 1
(so there's someone to see at the start), the rest in other rooms, knight and zombie in turn.

### 10.7 Web specifics

- **Files arrive later.** MonoGame loads the models before the first frame. Here they are fetched; until they arrive
  the dungeon is already playable, and the crowd appears when they're in. `&shot` waits for them.
- **`public/`**: Vite serves this folder as it is and copies it into `dist/`, which is where files the code fetches
  by URL (models, their textures) go.
- **Tests import a .glb** with `?inline` (Vite turns it into a base64 `data:` URL): binary files in Node tests
  without needing Node's `fs` types.
- **`models.html`** is the C# `--modelinfo` report, plus each model turning in the torchlight with a list of its 32 clips.

### 10.8 Found while porting: which faces does the C# game draw?

MonoGame keeps faces that look **clockwise** on screen (`CullCounterClockwise`); glTF's front faces are
**counter-clockwise**. The C# `CharacterRenderer` uses MonoGame's default culling, so it may be drawing the inside
(back faces) of each character. This port draws the front faces (three.js's default, and glTF's rule). Worth a
close look in the C# game: does the knight's visor show from the front?

### 10.9 Episode notes

**Title idea:** "Bones in the browser: skinned characters from a .glb file."

**Before:** an empty dungeon. **After:** a knight and a zombie wander the halls, open doors, and fade from idle to
walk, with the same steps as the C# game.

**The lesson:** a model file is just bytes with a JSON table of contents; skinning is "inverse bind times world,
weighted"; and writing the small pieces yourself (reader, animator, shader) means tests can prove them, frame by
frame, against the original.

**"In MonoGame you'd..."**
- ...load with SharpGLTF: here, a `DataView` and 250 lines.
- ...`SetBoneTransforms` on a `SkinnedEffect`: here, a `Float32Array` uniform and four lines of GLSL.
- ...declare a `SkinnedVertex` with a `VertexDeclaration`: here, two `BufferAttribute`s named `joints` and `weights`.

**Show running order (suggestion):**
1. `models.html`: the report, then the T-pose surprise (the rest size is 0.77 wide: arms out) and the clip list.
2. Pick `walk`, then `die`, `emote-yes`: the same 7 bones do everything.
3. Break it on purpose: take only the first skin in the loader. The head disappears (the C# prototype's bug).
4. Play: the knight in room 1, then follow one through a door. Mention the culling question (10.8).

import { defineConfig } from "vitest/config";

// Vite serves the game while developing (npm run dev) and bundles it into dist/ (npm run build).
// Vitest, the test runner, reads the "test" part of the same file.
export default defineConfig({
  base: "./", // relative paths in dist/, so the build works from any folder or host
  build: {
    target: "es2023",
    // three.js alone is about 530 KB minified (130 KB gzipped); that is expected, so warn only above 700 KB.
    chunkSizeWarningLimit: 700,
    // Pages: the game, plus debug aids: grid.html (the dungeon as text), map.html (the pencil map).
    rolldownOptions: { input: { main: "index.html", grid: "grid.html", map: "map.html" } },
  },
  // golden.html (dev only) reads the C# game's approved golden images, to compare pictures with the reference.
  server: { fs: { allow: [".", "../MapWalk/tests/MapWalk.Rendering.Tests/Approved"] } },
  test: {
    include: ["tests/**/*.test.ts"],
    environment: "node", // tests run without a browser: only src/core and plain maths may be tested here
    // Some tests walk hundreds of dungeons on purpose (4-5 s each); the default 5 s limit made them fail on a busy machine.
    testTimeout: 30_000,
  },
});

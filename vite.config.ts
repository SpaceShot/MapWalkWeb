import { defineConfig } from "vitest/config";

// Vite serves the game while developing (npm run dev) and bundles it into dist/ (npm run build).
// Vitest, the test runner, reads the "test" part of the same file.
export default defineConfig({
  base: "./", // relative paths in dist/, so the build works from any folder or host
  build: {
    target: "es2023",
    // three.js alone is about 530 KB minified (130 KB gzipped); that is expected, so warn only above 700 KB.
    chunkSizeWarningLimit: 700,
    // Two pages: the game, and grid.html (the dungeon as text, a debug aid).
    rolldownOptions: { input: { main: "index.html", grid: "grid.html" } },
  },
  test: {
    include: ["tests/**/*.test.ts"],
    environment: "node", // tests run without a browser: only src/core and plain maths may be tested here
  },
});

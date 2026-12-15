// The one thing the tests use from Node itself (Performance.test.ts). Declared here so the game's code can't import
// Node modules by accident, which @types/node would allow.
declare module "node:v8" {
  export function getHeapStatistics(): { readonly total_allocated_bytes?: number };
}

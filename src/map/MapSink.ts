/**
 * Where the pencil map's drawing goes. The C# map draws with SpriteBatch; here the drawing code calls a sink,
 * so the same code can draw on a canvas (CanvasMapSink) or be recorded and compared with what the C# code drew
 * (tests/map/PencilMap.test.ts). Think of it as an interface over SpriteBatch.Draw.
 */
export interface MapSink {
  /**
   * One stroke piece: the stroke texture stretched from (x, y) along `rotation` for `length` pixels, `thickness`
   * pixels wide, in a colour given as premultiplied RGBA bytes (as SpriteBatch's AlphaBlend expects).
   */
  piece(x: number, y: number, rotation: number, length: number, thickness: number, r: number, g: number, b: number, a: number): void;
}

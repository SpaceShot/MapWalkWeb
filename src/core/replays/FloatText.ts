/**
 * Writes a 32-bit float as the shortest text that reads back as exactly the same float: what .NET's `float.ToString()`
 * does, down to its "1E-05" style for very small and very large numbers.
 *
 * JavaScript's `String(x)` writes the shortest text for a 64-bit double, so the float nearest to 4.712389 comes out as
 * "4.71238899230957". That reads back fine, but it's ugly, and the two games' replay files would never be the same file.
 */
export function floatText(value: number): string {
  const single = Math.fround(value);
  if (single === 0) return Object.is(single, -0) ? "-0" : "0";

  // 9 significant digits are always enough for a float; use as few as still round to the same one.
  let digits = 1;
  while (digits < 9 && Math.fround(Number(single.toPrecision(digits))) !== single) digits++;

  const [rounded = "", exponentText = "0"] = single.toExponential(digits - 1).split("e");
  let mantissa = rounded;
  // A tie (189856.125 in 8 digits: ...12 or ...13?): JavaScript rounds up, .NET to the even digit.
  const oneMore = single.toExponential(digits), longer = oneMore.split("e")[0] ?? "";
  if (Number(oneMore) === single && longer.endsWith("5") && /[13579]$/.test(mantissa)) mantissa = longer.slice(0, -1).replace(/\.$/, "");

  const exponent = Number(exponentText);
  if (exponent >= -4 && exponent < 9) return String(Number(`${mantissa}e${exponentText}`));
  return `${mantissa}E${exponent < 0 ? "-" : "+"}${String(Math.abs(exponent)).padStart(2, "0")}`;
}

/** Reads a float, or throws if the text isn't a number. C#: `float.Parse`. */
export function parseFloatText(text: string): number {
  const value = /^[+-]?(\d+\.?\d*|\.\d+)(e[+-]?\d+)?$/i.test(text) ? Number(text) : Number.NaN;
  if (!Number.isFinite(value)) throw new Error(`"${text}" isn't a number`);
  return Math.fround(value);
}

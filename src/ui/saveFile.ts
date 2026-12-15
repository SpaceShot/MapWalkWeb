/**
 * Offers a file as a download. A page can't write to your disk; it can make a file in memory, give it a temporary
 * address, and click a link to it with a `download` attribute. C#: `File.WriteAllText` / `SaveAsPng`.
 */
export function saveFile(name: string, content: Blob | string): void {
  const link = document.createElement("a");
  link.href = URL.createObjectURL(typeof content === "string" ? new Blob([content], { type: "text/plain" }) : content);
  link.download = name;
  link.click();
  setTimeout(() => { URL.revokeObjectURL(link.href); }, 10_000);
}

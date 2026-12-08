// Human citations are complete sentences or lines from a pinned document.
// Keep punctuation and numbers intact so the browser and room compare exact text.
export function citationPassages(text: string): string[] {
  return [
    ...new Set(
      text
        .split(/(?<=[.!?])\s+|[\r\n]+/u)
        .map((line) => line.trim())
        .filter(Boolean),
    ),
  ];
}

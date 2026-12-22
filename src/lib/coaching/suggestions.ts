export function suggestedResponses(content: string): string[] {
  const lines: string[] = [];
  for (const raw of content.split(/\r?\n/)) {
    const match = /^\s*(?:[-*]|\d+\.)\s+(.+?)\s*$/.exec(raw);
    if (match) lines.push(match[1]);
  }
  return lines;
}

export function filterSuggestedResponses(
  lines: readonly string[],
  query: string
): string[] {
  const words = query
    .trim()
    .toLowerCase()
    .split(/\s+/)
    .filter(Boolean);
  if (words.length === 0) return [...lines];
  return lines.filter((line) => {
    const haystack = line.toLowerCase();
    return words.every((word) => haystack.includes(word));
  });
}

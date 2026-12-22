
export function filterDocumentsByName<T extends { name: string }>(
  documents: T[],
  query: string
): T[] {
  const needle = query.trim().toLowerCase();
  if (!needle) return documents;
  return documents.filter((doc) => doc.name.toLowerCase().includes(needle));
}

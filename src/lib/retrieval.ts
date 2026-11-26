import { db } from "./db";

export interface RetrievedChunk {
  chunkId: string;
  documentId: string;
  documentName: string;
  text: string;
  score: number;
}

const STOPWORDS = new Set(
  `a an and are as at be been being but by can could did do does for from had has have he her here him his how i if in into is it its just me my no not of on or our out she should so some than that the their them then there these they this those to too us was we were what when where which who why will with would you your yours about after before over under again further once same own other only very s t don now`.split(
    /\s+/
  )
);

function terms(text: string): string[] {
  return text
    .toLowerCase()
    .replace(/[^a-z0-9\s'-]/g, " ")
    .split(/\s+/)
    .map((w) => w.replace(/^[-']+|[-']+$/g, ""))
    .filter((w) => w.length > 2 && !STOPWORDS.has(w))
    .map((w) => (w.length > 4 && w.endsWith("s") ? w.slice(0, -1) : w));
}

function scoreChunk(question: string, qTerms: string[], chunk: RetrievedChunk): number {
  const haystack = `${chunk.documentName}\n${chunk.text}`.toLowerCase();
  const chunkTerms = new Set(terms(haystack));
  let score = 0;

  for (const term of qTerms) {
    if (!chunkTerms.has(term)) continue;
    score += 2;
    const occurrences = haystack.split(term).length - 1;
    score += Math.min(occurrences, 4) * 0.6;
  }

  // Exact phrase is a strong signal.
  const phrase = question.trim().toLowerCase();
  if (phrase.length > 8 && haystack.includes(phrase)) score += 5;

  // A document name match is useful but should not dominate.
  const nameTerms = terms(chunk.documentName);
  score += qTerms.filter((t) => nameTerms.includes(t)).length * 1.2;

  return score;
}

/**
 * Lexical retrieval over the company's own chunks. This is deliberately simple:
 * a workspace has tens or hundreds of documents, not a web-scale corpus, and it
 * keeps the app working without an embedding provider or a vector database.
 */
export async function retrieve(
  companyId: string,
  question: string,
  limit = 6
): Promise<RetrievedChunk[]> {
  const qTerms = terms(question);
  if (qTerms.length === 0) return [];

  const rows = await db.documentChunk.findMany({
    where: { companyId, document: { status: "ready" } },
    include: { document: { select: { name: true } } },
    take: 4000,
    orderBy: { createdAt: "desc" },
  });

  const scored = rows
    .map((row) => {
      const chunk: RetrievedChunk = {
        chunkId: row.id,
        documentId: row.documentId,
        documentName: row.document.name,
        text: row.text,
        score: 0,
      };
      chunk.score = scoreChunk(question, qTerms, chunk);
      return chunk;
    })
    .filter((c) => c.score > 0.5)
    .sort((a, b) => b.score - a.score)
    .slice(0, limit);

  // Avoid feeding near-duplicate chunks from the same document.
  const seen = new Set<string>();
  return scored.filter((c) => {
    const key = c.text.slice(0, 120).toLowerCase();
    if (seen.has(key)) return false;
    seen.add(key);
    return true;
  });
}

export function excerpt(text: string, max = 700): string {
  const clean = text.replace(/\s+/g, " ").trim();
  return clean.length <= max ? clean : `${clean.slice(0, max).trimEnd()}...`;
}

export function buildContext(chunks: RetrievedChunk[]): string {
  return chunks
    .map(
      (c, i) =>
        `[${i + 1}] ${c.documentName}\n${excerpt(c.text, 1500)}`
    )
    .join("\n\n");
}

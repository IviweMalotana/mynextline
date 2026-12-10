export interface ParsedFile {
  text: string;
  mime: string;
}

const TEXT_EXTENSIONS = [".txt", ".md", ".markdown", ".csv", ".json", ".html", ".htm"];

// A 12 MB file should never expand into an unbounded prompt or database row.
const MAX_TEXT_CHARS = 1_000_000;

function clip(text: string): string {
  return text.length > MAX_TEXT_CHARS ? text.slice(0, MAX_TEXT_CHARS) : text;
}

function extension(name: string): string {
  const i = name.lastIndexOf(".");
  return i === -1 ? "" : name.slice(i).toLowerCase();
}

/** Strip the noisy parts of HTML so an exported page reads like a document. */
function stripHtml(html: string): string {
  return html
    .replace(/<script[\s\S]*?<\/script>/gi, " ")
    .replace(/<style[\s\S]*?<\/style>/gi, " ")
    .replace(/<[^>]+>/g, " ")
    .replace(/&nbsp;/g, " ")
    .replace(/&amp;/g, "&")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&quot;/g, '"');
}

export async function extractText(file: File): Promise<ParsedFile> {
  const name = file.name.toLowerCase();
  const ext = extension(name);
  const buf = Buffer.from(await file.arrayBuffer());

  if (ext === ".pdf" || file.type === "application/pdf") {
    // pdf-parse is CommonJS and ships a debug entrypoint; import the library.
    const mod = (await import("pdf-parse/lib/pdf-parse.js")) as unknown as {
      default: (data: Buffer) => Promise<{ text: string }>;
    };
    const parsed = await mod.default(buf);
    return { text: clip(parsed.text ?? ""), mime: "application/pdf" };
  }

  if (ext === ".docx") {
    const mammoth = await import("mammoth");
    const result = await mammoth.extractRawText({ buffer: buf });
    return {
      text: clip(result.value ?? ""),
      mime: "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
    };
  }

  if (ext === ".html" || ext === ".htm" || file.type === "text/html") {
    return { text: clip(stripHtml(buf.toString("utf8"))), mime: "text/html" };
  }

  if (TEXT_EXTENSIONS.includes(ext) || file.type.startsWith("text/")) {
    return { text: clip(buf.toString("utf8")), mime: file.type || "text/plain" };
  }

  throw new Error(
    `Unsupported file type "${ext || file.type || "unknown"}". Upload PDF, DOCX, TXT, MD, CSV, JSON or HTML.`
  );
}

export function normalizeText(text: string): string {
  return text
    .replace(/\r\n/g, "\n")
    .replace(/\r/g, "\n")
    .replace(/[ \t]+\n/g, "\n")
    .replace(/\n{4,}/g, "\n\n\n")
    .replace(/[ \t]{2,}/g, " ")
    .trim();
}

/**
 * Split on paragraph boundaries where possible, then hard-wrap long paragraphs.
 * The overlap means a sentence that straddles a boundary is still retrievable.
 */
export function chunkText(text: string, maxChars = 1100, overlap = 140): string[] {
  const clean = normalizeText(text);
  if (!clean) return [];

  const paragraphs = clean.split(/\n{2,}/);
  const chunks: string[] = [];
  let current = "";

  const push = () => {
    const value = current.trim();
    if (value.length > 40) chunks.push(value);
    current = value.length > overlap ? value.slice(-overlap) : "";
  };

  for (const paragraph of paragraphs) {
    const p = paragraph.trim();
    if (!p) continue;

    if (p.length > maxChars) {
      // Hard-wrap a very long paragraph.
      let start = 0;
      while (start < p.length) {
        const slice = p.slice(start, start + maxChars);
        if (current) push();
        current = slice;
        push();
        start += maxChars - overlap;
      }
      continue;
    }

    if (current.length + p.length + 2 > maxChars) push();
    current = current ? `${current}\n\n${p}` : p;
  }

  if (current.trim().length > 40) chunks.push(current.trim());
  return chunks;
}

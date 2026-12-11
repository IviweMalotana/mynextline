import { Worker } from "node:worker_threads";

export interface ParsedFile {
  text: string;
  mime: string;
}

const TEXT_EXTENSIONS = [".txt", ".md", ".markdown", ".csv", ".json", ".html", ".htm"];

// A 12 MB file should never expand into an unbounded prompt or database row.
const MAX_TEXT_CHARS = 1_000_000;
const PARSE_TIMEOUT_MS = 20_000;

function clip(text: string): string {
  return text.length > MAX_TEXT_CHARS ? text.slice(0, MAX_TEXT_CHARS) : text;
}

/**
 * Parsers run in a worker thread with a memory cap and a hard timeout. A
 * malicious PDF or DOCX gets terminated instead of taking the server down, and
 * a parser bug cannot reach the request process directly.
 */
const WORKER_SOURCE = `
const { parentPort, workerData } = require("node:worker_threads");
(async () => {
  // pdf-parse hands the buffer straight to pdf.js, which reads the backing
  // ArrayBuffer. Node pools small Buffers, so a pooled buffer points at a
  // larger slab and every xref offset is wrong. Copy into an exact-size array.
  const bytes = new Uint8Array(workerData.buffer.length);
  bytes.set(workerData.buffer);
  let text = "";
  if (workerData.kind === "pdf") {
    const mod = require("pdf-parse/lib/pdf-parse.js");
    const parse = typeof mod === "function" ? mod : mod.default;
    text = (await parse(bytes)).text || "";
  } else {
    const mammoth = require("mammoth");
    text = (await mammoth.extractRawText({ buffer: Buffer.from(bytes.buffer) })).value || "";
  }
  parentPort.postMessage({ ok: true, text });
})().catch((error) => {
  parentPort.postMessage({ ok: false, error: String(error && error.message || error) });
});
`;

function parseInWorker(kind: "pdf" | "docx", buffer: Buffer): Promise<string> {
  return new Promise((resolve, reject) => {
    let settled = false;
    const worker = new Worker(WORKER_SOURCE, {
      eval: true,
      workerData: { kind, buffer },
      resourceLimits: {
        maxOldGenerationSizeMb: 512,
        maxYoungGenerationSizeMb: 64,
      },
    });

    const finish = (fn: () => void) => {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      void worker.terminate();
      fn();
    };

    const timer = setTimeout(() => {
      finish(() =>
        reject(
          new Error(
            "That file took too long to read. Try a smaller or simpler file."
          )
        )
      );
    }, PARSE_TIMEOUT_MS);

    worker.once("message", (message: { ok?: boolean; text?: string; error?: string }) => {
      if (message?.ok) finish(() => resolve(String(message.text ?? "")));
      else
        finish(() =>
          reject(new Error(message?.error || "Could not read that file."))
        );
    });

    worker.once("error", (error) => {
      finish(() =>
        reject(
          new Error(
            (error as Error).message === "ERR_WORKER_OUT_OF_MEMORY"
              ? "That file is too large or too complex to read."
              : (error as Error).message
          )
        )
      );
    });

    worker.once("exit", (code) => {
      finish(() =>
        reject(new Error(`Reading that file stopped unexpectedly (${code}).`))
      );
    });
  });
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
    return { text: clip(await parseInWorker("pdf", buf)), mime: "application/pdf" };
  }

  if (ext === ".docx") {
    return {
      text: clip(await parseInWorker("docx", buf)),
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

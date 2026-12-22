export interface TranscriptMessage {
  role: string;
  content: string;
  createdAt: Date | string;
  citations?: string | null;
}

interface Cue {
  kind?: string;
  title?: string;
  say?: string;
  why?: string;
}

interface Citation {
  documentName?: string;
  text?: string;
}

const MAX_SLUG_LENGTH = 80;

function toDate(value: Date | string): Date {
  return value instanceof Date ? value : new Date(value);
}

function time(value: Date | string): string {
  return toDate(value).toLocaleTimeString("en-GB", {
    hour: "2-digit",
    minute: "2-digit",
  });
}

export function parseCues(raw: string): Cue[] | null {
  try {
    const value = JSON.parse(raw) as { cues?: Cue[] };
    return Array.isArray(value.cues) ? value.cues : null;
  } catch {
    return null;
  }
}

export function parseCitations(raw: string | null | undefined): Citation[] {
  if (!raw) return [];
  try {
    const value = JSON.parse(raw) as unknown;
    if (!Array.isArray(value)) return [];
    return value.filter((item): item is Citation =>
      Boolean(item && typeof item === "object")
    );
  } catch {
    return [];
  }
}

/**
 * Serialise a session's transcript as plain text, in the same order the session
 * page renders it. The page and the download share this so they cannot drift.
 */
export function transcriptLines(
  messages: TranscriptMessage[],
  mode: string
): string[] {
  const lines: string[] = [];

  if (mode === "coach") {
    for (const message of messages) {
      if (message.role === "client") {
        lines.push(`[${time(message.createdAt)}] Client`);
        lines.push(message.content);
        lines.push("");
        continue;
      }

      const cues = parseCues(message.content);
      if (!cues) continue;
      for (const cue of cues) {
        lines.push(
          `[${time(message.createdAt)}] Coach · ${cue.kind ?? "note"} · ${cue.title ?? "Next move"}`
        );
        if (cue.say) lines.push(cue.say);
        if (cue.why) lines.push(cue.why);
        lines.push("");
      }
    }
    return lines;
  }

  for (const message of messages) {
    const who = message.role === "user" ? "You" : "whatsmynextline";
    lines.push(`[${time(message.createdAt)}] ${who}`);
    lines.push(message.content);
    for (const citation of parseCitations(message.citations)) {
      lines.push(`Source · ${citation.documentName ?? "Company file"}`);
      lines.push(citation.text ?? "");
    }
    lines.push("");
  }

  return lines;
}

/** Replace characters unsuitable for a file name so repeat downloads stay safe. */
export function safeFileSlug(value: string): string {
  const slug = (value ?? "")
    .normalize("NFKD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "");
  const clipped = slug.slice(0, MAX_SLUG_LENGTH).replace(/-+$/g, "");
  return clipped || "session";
}

/** Name a transcript after the session title and date, e.g. pricing-call-2024-05-12.txt */
export function transcriptFileName(title: string, date: Date | string): string {
  const slug = safeFileSlug(title);
  const when = toDate(date);
  const stamp = Number.isNaN(when.getTime())
    ? ""
    : when.toISOString().slice(0, 10);
  return stamp ? `${slug}-${stamp}.txt` : `${slug}.txt`;
}

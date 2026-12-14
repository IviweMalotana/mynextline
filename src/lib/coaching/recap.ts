import { db } from "../db";
import { env, features } from "../env";

export interface Recap {
  summary: string;
  objections: string[];
  nextSteps: string[];
  generatedBy: "deepseek" | "anthropic" | "fallback";
}

const SYSTEM = [
  "You write a short recap of a sales call for the rep who made it.",
  "Return JSON only, with exactly these keys: summary (2-3 sentences),",
  "objections (0-4 short phrases the client raised), nextSteps (1-3 concrete",
  "actions). British spelling. Do not invent prices, commitments or names that",
  "are not in the transcript.",
].join(" ");

export function parseRecap(content: string): Recap | null {
  try {
    const value = JSON.parse(content) as Partial<Recap> & { kind?: string };
    if (value.kind !== "recap") return null;
    return {
      summary: String(value.summary ?? ""),
      objections: Array.isArray(value.objections)
        ? value.objections.filter((item): item is string => typeof item === "string").slice(0, 4)
        : [],
      nextSteps: Array.isArray(value.nextSteps)
        ? value.nextSteps.filter((item): item is string => typeof item === "string").slice(0, 3)
        : [],
      generatedBy: value.generatedBy ?? "fallback",
    };
  } catch {
    return null;
  }
}

function clean(value: unknown, limit = 240): string {
  return typeof value === "string" ? value.trim().slice(0, limit) : "";
}

function normalise(
  raw: { summary?: unknown; objections?: unknown; nextSteps?: unknown },
  generatedBy: Recap["generatedBy"]
): Recap {
  const strings = (input: unknown): string[] =>
    Array.isArray(input)
      ? input.map((item) => clean(item, 120)).filter(Boolean).slice(0, 4)
      : [];
  return {
    summary: clean(raw.summary, 600),
    objections: strings(raw.objections),
    nextSteps: strings(raw.nextSteps),
    generatedBy,
  };
}

async function fromDeepSeek(transcript: string): Promise<Recap | null> {
  const base = env.DEEPSEEK_BASE_URL.replace(/\/$/, "");
  const res = await fetch(`${base}/chat/completions`, {
    method: "POST",
    headers: {
      "content-type": "application/json",
      authorization: `Bearer ${env.DEEPSEEK_API_KEY}`,
    },
    body: JSON.stringify({
      model: env.DEEPSEEK_MODEL,
      temperature: 0.2,
      response_format: { type: "json_object" },
      messages: [
        { role: "system", content: SYSTEM },
        { role: "user", content: transcript.slice(0, 7000) },
      ],
    }),
    signal: AbortSignal.timeout(12_000),
  });
  if (!res.ok) return null;
  const body = (await res.json()) as {
    choices?: { message?: { content?: string } }[];
  };
  const raw = body.choices?.[0]?.message?.content ?? "";
  try {
    return normalise(JSON.parse(raw), "deepseek");
  } catch {
    return null;
  }
}

async function fromAnthropic(transcript: string): Promise<Recap | null> {
  const res = await fetch("https://api.anthropic.com/v1/messages", {
    method: "POST",
    headers: {
      "content-type": "application/json",
      "x-api-key": env.ANTHROPIC_API_KEY,
      "anthropic-version": "2023-06-01",
    },
    body: JSON.stringify({
      model: env.ANTHROPIC_MODEL,
      max_tokens: 600,
      system: SYSTEM,
      messages: [{ role: "user", content: transcript.slice(0, 7000) }],
    }),
    signal: AbortSignal.timeout(12_000),
  });
  if (!res.ok) return null;
  const body = (await res.json()) as { content?: { type: string; text?: string }[] };
  const raw = body.content?.find((part) => part.type === "text")?.text ?? "";
  const json = raw.slice(raw.indexOf("{"), raw.lastIndexOf("}") + 1);
  try {
    return normalise(JSON.parse(json), "anthropic");
  } catch {
    return null;
  }
}

/** Generate and store one recap per session. Safe to call more than once. */
export async function generateRecap(sessionId: string, companyId: string): Promise<void> {
  const session = await db.session.findFirst({
    where: { id: sessionId, companyId },
    include: { messages: { orderBy: { createdAt: "asc" } } },
  });
  if (!session) return;
  if (session.messages.some((message) => message.role === "recap")) return;

  const lines: string[] = [];
  for (const message of session.messages) {
    if (message.role === "client") lines.push(`Client: ${message.content}`);
    else if (message.role === "user") lines.push(`Rep: ${message.content}`);
    else if (message.role === "assistant") {
      try {
        const cues = JSON.parse(message.content) as { cues?: { say?: string }[] };
        const said = (cues.cues ?? []).map((cue) => cue.say).filter(Boolean);
        if (said.length) lines.push(`Coach suggested: ${said.join(" ")}`);
      } catch {
        // ignore malformed cue rows
      }
    }
  }

  const transcript = lines.join("\n").trim();
  if (!transcript) return;

  let recap: Recap | null = null;
  try {
    if (features.deepseek) recap = await fromDeepSeek(transcript);
    else if (features.anthropic) recap = await fromAnthropic(transcript);
  } catch (error) {
    console.error("recap generation failed", error);
  }

  if (!recap || !recap.summary) {
    const clientLines = session.messages.filter((m) => m.role === "client").length;
    recap = {
      summary:
        clientLines > 0
          ? `${clientLines} client line${clientLines === 1 ? "" : "s"} captured in this call. No model summary is available, so the transcript below is the record.`
          : "No client lines were captured, so there is nothing to summarise yet.",
      objections: [],
      nextSteps: ["Review the transcript and agree the next step with the client."],
      generatedBy: "fallback",
    };
  }

  await db.message.create({
    data: {
      sessionId,
      role: "recap",
      content: JSON.stringify({ kind: "recap", ...recap }),
    },
  });
}

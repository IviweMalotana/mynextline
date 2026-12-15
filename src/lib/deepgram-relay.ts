import crypto from "node:crypto";
import { env } from "./env";

export interface Relay {
  id: string;
  sessionId: string | null;
  companyId: string;
  startedAt: number;
  ws: WebSocket;
  messages: string[];
  closed: boolean;
}

// One process serves the app, so an in-memory map is enough. Keyed by relay id.
const globalRelays = globalThis as unknown as { __dgRelays?: Map<string, Relay> };
const relays = (globalRelays.__dgRelays ??= new Map<string, Relay>());

export function getRelay(id: string | null): Relay | undefined {
  return id ? relays.get(id) : undefined;
}

export function dropRelay(id: string | null): void {
  const relay = getRelay(id);
  if (!relay) return;
  try {
    if (!relay.closed) relay.ws.send(JSON.stringify({ type: "CloseStream" }));
  } catch {
    /* socket already gone */
  }
  setTimeout(() => {
    try {
      relay.ws.close();
    } catch {
      /* already closed */
    }
  }, 400);
  relays.delete(id!);
}

function deepgramUrl(): string {
  const params = new URLSearchParams({
    model: env.DEEPGRAM_MODEL,
    language: "en",
    smart_format: "true",
    punctuate: "true",
    diarize: "true",
    interim_results: "true",
    utterance_end_ms: "1200",
    vad_events: "true",
  });
  return `wss://api.deepgram.com/v1/listen?${params}`;
}

/**
 * Open the upstream socket before the first audio arrives. Node's WebSocket
 * cannot set headers, so Deepgram authenticates through the subprotocol pair
 * ["token", key], which it supports for browser clients.
 */
export function startRelay(args: {
  sessionId: string | null;
  companyId: string;
}): Promise<Relay> {
  return new Promise((resolve, reject) => {
    const id = crypto.randomUUID();
    let settled = false;
    const ws = new WebSocket(deepgramUrl(), ["token", env.DEEPGRAM_API_KEY]);
    ws.binaryType = "arraybuffer";

    const relay: Relay = {
      id,
      sessionId: args.sessionId,
      companyId: args.companyId,
      startedAt: Date.now(),
      ws,
      messages: [],
      closed: false,
    };

    const timer = setTimeout(() => {
      if (settled) return;
      settled = true;
      try {
        ws.close();
      } catch {
        /* ignore */
      }
      reject(new Error("Deepgram did not answer in time."));
    }, 8_000);

    ws.addEventListener("open", () => {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      relays.set(id, relay);
      // Reap a relay nobody closed, so a dropped browser does not stream forever.
      setTimeout(() => {
        if (relays.has(id)) dropRelay(id);
      }, 4 * 60 * 60 * 1000);
      resolve(relay);
    });

    ws.addEventListener("message", (event) => {
      if (typeof event.data === "string") {
        relay.messages.push(event.data);
        if (relay.messages.length > 200) relay.messages.shift();
      }
    });

    ws.addEventListener("close", () => {
      relay.closed = true;
    });

    ws.addEventListener("error", () => {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      reject(new Error("Could not open the transcription stream."));
    });
  });
}

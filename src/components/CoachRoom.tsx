"use client";

import { useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { setSpeakerRole } from "@/app/actions/coaching";

interface Cue {
  kind: string;
  title: string;
  say: string;
  why?: string;
}

interface Line {
  who: string;
  text: string;
}

/** A hard ceiling on model calls for one call, so a stuck transcript cannot
 *  spend a wallet on its own. A busy hour of real conversation needs far less. */
const MAX_CUES_PER_CALL = 120;

interface DeepgramMessage {
  type?: string;
  is_final?: boolean;
  channel?: {
    alternatives?: {
      transcript?: string;
      words?: { speaker?: number }[];
    }[];
  };
}

export function CoachRoom({
  sessionId,
  title,
  customerName,
  deepgramEnabled,
  remainingMinutes,
  initialSpeakerRole,
}: {
  sessionId: string;
  title: string;
  customerName: string | null;
  deepgramEnabled: boolean;
  remainingMinutes: number;
  initialSpeakerRole: number | null;
}) {
  const router = useRouter();
  const [listening, setListening] = useState(false);
  const [connecting, setConnecting] = useState(false);
  const [ending, setEnding] = useState(false);
  const [consent, setConsent] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [interim, setInterim] = useState("");
  const [lines, setLines] = useState<Line[]>([]);
  const [cues, setCues] = useState<Cue[]>([]);
  const [thinking, setThinking] = useState(false);
  const [seconds, setSeconds] = useState(0);
  const [typed, setTyped] = useState("");
  const [repSpeaker, setRepSpeaker] = useState<number | null>(initialSpeakerRole);
  const repSpeakerRef = useRef<number | null>(initialSpeakerRole);
  const [askSpeaker, setAskSpeaker] = useState(initialSpeakerRole === null);

  const audioRef = useRef<ReadableStreamDefaultController<Uint8Array> | null>(null);
  const chunkUrlRef = useRef<string | null>(null);
  const endUrlRef = useRef<string | null>(null);
  const sendChainRef = useRef<Promise<void>>(Promise.resolve());
  const recorderRef = useRef<MediaRecorder | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const stoppingRef = useRef(false);
  const pendingRef = useRef("");
  const pendingWordsRef = useRef(0);
  const lastCoachRef = useRef(0);
  const cueCountRef = useRef(0);
  const flushTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const startedAtRef = useRef<number | null>(null);

  useEffect(() => {
    if (!listening) return;
    const id = setInterval(() => {
      if (startedAtRef.current) {
        setSeconds(Math.floor((Date.now() - startedAtRef.current) / 1000));
      }
    }, 1000);
    return () => clearInterval(id);
  }, [listening]);

  useEffect(() => {
    return () => {
      if (flushTimerRef.current) clearTimeout(flushTimerRef.current);
      try {
        recorderRef.current?.stop();
      } catch {
        /* already stopped */
      }
      streamRef.current?.getTracks().forEach((t) => t.stop());
      try {
        audioRef.current?.close();
      } catch {
        /* already closed */
      }
    };
  }, []);

  async function requestCoach(text: string) {
    setThinking(true);
    try {
      const res = await fetch("/api/coach/turn", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ sessionId, text }),
      });
      if (!res.ok) return;
      const data = (await res.json()) as { cues?: Cue[] };
      if (data.cues?.length) {
        setCues((prev) => [...data.cues!, ...prev].slice(0, 6));
      }
    } catch {
      /* coaching is best-effort; the transcript still saves */
    } finally {
      setThinking(false);
    }
  }

  async function flush(force = false) {
    const text = pendingRef.current.trim();
    if (!text) return;

    if (cueCountRef.current >= MAX_CUES_PER_CALL) {
      setError("Cue limit reached for this call. The transcript keeps saving.");
      pendingRef.current = "";
      pendingWordsRef.current = 0;
      return;
    }

    const since = Date.now() - lastCoachRef.current;
    // Lines are labelled "Client" once the rep has picked their speaker, or
    // "Speaker 1/2" before that. Only our own "You" lines are skipped.
    const hasOtherVoice = /(^|\s)(Client|Speaker \d+):/.test(text);
    const onlyRep = !hasOtherVoice && /(^|\s)You:/.test(text);
    const words = text
      .replace(/^(You|Client|Speaker \d+):\s*/gm, "")
      .trim()
      .split(/\s+/)
      .filter(Boolean).length;
    const urgent = force || /\?\s*$/.test(text) || since > 5000;
    const stale = since > 9000;

    // Nothing new from the other side yet: wait for them instead of spending a
    // turn on the rep's own line.
    if (onlyRep && !force) return;

    // "Okay", "mm-hm" and "thanks" do not need a model call, but a long silence
    // means the conversation has moved on and a short line can still matter.
    if (!urgent || (words < 4 && !/\?/.test(text) && !stale)) {
      scheduleFlush(Math.max(700, 5000 - since));
      return;
    }

    pendingRef.current = "";
    pendingWordsRef.current = 0;
    lastCoachRef.current = Date.now();
    cueCountRef.current += 1;
    await requestCoach(text);
  }

  function scheduleFlush(delay = 350) {
    if (flushTimerRef.current) clearTimeout(flushTimerRef.current);
    flushTimerRef.current = setTimeout(() => {
      flushTimerRef.current = null;
      void flush();
    }, delay);
  }

  function handleTranscript(data: DeepgramMessage) {
    if (data.type !== "Results") return;
    const alt = data.channel?.alternatives?.[0];
    const text = alt?.transcript?.trim();
    if (!text) return;

    if (data.is_final) {
      const speaker = alt?.words?.[0]?.speaker;
      const role = repSpeakerRef.current;
      const who =
        speaker === undefined
          ? "Client"
          : role === null
            ? `Speaker ${speaker + 1}`
            : speaker === role
              ? "You"
              : "Client";
      setLines((prev) => [...prev, { who, text }]);
      setInterim("");
      pendingRef.current = `${pendingRef.current} ${who}: ${text}`.trim();
      pendingWordsRef.current += text.split(/\s+/).length;
      scheduleFlush();
    } else {
      setInterim(text);
    }
  }

  async function pump(response: Response) {
    if (!response.body) return;
    const reader = response.body.getReader();
    const decoder = new TextDecoder();
    let buffer = "";
    try {
      for (;;) {
        const { done, value } = await reader.read();
        if (done) break;
        buffer += decoder.decode(value, { stream: true });
        let nl: number;
        while ((nl = buffer.indexOf("\n")) !== -1) {
          const line = buffer.slice(0, nl).trim();
          buffer = buffer.slice(nl + 1);
          if (!line) continue;
          try {
            handleTranscript(JSON.parse(line) as DeepgramMessage);
          } catch {
            /* keep-alive or partial */
          }
        }
      }
    } catch {
      if (!stoppingRef.current) setError("The live transcript stopped. You can keep typing.");
    } finally {
      setListening(false);
      setConnecting(false);
    }
  }

  async function start() {
    setError(null);
    setConnecting(true);
    startedAtRef.current = Date.now();
    setSeconds(0);

    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        audio: { channelCount: 1, echoCancellation: true, noiseSuppression: true },
      });
      streamRef.current = stream;

      const preferred = ["audio/webm;codecs=opus", "audio/webm", "audio/mp4"].find(
        (m) => typeof MediaRecorder !== "undefined" && MediaRecorder.isTypeSupported(m)
      );
      const mime = preferred ?? "audio/webm";

      const recorder = preferred
        ? new MediaRecorder(stream, { mimeType: preferred })
        : new MediaRecorder(stream);

      // Open the server-side relay first (a plain JSON call) and then send each
      // recorder chunk as its own request. Each chunk response carries any new
      // transcript lines, so nothing depends on one endless request body.
      const res = await fetch(
        `/api/deepgram/stream?sessionId=${encodeURIComponent(sessionId)}`,
        { method: "POST" }
      );
      if (!res.ok) {
        const detail = (await res.json().catch(() => ({}))) as { error?: string };
        throw new Error(detail.error ?? `Deepgram returned ${res.status}.`);
      }
      const info = (await res.json()) as { chunkUrl: string; endUrl: string };
      chunkUrlRef.current = info.chunkUrl;
      endUrlRef.current = info.endUrl;

      recorder.ondataavailable = (event) => {
        if (event.data.size === 0 || !chunkUrlRef.current) return;
        const url = chunkUrlRef.current;
        sendChainRef.current = sendChainRef.current
          .then(async () => {
            const response = await fetch(url, {
              method: "POST",
              headers: { "content-type": "application/octet-stream" },
              body: event.data,
            });
            if (!response.ok) return;
            const payload = (await response.json()) as { messages?: string[] };
            for (const line of payload.messages ?? []) {
              try {
                handleTranscript(JSON.parse(line) as DeepgramMessage);
              } catch {
                /* keep-alive or partial */
              }
            }
          })
          .catch(() => undefined);
      };
      recorder.start(250);
      recorderRef.current = recorder;

      setListening(true);
      setConnecting(false);
      lastCoachRef.current = Date.now();
    } catch (err) {
      try {
        recorderRef.current?.stop();
      } catch {
        /* already stopped */
      }
      recorderRef.current = null;
      streamRef.current?.getTracks().forEach((t) => t.stop());
      streamRef.current = null;
      try {
        audioRef.current?.close();
      } catch {
        /* closed */
      }
      audioRef.current = null;
      setError((err as Error).message);
      setConnecting(false);
      setListening(false);
    }
  }

  async function stop() {
    if (stoppingRef.current) return;
    stoppingRef.current = true;
    setEnding(true);

    try {
      recorderRef.current?.stop();
    } catch {
      /* stopped */
    }
    recorderRef.current = null;
    streamRef.current?.getTracks().forEach((t) => t.stop());
    streamRef.current = null;
    setListening(false);
    setInterim("");

    // Let the last chunks go out, then close the relay and read the tail.
    const endUrl = endUrlRef.current;
    endUrlRef.current = null;
    chunkUrlRef.current = null;
    if (endUrl) {
      try {
        await sendChainRef.current;
        const response = await fetch(endUrl, { method: "POST" });
        if (response.ok) {
          const payload = (await response.json()) as { messages?: string[] };
          for (const line of payload.messages ?? []) {
            try {
              handleTranscript(JSON.parse(line) as DeepgramMessage);
            } catch {
              /* keep-alive or partial */
            }
          }
        }
      } catch {
        /* settle best-effort; the call still ends below */
      }
    }

    await flush(true);

    const elapsed = startedAtRef.current
      ? Math.floor((Date.now() - startedAtRef.current) / 1000)
      : seconds;

    try {
      await fetch("/api/coach/end", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ sessionId, seconds: elapsed }),
      });
    } catch {
      /* the transcript is already saved; ending can be retried */
    }

    router.push(`/app/sessions/${sessionId}`);
  }

  async function sendTyped(event: React.FormEvent) {
    event.preventDefault();
    const text = typed.trim();
    if (!text) return;
    setTyped("");
    setLines((prev) => [...prev, { who: "Client", text }]);
    await requestCoach(text);
  }

  const mm = String(Math.floor(seconds / 60)).padStart(2, "0");
  const ss = String(seconds % 60).padStart(2, "0");

  function chooseSpeaker(role: number) {
    repSpeakerRef.current = role;
    setRepSpeaker(role);
    setAskSpeaker(false);
    setLines((prev) =>
      prev.map((line) =>
        line.who.startsWith("Speaker ")
          ? { ...line, who: line.who === `Speaker ${role + 1}` ? "You" : "Client" }
          : line
      )
    );
    void setSpeakerRole(sessionId, role);
  }

  return (
    <div className="coach-room">
      <header className="coach-head">
        <div>
          <div className="coach-live">
            <span className={`live-dot${listening ? " on" : ""}`} />
            {listening ? "Listening" : ending ? "Ending" : "Not recording"}
            <span className="coach-timer">{mm}:{ss}</span>
          </div>
          <h1>{title}</h1>
          <p className="muted small">
            {customerName ? `${customerName} · ` : ""}
            {deepgramEnabled
              ? "Coaching appears as the client speaks."
              : "Microphone is unavailable without a Deepgram key. Type the client's lines below."}
          </p>
        </div>
        <div className="coach-actions">
          {listening ? (
            <button className="btn btn-danger" type="button" onClick={stop} disabled={ending}>
              {ending ? "Ending…" : "End call"}
            </button>
          ) : (
            <>
              <label className="consent">
                <input
                  type="checkbox"
                  checked={consent}
                  onChange={(event) => setConsent(event.target.checked)}
                />
                I have permission to record this call
              </label>
              <button
                className="btn"
                type="button"
                onClick={start}
                disabled={connecting || ending || !consent}
              >
                {connecting ? "Connecting…" : "Start mic"}
              </button>
              <button className="btn secondary" type="button" onClick={stop} disabled={ending}>
                {ending ? "Ending…" : "End call"}
              </button>
            </>
          )}
          <a className="btn secondary" href={`/api/sessions/${sessionId}/transcript`}>
            Transcript
          </a>
        </div>
      </header>

      {listening && repSpeaker === null && askSpeaker && (
        <div
          className="notice"
          style={{
            display: "flex",
            gap: 12,
            alignItems: "center",
            justifyContent: "space-between",
            marginBottom: 12,
          }}
        >
          <span>Which speaker are you? Cues will be aimed at you.</span>
          <span style={{ display: "flex", gap: 8 }}>
            <button
              type="button"
              className="btn secondary small"
              onClick={() => chooseSpeaker(0)}
            >
              Speaker 1
            </button>
            <button
              type="button"
              className="btn secondary small"
              onClick={() => chooseSpeaker(1)}
            >
              Speaker 2
            </button>
          </span>
        </div>
      )}

      {error && <div className="error">{error}</div>}

      <div className="coach-grid">
        <section className="coach-pane">
          <h2>Transcript</h2>
          <div className="coach-lines">
            {lines.length === 0 && !interim && (
              <p className="muted small">
                Nothing yet. Start the mic, or type a client line below to try it.
              </p>
            )}
            {lines.map((line, i) => (
              <div key={i} className="coach-line">
                <span className="coach-who">{line.who}</span>
                <p>{line.text}</p>
              </div>
            ))}
            {interim && (
              <div className="coach-line interim">
                <span className="coach-who">…</span>
                <p>{interim}</p>
              </div>
            )}
          </div>

          <form onSubmit={sendTyped} className="coach-type">
            <input
              value={typed}
              onChange={(e) => setTyped(e.target.value)}
              placeholder="Type what the client just said…"
            />
            <button className="btn secondary small" type="submit">
              Coach this
            </button>
          </form>
        </section>

        <aside className="coach-pane coach-cues">
          <h2>Coach</h2>
          {thinking && (
            <p className="muted small" role="status">
              Thinking…
            </p>
          )}
          {cues.length === 0 ? (
            <p className="muted small">
              Cues appear here. Each one is a line you can say next, not a script.
            </p>
          ) : (
            cues.map((cue, i) => (
              <article key={`${cue.say}-${i}`} className="cue">
                <div className="cue-top">
                  <span className={`cue-kind ${cue.kind}`}>{cue.kind}</span>
                  <strong>{cue.title}</strong>
                </div>
                <p className="cue-say">{cue.say}</p>
                {cue.why && <p className="cue-why">{cue.why}</p>}
              </article>
            ))
          )}
        </aside>
      </div>
    </div>
  );
}

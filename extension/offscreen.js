"use strict";

let state = null;
let recorder = null;
let audioContext = null;
let audioController = null;
let tabStream = null;
let micStream = null;
let mixedStream = null;
let pendingText = "";
let pendingWords = 0;
let lastTurnAt = 0;
let stopping = false;
let flushPromise = null;

chrome.runtime.onMessage.addListener((message, sender, sendResponse) => {
  if (message?.type === "offscreen:start") {
    start(message)
      .then(() => sendResponse({ ok: true }))
      .catch(async (error) => {
        await reportError(error);
        sendResponse({ ok: false, error: error.message });
      });
    return true;
  }

  if (message?.type === "offscreen:stop") {
    stop()
      .then(() => sendResponse({ ok: true }))
      .catch(async (error) => {
        await reportError(error);
        sendResponse({ ok: false, error: error.message });
      });
    return true;
  }

  return false;
});

async function start(message) {
  if (state) throw new Error("Coaching is already running.");

  stopping = false;
  pendingText = "";
  pendingWords = 0;
  lastTurnAt = 0;

  const { streamId, appUrl, token, sessionId } = message || {};
  if (!streamId || !appUrl || !token || !sessionId) {
    throw new Error("Missing audio session details.");
  }

  state = { appUrl, token, sessionId, startedAt: Date.now() };

  // Tab capture mutes the tab until its audio is routed back to the speakers.
  tabStream = await navigator.mediaDevices.getUserMedia({
    audio: {
      mandatory: {
        chromeMediaSource: "tab",
        chromeMediaSourceId: streamId,
      },
    },
    video: false,
  });

  micStream = await navigator.mediaDevices.getUserMedia({
    audio: {
      echoCancellation: true,
      noiseSuppression: true,
    },
    video: false,
  });

  audioContext = new AudioContext();
  if (audioContext.state === "suspended") {
    await audioContext.resume();
  }

  const destination = audioContext.createMediaStreamDestination();
  const tabSource = audioContext.createMediaStreamSource(tabStream);
  const micSource = audioContext.createMediaStreamSource(micStream);

  tabSource.connect(destination);
  micSource.connect(destination);

  // tabCapture mutes the tab, so play the captured audio back. The audio
  // element is more reliable than an AudioContext destination here; fall back
  // to the graph if playback is blocked.
  const monitor = document.getElementById("monitor");
  if (monitor) {
    monitor.srcObject = tabStream;
    monitor.play().catch(() => {
      try {
        tabSource.connect(audioContext.destination);
      } catch {
        /* playback is optional for coaching; recording still works */
      }
    });
  } else {
    tabSource.connect(audioContext.destination);
  }

  mixedStream = destination.stream;

  const mime = ["audio/webm;codecs=opus", "audio/webm"].find(
    (type) =>
      typeof MediaRecorder !== "undefined" &&
      MediaRecorder.isTypeSupported(type)
  );

  recorder = new MediaRecorder(
    mixedStream,
    mime ? { mimeType: mime } : undefined
  );

  const audio = new ReadableStream({
    start(controller) {
      audioController = controller;
    },
  });

  recorder.ondataavailable = async (event) => {
    if (!event.data.size) return;
    try {
      audioController?.enqueue(new Uint8Array(await event.data.arrayBuffer()));
    } catch {
      /* the upload stream is already closed */
    }
  };

  recorder.start(250);

  const response = await fetch(
    `${appUrl}/api/deepgram/stream?sessionId=${encodeURIComponent(sessionId)}`,
    {
      method: "POST",
      headers: {
        "content-type": mime || "audio/webm",
        authorization: `Bearer ${token}`,
      },
      body: audio,
      duplex: "half",
    }
  );

  if (!response.ok) {
    const detail = await response.json().catch(() => ({}));
    throw new Error(
      detail.error || `Transcription returned ${response.status}.`
    );
  }

  tabStream.getAudioTracks()[0]?.addEventListener("ended", () => {
    void stop();
  });

  void pump(response);
}

async function pump(response) {
  if (!response.body) return;

  const reader = response.body.getReader();
  const decoder = new TextDecoder();
  let buffer = "";

  try {
    for (;;) {
      const { done, value } = await reader.read();
      if (done) break;

      buffer += decoder.decode(value, { stream: true });

      let newline;
      while ((newline = buffer.indexOf("\n")) !== -1) {
        const line = buffer.slice(0, newline).trim();
        buffer = buffer.slice(newline + 1);
        if (!line) continue;

        try {
          const data = JSON.parse(line);
          if (data.type !== "Results" || !data.is_final) continue;

          const text = data.channel?.alternatives?.[0]?.transcript?.trim();
          if (text) await queueTranscript(text);
        } catch {
          /* keep-alive or partial JSON */
        }
      }
    }
  } catch (error) {
    if (!stopping) await reportError(error);
  }
}

async function queueTranscript(text) {
  pendingText = `${pendingText} ${text}`.trim();
  pendingWords += text.split(/\s+/).length;

  if (pendingWords >= 20 || Date.now() - lastTurnAt > 8000) {
    void flushTranscript();
  }
}

function flushTranscript() {
  if (flushPromise) return flushPromise;

  const text = pendingText.trim();
  const current = state;
  if (!text || !current) return Promise.resolve();

  pendingText = "";
  pendingWords = 0;
  lastTurnAt = Date.now();

  flushPromise = (async () => {
    await appendTranscript(text);

    const response = await fetch(`${current.appUrl}/api/coach/turn`, {
      method: "POST",
      headers: {
        "content-type": "application/json",
        authorization: `Bearer ${current.token}`,
      },
      body: JSON.stringify({ sessionId: current.sessionId, text }),
      signal: AbortSignal.timeout(15_000),
    }).catch(() => null);

    if (!response?.ok) return;

    const payload = await response.json().catch(() => ({}));
    if (!payload.cues?.length) return;

    const { cues = [] } = await chrome.storage.session.get("cues");
    await chrome.storage.session.set({
      cues: [...cues, ...payload.cues].slice(-20),
    });

    chrome.runtime
      .sendMessage({ type: "coach:cues", cues: payload.cues })
      .catch(() => {});
  })().finally(() => {
    flushPromise = null;
  });

  return flushPromise;
}

async function appendTranscript(text) {
  const { transcript = [] } = await chrome.storage.session.get("transcript");
  await chrome.storage.session.set({
    transcript: [...transcript, text].slice(-80),
  });
}

async function stop() {
  if (stopping) return;
  stopping = true;

  try {
    recorder?.stop();
  } catch {
    /* already stopped */
  }
  recorder = null;

  try {
    audioController?.close();
  } catch {
    /* already closed */
  }
  audioController = null;

  tabStream?.getTracks().forEach((track) => track.stop());
  micStream?.getTracks().forEach((track) => track.stop());
  mixedStream?.getTracks().forEach((track) => track.stop());
  tabStream = null;
  micStream = null;
  mixedStream = null;

  const monitor = document.getElementById("monitor");
  if (monitor) {
    monitor.pause();
    monitor.srcObject = null;
  }

  try {
    await audioContext?.close();
  } catch {
    /* already closed */
  }
  audioContext = null;

  // Give Deepgram a moment to deliver the final utterance before ending the
  // session and closing the request.
  await new Promise((resolve) => setTimeout(resolve, 500));

  await flushTranscript().catch(() => {});
  while (pendingText.trim() && state) {
    await flushTranscript().catch(() => {});
  }

  const current = state;
  state = null;

  if (current) {
    const seconds = Math.max(
      1,
      Math.floor((Date.now() - current.startedAt) / 1000)
    );
    await fetch(`${current.appUrl}/api/coach/end`, {
      method: "POST",
      headers: {
        "content-type": "application/json",
        authorization: `Bearer ${current.token}`,
      },
      body: JSON.stringify({ sessionId: current.sessionId, seconds }),
      signal: AbortSignal.timeout(15_000),
    }).catch(() => {});
  }

  await chrome.storage.session.set({ running: false }).catch(() => {});
  await chrome.runtime
    .sendMessage({ type: "offscreen:stopped" })
    .catch(() => {});

  window.close();
}

async function reportError(error) {
  const message = error?.message || "Live audio stopped.";

  await chrome.storage.session
    .set({ lastError: message })
    .catch(() => {});

  try {
    await stop();
  } catch {
    /* ignore cleanup failures */
  }

  await chrome.runtime
    .sendMessage({ type: "coach:error", error: message })
    .catch(() => {});
}

"use strict";

const startButton = document.getElementById("start");
const stopButton = document.getElementById("stop");
const openAppButton = document.getElementById("openApp");
const settingsButton = document.getElementById("settings");
const consentBox = document.getElementById("consent");
const statusElement = document.getElementById("status");
const statusText = document.getElementById("statusText");
const timer = document.getElementById("timer");
const notice = document.getElementById("notice");
const noticeText = document.getElementById("noticeText");
const noticeAction = document.getElementById("noticeAction");
const cuesElement = document.getElementById("cues");
const cueCount = document.getElementById("cueCount");
const transcriptElement = document.getElementById("transcript");
const lineCount = document.getElementById("lineCount");

const EMPTY_STATE = {
  running: false,
  startedAt: 0,
  cues: [],
  transcript: [],
  lastError: "",
  sessionId: "",
};

let state = { ...EMPTY_STATE };
let appUrl = "";
let busy = false;
let hostAllowed = true;

function normalizeAppUrl(value) {
  if (typeof value !== "string" || !value.trim()) return null;

  let parsed;
  try {
    parsed = new URL(value.trim());
  } catch {
    return null;
  }

  if (parsed.protocol !== "https:" && parsed.protocol !== "http:") return null;
  if (parsed.username || parsed.password) return null;

  const localHosts = new Set(["localhost", "127.0.0.1", "::1", "[::1]"]);
  if (parsed.protocol === "http:" && !localHosts.has(parsed.hostname)) {
    return null;
  }

  return parsed.toString().replace(/\/+$/, "");
}

async function getAppUrl() {
  const { appUrl: stored } = await chrome.storage.sync.get("appUrl");
  return normalizeAppUrl(stored) || "";
}

function hostPattern(value) {
  const url = new URL(value);
  return `${url.protocol}//${url.hostname}/*`;
}

function setBusy(value) {
  busy = value;
  renderControls();
}

function renderControls() {
  startButton.disabled =
    busy || state.running || (Boolean(appUrl) && !hostAllowed) || !consentBox.checked;
  stopButton.disabled = busy || !state.running;
}

function renderStatus() {
  const kind = state.lastError ? "error" : state.running ? "live" : "idle";
  statusElement.className = `status ${kind}`;
  statusText.textContent = state.lastError
    ? "Error"
    : state.running
      ? "Listening"
      : "Idle";
}

function renderTimer() {
  if (!state.running || !state.startedAt) {
    timer.textContent = "00:00";
    return;
  }

  const seconds = Math.max(
    0,
    Math.floor((Date.now() - state.startedAt) / 1000)
  );
  const minutes = String(Math.floor(seconds / 60)).padStart(2, "0");
  const remainder = String(seconds % 60).padStart(2, "0");
  timer.textContent = `${minutes}:${remainder}`;
}

function renderCues() {
  cuesElement.replaceChildren();

  const cues = Array.isArray(state.cues) ? state.cues : [];
  cueCount.textContent = String(cues.length);

  if (cues.length === 0) {
    const empty = document.createElement("p");
    empty.className = "empty";
    empty.textContent = state.running
      ? "Listening for the next cue..."
      : "Open the call tab, then start coaching.";
    cuesElement.append(empty);
    return;
  }

  for (const cue of [...cues].reverse()) {
    if (!cue || typeof cue !== "object") continue;

    const article = document.createElement("article");
    article.className = "cue";

    const top = document.createElement("div");
    top.className = "cue-top";

    const kind = document.createElement("span");
    kind.className = `cue-kind ${cue.kind || "note"}`;
    kind.textContent = cue.kind || "note";

    const title = document.createElement("strong");
    title.textContent = cue.title || "Next move";

    top.append(kind, title);

    const say = document.createElement("p");
    say.className = "cue-say";
    say.textContent = cue.say || "";

    article.append(top, say);

    if (cue.why) {
      const why = document.createElement("p");
      why.className = "cue-why";
      why.textContent = cue.why;
      article.append(why);
    }

    cuesElement.append(article);
  }
}

function renderTranscript() {
  transcriptElement.replaceChildren();

  const transcript = Array.isArray(state.transcript) ? state.transcript : [];
  lineCount.textContent = String(transcript.length);

  if (transcript.length === 0) {
    const empty = document.createElement("p");
    empty.className = "empty";
    empty.textContent = "No transcript yet.";
    transcriptElement.append(empty);
    return;
  }

  for (const line of transcript.slice(-50)) {
    const item = document.createElement("p");
    item.textContent = line;
    transcriptElement.append(item);
  }

  if (state.running) {
    transcriptElement.scrollTop = transcriptElement.scrollHeight;
  }
}

function showNotice(text, label, action) {
  notice.hidden = false;
  noticeText.textContent = text;
  noticeAction.hidden = !label;
  noticeAction.textContent = label || "";
  noticeAction.onclick = action || null;
}

function hideNotice() {
  notice.hidden = true;
  noticeAction.hidden = true;
  noticeAction.onclick = null;
}

function renderNotice() {
  if (!appUrl) {
    showNotice(
      "Set the whatsmynextline URL in Settings, then sign in to the web app.",
      "Open settings",
      openSettings
    );
    return;
  }

  if (!hostAllowed) {
    showNotice(
      "Allow Chrome to access your whatsmynextline server in Settings.",
      "Open settings",
      openSettings
    );
    return;
  }

  if (state.lastError) {
    showNotice(state.lastError, "Dismiss", dismissError);
    return;
  }

  hideNotice();
}

function dismissError() {
  chrome.storage.session.set({ lastError: "" }).catch(() => {});
}

async function refresh() {
  try {
    const stored = await chrome.storage.session.get([
      "running",
      "startedAt",
      "cues",
      "transcript",
      "lastError",
      "sessionId",
    ]);

    state = {
      ...EMPTY_STATE,
      ...stored,
      cues: Array.isArray(stored.cues) ? stored.cues : [],
      transcript: Array.isArray(stored.transcript) ? stored.transcript : [],
    };
    appUrl = await getAppUrl();

    if (appUrl) {
      try {
        hostAllowed = await chrome.permissions.contains({
          origins: [hostPattern(appUrl)],
        });
      } catch {
        hostAllowed = false;
      }
    } else {
      hostAllowed = true;
    }
  } catch {
    showNotice("Could not read the coaching state.", null, null);
  }

  renderStatus();
  renderControls();
  renderTimer();
  renderCues();
  renderTranscript();
  renderNotice();
}

function handleStartError(result) {
  if (result.error === "not_configured") {
    showNotice("Set the whatsmynextline URL first.", "Open settings", openSettings);
  } else if (result.error === "no_permission") {
    showNotice(
      "Allow Chrome to access your whatsmynextline server in Settings.",
      "Open settings",
      openSettings
    );
  } else if (result.error === "not_signed_in") {
    showNotice(
      "Sign in to whatsmynextline in a tab, then click Start again.",
      "Open whatsmynextline",
      openApp
    );
  } else if (result.error === "plan_limit") {
    showNotice(
      result.message || "No coaching minutes remain on this plan.",
      "Open plans",
      () => openAppPath("/app/billing")
    );
  } else if (result.error === "no_stream") {
    showNotice(
      "Open the client call tab first, then start coaching.",
      null,
      null
    );
  } else if (result.error === "network") {
    showNotice(
      "Could not reach whatsmynextline. Check the server URL and connection.",
      "Open settings",
      openSettings
    );
  } else if (result.error === "already_running") {
    void refresh();
  } else {
    showNotice(
      result.message || "Could not start coaching. Try again.",
      null,
      null
    );
  }
}

async function start() {
  if (busy || state.running) return;
  if (!consentBox.checked) {
    showNotice("Confirm you have permission to record this call.", null, null);
    return;
  }

  setBusy(true);
  hideNotice();

  try {
    appUrl = appUrl || (await getAppUrl());
    if (!appUrl) {
      showNotice(
        "Set the whatsmynextline URL in Settings first.",
        "Open settings",
        openSettings
      );
      return;
    }

    // The toolbar click normally prepared a stream ID in the service worker.
    // Fall back to a direct call if the panel was opened another way.
    let streamId = "";
    const pending = await chrome.storage.session.get([
      "pendingStreamId",
      "pendingStreamAt",
    ]);

    if (pending.pendingStreamId) {
      if (
        typeof pending.pendingStreamAt === "number" &&
        Date.now() - pending.pendingStreamAt < 10_000
      ) {
        streamId = pending.pendingStreamId;
      }
      await chrome.storage.session.remove([
        "pendingStreamId",
        "pendingStreamAt",
      ]);
    }

    if (!streamId) {
      try {
        streamId = await chrome.tabCapture.getMediaStreamId({});
      } catch {
        try {
          const [tab] = await chrome.tabs.query({
            active: true,
            currentWindow: true,
          });
          if (tab?.id) {
            streamId = await chrome.tabCapture.getMediaStreamId({
              targetTabId: tab.id,
            });
          }
        } catch {
          streamId = "";
        }
      }
    }

    if (!streamId) {
      showNotice(
        "Chrome could not capture the active tab. Open the client call in this window and try again.",
        null,
        null
      );
      return;
    }

    // Ask for microphone access from this visible page. The offscreen worker
    // reuses the grant for the same extension origin.
    try {
      const mic = await navigator.mediaDevices.getUserMedia({ audio: true });
      mic.getTracks().forEach((track) => track.stop());
    } catch {
      showNotice(
        "Microphone permission is required. Open Settings, click Allow microphone, then try again.",
        "Open settings",
        openSettings
      );
      return;
    }

    const [tab] = await chrome.tabs.query({
      active: true,
      currentWindow: true,
    });

    if (tab?.url && appUrl) {
      try {
        if (new URL(tab.url).origin === new URL(appUrl).origin) {
          showNotice(
            "Open the client call tab, not whatsmynextline, then start coaching.",
            null,
            null
          );
          return;
        }
      } catch {
        /* non-http tab; let the capture API decide */
      }
    }

    const title = tab?.title
      ? `Browser call · ${tab.title}`.slice(0, 120)
      : "Browser call";

    const result = await chrome.runtime.sendMessage({
      type: "coach:start",
      streamId,
      title,
    });

    if (!result?.ok) {
      handleStartError(result || {});
      return;
    }

    await refresh();
  } catch (error) {
    showNotice(error?.message || "Could not start coaching.", null, null);
  } finally {
    setBusy(false);
  }
}

async function stop() {
  if (busy) return;

  setBusy(true);

  try {
    await chrome.runtime.sendMessage({ type: "coach:stop" });
    await refresh();
  } catch (error) {
    showNotice(error?.message || "Could not stop coaching.", null, null);
  } finally {
    setBusy(false);
  }
}

async function openApp() {
  const url = appUrl || (await getAppUrl());
  if (!url) {
    chrome.runtime.openOptionsPage();
    return;
  }
  await chrome.tabs.create({ url });
}

async function openAppPath(path) {
  const url = appUrl || (await getAppUrl());
  if (!url) {
    chrome.runtime.openOptionsPage();
    return;
  }
  await chrome.tabs.create({ url: `${url}${path}` });
}

function openSettings() {
  chrome.runtime.openOptionsPage();
}

consentBox.addEventListener("change", () => {
  chrome.storage.local.set({ consent: consentBox.checked });
  renderControls();
});

chrome.storage.local.get({ consent: false }, (value) => {
  consentBox.checked = Boolean(value.consent);
  renderControls();
});

startButton.addEventListener("click", () => void start());
stopButton.addEventListener("click", () => void stop());
openAppButton.addEventListener("click", () => void openApp());
settingsButton.addEventListener("click", openSettings);

chrome.storage.session.onChanged.addListener(() => {
  void refresh();
});

chrome.storage.sync.onChanged.addListener(() => {
  void refresh();
});

chrome.permissions?.onAdded?.addListener?.(() => {
  void refresh();
});

chrome.permissions?.onRemoved?.addListener?.(() => {
  void refresh();
});

setInterval(renderTimer, 1000);
void refresh();

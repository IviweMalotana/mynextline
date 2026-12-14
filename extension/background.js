"use strict";

const DEFAULT_APP_URL = "";

let creatingOffscreen = null;

// Use action.onClicked to prepare tab capture and open the panel ourselves.
if (chrome.sidePanel?.setPanelBehavior) {
  chrome.sidePanel
    .setPanelBehavior({ openPanelOnActionClick: false })
    .catch(() => {});
}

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
  const { appUrl } = await chrome.storage.sync.get("appUrl");
  return normalizeAppUrl(appUrl) || normalizeAppUrl(DEFAULT_APP_URL) || "";
}

function hostPattern(appUrl) {
  const url = new URL(appUrl);
  return `${url.protocol}//${url.hostname}/*`;
}

async function hasHostPermission(appUrl) {
  try {
    return await chrome.permissions.contains({
      origins: [hostPattern(appUrl)],
    });
  } catch {
    return false;
  }
}

async function hasOffscreenDocument() {
  if (!chrome.runtime.getContexts) return false;
  const contexts = await chrome.runtime.getContexts({
    contextTypes: ["OFFSCREEN_DOCUMENT"],
  });
  return contexts.length > 0;
}

async function ensureOffscreen() {
  if (await hasOffscreenDocument()) return;
  if (creatingOffscreen) {
    await creatingOffscreen;
    return;
  }

  creatingOffscreen = chrome.offscreen
    .createDocument({
      url: "offscreen.html",
      reasons: ["USER_MEDIA", "AUDIO_PLAYBACK"],
      justification:
        "Capture the call tab and microphone so whatsmynextline can coach live, and play the captured tab audio back to the user.",
    })
    .catch((error) => {
      if (!/single offscreen/i.test(String(error?.message || ""))) throw error;
    })
    .finally(() => {
      creatingOffscreen = null;
    });

  await creatingOffscreen;
}

async function sendToOffscreen(message, attempts = 20) {
  let lastError;

  for (let i = 0; i < attempts; i++) {
    try {
      return await chrome.runtime.sendMessage(message);
    } catch (error) {
      lastError = error;
      await new Promise((resolve) => setTimeout(resolve, 100));
    }
  }

  throw lastError || new Error("The audio worker did not respond.");
}

// The extension trades its cookie session for a short-lived bearer token. The
// web session JWT is never used as an API token.
const SESSION_COOKIE = "whatsmynextline_session";
let cachedToken = "";
let cachedUntil = 0;

async function getSessionToken(appUrl) {
  if (cachedToken && Date.now() < cachedUntil - 60_000) return cachedToken;

  try {
    // The session cookie is SameSite=Lax, so it is not sent on a cross-site
    // fetch. Read it with the cookies permission and exchange it for a token.
    const cookie = await chrome.cookies.get({
      url: appUrl,
      name: SESSION_COOKIE,
    });
    if (!cookie?.value) return "";

    const res = await fetch(`${appUrl}/api/extension/token`, {
      method: "POST",
      headers: { authorization: `Bearer ${cookie.value}` },
      signal: AbortSignal.timeout(15_000),
    });
    if (!res.ok) return "";
    const data = await res.json().catch(() => null);
    if (!data || typeof data.token !== "string") return "";
    cachedToken = data.token;
    cachedUntil = Date.now() + (Number(data.expiresIn) || 7200) * 1000;
    return cachedToken;
  } catch {
    return "";
  }
}

async function endAbandonedSession(appUrl, token, sessionId) {
  if (!appUrl || !token || !sessionId) return;
  try {
    await fetch(`${appUrl}/api/coach/end`, {
      method: "POST",
      headers: {
        "content-type": "application/json",
        authorization: `Bearer ${token}`,
      },
      body: JSON.stringify({ sessionId, seconds: 1 }),
      signal: AbortSignal.timeout(15_000),
    });
  } catch {
    /* best effort */
  }
}

async function startCoach(message) {
  const appUrl = await getAppUrl();
  if (!appUrl) return { ok: false, error: "not_configured" };
  if (!(await hasHostPermission(appUrl))) {
    return { ok: false, error: "no_permission" };
  }
  if (!message?.streamId) return { ok: false, error: "no_stream" };

  const { running } = await chrome.storage.session.get("running");
  if (running) return { ok: false, error: "already_running" };

  const token = await getSessionToken(appUrl);
  if (!token) return { ok: false, error: "not_signed_in" };

  let response;
  try {
    response = await fetch(`${appUrl}/api/coach/session`, {
      method: "POST",
      headers: {
        "content-type": "application/json",
        authorization: `Bearer ${token}`,
      },
      body: JSON.stringify({ title: message.title || "Browser call" }),
      signal: AbortSignal.timeout(15_000),
    });
  } catch {
    return { ok: false, error: "network" };
  }

  const payload = await response.json().catch(() => ({}));
  if (!response.ok) {
    if (response.status === 401) {
      return { ok: false, error: "not_signed_in" };
    }
    return {
      ok: false,
      error: payload.error || "session_failed",
      message: payload.message || "",
    };
  }

  await chrome.storage.session.set({
    running: true,
    sessionId: payload.id,
    startedAt: Date.now(),
    appUrl,
    token,
    cues: [],
    transcript: [],
    lastError: "",
  });

  try {
    await ensureOffscreen();
    const offscreen = await sendToOffscreen({
      type: "offscreen:start",
      streamId: message.streamId,
      appUrl,
      token,
      sessionId: payload.id,
    });
    if (offscreen && offscreen.ok === false) {
      throw new Error(offscreen.error || "Audio capture failed to start.");
    }
  } catch (error) {
    await chrome.storage.session.set({
      running: false,
      lastError: error.message,
    });
    await endAbandonedSession(appUrl, token, payload.id);
    await chrome.offscreen.closeDocument().catch(() => {});
    return { ok: false, error: "offscreen_failed", message: error.message };
  }

  return { ok: true, sessionId: payload.id };
}

async function stopCoach() {
  const { running, appUrl, token, sessionId } = await chrome.storage.session.get([
    "running",
    "appUrl",
    "token",
    "sessionId",
  ]);

  if (!running) return { ok: true };

  try {
    await sendToOffscreen({ type: "offscreen:stop" }, 8);
  } catch {
    await endAbandonedSession(appUrl, token, sessionId);
    await chrome.offscreen.closeDocument().catch(() => {});
    await chrome.storage.session.set({ running: false });
  }

  return { ok: true };
}

chrome.runtime.onMessage.addListener((message, sender, sendResponse) => {
  if (message?.type === "coach:start") {
    startCoach(message)
      .then(sendResponse)
      .catch((error) =>
        sendResponse({ ok: false, error: "failed", message: error.message })
      );
    return true;
  }

  if (message?.type === "coach:stop") {
    stopCoach()
      .then(sendResponse)
      .catch((error) =>
        sendResponse({ ok: false, error: "failed", message: error.message })
      );
    return true;
  }

  if (message?.type === "offscreen:stopped") {
    chrome.storage.session.remove(["token", "pendingStreamId", "pendingStreamAt"]).catch(() => {});
    chrome.storage.session.set({ running: false }).catch(() => {});
    chrome.offscreen.closeDocument().catch(() => {});
    return false;
  }

  if (message?.type === "coach:error") {
    chrome.storage.session
      .set({ running: false, lastError: message.error || "Audio capture stopped." })
      .catch(() => {});
    chrome.storage.session.remove("token").catch(() => {});
    chrome.offscreen.closeDocument().catch(() => {});
    return false;
  }

  return false;
});

chrome.action.onClicked.addListener((tab) => {
  if (!tab?.windowId) return;

  // Both APIs require a user gesture, so start them before any await.
  let panel;
  try {
    panel = chrome.sidePanel.open({ windowId: tab.windowId });
  } catch {
    panel = Promise.resolve();
  }
  Promise.resolve(panel).catch(() => {});

  // This is the canonical user-gesture path for tab capture in MV3: take the
  // stream ID in the service worker, then hand it to the offscreen document.
  let capture;
  try {
    capture = tab.id
      ? chrome.tabCapture.getMediaStreamId({ targetTabId: tab.id })
      : Promise.resolve("");
  } catch {
    capture = Promise.resolve("");
  }

  Promise.resolve(capture)
    .then(async (streamId) => {
      if (!streamId) return;
      const { running } = await chrome.storage.session.get("running");
      if (running) return;
      await chrome.storage.session.set({
        pendingStreamId: streamId,
        pendingStreamAt: Date.now(),
      });
    })
    .catch(() => {});
});

chrome.runtime.onInstalled.addListener(() => {
  getAppUrl().then((url) => {
    if (!url) chrome.runtime.openOptionsPage();
  });
});

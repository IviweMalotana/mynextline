"use strict";

const form = document.getElementById("form");
const input = document.getElementById("appUrl");
const status = document.getElementById("status");
const openApp = document.getElementById("openApp");
const micPermission = document.getElementById("micPermission");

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

function hostPattern(appUrl) {
  const url = new URL(appUrl);
  return `${url.protocol}//${url.hostname}/*`;
}

async function requestHostPermission(appUrl) {
  try {
    return await chrome.permissions.request({
      origins: [hostPattern(appUrl)],
    });
  } catch {
    return false;
  }
}

function setStatus(message, kind) {
  status.textContent = message || "";
  status.className = kind || "";
}

async function load() {
  const { appUrl } = await chrome.storage.sync.get("appUrl");
  if (appUrl) input.value = appUrl;
  input.focus();
  input.select();
}

form.addEventListener("submit", async (event) => {
  event.preventDefault();

  const appUrl = normalizeAppUrl(input.value);
  if (!appUrl) {
    setStatus(
      "Enter a valid https:// URL. http://localhost is allowed for development.",
      "error"
    );
    return;
  }

  const granted = await requestHostPermission(appUrl);
  if (!granted) {
    setStatus(
      "Chrome needs permission to access this server. Allow the prompt and try again.",
      "error"
    );
    return;
  }

  try {
    await chrome.storage.sync.set({ appUrl });
    input.value = appUrl;
    setStatus(
      "Saved. Open your call tab, then click the whatsmynextline toolbar icon.",
      "ok"
    );
  } catch {
    setStatus("Could not save the URL. Check Chrome sync and try again.", "error");
  }
});

micPermission.addEventListener("click", async () => {
  try {
    const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
    stream.getTracks().forEach((track) => track.stop());
    setStatus(
      "Microphone allowed. You can close this page and start coaching.",
      "ok"
    );
  } catch {
    setStatus(
      "Microphone permission was denied. Allow it for the extension in Chrome and try again.",
      "error"
    );
  }
});

openApp.addEventListener("click", async () => {
  const appUrl = normalizeAppUrl(input.value);
  if (!appUrl) {
    setStatus(
      "Enter a valid https:// URL. http://localhost is allowed for development.",
      "error"
    );
    return;
  }

  const granted = await requestHostPermission(appUrl);
  if (!granted) {
    setStatus(
      "Chrome needs permission to access this server. Allow the prompt and try again.",
      "error"
    );
    return;
  }

  try {
    await chrome.storage.sync.set({ appUrl });
    await chrome.tabs.create({ url: appUrl });
    setStatus("Opened whatsmynextline in a new tab.", "ok");
  } catch {
    setStatus("Could not open the app.", "error");
  }
});

load().catch(() => {
  setStatus("Could not read the saved settings.", "error");
});

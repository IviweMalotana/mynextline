/**
 * Records demo/ad.html frame by frame through the Chrome DevTools Protocol and
 * writes PNGs for ffmpeg. The animation is a pure function of time, so every
 * frame is deterministic and the output is crisp 1080p rather than a
 * screen capture.
 *
 *   node demo/record.mjs --fps 30 --out demo/frames
 */
import { spawn } from "node:child_process";
import { mkdir, rm, writeFile, access } from "node:fs/promises";
import { join, resolve } from "node:path";
import { setTimeout as sleep } from "node:timers/promises";

const args = process.argv.slice(2);
const arg = (name, fallback) => {
  const i = args.indexOf(`--${name}`);
  return i === -1 ? fallback : args[i + 1];
};

const FPS = Number(arg("fps", 30));
const OUT = resolve(arg("out", "demo/frames"));
const PORT = Number(arg("port", 9333));
const CHROME =
  arg("chrome", "C:/Program Files/Google/Chrome/Application/chrome.exe");
const PAGE = new URL("./ad.html", import.meta.url).href;

async function waitForJson(url, attempts = 60) {
  for (let i = 0; i < attempts; i += 1) {
    try {
      const res = await fetch(url);
      if (res.ok) return await res.json();
    } catch {
      // Chrome is still starting.
    }
    await sleep(250);
  }
  throw new Error(`Timed out waiting for ${url}`);
}

const profile = resolve("demo/.chrome-profile");
await rm(profile, { recursive: true, force: true });
await rm(OUT, { recursive: true, force: true });
await mkdir(OUT, { recursive: true });

// Windows keeps the profile locked for a moment after Chrome is killed.
async function removeProfile() {
  for (let i = 0; i < 12; i += 1) {
    try {
      await rm(profile, { recursive: true, force: true });
      return;
    } catch {
      await sleep(300);
    }
  }
}

const chrome = spawn(
  CHROME,
  [
    "--headless=new",
    `--remote-debugging-port=${PORT}`,
    "--hide-scrollbars",
    "--force-device-scale-factor=1.2",
    "--window-size=1600,900",
    "--no-first-run",
    "--no-default-browser-check",
    "--disable-extensions",
    "--disable-background-timer-throttling",
    "--disable-renderer-backgrounding",
    `--user-data-dir=${profile}`,
    "about:blank",
  ],
  { stdio: "ignore" }
);

let ws;
try {
  const version = await waitForJson(`http://127.0.0.1:${PORT}/json/version`);
  const list = await waitForJson(`http://127.0.0.1:${PORT}/json/list`);
  const page = list.find((target) => target.type === "page");
  if (!page) throw new Error("No page target from Chrome");

  ws = new WebSocket(page.webSocketDebuggerUrl);
  await new Promise((ok, fail) => {
    ws.addEventListener("open", ok, { once: true });
    ws.addEventListener("error", fail, { once: true });
  });

  let nextId = 1;
  const pending = new Map();
  ws.addEventListener("message", (event) => {
    const message = JSON.parse(String(event.data));
    if (message.id && pending.has(message.id)) {
      const { ok, fail } = pending.get(message.id);
      pending.delete(message.id);
      if (message.error) fail(new Error(message.error.message));
      else ok(message.result);
    }
  });

  const send = (method, params = {}) =>
    new Promise((ok, fail) => {
      const id = nextId++;
      pending.set(id, { ok, fail });
      ws.send(JSON.stringify({ id, method, params }));
    });

  await send("Page.enable");
  await send("Runtime.enable");
  await send("Emulation.setDeviceMetricsOverride", {
    width: 1600,
    height: 900,
    deviceScaleFactor: 1.2,
    mobile: false,
  });
  await send("Page.navigate", { url: PAGE });

  for (let i = 0; i < 80; i += 1) {
    const ready = await send("Runtime.evaluate", {
      expression: "Boolean(window.__ready)",
      returnByValue: true,
    });
    if (ready.result?.value) break;
    await sleep(100);
  }
  // Let the stylesheet settle before the first frame.
  await sleep(600);

  const duration = await send("Runtime.evaluate", {
    expression: "window.T ? window.T.total : 38",
    returnByValue: true,
  });
  const total = Number(duration.result?.value ?? 38);

  // --stills 1,5,12 renders individual moments so the design can be checked
  // before recording the whole thing.
  const stills = arg("stills", "");
  if (stills) {
    for (const value of stills.split(",")) {
      const t = Number(value);
      await send("Runtime.evaluate", {
        expression: `window.renderAt(${t})`,
        returnByValue: false,
      });
      const shot = await send("Page.captureScreenshot", {
        format: "png",
        fromSurface: true,
        captureBeyondViewport: false,
      });
      const file = join(OUT, `still_${String(t).replace(".", "_")}.png`);
      await writeFile(file, Buffer.from(shot.data, "base64"));
      console.log(`still ${t}s -> ${file}`);
    }
    console.log("stills done");
    ws.close();
    chrome.kill();
    await sleep(800);
    await removeProfile();
    process.exit(0);
  }

  const frames = Math.round(total * FPS);

  for (let frame = 0; frame < frames; frame += 1) {
    const t = frame / FPS;
    await send("Runtime.evaluate", {
      expression: `window.renderAt(${t.toFixed(4)})`,
      returnByValue: false,
    });
    const shot = await send("Page.captureScreenshot", {
      format: "png",
      fromSurface: true,
      captureBeyondViewport: false,
    });
    const file = join(OUT, `frame_${String(frame).padStart(5, "0")}.png`);
    await writeFile(file, Buffer.from(shot.data, "base64"));
    if (frame % 60 === 0) {
      console.log(`frame ${frame}/${frames} (${t.toFixed(1)}s)`);
    }
  }

  console.log(`captured ${frames} frames at ${FPS}fps -> ${OUT}`);
} finally {
  try {
    ws?.close();
  } catch {
    // ignore
  }
  chrome.kill();
  await sleep(800);
  await removeProfile();
}

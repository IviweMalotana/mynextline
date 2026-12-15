// @ts-nocheck
/**
 * Record the live whatsmynextline app being used, frame by frame.
 *
 * Drives the production site with Playwright over a real account:
 * upload a file, start a call, type what the client said, watch cues arrive,
 * end the call and land on the recap. Frames are grabbed over CDP at a fixed
 * cadence, then encoded and narrated with Piper.
 *
 * Run: npx tsx scripts/demo-in-use.ts
 */
import crypto from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import { createRequire } from "node:module";
import { spawnSync } from "node:child_process";

const requireFromLittleBa = createRequire(
  "C:/Users/Administrator/Documents/GitHub/mylittleba/package.json"
);
const { chromium } = requireFromLittleBa("playwright-core") as typeof import("playwright-core");

const BASE = "https://sales.bedifferentpackaging.com";
const EMAIL = "test@bedifferentpackaging.com";
const PASSWORD = "TestAccount2026!";
const FFMPEG = path.join(process.env.LOCALAPPDATA ?? "", "Temp", "opencode", "ffmpeg", "bin", "ffmpeg.exe");
const PIPER_DIR = "C:/Users/Administrator/Documents/GitHub/mylittleba/tmp/piper";
const OUT_DIR = path.join(process.cwd(), "tmp", "demo-video");
const FRAMES_DIR = path.join(OUT_DIR, "frames");
const VO_DIR = path.join(OUT_DIR, "vo");
const CHROME = "C:/Program Files/Google/Chrome/Application/chrome.exe";

const CURSOR = String.raw`(() => {
  const install = () => {
    if (document.getElementById("__c")) return;
    const c = document.createElement("div");
    c.id = "__c";
    c.innerHTML = '<svg width="22" height="22" viewBox="0 0 24 24"><path d="M4 2 L4 20 L9.4 15 L12.6 21.6 L15.8 20.1 L12.6 13.6 L19.4 13.4 Z" fill="#111" stroke="#fff" stroke-width="1.6" stroke-linejoin="round"/></svg>';
    c.style.cssText = "position:fixed;left:0;top:0;width:22px;height:22px;z-index:2147483647;pointer-events:none;transform:translate(-80px,-80px);filter:drop-shadow(0 2px 3px rgba(0,0,0,.35));";
    document.body.appendChild(c);
    let bx = 720, by = 430, phase = 0;
    window.addEventListener("mousemove", (e) => { bx = e.clientX - 2; by = e.clientY - 2; }, true);
    setInterval(() => {
      phase += 0.14;
      c.style.transform = "translate(" + (bx + Math.sin(phase) * 1.7) + "px," + (by + Math.cos(phase * 0.8) * 1.2) + "px)";
    }, 90);
    window.addEventListener("mousedown", (e) => {
      const r = document.createElement("div");
      r.style.cssText = "position:fixed;left:" + (e.clientX - 20) + "px;top:" + (e.clientY - 20) + "px;width:40px;height:40px;border-radius:50%;z-index:2147483646;pointer-events:none;border:2px solid rgba(200,169,106,.95);";
      document.body.appendChild(r);
      r.animate([{ transform: "scale(.25)", opacity: 1 }, { transform: "scale(1.5)", opacity: 0 }], { duration: 520, easing: "ease-out" }).addEventListener("finish", () => r.remove());
    }, true);
  };
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", install); else install();
})();`;

let cursor = { x: 720, y: 430 };
let page;
let startedAt = 0;
const marks: Array<{ at: number; text: string }> = [];

async function moveTo(x, y, ms = 420) {
  const steps = Math.max(8, Math.round(ms / 16));
  const from = { ...cursor };
  for (let i = 1; i <= steps; i += 1) {
    const t = i / steps;
    const e = t < 0.5 ? 2 * t * t : 1 - Math.pow(-2 * t + 2, 2) / 2;
    await page.mouse.move(from.x + (x - from.x) * e, from.y + (y - from.y) * e);
    await page.waitForTimeout(16);
  }
  cursor = { x, y };
}

async function click(locator, travel = 420) {
  await locator.scrollIntoViewIfNeeded();
  const box = await locator.boundingBox();
  if (!box) throw new Error("target has no box");
  await moveTo(box.x + box.width / 2, box.y + box.height / 2, travel);
  await page.waitForTimeout(160);
  await page.mouse.down();
  await page.waitForTimeout(70);
  await page.mouse.up();
  await page.waitForTimeout(500);
}

async function type(locator, text, delay = 26) {
  await click(locator);
  await page.waitForTimeout(200);
  await page.keyboard.type(text, { delay });
}

function mark(text) {
  marks.push({ at: Date.now() - startedAt, text });
}

async function voice(text, file) {
  const result = spawnSync(
    path.join(PIPER_DIR, "piper.exe"),
    ["--model", path.join(PIPER_DIR, "en_US-lessac-medium.onnx"), "--output_file", file, "--length_scale", "1.1", "--noise_scale", "0.62", "--noise_w", "0.8", "--sentence_silence", "0.25"],
    { input: text, encoding: "utf8" }
  );
  if (result.status !== 0 || !fs.existsSync(file)) throw new Error(`piper failed: ${result.stderr}`);
  const probe = spawnSync(
    path.join(path.dirname(FFMPEG), "ffprobe.exe"),
    ["-v", "error", "-show_entries", "format=duration", "-of", "default=nw=1:nk=1", file],
    { encoding: "utf8" }
  );
  return Math.round(parseFloat(probe.stdout.trim()) * 1000);
}

async function main() {
  fs.rmSync(FRAMES_DIR, { recursive: true, force: true });
  fs.rmSync(VO_DIR, { recursive: true, force: true });
  fs.mkdirSync(FRAMES_DIR, { recursive: true });
  fs.mkdirSync(VO_DIR, { recursive: true });

  const pricingFile = path.join(OUT_DIR, "meridian-pricing.txt");
  fs.writeFileSync(
    pricingFile,
    [
      "Meridian Cover — broker pricing and claims facts (2026)",
      "",
      "Cover levels: Essential, Plus, Complete.",
      "Fifteen percent below the incumbent's premium on like-for-like cover is within our authority.",
      "Claims: our target settlement is five working days. The incumbent's last claim took nine weeks.",
      "Trial: a two-week pilot is available on any cover level.",
    ].join("\n"),
    "utf8"
  );

  const browser = await chromium.launch({ executablePath: CHROME, headless: true, args: ["--no-sandbox", "--hide-scrollbars"] });
  const auth = await browser.newContext({ viewport: { width: 1440, height: 900 } });
  const login = await auth.newPage();
  await login.goto(`${BASE}/login`, { waitUntil: "domcontentloaded" });
  await login.fill('input[name="email"]', EMAIL);
  await login.fill('input[name="password"]', PASSWORD);
  await Promise.all([
    login.waitForURL(/\/app/, { timeout: 25000 }),
    login.click('button[type="submit"]'),
  ]);
  const storage = await auth.storageState();
  await auth.close();

  const context = await browser.newContext({ viewport: { width: 1440, height: 900 }, storageState: storage });
  await context.addInitScript({ content: CURSOR });
  page = await context.newPage();
  const cdp = await context.newCDPSession(page);

  await page.goto(`${BASE}/app/documents`, { waitUntil: "domcontentloaded" });
  await page.waitForTimeout(1000);
  await page.mouse.move(720, 430);
  await page.waitForTimeout(300);

  let frame = 0;
  let running = true;
  startedAt = Date.now();
  const tick = async () => {
    if (!running) return;
    const began = Date.now();
    try {
      const shot = await cdp.send("Page.captureScreenshot", { format: "jpeg", quality: 82, fromSurface: true, captureBeyondViewport: false });
      fs.writeFileSync(path.join(FRAMES_DIR, `frame_${String(frame).padStart(5, "0")}.jpg`), Buffer.from(shot.data, "base64"));
      frame += 1;
    } catch {}
    if (running) setTimeout(() => void tick(), Math.max(0, 90 - (Date.now() - began)));
  };
  void tick();

  // 1. Upload what we sell
  mark("Upload what you sell. The coach reads it before the call.");
  const fileInput = page.locator('input[type="file"]');
  await fileInput.setInputFiles(pricingFile);
  await page.waitForTimeout(400);
  await click(page.getByRole("button", { name: /Upload and index/i }));
  await page.getByText(/Indexed/i).first().waitFor({ timeout: 30000 });
  await page.waitForTimeout(1800);

  // 2. Start a call
  mark("Start the call. Type what the client says, and the coach answers from your files.");
  await click(page.locator('a.sidebar-item[href="/app/coach"]').first());
  await page.waitForURL(/\/app\/coach/, { timeout: 20000 });
  await page.getByLabel(/Call title/i).waitFor();
  await page.waitForTimeout(500);
  await type(page.locator("#customerName"), "Meridian Cover");
  await type(page.locator("#title"), "Renewal review");
  await click(page.getByRole("button", { name: /Start coaching/i }));
  await page.waitForURL(/\/app\/coach\/[a-z0-9]+/i, { timeout: 20000 });
  await page.waitForTimeout(1200);

  // 3. Client line 1 -> cue
  mark("The client says the premium is steep. The cue is ready to say, grounded in the file.");
  const input = page.locator("form.coach-type input").first();
  await type(input, "Honestly, the premium feels steep compared to what we pay now.");
  await click(page.getByRole("button", { name: /Coach this/i }));
  await page.locator("article.cue").first().waitFor({ timeout: 30000 });
  await page.waitForTimeout(2600);

  // 4. Client line 2 -> cue
  await type(page.locator("form.coach-type input").first(), "Mostly our current broker. They're about fifteen percent cheaper.");
  await click(page.getByRole("button", { name: /Coach this/i }));
  await page.waitForFunction(() => document.querySelectorAll("article.cue").length >= 2, { timeout: 30000 });
  await page.waitForTimeout(2800);

  // 5. End the call and land on the recap
  mark("End the call. The recap writes itself: summary, objections, next steps.");
  await click(page.getByRole("button", { name: /^End call$/ }));
  await page.waitForURL(/\/app\/sessions\//, { timeout: 30000 });
  for (let attempt = 0; attempt < 8; attempt += 1) {
    if ((await page.locator("text=Recap").count()) > 0) break;
    await page.waitForTimeout(1500);
    await page.reload({ waitUntil: "domcontentloaded" });
  }
  await page.waitForTimeout(2500);

  // 6. End card
  mark("whatsmynextline. Free to use.");
  await page.evaluate(() => {
    if (!document.getElementById("demo-card-style")) {
      const style = document.createElement("style");
      style.id = "demo-card-style";
      style.textContent = "@keyframes demoCardDrift { from { transform: scale(1) } to { transform: scale(1.035) } }";
      document.head.appendChild(style);
    }
    const card = document.createElement("div");
    card.style.cssText = "position:fixed;inset:0;z-index:2147483645;background:#0f0f0f;color:#fff;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:16px;font-family:ui-sans-serif,system-ui,-apple-system,'Segoe UI',sans-serif;text-align:center;padding:0 80px;animation:demoCardDrift 8s linear forwards;";
    card.innerHTML = '<div style="font-size:40px;font-weight:650;letter-spacing:-.03em">Never lose the next line.</div><div style="font-size:18px;color:#bdbdbd;max-width:620px">Brief in. Cues out. Recap after. Free to use.</div><div style="margin-top:10px;font-size:12px;letter-spacing:.34em;text-transform:uppercase;color:#c8a96a">whatsmynextline</div>';
    document.body.appendChild(card);
  });
  await page.waitForTimeout(4200);

  running = false;
  const wallMs = Date.now() - startedAt;
  await page.waitForTimeout(200);
  await context.close();
  await browser.close();

  // Voiceover
  const voFiles = [];
  for (let i = 0; i < marks.length; i += 1) {
    const file = path.join(VO_DIR, `${i}.wav`);
    const durationMs = await voice(marks[i].text, file);
    voFiles.push({ file, startMs: marks[i].at, durationMs });
    console.log(`vo ${i}: ${durationMs}ms @ ${marks[i].at}ms`);
  }

  // Encode video
  const fps = Math.max(6, Math.min(30, frame / (wallMs / 1000)));
  const silent = path.join(OUT_DIR, "in-use-silent.mp4");
  const encode = spawnSync(
    FFMPEG,
    ["-y", "-framerate", fps.toFixed(3), "-i", path.join(FRAMES_DIR, "frame_%05d.jpg"), "-vf", "noise=alls=4:allf=t+u", "-c:v", "libx264", "-preset", "medium", "-crf", "20", "-pix_fmt", "yuv420p", "-movflags", "+faststart", silent],
    { encoding: "utf8" }
  );
  if (encode.status !== 0) throw new Error(encode.stderr.slice(-600));
  console.log(`video: ${frame} frames, ${fps.toFixed(2)} fps, ${(wallMs / 1000).toFixed(1)}s`);

  // Mux narration
  const args = ["-y", "-i", silent];
  for (const vo of voFiles) args.push("-i", vo.file);
  const filters = voFiles.map((vo, i) => `[${i + 1}:a]aformat=sample_rates=48000:channel_layouts=mono,adelay=${vo.startMs}|${vo.startMs}[a${i}]`);
  const mix = voFiles.map((_, i) => `[a${i}]`).join("");
  filters.push(`${mix}amix=inputs=${voFiles.length}:normalize=0[m]`);
  filters.push("[m]highpass=f=85,lowpass=f=10500,acompressor=threshold=-20dB:ratio=2.5:attack=8:release=180,aresample=48000,loudnorm=I=-16:TP=-1.5:LRA=11[a]");
  const voiced = path.join(OUT_DIR, "whatsmynextline-in-use.mp4");
  const mux = spawnSync(
    FFMPEG,
    [...args, "-filter_complex", filters.join(";"), "-map", "0:v", "-map", "[a]", "-c:v", "copy", "-c:a", "aac", "-b:a", "160k", "-shortest", "-movflags", "+faststart", voiced],
    { encoding: "utf8" }
  );
  if (mux.status !== 0) {
    console.warn("mux failed", mux.stderr.slice(-500));
    fs.copyFileSync(silent, voiced);
  }
  console.log("done:", voiced);
}

main().catch((error) => {
  console.error(error);
  process.exit(1);
});

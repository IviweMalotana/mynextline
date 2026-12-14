"use strict";

const {
  app,
  BrowserWindow,
  Menu,
  dialog,
  ipcMain,
  safeStorage,
  session,
  shell,
} = require("electron");
const { spawn } = require("node:child_process");
const crypto = require("node:crypto");
const fs = require("node:fs");
const net = require("node:net");
const path = require("node:path");

const APP_NAME = "whatsmynextline";
const APP_ID = "com.salesassist.desktop";
const DEV_URL = "http://localhost:3000";

// A paying customer should not have to bring Deepgram or model keys. Packaged
// builds open the hosted service and sign in; local mode stays available from
// the File menu for anyone who wants to run against their own keys.
const HOSTED_URL =
  process.env.SALES_ASSIST_HOSTED_URL || "https://sales.bedifferentpackaging.com";
const DEFAULT_PORT = 43123;

app.setName(APP_NAME);
if (process.platform === "win32") app.setAppUserModelId(APP_ID);

let mainWindow = null;
let setupWindow = null;
let serverProcess = null;
let serverLog = null;
let currentAppUrl = "";
let currentMode = "local";
let loadErrorVisible = false;
let crashDialogVisible = false;
let isQuitting = false;
let shutdownStarted = false;
let stoppingServer = false;
let startingLocal = false;

function readJson(file) {
  try {
    return JSON.parse(fs.readFileSync(file, "utf8"));
  } catch {
    return null;
  }
}

function configPath() {
  return path.join(app.getPath("userData"), "config.json");
}

function readConfig() {
  return readJson(configPath()) || {};
}

function writeConfig(config) {
  const file = configPath();
  fs.mkdirSync(path.dirname(file), { recursive: true });
  fs.writeFileSync(file, `${JSON.stringify(config, null, 2)}\n`, "utf8");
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

function resolveMode() {
  const config = readConfig();

  const envUrl = normalizeAppUrl(process.env.SALES_ASSIST_URL);
  if (envUrl) return { mode: "remote", appUrl: envUrl, config };

  const configUrl = normalizeAppUrl(config.appUrl);
  if (config.mode === "remote" && configUrl) {
    return { mode: "remote", appUrl: configUrl, config };
  }
  if (!config.mode && configUrl) {
    return { mode: "remote", appUrl: configUrl, config };
  }

  if (process.env.SALES_ASSIST_LOCAL === "1") {
    return { mode: "local", config };
  }

  // A saved choice wins over the packaged default: "Use this PC" writes
  // mode: "local" and must keep working on the next launch.
  if (config.mode === "local") {
    return { mode: "local", config };
  }

  if (!app.isPackaged) {
    return { mode: "remote", appUrl: DEV_URL, config };
  }

  return { mode: "remote", appUrl: HOSTED_URL, config };
}

function serverRoot() {
  return app.isPackaged
    ? path.join(process.resourcesPath, "server")
    : path.join(__dirname, "..", "server");
}

function databasePath() {
  return path.join(app.getPath("userData"), "whatsmynextline.db");
}

function logPath() {
  return path.join(app.getPath("userData"), "server.log");
}

function ensureServerLog() {
  if (!serverLog) {
    serverLog = fs.createWriteStream(logPath(), { flags: "a" });
  }
  return serverLog;
}

function encryptSecret(value) {
  if (!value) return "";
  if (!safeStorage.isEncryptionAvailable()) {
    throw new Error(
      "Windows secure storage (DPAPI) is unavailable, so API keys cannot be saved safely. Unlock the user profile or run as the signed-in user."
    );
  }
  try {
    return `enc:${safeStorage.encryptString(value).toString("base64")}`;
  } catch {
    throw new Error(
      "Windows secure storage refused to encrypt the API keys, so they were not saved."
    );
  }
}

function decryptSecret(value) {
  if (typeof value !== "string" || !value) return "";
  if (value.startsWith("enc:")) {
    try {
      return safeStorage.decryptString(Buffer.from(value.slice(4), "base64"));
    } catch {
      return "";
    }
  }
  if (value.startsWith("plain:")) return value.slice(6);
  return value;
}

function keysFromConfig(config) {
  const keys = config.keys || {};
  return {
    deepgram: decryptSecret(keys.deepgram),
    deepseek: decryptSecret(keys.deepseek),
    anthropic: decryptSecret(keys.anthropic),
  };
}

function isPortFree(port) {
  return new Promise((resolve) => {
    const probe = net.createServer();
    probe.once("error", () => resolve(false));
    probe.once("listening", () => probe.close(() => resolve(true)));
    probe.listen(port, "127.0.0.1");
  });
}

async function findFreePort(start) {
  for (let port = start; port < start + 20; port++) {
    if (await isPortFree(port)) return port;
  }
  throw new Error(`No free local port between ${start} and ${start + 19}.`);
}

async function waitForLocalServer(url, child, timeoutMs) {
  const deadline = Date.now() + timeoutMs;

  while (Date.now() < deadline) {
    if (child.exitCode !== null) {
      throw new Error(
        `The local server exited with code ${child.exitCode}. See ${logPath()}.`
      );
    }

    try {
      const response = await fetch(`${url}/login`, {
        signal: AbortSignal.timeout(1500),
      });
      if (response.ok) return;
    } catch {
      /* not ready yet */
    }

    await new Promise((resolve) => setTimeout(resolve, 300));
  }

  throw new Error(
    `The local server did not start within 30 seconds. See ${logPath()}.`
  );
}

async function startLocalServer(config) {
  if (startingLocal) return startingLocal;
  if (serverProcess) return { url: currentAppUrl };

  startingLocal = true;

  try {
    const root = serverRoot();
    const serverEntry = path.join(root, "server.js");
    if (!fs.existsSync(serverEntry)) {
      throw new Error(
        `The local server bundle is missing. Rebuild the desktop app with npm run desktop:dist.\nExpected: ${root}`
      );
    }

    const db = databasePath();
    if (!fs.existsSync(db)) {
      const template = path.join(root, "template.db");
      if (!fs.existsSync(template)) {
        throw new Error(
          `The local database template is missing. Rebuild the desktop app.\nExpected: ${template}`
        );
      }
      fs.copyFileSync(template, db);
    }

    if (!config.authSecret) {
      config.authSecret = crypto.randomBytes(32).toString("hex");
      writeConfig(config);
    }

    const port = await findFreePort(Number(config.port) || DEFAULT_PORT);
    if (Number(config.port) !== port) {
      config.port = port;
      writeConfig(config);
    }

    const keys = keysFromConfig(config);
    const url = `http://127.0.0.1:${port}`;
    const log = ensureServerLog();
    log.write(
      `\n=== ${new Date().toISOString()} starting ${APP_NAME} ${app.getVersion()} on ${url} ===\n`
    );

    const serverEnv = {
      ...process.env,
      ELECTRON_RUN_AS_NODE: "1",
      NODE_ENV: "production",
      HOSTNAME: "127.0.0.1",
      PORT: String(port),
      DATABASE_URL: `file:${db.replace(/\\/g, "/")}`,
      AUTH_SECRET: config.authSecret,
      APP_URL: url,
      COOKIE_SECURE: "false",
      DEEPGRAM_API_KEY: keys.deepgram,
      DEEPSEEK_API_KEY: keys.deepseek,
      ANTHROPIC_API_KEY: keys.anthropic,
      DEEPGRAM_MODEL: config.deepgramModel || "nova-3",
      DEEPSEEK_MODEL: config.deepseekModel || "deepseek-flash",
      NEXT_TELEMETRY_DISABLED: "1",
      PRISMA_HIDE_UPDATE_MESSAGE: "1",
      // The local edition is effectively unlimited. The hosted plans keep
      // their real limits.
      LOCAL_EDITION: "1",
      TRIAL_DAYS: "36500",
      TRIAL_MINUTES: "1000000",
      TRIAL_DOCS: "10000",
    };

    const child = spawn(process.execPath, [serverEntry], {
      cwd: root,
      env: serverEnv,
      windowsHide: true,
      stdio: ["ignore", "pipe", "pipe"],
    });

    child.stdout.pipe(log, { end: false });
    child.stderr.pipe(log, { end: false });

    child.on("exit", (code, signal) => {
      log.write(
        `\n=== ${new Date().toISOString()} server exited code=${code} signal=${signal} ===\n`
      );
      if (serverProcess === child) {
        serverProcess = null;
        if (!isQuitting && !stoppingServer && !startingLocal) {
          handleServerExit(code, signal);
        }
      }
    });

    serverProcess = child;
    currentAppUrl = url;
    currentMode = "local";

    try {
      await waitForLocalServer(url, child, 30_000);
    } catch (error) {
      try {
        child.kill();
      } catch {
        /* already gone */
      }
      if (serverProcess === child) serverProcess = null;
      throw error;
    }

    return { url };
  } finally {
    startingLocal = false;
  }
}

async function stopLocalServer() {
  const child = serverProcess;
  serverProcess = null;
  if (!child) return;

  stoppingServer = true;

  await new Promise((resolve) => {
    let done = false;
    const finish = () => {
      if (done) return;
      done = true;
      resolve();
    };

    child.once("exit", finish);

    if (process.platform === "win32") {
      const killer = spawn(
        "taskkill.exe",
        ["/PID", String(child.pid), "/T", "/F"],
        { windowsHide: true, stdio: "ignore" }
      );
      killer.on("error", finish);
    } else {
      try {
        child.kill();
      } catch {
        finish();
      }
    }

    setTimeout(finish, 2500);
  });

  stoppingServer = false;
}

function killServerNow() {
  const child = serverProcess;
  serverProcess = null;
  if (!child) return;
  try {
    if (process.platform === "win32") {
      spawn("taskkill.exe", ["/PID", String(child.pid), "/T", "/F"], {
        windowsHide: true,
        stdio: "ignore",
      });
    } else {
      child.kill();
    }
  } catch {
    /* best effort on quit */
  }
}

function handleServerExit(code, signal) {
  if (isQuitting) return;

  const detail = [
    `Exit code: ${code ?? "unknown"}${signal ? ` (${signal})` : ""}`,
    `Log: ${logPath()}`,
  ].join("\n");

  const options = {
    type: "error",
    title: APP_NAME,
    message: "The local whatsmynextline server stopped.",
    detail,
    buttons: ["Restart", "Open log", "Quit"],
    defaultId: 0,
    cancelId: 2,
    noLink: true,
  };

  const response =
    mainWindow && !mainWindow.isDestroyed()
      ? dialog.showMessageBoxSync(mainWindow, options)
      : dialog.showMessageBoxSync(options);

  if (response === 0) {
    void (async () => {
      try {
        const { url } = await startLocalServer(readConfig());
        if (mainWindow && !mainWindow.isDestroyed()) {
          mainWindow.loadURL(url);
          mainWindow.show();
        } else {
          createMainWindow(url);
        }
      } catch (error) {
        showStartupError(error);
      }
    })();
  } else if (response === 1) {
    shell.openPath(logPath());
  } else {
    app.quit();
  }
}

function showStartupError(error) {
  const options = {
    type: "error",
    title: APP_NAME,
    message: "whatsmynextline could not start.",
    detail: `${error.message}\n\nLog: ${logPath()}`,
    buttons: ["Open settings", "Open log", "Quit"],
    defaultId: 0,
    cancelId: 2,
    noLink: true,
  };

  const response =
    mainWindow && !mainWindow.isDestroyed()
      ? dialog.showMessageBoxSync(mainWindow, options)
      : dialog.showMessageBoxSync(options);

  if (response === 0) createSetupWindow({ firstRun: true });
  else if (response === 1) shell.openPath(logPath());
  else app.quit();
}

function isTrustedUrl(value) {
  if (!currentAppUrl) return false;
  try {
    return new URL(value).origin === new URL(currentAppUrl).origin;
  } catch {
    return false;
  }
}

function showAbout() {
  const options = {
    type: "info",
    title: `About ${APP_NAME}`,
    message: APP_NAME,
    detail: [
      `Version: ${app.getVersion()}`,
      `Electron: ${process.versions.electron}`,
      `Mode: ${currentMode}`,
      `Server: ${currentAppUrl || "not started"}`,
      `Data: ${app.getPath("userData")}`,
      `Log: ${logPath()}`,
    ].join("\n"),
    buttons: ["OK"],
    noLink: true,
  };

  if (mainWindow && !mainWindow.isDestroyed()) {
    dialog.showMessageBox(mainWindow, options);
  } else {
    dialog.showMessageBox(options);
  }
}

async function showLoadError(targetUrl, description) {
  if (isQuitting || loadErrorVisible) return;
  loadErrorVisible = true;

  if (mainWindow && !mainWindow.isDestroyed() && !mainWindow.isVisible()) {
    if (mainWindow.isMinimized()) mainWindow.restore();
    mainWindow.show();
  }

  const local = currentMode === "local";
  const options = {
    type: "error",
    title: `Cannot reach ${APP_NAME}`,
    message: "The whatsmynextline window could not load.",
    detail: `${targetUrl}\n\n${description}\n\nLog: ${logPath()}`,
    buttons: local
      ? ["Retry", "Open server log", "Open settings", "Quit"]
      : ["Retry", "Quit"],
    defaultId: 0,
    cancelId: local ? 3 : 1,
    noLink: true,
  };

  const result =
    mainWindow && !mainWindow.isDestroyed()
      ? await dialog.showMessageBox(mainWindow, options)
      : await dialog.showMessageBox(options);

  loadErrorVisible = false;

  if (result.response === 0) {
    if (mainWindow && !mainWindow.isDestroyed()) mainWindow.reload();
  } else if (local && result.response === 1) {
    shell.openPath(logPath());
  } else if (local && result.response === 2) {
    createSetupWindow({
      parent: mainWindow && !mainWindow.isDestroyed() ? mainWindow : null,
    });
  } else {
    app.quit();
  }
}

function createMainWindow(targetUrl) {
  if (mainWindow && !mainWindow.isDestroyed()) {
    mainWindow.loadURL(targetUrl);
    if (mainWindow.isMinimized()) mainWindow.restore();
    mainWindow.show();
    mainWindow.focus();
    return mainWindow;
  }

  mainWindow = new BrowserWindow({
    width: 1360,
    height: 900,
    minWidth: 1024,
    minHeight: 680,
    title: APP_NAME,
    backgroundColor: "#101114",
    show: false,
    webPreferences: {
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true,
    },
  });

  mainWindow.once("ready-to-show", () => {
    if (mainWindow) mainWindow.show();
  });

  mainWindow.on("closed", () => {
    mainWindow = null;
  });

  mainWindow.webContents.setWindowOpenHandler(({ url }) => {
    if (/^(https?:|mailto:|tel:)/i.test(url)) shell.openExternal(url);
    return { action: "deny" };
  });

  mainWindow.webContents.on("will-navigate", (event, url) => {
    if (/^about:blank/i.test(url)) return;

    // In local mode the window is a single-origin app. Do not let a link turn
    // it into an arbitrary browser that still has the app's session; send
    // anything off-origin to the real browser instead.
    if (currentMode === "local" && !isTrustedUrl(url)) {
      event.preventDefault();
      if (/^(https?|mailto|tel):/i.test(url)) shell.openExternal(url);
      return;
    }

    if (/^https:/i.test(url)) return;

    if (/^http:/i.test(url)) {
      try {
        const host = new URL(url).hostname;
        if (["localhost", "127.0.0.1", "::1", "[::1]"].includes(host)) return;
      } catch {
        /* block below */
      }
      event.preventDefault();
      shell.openExternal(url);
      return;
    }

    event.preventDefault();
    if (/^(mailto:|tel:)/i.test(url)) shell.openExternal(url);
  });

  mainWindow.webContents.on("will-redirect", (event, url) => {
    if (currentMode === "local" && !isTrustedUrl(url)) {
      event.preventDefault();
      if (/^https?:/i.test(url)) shell.openExternal(url);
    }
  });

  mainWindow.webContents.on("will-attach-webview", (event) => {
    event.preventDefault();
  });

  mainWindow.webContents.on("render-process-gone", async () => {
    if (isQuitting || crashDialogVisible) return;
    crashDialogVisible = true;

    const options = {
      type: "error",
      title: APP_NAME,
      message: "The whatsmynextline window stopped unexpectedly.",
      buttons: ["Reload", "Quit"],
      defaultId: 0,
      cancelId: 1,
      noLink: true,
    };

    const result =
      mainWindow && !mainWindow.isDestroyed()
        ? await dialog.showMessageBox(mainWindow, options)
        : await dialog.showMessageBox(options);

    crashDialogVisible = false;

    if (result.response === 0) {
      if (mainWindow && !mainWindow.isDestroyed()) mainWindow.reload();
    } else {
      app.quit();
    }
  });

  mainWindow.webContents.on(
    "did-fail-load",
    (_event, errorCode, errorDescription, validatedURL, isMainFrame) => {
      if (!isMainFrame || errorCode === -3 || isQuitting) return;
      void showLoadError(validatedURL || targetUrl, errorDescription);
    }
  );

  mainWindow.loadURL(targetUrl);
  return mainWindow;
}

function createSetupWindow({ parent = null, firstRun = false } = {}) {
  if (setupWindow && !setupWindow.isDestroyed()) {
    setupWindow.show();
    setupWindow.focus();
    return setupWindow;
  }

  const hasParent = parent && !parent.isDestroyed();

  setupWindow = new BrowserWindow({
    width: 720,
    height: 700,
    resizable: false,
    minimizable: false,
    maximizable: false,
    title: firstRun ? `Set up ${APP_NAME}` : `${APP_NAME} settings`,
    parent: hasParent ? parent : undefined,
    modal: Boolean(hasParent),
    show: false,
    backgroundColor: "#101114",
    webPreferences: {
      preload: path.join(__dirname, "preload-setup.js"),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true,
    },
  });

  setupWindow.setMenuBarVisibility(false);
  setupWindow.loadFile(path.join(__dirname, "setup.html"), {
    query: { firstRun: firstRun ? "1" : "0" },
  });

  setupWindow.once("ready-to-show", () => {
    if (setupWindow) setupWindow.show();
  });

  setupWindow.on("closed", () => {
    setupWindow = null;
  });

  return setupWindow;
}

function configurePermissions() {
  const ses = session.defaultSession;

  ses.setPermissionRequestHandler((webContents, permission, callback, details) => {
    if (permission !== "media") return callback(false);

    const requestingUrl =
      details?.requestingUrl || webContents?.getURL() || "";
    if (!isTrustedUrl(requestingUrl)) return callback(false);

    const mediaTypes = Array.isArray(details?.mediaTypes)
      ? details.mediaTypes
      : [];
    const wantsAudio = mediaTypes.length === 0 || mediaTypes.includes("audio");
    const wantsVideo = mediaTypes.includes("video");

    callback(wantsAudio && !wantsVideo);
  });

  ses.setPermissionCheckHandler((_webContents, permission, requestingOrigin) => {
    if (permission !== "media") return false;
    return isTrustedUrl(requestingOrigin);
  });
}

function configureDownloads() {
  session.defaultSession.on("will-download", (_event, item) => {
    const filename = path.basename(
      item.getFilename() || "whatsmynextline-download"
    );
    const options = {
      defaultPath: path.join(app.getPath("downloads"), filename),
    };

    const target =
      mainWindow && !mainWindow.isDestroyed()
        ? dialog.showSaveDialogSync(mainWindow, options)
        : dialog.showSaveDialogSync(options);

    if (!target) {
      item.cancel();
      return;
    }

    item.setSavePath(target);
  });
}

function buildMenu() {
  const isMac = process.platform === "darwin";
  const local = currentMode === "local";

  const fileMenu = [
    {
      label: "Open in browser",
      click: () => {
        if (currentAppUrl) shell.openExternal(currentAppUrl);
      },
    },
    ...(local
      ? [
          {
            label: "Settings...",
            click: () =>
              createSetupWindow({
                parent:
                  mainWindow && !mainWindow.isDestroyed() ? mainWindow : null,
              }),
          },
          {
            label: "Open server log",
            click: () => shell.openPath(logPath()),
          },
          {
            label: "Use the hosted service",
            click: () => {
              const config = readConfig();
              writeConfig({ ...config, mode: "remote" });
              app.relaunch();
              app.exit(0);
            },
          },
        ]
      : app.isPackaged
        ? [
            {
              label: "Use this PC (local mode)...",
              click: () => createSetupWindow({ firstRun: true }),
            },
          ]
        : []),
    { type: "separator" },
    isMac ? { role: "close" } : { role: "quit" },
  ];

  const template = [
    ...(isMac ? [{ role: "appMenu" }] : []),
    {
      label: "File",
      submenu: fileMenu,
    },
    { role: "editMenu" },
    {
      label: "View",
      submenu: [
        {
          label: "Back",
          accelerator: "Alt+Left",
          click: () => {
            if (
              mainWindow &&
              !mainWindow.isDestroyed() &&
              mainWindow.webContents.navigationHistory.canGoBack()
            ) {
              mainWindow.webContents.navigationHistory.goBack();
            }
          },
        },
        {
          label: "Forward",
          accelerator: "Alt+Right",
          click: () => {
            if (
              mainWindow &&
              !mainWindow.isDestroyed() &&
              mainWindow.webContents.navigationHistory.canGoForward()
            ) {
              mainWindow.webContents.navigationHistory.goForward();
            }
          },
        },
        { type: "separator" },
        { role: "reload" },
        { role: "forceReload" },
        ...(app.isPackaged ? [] : [{ role: "toggleDevTools" }]),
        { type: "separator" },
        { role: "resetZoom" },
        { role: "zoomIn" },
        { role: "zoomOut" },
        { type: "separator" },
        { role: "togglefullscreen" },
      ],
    },
    {
      role: "help",
      submenu: [{ label: `About ${APP_NAME}`, click: showAbout }],
    },
  ];

  Menu.setApplicationMenu(Menu.buildFromTemplate(template));
}

ipcMain.handle("config:get", () => {
  const config = readConfig();
  const keys = keysFromConfig(config);
  return {
    deepgramKey: keys.deepgram,
    deepseekKey: keys.deepseek,
    anthropicKey: keys.anthropic,
    setupComplete: Boolean(config.setupComplete),
  };
});

ipcMain.handle("config:save", (_event, values) => {
  try {
    const config = readConfig();
    const clean = (value) =>
      typeof value === "string" ? value.trim() : "";

    const next = {
      ...config,
      mode: "local",
      setupComplete: true,
      keys: {
        deepgram: encryptSecret(clean(values?.deepgramKey)),
        deepseek: encryptSecret(clean(values?.deepseekKey)),
        anthropic: encryptSecret(clean(values?.anthropicKey)),
      },
      authSecret:
        config.authSecret || crypto.randomBytes(32).toString("hex"),
    };

    delete next.appUrl;
    writeConfig(next);
    return { ok: true };
  } catch (error) {
    return { ok: false, error: `Could not save settings: ${error.message}` };
  }
});

ipcMain.handle("setup:done", async () => {
  try {
    const config = readConfig();

    // Settings can change API keys at runtime; the Next server reads them from
    // its environment, so it has to be restarted to pick them up.
    if (serverProcess) await stopLocalServer();

    const { url } = await startLocalServer(config);

    if (mainWindow && !mainWindow.isDestroyed()) {
      mainWindow.loadURL(url);
      if (mainWindow.isMinimized()) mainWindow.restore();
      mainWindow.show();
      mainWindow.focus();
    } else {
      createMainWindow(url);
    }

    if (setupWindow && !setupWindow.isDestroyed()) setupWindow.close();
    return { ok: true, url };
  } catch (error) {
    return { ok: false, error: error.message };
  }
});

ipcMain.handle("setup:open-log", async () => {
  await shell.openPath(logPath());
  return { ok: true };
});

ipcMain.handle("app:quit", () => app.quit());

const hasSingleInstanceLock = app.requestSingleInstanceLock();

if (!hasSingleInstanceLock) {
  app.quit();
} else {
  app.on("before-quit", (event) => {
    if (shutdownStarted) return;
    shutdownStarted = true;
    isQuitting = true;

    // Let the child server exit before the app does, so the SQLite file is not
    // left locked. stopLocalServer has its own timeout.
    event.preventDefault();
    void stopLocalServer().finally(() => {
      killServerNow();
      serverLog?.end();
      app.quit();
    });
  });

  app.on("second-instance", () => {
    const win = mainWindow || setupWindow;
    if (win && !win.isDestroyed()) {
      if (win.isMinimized()) win.restore();
      win.show();
      win.focus();
    }
  });

  app.whenReady().then(async () => {
    configurePermissions();
    configureDownloads();

    const resolved = resolveMode();
    currentMode = resolved.mode;

    buildMenu();

    if (resolved.mode === "remote") {
      currentAppUrl = resolved.appUrl;
      createMainWindow(currentAppUrl);
      return;
    }

    const config = resolved.config;
    if (!config.setupComplete) {
      createSetupWindow({ firstRun: true });
      return;
    }

    try {
      const { url } = await startLocalServer(config);
      createMainWindow(url);
    } catch (error) {
      showStartupError(error);
    }
  });

  app.on("activate", () => {
    if (BrowserWindow.getAllWindows().length > 0) return;

    const resolved = resolveMode();
    currentMode = resolved.mode;

    if (resolved.mode === "remote") {
      currentAppUrl = resolved.appUrl;
      createMainWindow(currentAppUrl);
      return;
    }

    if (!resolved.config.setupComplete) {
      createSetupWindow({ firstRun: true });
      return;
    }

    void startLocalServer(resolved.config)
      .then(({ url }) => createMainWindow(url))
      .catch(showStartupError);
  });

  app.on("window-all-closed", () => {
    if (process.platform !== "darwin") app.quit();
  });
}

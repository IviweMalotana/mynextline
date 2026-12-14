# whatsmynextline for Windows

A Windows app for whatsmynextline. A packaged build opens the hosted service, so a
customer installs it and signs in with the account they already pay for — no
hosting and no keys. The installer also bundles the Next.js server and a local
SQLite database for anyone who wants to run offline on their own API keys.

## Requirements

- Windows 10 or 11 (x64) to run the installer.
- Node.js 22.12 or newer **only to build it**. Current Electron releases require
  it. The installed app does not need Node.
- For local mode only: a Deepgram API key for live transcripts and a DeepSeek or
  Anthropic key for written cues.

## How it runs

By default the app opens `https://sales.bedifferentpackaging.com` in its own
window and uses the normal sign-in. **File → Use this PC (local mode)** asks for
API keys and then:

1. Creates a SQLite database at `%APPDATA%\whatsmynextline\whatsmynextline.db`.
2. Starts the bundled Next.js server on a free port starting at `43123`,
   bound to `127.0.0.1`.
3. Opens the normal whatsmynextline UI in an Electron window.

The local server is a child process of the app and is stopped when the app quits.
The database, keys and logs persist between launches. Keys are encrypted with
Electron `safeStorage` where Windows DPAPI is available.

## Run it from source

```bash
npm run desktop:install   # once, installs Electron in desktop/
npm run desktop:dev       # builds desktop/server, then launches Electron
```

`npm run desktop:dev` builds the server bundle first, so run it from the
repository root. To iterate on the shell without rebuilding the server, run
`cd desktop && npm start` after one successful build.

The app also supports a remote mode for development:

```bash
SALES_ASSIST_URL=http://localhost:3000 npm run desktop:dev
```

Resolution order:

1. `SALES_ASSIST_URL` (remote mode, useful for testing).
2. A saved remote URL from an older install.
3. `SALES_ASSIST_LOCAL=1` forces local mode.
4. A saved local choice (`File → Use this PC`).
5. Unpackaged runs default to `http://localhost:3000`.
6. Packaged runs default to `https://sales.bedifferentpackaging.com`
   (override with `SALES_ASSIST_HOSTED_URL` at build time).

HTTPS is required for anything other than `localhost` / `127.0.0.1`.

## Build the Windows installer

```bash
npm run desktop:dist
```

That runs `scripts/build-desktop-server.mjs`, which:

- forces `provider = "sqlite"` in the Prisma schema,
- runs `prisma generate` and a standalone Next build (`DESKTOP_BUILD=1`),
- copies `.next/standalone`, `.next/static` and `public/` into
  `desktop/server/`,
- copies the Prisma engine and the PDF/DOCX parsers,
- creates an empty `template.db` from the schema.

Then electron-builder packages `desktop/server` into `resources/server` and
writes `desktop/release/whatsmynextline-Setup-<version>.exe`.

The `extraResources` entry uses `from: "."` with a `server/**` filter on purpose:
electron-builder refuses to copy a directory named `node_modules` at the root of
a copied folder, but allows it under a subdirectory.

**Why the installer is ~135 MB.** It bundles Chromium. That is not waste: the
live-audio path depends on Chromium's streaming `fetch` request body, and the app
window is a real browser running the Next app. A WebView-based shell would be
smaller and would break that transport. The packaged app does not need Node or a
server on the machine.

Unsigned installers trigger Windows SmartScreen. Sign the build with `CSC_LINK`
and `CSC_KEY_PASSWORD` before distributing it. Use `build/icon.ico` for a branded
icon (256×256 recommended).

## Microphone

The shell allows `media` permission only for the local app origin, and only for
audio. Windows must also allow microphone access in **Settings -> Privacy &
security -> Microphone**. `http://127.0.0.1` counts as a secure context in
Chromium, so `getUserMedia` works without HTTPS.

The live coaching path uses a streaming `fetch` request body, which works because
Electron bundles Chromium. Do not swap this shell for WKWebView/Tauri without
changing the transport.

## Troubleshooting

- **Server log**: `%APPDATA%\whatsmynextline\server.log`, also reachable from
  **File -> Open server log**.
- **Settings**: **File -> Settings** re-opens the key screen and restarts the
  server so new keys take effect.
- **Port in use**: the app scans ports 43123–43142 and saves the one it finds.
- **Reset everything**: quit the app and delete `%APPDATA%\whatsmynextline`.

## What this app does not do

- It does not capture system audio from native Zoom/Teams. It uses the
  microphone, like the web app. Use the Chrome extension for browser-call audio.
- It does not configure auto-updates. Add `electron-updater` plus a publish
  provider if you want silent updates.
- It is Windows-first. The shell code is cross-platform, but the build target
  here is NSIS/x64 only.
- It has no plan limits or billing; that only applies to the hosted edition.

## Layout

```
desktop/
  config.json          legacy default URL (remote mode only)
  package.json         Electron + electron-builder
  src/main.js          lifecycle, local server, permissions, menu, logs
  src/preload-setup.js safe bridge for the setup window
  src/setup.html       first-run / settings UI
  src/setup.js
  build/icon.ico       optional installer icon
  server/              generated server bundle (gitignored)
  release/             generated installers (gitignored)
```

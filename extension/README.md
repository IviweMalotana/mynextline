# whatsmynextline Coach (Chrome extension)

Captures the audio of the active browser tab plus the rep's microphone, mixes
them, streams the mix to whatsmynextline, and shows live coaching cues in a Chrome
side panel.

This is for calls that run in a browser tab: Google Meet, Zoom web, Teams web,
and similar. It cannot capture native Zoom/Teams apps, a phone call, or system
audio outside Chrome.

## Requirements

- Chrome 116 or newer (side panel and offscreen document APIs).
- A deployed whatsmynextline server over HTTPS, or `http://localhost:3000` for local
  development.
- `DEEPGRAM_API_KEY` configured on the server. Without it, the extension has no
  live transcript to coach from.
- A server host that allows long-lived streaming requests (Railway, Fly, Render
  or the Docker image). Vercel's 60-second function limit will cut a real call.
- A whatsmynextline account signed in to the same browser profile.

## Load it

1. Open `chrome://extensions`.
2. Enable **Developer mode**.
3. Choose **Load unpacked** and select this `extension/` folder.
4. The options page opens on install. Enter the whatsmynextline URL, click
   **Open app** and sign in.
5. Open the client call tab (Meet/Zoom web/Teams web), click the toolbar icon.
   The side panel opens and prepares tab capture.
6. Click **Start coaching**.
7. Allow microphone access. Headphones are strongly recommended: the extension
   plays the tab audio back through your speakers while the microphone records,
   so speakers can create echo in the transcript.

Clicking the toolbar icon prepares a short-lived tab-capture stream ID. If you
leave the side panel idle for a while before pressing Start, or Chrome says it
could not capture the tab, click the toolbar icon again on the call tab.

On the first run, Chrome may prompt for microphone access. If the side panel
cannot show that prompt, open **Settings** and click **Allow microphone**, then
try Start again. If Start fails immediately after granting it, click the toolbar
icon again and press Start; the permission is now cached for subsequent calls.

## Permissions

- `tabCapture` - read the active tab's audio.
- `offscreen` - keep the audio graph and recorder alive when the side panel is
  not focused.
- `sidePanel` - the coaching UI.
- `cookies` + optional host permission - read the existing
  `whatsmynextline_session` cookie and call the whatsmynextline API with its JWT. The
  cookie itself is never displayed in the UI.
- `storage` - the server URL and live cue/transcript state.

Saving the server URL asks Chrome for access to that server only. The manifest
declares optional host permissions for HTTPS and localhost; it does not request
access to every site up front.

The extension has no content scripts and does not inject anything into the call
page.

## How it works

1. The side panel gets a tab-capture stream ID and primes the microphone
   permission from the visible extension page.
2. The service worker reads the app cookie, creates a coach session through
   `POST /api/coach/session`, and starts an offscreen document.
3. The offscreen document mixes tab audio and microphone audio with
   `AudioContext`, records WebM/Opus, and POSTs the stream to
   `/api/deepgram/stream`.
4. Final Deepgram lines are batched and sent to `/api/coach/turn`. Cues are
   written to `chrome.storage.session` and rendered in the side panel.
5. Stopping closes the audio graph and calls `/api/coach/end`, so the minutes
   are billed to the workspace.

The server side adds:

- CORS handling for `chrome-extension://` origins in `src/lib/http.ts`.
- Bearer-token authentication in `src/lib/auth.ts`
  (`getCurrentUserFromRequest`).
- `src/app/api/coach/session/route.ts` for JSON session creation.

## Publishing

The extension now ships icons (`icons/icon-16/32/48/128.png`) and a store-ready
privacy policy (`PRIVACY.md`). Before submitting to the Chrome Web Store:

1. Bump `version` in `manifest.json`.
2. Take one screenshot of the side panel during a call and one of the options
   page.
3. Use `PRIVACY.md` as the privacy policy (host it at a public URL and link it).
4. Justify the permissions in the review form: `tabCapture` to hear the call,
   `cookies` to read the session for the configured server, microphone to
   include the salesperson, `sidePanel` for the cues, `storage` for the server
   address.
5. Publish as unlisted first, install from the store, and run one real call
   before making it public.

## Limitations

- The app itself still cannot be iframed in the side panel: `next.config.js`
  sets `X-Frame-Options: DENY` and `frame-ancestors 'none'`. The side panel is a
  custom extension UI that calls the API; it does not embed the app.
- The extension captures one tab. If the user moves to another tab, the original
  tab is still the one being captured.
- If the call tab is muted, the capture may be silent.
- Host access is optional and requested per server. A public release still
  needs Chrome Web Store review, icons, a privacy policy and a justification for
  `tabCapture`, `cookies` and microphone access.

## Development

- Reload the extension from `chrome://extensions` after changing extension files.
- Inspect the side panel and offscreen document from the extension's
  **Inspect views** links.
- Check the service worker console for session/cookie errors.
- The server logs show `/api/coach/session`, `/api/deepgram/stream`,
  `/api/coach/turn` and `/api/coach/end` failures.

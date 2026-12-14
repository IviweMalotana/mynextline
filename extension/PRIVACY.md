# whatsmynextline Coach — privacy

whatsmynextline Coach captures a browser call only while you have pressed **Start
coaching**, and sends it to the whatsmynextline server you configured.

## What the extension accesses

- **The active tab's audio** (`tabCapture`), so it can hear the call. It starts
  only when you press Start and stops when you press Stop or the call ends.
- **Your microphone**, with your permission, so your side of the call is in the
  transcript.
- **The whatsmynextline session cookie** for the server you configured, so the
  extension can act as you without asking for a password.
- **Local storage** for that server address and UI preferences.

## What it sends and where

Audio is mixed and streamed to the whatsmynextline server you entered (for example
`https://sales.bedifferentpackaging.com`). That server sends the audio to its
transcription provider and returns the transcript and coaching cues. The audio
itself is not stored.

The extension has no analytics, no advertising, no remote code and no third-party
endpoints beyond the server you configure. It does not read or change page
content on the sites you visit.

## Permissions and why

| Permission | Why |
|---|---|
| `tabCapture` | Hear the browser call you are on. |
| `offscreen` | Mix tab and microphone audio in a background document. |
| `sidePanel` | Show coaching cues next to the call. |
| `storage` | Remember your server address. |
| `cookies` | Read the whatsmynextline session token from your configured server. |
| Optional host access | Required to call your server; requested for that origin only. |

## Data you control

Press Stop to end a session. Remove the extension to delete its local storage.
Workspace data (transcripts, cues, files) lives in your whatsmynextline account and
is governed by the [privacy policy](https://sales.bedifferentpackaging.com/privacy).

## Contact

hello@bedifferentpackaging.com

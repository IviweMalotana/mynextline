# Demo ad

A 38-second product demo, rendered from a scripted mock of the live coach rather
than a screen recording, so every frame is deterministic and the output is a
clean 1920x1080.

- `ad.html` — the animation. It loads the real `src/app/globals.css`, so the
  app chrome (sidebar, coach panes, cue cards) matches the product. Every frame
  is a pure function of time: `window.renderAt(seconds)`.
- `record.mjs` — drives headless Chrome over the DevTools Protocol, calls
  `renderAt(t)` for each frame and writes PNGs.
- `whatsmynextline-demo.mp4` — the encoded result (also copied to
  `public/` for the landing page, with a poster frame).

Regenerate (needs Chrome and ffmpeg on the PATH):

```bash
node demo/record.mjs --fps 30 --out demo/frames
ffmpeg -framerate 30 -i demo/frames/frame_%05d.png \
  -c:v libx264 -preset slow -crf 18 -pix_fmt yuv420p -movflags +faststart \
  demo/whatsmynextline-demo.mp4
```

Check individual moments without recording everything:

```bash
node demo/record.mjs --stills "1.5,13,20,28.6,31.5,36" --out demo/stills
```

Edit the `T` timeline and the `lines`, `cues` and `captions` arrays to change the
script. Keep non-ASCII characters in JS as `\u` escapes and in markup as HTML
entities: Windows PowerShell rewrites the file in the ANSI code page otherwise.

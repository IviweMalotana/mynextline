"use client";

import { useState } from "react";

/**
 * Builds the transcript file in the browser from the lines already shown on the
 * page. Work is yielded in chunks so a 5,000+ line transcript never blocks the
 * page, and nothing is written back to the session or its permissions.
 */
export function DownloadTranscriptButton({
  fileName,
  lines,
}: {
  fileName: string;
  lines: string[];
}) {
  const [busy, setBusy] = useState(false);

  async function download() {
    if (busy) return;
    setBusy(true);
    try {
      // Yield first so the button's pressed state paints before we build.
      await new Promise((resolve) => setTimeout(resolve, 0));

      const parts: string[] = [];
      for (let i = 0; i < lines.length; i += 500) {
        parts.push(`${lines.slice(i, i + 500).join("\n")}\n`);
        if (i + 500 < lines.length) {
          await new Promise((resolve) => setTimeout(resolve, 0));
        }
      }

      const url = URL.createObjectURL(
        new Blob(parts, { type: "text/plain;charset=utf-8" })
      );
      const anchor = document.createElement("a");
      anchor.href = url;
      anchor.download = fileName;
      anchor.rel = "noopener";
      document.body.appendChild(anchor);
      anchor.click();
      anchor.remove();
      setTimeout(() => URL.revokeObjectURL(url), 10_000);
    } finally {
      setBusy(false);
    }
  }

  return (
    <button
      className="btn secondary small"
      type="button"
      onClick={download}
      disabled={busy}
      aria-busy={busy}
    >
      Download transcript
    </button>
  );
}

"use client";

import { useState } from "react";

/** Downloads the transcript as a file without navigating away from the page. */
export function DownloadTranscriptButton({ sessionId }: { sessionId: string }) {
  const [busy, setBusy] = useState(false);
  const [failed, setFailed] = useState(false);

  async function download(): Promise<void> {
    setBusy(true);
    setFailed(false);
    try {
      const response = await fetch(`/api/sessions/${sessionId}/transcript`);
      if (!response.ok) throw new Error("Transcript unavailable");
      const text = await response.text();
      const disposition = response.headers.get("content-disposition") ?? "";
      const match = /filename="([^"]+)"/.exec(disposition);
      const filename = match?.[1] ?? `session-${sessionId.slice(0, 8)}.txt`;

      const url = URL.createObjectURL(
        new Blob([text], { type: "text/plain;charset=utf-8" })
      );
      const link = document.createElement("a");
      link.href = url;
      link.download = filename;
      link.rel = "noopener";
      document.body.appendChild(link);
      link.click();
      link.remove();
      window.setTimeout(() => URL.revokeObjectURL(url), 1000);
    } catch {
      setFailed(true);
    } finally {
      setBusy(false);
    }
  }

  return (
    <>
      <button
        className="btn secondary small"
        type="button"
        onClick={download}
        disabled={busy}
      >
        {busy ? "Preparing download…" : "Download transcript"}
      </button>
      {failed && (
        <span role="alert">
          Download failed.{" "}
          <button className="btn-link" type="button" onClick={download}>
            Try again
          </button>
        </span>
      )}
    </>
  );
}

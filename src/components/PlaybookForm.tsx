"use client";

import { useActionState, useEffect, useMemo, useRef, useState } from "react";
import { useFormStatus } from "react-dom";
import { resetPlaybook, savePlaybook, type PlaybookState } from "@/app/actions/playbook";

const COPIED_TIMEOUT_MS = 3000;

type CopyStatus = { line: number; ok: boolean };
type SuggestedLine = { line: number; response: string };

function extractSuggested(line: string): string | null {
  const parts: string[] = [];
  const pattern = /"([^"]+)"|\u201c([^\u201d]+)\u201d/g;
  let match: RegExpExecArray | null;
  while ((match = pattern.exec(line)) !== null) {
    const part = (match[1] ?? match[2] ?? "").trim();
    if (part) parts.push(part);
  }
  return parts.length > 0 ? parts.join("\n") : null;
}

function suggestedLines(content: string): SuggestedLine[] {
  const found: SuggestedLine[] = [];
  content.split(/\r?\n/).forEach((text, index) => {
    const response = extractSuggested(text);
    if (response) found.push({ line: index, response });
  });
  return found;
}

function SaveButton() {
  const { pending } = useFormStatus();
  return (
    <button className="btn" type="submit" disabled={pending}>
      {pending ? "Saving…" : "Save playbook"}
    </button>
  );
}

export function PlaybookForm({
  content,
  defaultContent,
}: {
  content: string;
  defaultContent: string;
}) {
  const [state, action] = useActionState<PlaybookState, FormData>(savePlaybook, undefined);
  const [draft, setDraft] = useState(content);
  const [status, setStatus] = useState<CopyStatus | null>(null);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);

  const suggestions = useMemo(() => suggestedLines(draft), [draft]);

  useEffect(() => {
    return () => {
      if (timer.current) clearTimeout(timer.current);
    };
  }, []);

  async function handleCopy(line: number, response: string) {
    if (timer.current) {
      clearTimeout(timer.current);
      timer.current = null;
    }
    let ok = false;
    if (typeof navigator !== "undefined" && navigator.clipboard?.writeText) {
      try {
        await navigator.clipboard.writeText(response);
        ok = true;
      } catch {
        ok = false;
      }
    }
    setStatus({ line, ok });
    if (ok) {
      timer.current = setTimeout(() => setStatus(null), COPIED_TIMEOUT_MS);
    }
  }

  return (
    <form action={action}>
      <div className="panel">
        <div className="panel-head">
          <div>
            <h2>Coaching playbook</h2>
            <p className="small muted">
              The coach reads this on every turn. Keep it short enough to remember.
            </p>
          </div>
          {state?.saved && <span className="badge accent">Saved</span>}
        </div>
        <div className="panel-body">
          <textarea
            name="content"
            defaultValue={content}
            rows={26}
            className="mono"
            style={{ width: "100%", fontFamily: "inherit", lineHeight: 1.55 }}
            onChange={(event) => {
              setDraft(event.target.value);
              setStatus(null);
            }}
          />
          {state?.error && <div className="error">{state.error}</div>}
          <div className="row" style={{ gap: 10, marginTop: 12 }}>
            <SaveButton />
            <button
              className="btn secondary"
              type="submit"
              formAction={resetPlaybook}
              formNoValidate
            >
              Reset to default
            </button>
          </div>
        </div>
      </div>

      <div className="panel">
        <div className="panel-head">
          <div>
            <h2>Suggested responses</h2>
            <p className="small muted">
              Copy the quoted response from any playbook line. Nothing else on the line is
              copied.
            </p>
          </div>
        </div>
        <div className="panel-body tight">
          {suggestions.length === 0 ? (
            <p className="small muted" style={{ padding: "18px 22px", margin: 0 }}>
              Put a response in quotes on any line and it will be listed here to copy.
            </p>
          ) : (
            <div className="row-list">
              {suggestions.map((entry) => {
                const current = status?.line === entry.line ? status : null;
                return (
                  <div
                    className="row-item"
                    key={entry.line}
                    style={{ alignItems: "flex-start" }}
                  >
                    <div className="row-main">
                      <pre
                        style={{
                          whiteSpace: "pre-wrap",
                          margin: 0,
                          fontFamily: "inherit",
                          fontSize: "inherit",
                        }}
                      >
                        {entry.response}
                      </pre>
                      {current && !current.ok && (
                        <p className="small muted" role="alert" style={{ marginTop: 8 }}>
                          Copy failed. Select the response above and copy it manually.
                        </p>
                      )}
                    </div>
                    <div className="row-actions">
                      {current?.ok && (
                        <span className="small muted" role="status">
                          Copied
                        </span>
                      )}
                      <button
                        type="button"
                        className="btn secondary small"
                        onClick={() => handleCopy(entry.line, entry.response)}
                        aria-label={`Copy suggested response on line ${entry.line + 1}`}
                      >
                        Copy
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      </div>

      <details className="panel" style={{ marginTop: 14 }}>
        <summary style={{ padding: 18, cursor: "pointer" }}>
          The default playbook (Hormozi-inspired)
        </summary>
        <div className="panel-body">
          <pre style={{ whiteSpace: "pre-wrap", margin: 0 }}>{defaultContent}</pre>
        </div>
      </details>
    </form>
  );
}

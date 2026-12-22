"use client";

import { useActionState, useMemo, useState } from "react";
import { useFormStatus } from "react-dom";
import { resetPlaybook, savePlaybook, type PlaybookState } from "@/app/actions/playbook";
import {
  filterSuggestedResponses,
  suggestedResponses,
} from "@/lib/coaching/suggestions";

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
  const [query, setQuery] = useState("");

  const all = useMemo(() => suggestedResponses(content), [content]);
  const matches = useMemo(() => filterSuggestedResponses(all, query), [all, query]);
  const trimmed = query.trim();

  return (
    <>
      <div className="panel" style={{ marginBottom: 14 }}>
        <div className="panel-body">
          <label className="small" htmlFor="playbook-search">
            Search suggested responses
          </label>
          <input
            id="playbook-search"
            type="search"
            value={query}
            onChange={(event) => setQuery(event.target.value)}
            placeholder="Type a few words, e.g. follow up, too expensive"
            style={{ width: "100%", marginTop: 6 }}
          />
          <p className="small muted" style={{ marginTop: 8, marginBottom: 0 }}>
            Searching only changes what you see here. Nothing is saved or changed.
          </p>
          {all.length === 0 ? (
            <p className="small muted" style={{ marginTop: 12, marginBottom: 0 }}>
              This playbook has no suggested responses yet.
            </p>
          ) : matches.length === 0 ? (
            <p className="small muted" style={{ marginTop: 12, marginBottom: 0 }}>
              Nothing matches “{trimmed}”. Try different words, or clear the search to see all
              suggested responses again.
            </p>
          ) : (
            <ul style={{ margin: "12px 0 0", paddingLeft: 18 }}>
              {matches.map((line, index) => (
                <li key={`${index}-${line}`} className="small" style={{ marginBottom: 4 }}>
                  {line}
                </li>
              ))}
            </ul>
          )}
        </div>
      </div>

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

        <details className="panel" style={{ marginTop: 14 }}>
          <summary style={{ padding: 18, cursor: "pointer" }}>
            The default playbook (Hormozi-inspired)
          </summary>
          <div className="panel-body">
            <pre style={{ whiteSpace: "pre-wrap", margin: 0 }}>{defaultContent}</pre>
          </div>
        </details>
      </form>
    </>
  );
}

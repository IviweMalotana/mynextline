"use client";

import { useActionState } from "react";
import { useFormStatus } from "react-dom";
import { resetPlaybook, savePlaybook, type PlaybookState } from "@/app/actions/playbook";

function SaveButton() {
  const { pending } = useFormStatus();
  return (
    <button className="btn" type="submit" disabled={pending}>
      {pending ? "Saving…" : "Save playbook"}
    </button>
  );
}

export function PlaybookForm({
  playbookId,
  name,
  content,
  defaultContent,
  isDefault,
}: {
  playbookId: string;
  name: string;
  content: string;
  defaultContent: string;
  isDefault?: boolean;
}) {
  const [state, action] = useActionState<PlaybookState, FormData>(savePlaybook, undefined);
  const showReset = isDefault ?? name === "Default Playbook";

  return (
    <form action={action}>
      <input type="hidden" name="playbookId" value={playbookId} />
      <div className="panel">
        <div className="panel-head">
          <div>
            <h2>{name}</h2>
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
            {showReset && (
              <button
                className="btn secondary"
                type="submit"
                formAction={resetPlaybook}
                formNoValidate
              >
                Reset to default
              </button>
            )}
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
  );
}

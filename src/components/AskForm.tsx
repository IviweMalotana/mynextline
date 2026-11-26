"use client";

import { useRef } from "react";
import { askQuestion } from "@/app/actions/sessions";
import { SubmitButton } from "./SubmitButton";

export function AskForm({ sessionId }: { sessionId: string }) {
  const ref = useRef<HTMLTextAreaElement>(null);

  return (
    <form
      action={askQuestion}
      className="composer"
      onSubmit={() => {
        // The server action redirects back to the thread. Clear the box so the
        // same question is not sitting there when the page returns.
        window.setTimeout(() => {
          if (ref.current) ref.current.value = "";
        }, 0);
      }}
    >
      <input type="hidden" name="sessionId" value={sessionId} />
      <textarea
        ref={ref}
        name="question"
        placeholder="Paste the customer's question, or ask one yourself..."
        autoComplete="off"
        required
        rows={3}
        onKeyDown={(event) => {
          if (event.key === "Enter" && (event.metaKey || event.ctrlKey)) {
            event.currentTarget.form?.requestSubmit();
          }
        }}
      />
      <div className="composer-foot">
        <span className="composer-hint">
          Answers use only your uploaded files. Cmd/Ctrl + Enter to send.
        </span>
        <SubmitButton pendingText="Reading your files...">Ask</SubmitButton>
      </div>
    </form>
  );
}

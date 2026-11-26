"use client";

import { useEffect, useRef } from "react";
import { useFormState } from "react-dom";
import { uploadDocument, type DocumentState } from "@/app/actions/documents";
import { SubmitButton } from "./SubmitButton";

export function UploadForm() {
  const [state, action] = useFormState<DocumentState, FormData>(
    uploadDocument,
    undefined
  );
  const formRef = useRef<HTMLFormElement>(null);

  useEffect(() => {
    if (state?.ok) formRef.current?.reset();
  }, [state?.ok]);

  return (
    <form ref={formRef} action={action} className="upload-zone">
      <strong>Add company documents</strong>
      <p>
        PDF, DOCX, TXT, Markdown, CSV, JSON or HTML. Up to 12 MB each. The text is
        extracted and indexed; the original file is not stored.
      </p>
      <input
        type="file"
        name="file"
        accept=".pdf,.docx,.txt,.md,.markdown,.csv,.json,.html,.htm"
        required
      />
      <div style={{ marginTop: 14 }}>
        <SubmitButton pendingText="Reading the file...">Upload and index</SubmitButton>
      </div>
      {state?.error && <div className="upload-status error">{state.error}</div>}
      {state?.ok && (
        <div className="upload-status">
          Indexed. Ask a question and it can now be used as a source.
        </div>
      )}
    </form>
  );
}

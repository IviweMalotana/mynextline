"use client";

import { useActionState, useState } from "react";
import { deleteWorkspace, type DeleteState } from "@/app/actions/account";
import { SubmitButton } from "@/components/SubmitButton";

export function DeleteWorkspaceForm({ email }: { email: string }) {
  const [state, action] = useActionState<DeleteState, FormData>(
    deleteWorkspace,
    undefined
  );
  const [armed, setArmed] = useState(false);

  if (!armed) {
    return (
      <button
        type="button"
        className="btn danger small"
        onClick={() => setArmed(true)}
      >
        Delete workspace
      </button>
    );
  }

  return (
    <form action={action}>
      <p className="small muted" style={{ marginTop: 0 }}>
        This removes every document, transcript and playbook entry, deletes your
        sign-in and stops billing. Payment records are kept for tax. It cannot be
        undone.
      </p>
      <div className="field">
        <label htmlFor="confirm">Type {email} to confirm</label>
        <input id="confirm" name="confirm" autoComplete="off" required />
      </div>
      <div className="field">
        <label htmlFor="password">Password</label>
        <input
          id="password"
          name="password"
          type="password"
          autoComplete="current-password"
          required
        />
      </div>
      {state?.error && <div className="error">{state.error}</div>}
      <div style={{ display: "flex", gap: 10, marginTop: 14, alignItems: "center" }}>
        <SubmitButton pendingText="Deleting...">Permanently delete</SubmitButton>
        <button
          type="button"
          className="btn secondary small"
          onClick={() => setArmed(false)}
        >
          Cancel
        </button>
      </div>
    </form>
  );
}

"use client";

import { useActionState } from "react";
import { changePassword, type ActionState } from "@/app/actions/auth";
import { SubmitButton } from "@/components/SubmitButton";

export function ChangePasswordForm() {
  const [state, action] = useActionState<ActionState, FormData>(
    changePassword,
    undefined
  );

  return (
    <form action={action}>
      <div className="field">
        <label htmlFor="current">Current password</label>
        <input
          id="current"
          name="current"
          type="password"
          autoComplete="current-password"
          required
        />
      </div>
      <div className="field">
        <label htmlFor="new-password">New password</label>
        <input
          id="new-password"
          name="password"
          type="password"
          autoComplete="new-password"
          minLength={10}
          required
        />
      </div>
      <div className="field">
        <label htmlFor="repeat-password">Repeat the new password</label>
        <input
          id="repeat-password"
          name="confirm"
          type="password"
          autoComplete="new-password"
          minLength={10}
          required
        />
      </div>
      {state?.error && <div className="error">{state.error}</div>}
      {state?.ok && (
        <div className="notice" style={{ marginBottom: 12 }}>
          Password changed. Other devices were signed out.
        </div>
      )}
      <SubmitButton pendingText="Saving...">Change password</SubmitButton>
    </form>
  );
}

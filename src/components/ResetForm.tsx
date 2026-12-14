"use client";

import Link from "next/link";
import { useActionState } from "react";
import { resetPassword, type ActionState } from "@/app/actions/auth";
import { SubmitButton } from "@/components/SubmitButton";

export function ResetForm({ token }: { token: string }) {
  const [state, action] = useActionState<ActionState, FormData>(
    resetPassword,
    undefined
  );

  return (
    <div className="auth-page">
      <div className="auth-panel">
        <Link href="/" className="brand auth-brand">
          whatsmynextline
        </Link>

        <div className="auth-heading">
          <h1>Choose a new password</h1>
          <p>At least 10 characters. This signs out your other devices.</p>
        </div>

        <div className="auth-card">
          <form action={action}>
            <input type="hidden" name="token" value={token} />
            <div className="field">
              <label htmlFor="password">New password</label>
              <input
                id="password"
                name="password"
                type="password"
                autoComplete="new-password"
                minLength={10}
                required
              />
            </div>
            <div className="field">
              <label htmlFor="confirm">Repeat the password</label>
              <input
                id="confirm"
                name="confirm"
                type="password"
                autoComplete="new-password"
                minLength={10}
                required
              />
            </div>
            {state?.error && <div className="error">{state.error}</div>}
            <SubmitButton pendingText="Saving...">Save the new password</SubmitButton>
          </form>
        </div>

        <p className="auth-switch">
          <Link href="/forgot">Request a new link</Link>
        </p>
      </div>
    </div>
  );
}

"use client";

import Link from "next/link";
import { useActionState } from "react";
import { requestPasswordReset, type ActionState } from "@/app/actions/auth";
import { SubmitButton } from "@/components/SubmitButton";

export default function ForgotPasswordPage() {
  const [state, action] = useActionState<ActionState, FormData>(
    requestPasswordReset,
    undefined
  );

  return (
    <div className="auth-page">
      <div className="auth-panel">
        <Link href="/" className="brand auth-brand">
          whatsmynextline
        </Link>

        <div className="auth-heading">
          <h1>Reset your password</h1>
          <p>We will email you a link that works once, for 30 minutes.</p>
        </div>

        <div className="auth-card">
          {state?.ok ? (
            <p style={{ margin: 0 }}>
              If that address has an account, the link is on its way. Check the
              inbox and the spam folder.
            </p>
          ) : (
            <form action={action}>
              <div className="field">
                <label htmlFor="email">Email</label>
                <input
                  id="email"
                  name="email"
                  type="email"
                  autoComplete="email"
                  placeholder="you@company.com"
                  required
                />
              </div>
              {state?.error && <div className="error">{state.error}</div>}
              <SubmitButton pendingText="Sending...">Send the link</SubmitButton>
            </form>
          )}
        </div>

        <p className="auth-switch">
          <Link href="/login">Back to sign in</Link>
        </p>
      </div>
    </div>
  );
}

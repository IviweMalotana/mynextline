"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { useFormState } from "react-dom";
import { login, enterDemo, type ActionState } from "@/app/actions/auth";
import { SubmitButton } from "@/components/SubmitButton";

export default function LoginPage() {
  const [state, action] = useFormState<ActionState, FormData>(login, undefined);
  const [notice, setNotice] = useState("");

  useEffect(() => {
    if (new URLSearchParams(window.location.search).get("reset")) {
      setNotice("Password changed. Sign in with the new one.");
    }
  }, []);

  return (
    <div className="auth-page">
      <div className="auth-panel">
        <Link href="/" className="brand auth-brand"> whatsmynextline
        </Link>

        <div className="auth-heading">
          <h1>Sign in</h1>
          <p>Pick up the conversation where you left it.</p>
        </div>

        <div className="auth-card">
          {notice && (
            <div className="notice" style={{ marginBottom: 14 }}>
              {notice}
            </div>
          )}
          <form action={action}>
            <div className="field">
              <label htmlFor="email">Email</label>
              <input id="email" name="email" type="email" placeholder="you@company.com" autoComplete="email" required />
            </div>
            <div className="field">
              <label htmlFor="password">Password</label>
              <input id="password" name="password" type="password" autoComplete="current-password" required />
            </div>
            <p className="small" style={{ margin: "-4px 0 12px", textAlign: "right" }}>
              <Link href="/forgot">Forgot password?</Link>
            </p>
            {state?.error && <div className="error">{state.error}</div>}
            <SubmitButton pendingText="Signing in...">Sign in</SubmitButton>
          </form>

          <div className="auth-divider">
            <span>or</span>
          </div>

          <form action={enterDemo}>
            <button className="btn auth-demo" type="submit">
              Explore the demo workspace
            </button>
          </form>
          <p className="hero-note" style={{ textAlign: "center" }}>
            Signs you in as the demo owner. No setup, no card.
          </p>
        </div>

        <p className="auth-switch">
          New here? <Link href="/register">Create a workspace</Link>
        </p>
      </div>
    </div>
  );
}

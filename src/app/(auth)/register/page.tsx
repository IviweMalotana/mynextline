"use client";

import Link from "next/link";
import { useFormState } from "react-dom";
import { registerCompany, enterDemo, type ActionState } from "@/app/actions/auth";
import { SubmitButton } from "@/components/SubmitButton";

export default function RegisterPage() {
  const [state, action] = useFormState<ActionState, FormData>(registerCompany, undefined);

  return (
    <div className="auth-page">
      <div className="auth-panel">
        <Link href="/" className="brand auth-brand">
          <span className="brand-mark" aria-hidden>âŒ</span> whatsmynextline
        </Link>

        <div className="auth-heading">
          <h1>Create your workspace</h1>
          <p>14 days free, 60 coached minutes, no card. You will be the owner.</p>
        </div>

        <div className="auth-card">
          <form action={action}>
            <div className="field">
              <label htmlFor="companyName">Company name</label>
              <input id="companyName" name="companyName" placeholder="Northwind Studio" required />
            </div>
            <div className="field">
              <label htmlFor="name">Your name</label>
              <input id="name" name="name" placeholder="Ada Lovelace" autoComplete="name" required />
            </div>
            <div className="field">
              <label htmlFor="email">Work email</label>
              <input id="email" name="email" type="email" placeholder="you@company.com" autoComplete="email" required />
            </div>
            <div className="field">
              <label htmlFor="password">Password</label>
              <input id="password" name="password" type="password" placeholder="At least 10 characters" minLength={10} autoComplete="new-password" required />
            </div>
            {state?.error && <div className="error">{state.error}</div>}
            <p className="auth-legal">
              By creating an account you agree to the{" "}
              <Link href="/terms">terms of service</Link> and the{" "}
              <Link href="/privacy">privacy policy</Link>.
            </p>
            <SubmitButton pendingText="Creating...">Create workspace</SubmitButton>
          </form>

          <div className="auth-divider">
            <span>just looking?</span>
          </div>

          <form action={enterDemo}>
            <button className="btn auth-demo" type="submit">
              Open the demo instead
            </button>
          </form>
        </div>

        <p className="auth-switch">
          Already have an account? <Link href="/login">Sign in</Link>
        </p>
      </div>
    </div>
  );
}

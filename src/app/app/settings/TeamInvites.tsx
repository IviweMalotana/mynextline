"use client";

import { useState, useTransition } from "react";
import type { FormEvent } from "react";
import { createInvite, cancelInvite } from "@/app/actions/team";

export const INVITE_ROLES = [
  { value: "ADMIN", label: "Administrator" },
  { value: "MEMBER", label: "Member" },
] as const;

export interface PendingInvite {
  id: string;
  email: string;
  role: string;
  createdAt: string;
}

const ERRORS: Record<string, string> = {
  invalid_email: "Enter a valid email address, for example name@company.com.",
  already_member: "That email already belongs to a member of this workspace.",
  already_invited: "There is already a pending invite for that email address.",
  invalid_role: "Choose a role from the list.",
  forbidden: "Only workspace owners and administrators can invite teammates.",
  not_found: "That invite is no longer pending.",
};

const fieldStyle = {
  display: "block",
  fontSize: 12.5,
  color: "var(--muted)",
  marginBottom: 4,
} as const;

const inputStyle = {
  width: "100%",
  padding: "8px 10px",
  borderRadius: 8,
  border: "1px solid var(--border, #d0d5dd)",
  background: "transparent",
  color: "inherit",
  fontSize: 14,
} as const;

function roleLabel(value: string): string {
  return INVITE_ROLES.find((role) => role.value === value)?.label ?? value;
}

function formatDate(value: string): string {
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return "";
  return date.toLocaleDateString(undefined, {
    year: "numeric",
    month: "short",
    day: "numeric",
  });
}

export function TeamInvites({ invites }: { invites: PendingInvite[] }) {
  const [email, setEmail] = useState("");
  const [role, setRole] = useState<string>(INVITE_ROLES[0].value);
  const [message, setMessage] = useState<{
    tone: "ok" | "error";
    text: string;
  } | null>(null);
  const [busy, startBusy] = useTransition();
  const [withdrawing, setWithdrawing] = useState<string | null>(null);

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    startBusy(async () => {
      const result = await createInvite({ email, role });
      if (result.ok) {
        setMessage({ tone: "ok", text: `Invite sent to ${result.email}.` });
        setEmail("");
      } else {
        setMessage({
          tone: "error",
          text: ERRORS[result.code ?? ""] ?? "The invite could not be sent.",
        });
      }
    });
  }

  function withdraw(invite: PendingInvite) {
    startBusy(async () => {
      setWithdrawing(invite.id);
      const result = await cancelInvite(invite.id);
      setWithdrawing(null);
      setMessage(
        result.ok
          ? { tone: "ok", text: `Invite for ${invite.email} withdrawn.` }
          : {
              tone: "error",
              text:
                ERRORS[result.code ?? ""] ?? "The invite could not be withdrawn.",
            }
      );
    });
  }

  return (
    <div>
      <p style={{ marginTop: 0, color: "var(--muted)", fontSize: 13.5 }}>
        Invite a teammate to this workspace. They join with the role you choose.
      </p>

      <form
        noValidate
        onSubmit={submit}
        style={{
          display: "flex",
          gap: 8,
          flexWrap: "wrap",
          alignItems: "flex-end",
        }}
      >
        <label style={{ flex: "1 1 220px" }}>
          <span style={fieldStyle}>Email address</span>
          <input
            type="email"
            value={email}
            onChange={(event) => setEmail(event.target.value)}
            placeholder="name@company.com"
            aria-describedby="invite-status"
            required
            disabled={busy}
            style={inputStyle}
          />
        </label>
        <label>
          <span style={fieldStyle}>Role</span>
          <select
            value={role}
            onChange={(event) => setRole(event.target.value)}
            aria-describedby="invite-status"
            disabled={busy}
            style={inputStyle}
          >
            {INVITE_ROLES.map((option) => (
              <option key={option.value} value={option.value}>
                {option.label}
              </option>
            ))}
          </select>
        </label>
        <button className="btn" type="submit" disabled={busy}>
          {busy && !withdrawing ? "Sending…" : "Send invite"}
        </button>
      </form>

      <p
        id="invite-status"
        role="status"
        aria-live="polite"
        style={{
          minHeight: 20,
          margin: "10px 0 0",
          fontSize: 13.5,
          color: message?.tone === "error" ? "#b42318" : "var(--muted)",
        }}
      >
        {message?.text ?? ""}
      </p>

      <h3 style={{ fontSize: 14, margin: "18px 0 6px" }}>Pending invites</h3>

      {invites.length === 0 ? (
        <p style={{ margin: 0, color: "var(--muted)", fontSize: 13.5 }}>
          No pending invites.
        </p>
      ) : (
        <ul style={{ listStyle: "none", margin: 0, padding: 0 }}>
          {invites.map((invite) => (
            <li
              key={invite.id}
              style={{
                display: "flex",
                alignItems: "center",
                gap: 12,
                padding: "10px 0",
                borderTop: "1px solid var(--border, #e5e7eb)",
              }}
            >
              <span style={{ flex: 1, minWidth: 0 }}>
                <strong style={{ fontWeight: 600 }}>{invite.email}</strong>
                <span
                  suppressHydrationWarning
                  style={{
                    display: "block",
                    color: "var(--muted)",
                    fontSize: 12.5,
                  }}
                >
                  {roleLabel(invite.role)} · sent {formatDate(invite.createdAt)}
                </span>
              </span>
              <button
                type="button"
                className="btn secondary small"
                onClick={() => withdraw(invite)}
                disabled={withdrawing === invite.id}
                aria-label={`Withdraw invite for ${invite.email}`}
              >
                {withdrawing === invite.id ? "Withdrawing…" : "Withdraw"}
              </button>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

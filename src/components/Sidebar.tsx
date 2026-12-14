"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { logout } from "@/app/actions/auth";

const NAV = [
  { href: "/app/coach", label: "Live coaching" },
  { href: "/app/sessions", label: "Calls" },
  { href: "/app/documents", label: "Company files" },
  { href: "/app/playbook", label: "Playbook" },
  { href: "/app/billing", label: "Plan & usage" },
  { href: "/app/settings", label: "Settings" },
] as const;

function initials(name: string | null, email: string): string {
  const base = (name || email).trim();
  const parts = base.split(/\s+/).filter(Boolean);
  if (parts.length >= 2) return (parts[0][0] + parts[1][0]).toUpperCase();
  return base.slice(0, 2).toUpperCase();
}

export function Sidebar({
  companyName,
  user,
  isAdmin,
  meter,
}: {
  companyName: string;
  user: { name: string | null; email: string };
  isAdmin: boolean;
  meter?: { remaining: number; limit: number; percent: number; blocked: boolean };
}) {
  const pathname = usePathname();
  const active = (href: string) =>
    href === "/app/coach"
      ? pathname === href || pathname.startsWith("/app/coach/")
      : pathname === href || pathname.startsWith(`${href}/`);

  return (
    <aside className="sidebar">
      <div className="sidebar-logo">
        <Link href="/app/coach" className="brand">
          <span className="brand-mark" aria-hidden>⌁</span> whatsmynextline
        </Link>
        <div style={{ marginTop: 6, color: "var(--faint)", fontSize: 11.5 }}>
          {companyName}
        </div>
      </div>

      <div className="sidebar-section">
        <div className="sidebar-label">Coaching</div>
        {NAV.map((item) => (
          <Link
            key={item.href}
            href={item.href}
            className={`sidebar-item${active(item.href) ? " active" : ""}`}
          >
            {item.label}
          </Link>
        ))}
      </div>

      {meter && (
        <Link href="/app/billing" className="sidebar-meter">
          <span className="sidebar-meter-top">
            <span>{meter.blocked ? "Out of minutes" : "Minutes left"}</span>
            <strong>{meter.remaining}</strong>
          </span>
          <span className="sidebar-meter-bar">
            <span
              className={meter.percent >= 90 ? "danger" : undefined}
              style={{ width: `${meter.percent}%` }}
            />
          </span>
          <span className="sidebar-meter-sub">
            {meter.limit.toLocaleString("en-GB")} min this period
          </span>
        </Link>
      )}

      <div className="sidebar-section">
        <div className="sidebar-label">Quick start</div>
        <Link href="/app/coach" className="sidebar-item">
          Start a call
        </Link>
        <Link href="/app/documents" className="sidebar-item">
          Upload a file
        </Link>
        <Link href="/app/sessions" className="sidebar-item">
          Ask a question
        </Link>
        {isAdmin && (
          <Link href="/admin" className="sidebar-item">
            Owner portal
          </Link>
        )}
        {isAdmin && (
          <a
            href="https://admin.bedifferentpackaging.com/console"
            className="sidebar-item"
          >
            Platform console
          </a>
        )}
      </div>

      <div className="sidebar-foot">
        <Link href="/app/settings" className="sidebar-user">
          <span className="avatar">{initials(user.name, user.email)}</span>
          <span className="user-meta">
            <span className="user-name">{user.name ?? "You"}</span>
            <span className="user-email">{user.email}</span>
          </span>
        </Link>
        <form action={logout}>
          <button className="btn sidebar-signout" type="submit">
            Sign out
          </button>
        </form>
      </div>
    </aside>
  );
}

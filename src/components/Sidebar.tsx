"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { logout } from "@/app/actions/auth";

const NAV = [
  {
    href: "/app",
    label: "Overview",
    d: "M3 12l9-9 9 9M5 10v10h14V10",
  },
  {
    href: "/app/documents",
    label: "Documents",
    d: "M7 3h7l5 5v13H7V3zM14 3v5h5",
  },
  {
    href: "/app/sessions",
    label: "Conversations",
    d: "M21 12a8 8 0 0 1-8 8H5l-2 2V12a9 9 0 0 1 9-9 9 9 0 0 1 9 9z",
  },
  {
    href: "/app/settings",
    label: "Settings",
    d: "M12 15a3 3 0 1 0 0-6 3 3 0 0 0 0 6zM19.4 15a1.7 1.7 0 0 0 .34 1.88l.06.06a2 2 0 1 1-2.83 2.83l-.06-.06a1.7 1.7 0 0 0-1.88-.34 1.7 1.7 0 0 0-1 1.55V21a2 2 0 1 1-4 0v-.09a1.7 1.7 0 0 0-1-1.55 1.7 1.7 0 0 0-1.88.34l-.06.06a2 2 0 1 1-2.83-2.83l.06-.06A1.7 1.7 0 0 0 4.6 15a1.7 1.7 0 0 0-1.55-1H3a2 2 0 1 1 0-4h.09a1.7 1.7 0 0 0 1.55-1 1.7 1.7 0 0 0-.34-1.88l-.06-.06a2 2 0 1 1 2.83-2.83l.06.06A1.7 1.7 0 0 0 9 4.6a1.7 1.7 0 0 0 1-1.55V3a2 2 0 1 1 4 0v.09a1.7 1.7 0 0 0 1 1.55 1.7 1.7 0 0 0 1.88-.34l.06-.06a2 2 0 1 1 2.83 2.83l-.06.06A1.7 1.7 0 0 0 19.4 9v.09a1.7 1.7 0 0 0 1.55 1H21a2 2 0 1 1 0 4h-.09a1.7 1.7 0 0 0-1.55 1z",
  },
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
}: {
  companyName: string;
  user: { name: string | null; email: string };
}) {
  const pathname = usePathname();
  const active = (href: string) =>
    href === "/app" ? pathname === href : pathname === href || pathname.startsWith(`${href}/`);

  return (
    <aside className="sidebar">
      <div className="sidebar-logo">
        <Link href="/app" className="brand">
          <span className="brand-mark" aria-hidden>⌁</span> Sales Assist
        </Link>
        <div style={{ marginTop: 6, color: "var(--faint)", fontSize: 11.5 }}>
          {companyName}
        </div>
      </div>

      <div className="sidebar-section">
        <div className="sidebar-label">Workspace</div>
        {NAV.map((item) => (
          <Link
            key={item.href}
            href={item.href}
            className={`sidebar-item${active(item.href) ? " active" : ""}`}
          >
            <svg
              className="sidebar-icon"
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth="2"
              strokeLinecap="round"
              strokeLinejoin="round"
              aria-hidden
            >
              <path d={item.d} />
            </svg>
            {item.label}
          </Link>
        ))}
      </div>

      <div className="sidebar-section">
        <div className="sidebar-label">Quick start</div>
        <Link href="/app/documents" className="sidebar-item">
          <svg className="sidebar-icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden>
            <path d="M12 5v14M5 12h14" strokeLinecap="round" />
          </svg>
          Upload a file
        </Link>
        <Link href="/app/sessions" className="sidebar-item">
          <svg className="sidebar-icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden>
            <path d="M12 5v14M5 12h14" strokeLinecap="round" />
          </svg>
          New conversation
        </Link>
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

import Link from "next/link";

export const metadata = { title: "Workspace deleted - whatsmynextline" };

export default function DeletedPage() {
  return (
    <div className="auth-page">
      <div className="auth-panel">
        <Link href="/" className="brand auth-brand">
          <span className="brand-mark" aria-hidden>
            ⌁
          </span>{" "}
          whatsmynextline
        </Link>

        <div className="auth-heading">
          <h1>Workspace deleted</h1>
          <p>The workspace and everything in it have been removed.</p>
        </div>

        <div className="auth-card">
          <p className="small muted" style={{ marginTop: 0 }}>
            Documents, transcripts and playbook entries are gone, your sign-in has
            been removed and billing has stopped. Payment records are kept for
            accounting and tax.
          </p>
          <p className="small muted">
            Changed your mind? You can start again at any time.
          </p>
          <Link href="/register" className="btn">
            Create a new workspace
          </Link>
        </div>

        <p className="auth-switch">
          <Link href="/login">Back to sign in</Link>
        </p>
      </div>
    </div>
  );
}

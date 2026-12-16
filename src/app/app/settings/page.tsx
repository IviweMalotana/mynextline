import Link from "next/link";
import { requireUser } from "@/lib/guards";
import { db } from "@/lib/db";
import { features, env } from "@/lib/env";
import { logout } from "@/app/actions/auth";
import { DeleteWorkspaceForm } from "./DeleteWorkspaceForm";
import { ChangePasswordForm } from "./ChangePasswordForm";

export const dynamic = "force-dynamic";

const localEdition = process.env.LOCAL_EDITION === "1";

export default async function SettingsPage() {
  const user = await requireUser();
  const [documents, chunks, sessions] = await Promise.all([
    db.document.count({ where: { companyId: user.companyId } }),
    db.documentChunk.count({ where: { companyId: user.companyId } }),
    db.session.count({ where: { companyId: user.companyId } }),
  ]);

  return (
    <div>
      <div className="page-head">
        <div>
          <h1>Settings</h1>
          <p>Workspace, sources and the model that writes the answers.</p>
        </div>
      </div>

      <div className="panel">
        <div className="panel-head">
          <h2>Workspace</h2>
          <span className="badge accent">{user.companyName}</span>
        </div>
        <div className="panel-body">
          <div className="row-list" style={{ margin: "-18px 0" }}>
            <div className="row-item" style={{ paddingInline: 0 }}>
              <span className="doc-icon">CO</span>
              <span className="row-main">
                <span className="row-title">{user.companyName}</span>
                <span className="row-sub">Company workspace</span>
              </span>
            </div>
            <div className="row-item" style={{ paddingInline: 0 }}>
              <span className="doc-icon">YO</span>
              <span className="row-main">
                <span className="row-title">{user.name ?? "You"}</span>
                <span className="row-sub">{user.email} · Owner</span>
              </span>
            </div>
          </div>
        </div>
      </div>

      <div className="panel">
        <div className="panel-head">
          <h2>Sources</h2>
          <span className="badge">{documents} documents</span>
        </div>
        <div className="panel-body">
          <p style={{ marginTop: 0, color: "var(--muted)", fontSize: 13 }}>
            {documents} documents are indexed into {chunks} passages. Answers are
            retrieved only from these files.
          </p>
          <Link href="/app/documents" className="btn secondary small">
            Manage documents
          </Link>
        </div>
      </div>

      <div className="panel">
        <div className="panel-head">
          <h2>Session</h2>
        </div>
        <div className="panel-body">
          <form action={logout}>
            <button className="btn secondary" type="submit">
              Sign out
            </button>
          </form>
        </div>
      </div>

      <div className="panel">
        <div className="panel-head">
          <h2>Password</h2>
        </div>
        <div className="panel-body">
          <ChangePasswordForm />
        </div>
      </div>

      <div className="panel">
        <div className="panel-head">
          <h2>Delete workspace</h2>
          <span className="badge warn">Permanent</span>
        </div>
        <div className="panel-body">
          <DeleteWorkspaceForm email={user.email} />
        </div>
      </div>
    </div>
  );
}

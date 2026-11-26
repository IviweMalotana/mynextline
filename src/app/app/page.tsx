import Link from "next/link";
import { requireUser } from "@/lib/guards";
import { db } from "@/lib/db";
import { features } from "@/lib/env";
import { UploadForm } from "@/components/UploadForm";

export const dynamic = "force-dynamic";

function ago(date: Date): string {
  const mins = Math.round((Date.now() - date.getTime()) / 60000);
  if (mins < 1) return "just now";
  if (mins < 60) return `${mins}m ago`;
  const hours = Math.round(mins / 60);
  if (hours < 24) return `${hours}h ago`;
  const days = Math.round(hours / 24);
  return `${days}d ago`;
}

export default async function Dashboard() {
  const user = await requireUser();

  const [documents, chunks, sessions, recentDocs, recentSessions] = await Promise.all([
    db.document.count({ where: { companyId: user.companyId, status: "ready" } }),
    db.documentChunk.count({ where: { companyId: user.companyId } }),
    db.session.count({ where: { companyId: user.companyId } }),
    db.document.findMany({
      where: { companyId: user.companyId },
      orderBy: { createdAt: "desc" },
      take: 4,
      select: { id: true, name: true, chunkCount: true, createdAt: true },
    }),
    db.session.findMany({
      where: { companyId: user.companyId },
      orderBy: { updatedAt: "desc" },
      take: 4,
      include: { _count: { select: { messages: true } } },
    }),
  ]);

  return (
    <div>
      <div className="page-head">
        <div>
          <h1>Good to see you, {user.name?.split(" ")[0] || "there"}.</h1>
          <p>
            {documents === 0
              ? "Start by uploading one document. Then ask a real customer question."
              : "Ask the customer's question and get an answer grounded in your files."}
          </p>
        </div>
        <div className="page-actions">
          <Link href="/app/documents" className="btn secondary small">
            Upload documents
          </Link>
          <Link href="/app/sessions" className="btn small">
            New conversation
          </Link>
        </div>
      </div>

      <div className="stat-grid">
        <div className="stat-card">
          <div className="stat-label">Documents</div>
          <div className="stat-value">{documents}</div>
          <div className="stat-sub">{chunks} indexed passages</div>
        </div>
        <div className="stat-card">
          <div className="stat-label">Conversations</div>
          <div className="stat-value">{sessions}</div>
          <div className="stat-sub">Customer questions with history</div>
        </div>
        <div className="stat-card">
          <div className="stat-label">Answer mode</div>
          <div className="stat-value" style={{ fontSize: 18, letterSpacing: "-0.02em" }}>
            {features.ai ? "AI, with citations" : "Extractive"}
          </div>
          <div className="stat-sub">
            {features.ai
              ? "Uses your configured model and your files"
              : "Returns the best passages. Add a model key for written answers."}
          </div>
        </div>
      </div>

      {documents === 0 ? (
        <div className="panel">
          <div className="panel-head">
            <h2>Add your first document</h2>
            <span className="badge accent">Step 1</span>
          </div>
          <div className="panel-body">
            <UploadForm />
          </div>
        </div>
      ) : (
        <div className="panel">
          <div className="panel-head">
            <h2>Recent documents</h2>
            <Link href="/app/documents" className="btn-link">
              View all
            </Link>
          </div>
          <div className="panel-body tight">
            <div className="row-list">
              {recentDocs.map((doc) => (
                <Link key={doc.id} href="/app/documents" className="row-item">
                  <span className="doc-icon">DOC</span>
                  <span className="row-main">
                    <span className="row-title">{doc.name}</span>
                    <span className="row-sub">
                      {doc.chunkCount} passages · added {ago(doc.createdAt)}
                    </span>
                  </span>
                  <span className="badge accent">Indexed</span>
                </Link>
              ))}
            </div>
          </div>
        </div>
      )}

      <div className="panel">
        <div className="panel-head">
          <h2>Recent conversations</h2>
          <Link href="/app/sessions" className="btn-link">
            View all
          </Link>
        </div>
        <div className="panel-body tight">
          {recentSessions.length === 0 ? (
            <div style={{ padding: 18 }}>
              <div className="empty">
                No conversations yet.{" "}
                <Link href="/app/sessions" className="btn-link">
                  Start one
                </Link>{" "}
                with the next question a customer asks you.
              </div>
            </div>
          ) : (
            <div className="row-list">
              {recentSessions.map((session) => (
                <Link
                  key={session.id}
                  href={`/app/sessions/${session.id}`}
                  className="row-item"
                >
                  <span className="doc-icon">Q</span>
                  <span className="row-main">
                    <span className="row-title">{session.title}</span>
                    <span className="row-sub">
                      {session.customerName ?? "No customer named"} ·{" "}
                      {session._count.messages} messages · {ago(session.updatedAt)}
                    </span>
                  </span>
                  <span className="btn-link">Open</span>
                </Link>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

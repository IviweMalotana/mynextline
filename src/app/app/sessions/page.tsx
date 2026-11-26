import Link from "next/link";
import { requireUser } from "@/lib/guards";
import { db } from "@/lib/db";
import { createSession } from "@/app/actions/sessions";
import { SubmitButton } from "@/components/SubmitButton";

export const dynamic = "force-dynamic";

function when(date: Date): string {
  return date.toLocaleDateString("en-GB", {
    day: "numeric",
    month: "short",
    year: "numeric",
  });
}

export default async function SessionsPage() {
  const user = await requireUser();
  const [sessions, documentCount] = await Promise.all([
    db.session.findMany({
      where: { companyId: user.companyId },
      orderBy: { updatedAt: "desc" },
      include: {
        _count: { select: { messages: true } },
        messages: {
          orderBy: { createdAt: "desc" },
          take: 1,
          select: { content: true, role: true },
        },
      },
    }),
    db.document.count({ where: { companyId: user.companyId, status: "ready" } }),
  ]);

  return (
    <div>
      <div className="page-head">
        <div>
          <h1>Conversations</h1>
          <p>
            One thread per customer or deal. Follow-ups keep the earlier context.
          </p>
        </div>
      </div>

      <div className="panel">
        <div className="panel-head">
          <h2>Start a conversation</h2>
          <span className="badge">{documentCount} source documents ready</span>
        </div>
        <div className="panel-body">
          <form action={createSession}>
            <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 12 }}>
              <div className="field">
                <label htmlFor="title">What is the conversation?</label>
                <input
                  id="title"
                  name="title"
                  placeholder="Acme renewal call"
                  required
                />
              </div>
              <div className="field">
                <label htmlFor="customerName">Customer (optional)</label>
                <input
                  id="customerName"
                  name="customerName"
                  placeholder="Jordan at Acme Studios"
                />
              </div>
            </div>
            <SubmitButton pendingText="Creating...">Start conversation</SubmitButton>
          </form>
          {documentCount === 0 && (
            <p style={{ margin: "12px 0 0", color: "var(--warn)", fontSize: 12 }}>
              No documents yet. You can start a conversation, but answers will be
              empty until you{" "}
              <Link href="/app/documents" className="btn-link">
                upload a file
              </Link>
              .
            </p>
          )}
        </div>
      </div>

      <div className="panel">
        <div className="panel-head">
          <h2>Your conversations</h2>
          <span className="badge">{sessions.length}</span>
        </div>
        <div className="panel-body">
          {sessions.length === 0 ? (
            <div className="empty">
              No conversations yet. Start one above with the next question a
              customer asks you.
            </div>
          ) : (
            <div className="session-grid">
              {sessions.map((session) => {
                const last = session.messages[0];
                return (
                  <Link
                    key={session.id}
                    href={`/app/sessions/${session.id}`}
                    className="session-card"
                  >
                    <h3>{session.title}</h3>
                    <p>
                      {session.customerName ??
                        "No customer named"}{" "}
                      {last ? `· “${last.content.slice(0, 70)}${last.content.length > 70 ? "..." : ""}”` : ""}
                    </p>
                    <div className="session-meta">
                      <span>{session._count.messages} messages</span>
                      <span>{when(session.updatedAt)}</span>
                    </div>
                  </Link>
                );
              })}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

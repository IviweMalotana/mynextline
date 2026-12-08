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
  const sessions = await db.session.findMany({
    where: { companyId: user.companyId },
    orderBy: { createdAt: "desc" },
    include: { _count: { select: { messages: true } } },
  });

  return (
    <div>
      <div className="page-head">
        <div>
          <h1>Calls</h1>
          <p>Every coached call and every customer question, with the answers you were given.</p>
        </div>
        <Link href="/app/coach" className="btn">
          Start a call
        </Link>
      </div>

      <div className="panel">
        <div className="panel-head">
          <h2>Ask a customer question</h2>
          <span className="badge">Q&amp;A</span>
        </div>
        <div className="panel-body">
          <form action={createSession} className="qa-start">
            <input
              name="title"
              placeholder="What is this about? e.g. Acme pricing objection"
              aria-label="Question topic"
              autoComplete="off"
            />
            <input
              name="customerName"
              placeholder="Client name (optional)"
              aria-label="Client name"
              autoComplete="off"
            />
            <SubmitButton pendingText="Opening...">Start question</SubmitButton>
          </form>
          <p className="small muted" style={{ margin: "10px 0 0" }}>
            Answers are written only from your uploaded company files, with the
            source passages shown underneath.
          </p>
        </div>
      </div>

      <div className="panel">
        <div className="panel-head">
          <h2>History</h2>
          <span className="badge">{sessions.length}</span>
        </div>
        <div className="panel-body tight">
          {sessions.length === 0 ? (
            <div style={{ padding: 18 }}>
              <div className="empty">
                Nothing here yet.{" "}
                <Link href="/app/coach" className="btn-link">
                  Start a call
                </Link>{" "}
                with the next client conversation, or ask a customer question
                above.
              </div>
            </div>
          ) : (
            <div className="row-list">
              {sessions.map((session) => (
                <Link
                  key={session.id}
                  href={`/app/sessions/${session.id}`}
                  className="row-item"
                >
                  <span className="doc-icon">{session.mode === "coach" ? "C" : "Q"}</span>
                  <span className="row-main">
                    <span className="row-title">{session.title}</span>
                    <span className="row-sub">
                      {session.customerName ?? "No client named"} ·{" "}
                      {session.durationSeconds
                        ? `${Math.ceil(session.durationSeconds / 60)} min`
                        : "no duration"}{" "}
                      · {session._count.messages} lines · {when(session.createdAt)}
                    </span>
                  </span>
                  <span className={`badge ${session.mode === "coach" ? "accent" : ""}`}>
                    {session.mode === "coach" ? "Coached" : "Q&A"}
                  </span>
                </Link>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

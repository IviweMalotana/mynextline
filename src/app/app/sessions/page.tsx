import Link from "next/link";
import { requireUser } from "@/lib/guards";
import { db } from "@/lib/db";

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
          <p>Every coached call, with the transcript and the cues you were given.</p>
        </div>
        <Link href="/app/coach" className="btn">
          Start a call
        </Link>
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
                No calls yet.{" "}
                <Link href="/app/coach" className="btn-link">
                  Start one
                </Link>{" "}
                with the next client conversation.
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

import Link from "next/link";
import { redirect } from "next/navigation";
import { requireUser } from "@/lib/guards";
import { db } from "@/lib/db";
import { usageState } from "@/lib/billing";
import { startCoaching } from "@/app/actions/coaching";

export const dynamic = "force-dynamic";

export default async function CoachStartPage() {
  const user = await requireUser();
  const [company, recent] = await Promise.all([
    db.company.findUnique({ where: { id: user.companyId } }),
    db.session.findMany({
      where: { companyId: user.companyId, mode: "coach" },
      orderBy: { createdAt: "desc" },
      take: 5,
      include: { _count: { select: { messages: true } } },
    }),
  ]);
  if (!company) redirect("/login");

  const usage = usageState(company);

  return (
    <div>
      <div className="page-head">
        <div>
          <h1>Live coaching</h1>
          <p>
            Start the call. whatsmynextline listens, reads your files and playbook, and
            puts the next line in front of you.
          </p>
        </div>
        <span className={`badge ${usage.blocked ? "warn" : "accent"}`}>
          {usage.remaining} of {usage.limit} min left
        </span>
      </div>

      {usage.blocked && (
        <div className="notice" style={{ marginBottom: 16 }}>
          {usage.paused
            ? "This workspace is paused."
            : usage.trialExpired
              ? "The free trial has ended."
              : "You have used all the minutes on this plan."}{" "}
          <Link href="/app/billing" className="btn-link">
            See plans
          </Link>
        </div>
      )}

      <div className="panel">
        <div className="panel-head">
          <h2>Start a call</h2>
          <span className="badge">Deepgram + DeepSeek</span>
        </div>
        <div className="panel-body">
          <form action={startCoaching} className="start-call">
            <div className="field">
              <label htmlFor="customerName">Client (optional)</label>
              <input
                id="customerName"
                name="customerName"
                placeholder="Jordan at Acme"
                disabled={usage.blocked}
              />
            </div>
            <div className="field">
              <label htmlFor="title">Call title (optional)</label>
              <input
                id="title"
                name="title"
                placeholder="Renewal call"
                disabled={usage.blocked}
              />
            </div>
            <button className="btn" type="submit" disabled={usage.blocked}>
              Start coaching
            </button>
          </form>
          <p className="small muted" style={{ marginTop: 12 }}>
            The transcript and every cue are saved. Download them when the call ends.
          </p>
        </div>
      </div>

      <div className="panel">
        <div className="panel-head">
          <h2>Recent calls</h2>
          <Link href="/app/sessions" className="btn-link">
            View all
          </Link>
        </div>
        <div className="panel-body tight">
          {recent.length === 0 ? (
            <div style={{ padding: 18 }}>
              <div className="empty">
                No calls yet. Start one above, or upload your files first so the
                coach has something to work from.
              </div>
            </div>
          ) : (
            <div className="row-list">
              {recent.map((session) => (
                <Link
                  key={session.id}
                  href={`/app/sessions/${session.id}`}
                  className="row-item"
                >
                  <span className="doc-icon">C</span>
                  <span className="row-main">
                    <span className="row-title">{session.title}</span>
                    <span className="row-sub">
                      {session.customerName ?? "No client named"} ·{" "}
                      {session._count.messages} lines ·{" "}
                      {session.durationSeconds
                        ? `${Math.ceil(session.durationSeconds / 60)} min`
                        : "in progress"}
                    </span>
                  </span>
                  <span className="btn-link">Open</span>
                </Link>
              ))}
            </div>
          )}
        </div>
      </div>

      <div className="panel">
        <div className="panel-head">
          <h2>Before the call</h2>
          <div className="row" style={{ gap: 8 }}>
            <Link href="/app/documents" className="btn secondary small">
              Files
            </Link>
            <Link href="/app/playbook" className="btn secondary small">
              Playbook
            </Link>
          </div>
        </div>
        <div className="panel-body">
          <p className="small muted" style={{ margin: 0 }}>
            The coach reads your company files for facts and your playbook for style.
            Defaults are Hormozi-style discovery, objections and closing; change them
            to match how you sell.
          </p>
        </div>
      </div>
    </div>
  );
}

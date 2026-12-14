import Link from "next/link";
import { requireUser } from "@/lib/guards";
import { db } from "@/lib/db";
import { usageState } from "@/lib/billing";
import { rollPeriod } from "@/lib/meter";
import { planFor } from "@/lib/plans";
import { DEFAULT_PLAYBOOK } from "@/lib/coaching/playbook";
import { maybeSendAccountEmails } from "@/lib/notifications";
import { UploadForm } from "@/components/UploadForm";

export const dynamic = "force-dynamic";

const localEdition = process.env.LOCAL_EDITION === "1";

function ago(date: Date): string {
  const mins = Math.round((Date.now() - date.getTime()) / 60000);
  if (mins < 1) return "just now";
  if (mins < 60) return `${mins}m ago`;
  const hours = Math.round(mins / 60);
  if (hours < 24) return `${hours}h ago`;
  return `${Math.round(hours / 24)}d ago`;
}

export default async function Dashboard() {
  const user = await requireUser();
  await rollPeriod(user.companyId);

  const [company, documents, calls, recentCalls, recentDocs, playbook] =
    await Promise.all([
      db.company.findUnique({ where: { id: user.companyId } }),
      db.document.count({ where: { companyId: user.companyId, status: "ready" } }),
      db.session.count({ where: { companyId: user.companyId, mode: "coach" } }),
      db.session.findMany({
        where: { companyId: user.companyId, mode: "coach" },
        orderBy: { createdAt: "desc" },
        take: 4,
      }),
      db.document.findMany({
        where: { companyId: user.companyId },
        orderBy: { createdAt: "desc" },
        take: 4,
        select: { id: true, name: true, chunkCount: true, createdAt: true },
      }),
      db.playbook.findUnique({
        where: { companyId: user.companyId },
        select: { content: true },
      }),
    ]);

  if (!company) return null;
  const account = await db.user.findUnique({
    where: { id: user.id },
    select: { emailVerifiedAt: true },
  });
  const needsEmailVerification =
    company.plan === "trial" && !account?.emailVerifiedAt;
  const usage = usageState(company);
  const plan = planFor(company.plan);

  const playbookReady =
    Boolean(playbook) && playbook!.content.trim() !== DEFAULT_PLAYBOOK.trim();
  const setupSteps = [
    {
      done: documents > 0,
      title: "Upload what you sell",
      body: "Pricing, product facts and objection notes. The coach grounds every cue in these.",
      href: "/app/documents",
      cta: "Add a file",
    },
    {
      done: playbookReady,
      title: "Make the playbook yours",
      body: "The default is a strong starting point. Edit the lines you would actually say.",
      href: "/app/playbook",
      cta: "Open the playbook",
    },
    {
      done: calls > 0,
      title: "Run your first coached call",
      body: "Start a call, allow the microphone, and watch the cues appear as the client speaks.",
      href: "/app/coach",
      cta: "Start a call",
    },
  ];
  const setupDone = setupSteps.filter((s) => s.done).length;

  // Lifecycle email is sent lazily here so no scheduler is needed.
  await maybeSendAccountEmails(user.companyId).catch(() => {});

  return (
    <div>
      <div className="page-head">
        <div>
          <h1>Good to see you, {user.name?.split(" ")[0] || "there"}.</h1>
          <p>
            {documents === 0
              ? "Upload what you sell first. The coach reads it before the call."
              : "Start a call and the next line appears as the client speaks."}
          </p>
        </div>
        <Link href="/app/coach" className="btn">
          Start a call
        </Link>
      </div>

      {needsEmailVerification && (
        <div className="notice" style={{ marginBottom: 16 }}>
          Confirm your email before your trial calls can start.{" "}
          <Link href="/app/verify">Send the link again</Link>.
        </div>
      )}

      {company.plan === "trial" && !localEdition && (
        <div className="notice" style={{ marginBottom: 16 }}>
          Free trial · {usage.remaining} of {usage.limit} minutes left
          {company.trialEndsAt
            ? ` · ends ${company.trialEndsAt.toLocaleDateString("en-GB")}`
            : ""}
          . <Link href="/app/billing" className="btn-link">See plans</Link>
        </div>
      )}

      {(usage.pastDue || usage.graceExpired) && (
        <div className="notice" style={{ marginBottom: 16 }}>
          <strong>
            {usage.graceExpired
              ? "Payment failed and the grace period has ended."
              : "Payment failed."}
          </strong>{" "}
          {usage.pastDue && usage.graceEndsAt
            ? `Coaching stops on ${usage.graceEndsAt.toLocaleDateString("en-GB")}. `
            : ""}
          <a className="btn-link" href="/api/billing/manage">
            Update your card
          </a>
          .
        </div>
      )}

      <div className="stat-grid">
        <div className="stat-card">
          <div className="stat-label">
            {localEdition ? "Minutes coached" : "Minutes left"}
          </div>
          <div className="stat-value">
            {localEdition ? usage.used : usage.remaining}
          </div>
          <div className="stat-sub">
            {localEdition
              ? "No limit on the local edition"
              : `${usage.used} of ${usage.limit} used · ${plan.name}`}
          </div>
        </div>
        <div className="stat-card">
          <div className="stat-label">Calls coached</div>
          <div className="stat-value">{calls}</div>
          <div className="stat-sub">Transcripts kept</div>
        </div>
        <div className="stat-card">
          <div className="stat-label">Company files</div>
          <div className="stat-value">{documents}</div>
          <div className="stat-sub">Pricing, objections, product facts</div>
        </div>
      </div>

      {!localEdition &&
        usage.remaining > 0 &&
        usage.remaining <= Math.max(20, Math.round(usage.limit * 0.15)) && (
          <div className="notice" style={{ marginTop: 16 }}>
            <strong>Running low on minutes.</strong> {usage.remaining} left this
            period.{" "}
            <Link href="/app/billing" className="btn-link">
              Top up or move up a plan
            </Link>
            .
          </div>
        )}

      {setupDone < setupSteps.length && (
        <div className="panel">
          <div className="panel-head">
            <h2>Get set up</h2>
            <span className="badge">
              {setupDone} of {setupSteps.length}
            </span>
          </div>
          <div className="panel-body">
            <ul className="setup-list">
              {setupSteps.map((step) => (
                <li key={step.title} className={step.done ? "done" : ""}>
                  <span className="setup-check" aria-hidden>
                    {step.done ? "✓" : ""}
                  </span>
                  <span className="setup-body">
                    <strong>{step.title}</strong>
                    <span className="small muted">{step.body}</span>
                  </span>
                  {!step.done && (
                    <Link href={step.href} className="btn small">
                      {step.cta}
                    </Link>
                  )}
                </li>
              ))}
            </ul>
          </div>
        </div>
      )}

      {documents === 0 ? (
        <div className="panel">
          <div className="panel-head">
            <h2>Add your first file</h2>
            <span className="badge accent">Step 1</span>
          </div>
          <div className="panel-body">
            <UploadForm />
          </div>
        </div>
      ) : (
        <div className="panel">
          <div className="panel-head">
            <h2>Recent files</h2>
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
                  <span className="badge accent">Ready</span>
                </Link>
              ))}
            </div>
          </div>
        </div>
      )}

      <div className="panel">
        <div className="panel-head">
          <h2>Recent calls</h2>
          <Link href="/app/sessions" className="btn-link">
            View all
          </Link>
        </div>
        <div className="panel-body tight">
          {recentCalls.length === 0 ? (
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
              {recentCalls.map((session) => (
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
                      {session.durationSeconds
                        ? `${Math.ceil(session.durationSeconds / 60)} min`
                        : "in progress"}{" "}
                      · {ago(session.createdAt)}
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

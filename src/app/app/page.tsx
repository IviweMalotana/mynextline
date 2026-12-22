import Link from "next/link";
import { requireUser } from "@/lib/guards";
import { db } from "@/lib/db";
import { rollPeriod } from "@/lib/meter";
import { DEFAULT_PLAYBOOK } from "@/lib/coaching/playbook";
import { UploadForm } from "@/components/UploadForm";
import {
  Badge,
  EmptyState,
  InfoRow,
  PageHead,
  Panel,
  StatCard,
} from "@/components/ui";

export const dynamic = "force-dynamic";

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
      db.playbook.findFirst({
        where: { companyId: user.companyId, isDefault: true },
        orderBy: { createdAt: "asc" },
        select: { content: true },
      }),
    ]);

  if (!company) return null;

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

  return (
    <div>
      <PageHead
        title={`Good to see you, ${user.name?.split(" ")[0] || "there"}.`}
        description={
          documents === 0
            ? "Upload what you sell first. The coach reads it before the call."
            : "Start a call and the next line appears as the client speaks."
        }
        action={
          <Link href="/app/coach" className="btn">
            Start a call
          </Link>
        }
      />

      <div className="stat-grid">
        <StatCard
          label="Calls coached"
          value={calls}
          sub="Transcripts and cues kept"
        />
        <StatCard
          label="Company files"
          value={documents}
          sub="Pricing, objections, product facts"
        />
        <StatCard
          label="Playbook"
          value={playbookReady ? "Yours" : "Default"}
          sub={
            playbookReady
              ? "Edited for how you sell"
              : "A starting point you can edit"
          }
        />
      </div>

      {setupDone < setupSteps.length && (
        <Panel
          title="Get set up"
          meta={<Badge>{`${setupDone} of ${setupSteps.length}`}</Badge>}
        >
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
        </Panel>
      )}

      {documents === 0 ? (
        <Panel title="Add your first file" meta={<Badge tone="dark">Step 1</Badge>}>
          <UploadForm />
        </Panel>
      ) : (
        <Panel
          title="Recent files"
          action={
            <Link href="/app/documents" className="btn-link">
              View all
            </Link>
          }
          tight
        >
          {recentDocs.map((doc) => (
            <InfoRow
              key={doc.id}
              href="/app/documents"
              icon="DOC"
              title={doc.name}
              subtitle={`${doc.chunkCount} passages · added ${ago(doc.createdAt)}`}
              trailing={<Badge tone="dark">Ready</Badge>}
            />
          ))}
        </Panel>
      )}

      <Panel
        title="Recent calls"
        action={
          <Link href="/app/sessions" className="btn-link">
            View all
          </Link>
        }
        tight
      >
        {recentCalls.length === 0 ? (
          <EmptyState>
            No calls yet.{" "}
            <Link href="/app/coach" className="btn-link">
              Start one
            </Link>{" "}
            with the next client conversation.
          </EmptyState>
        ) : (
          recentCalls.map((session) => (
            <InfoRow
              key={session.id}
              href={`/app/sessions/${session.id}`}
              icon="C"
              title={session.title}
              subtitle={`${session.customerName ?? "No client named"} · ${
                session.durationSeconds
                  ? `${Math.ceil(session.durationSeconds / 60)} min`
                  : "in progress"
              } · ${ago(session.createdAt)}`}
              trailing={<span className="btn-link">Open</span>}
            />
          ))
        )}
      </Panel>
    </div>
  );
}

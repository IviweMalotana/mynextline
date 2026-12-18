import Link from "next/link";
import { redirect } from "next/navigation";
import { requireUser } from "@/lib/guards";
import { db } from "@/lib/db";
import { startCoaching } from "@/app/actions/coaching";
import { Badge, EmptyState, InfoRow, PageHead, Panel } from "@/components/ui";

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

  return (
    <div>
      <PageHead
        title="Live coaching"
        description="Start a call. It listens, reads your files, and suggests what to say next."
      />

      <Panel title="Start a call" meta={<Badge>Live</Badge>}>
        <form action={startCoaching} className="start-call">
          <div className="field">
            <label htmlFor="customerName">Client (optional)</label>
            <input
              id="customerName"
              name="customerName"
              placeholder="Jordan at Acme"
            />
          </div>
          <div className="field">
            <label htmlFor="title">Call title (optional)</label>
            <input id="title" name="title" placeholder="Renewal call" />
          </div>
          <button className="btn" type="submit">
            Start coaching
          </button>
        </form>
        <p className="small muted" style={{ marginTop: 12 }}>
          The transcript and every cue are saved. Download them when the call
          ends.
        </p>
      </Panel>

      <Panel
        title="Recent calls"
        action={
          <Link href="/app/sessions" className="btn-link">
            View all
          </Link>
        }
        tight
      >
        {recent.length === 0 ? (
          <EmptyState>
            No calls yet. Start one above, or upload your files first so the
            coach has something to work from.
          </EmptyState>
        ) : (
          recent.map((session) => (
            <InfoRow
              key={session.id}
              href={`/app/sessions/${session.id}`}
              icon="C"
              title={session.title}
              subtitle={`${session.customerName ?? "No client named"} · ${
                session._count.messages
              } lines · ${
                session.durationSeconds
                  ? `${Math.ceil(session.durationSeconds / 60)} min`
                  : "in progress"
              }`}
              trailing={<span className="btn-link">Open</span>}
            />
          ))
        )}
      </Panel>

      <Panel
        title="Before the call"
        action={
          <>
            <Link href="/app/documents" className="btn secondary small">
              Files
            </Link>
            <Link href="/app/playbook" className="btn secondary small">
              Playbook
            </Link>
          </>
        }
      >
        <p className="small muted" style={{ margin: 0 }}>
          The coach reads your company files for facts and your playbook for
          style. The playbook starts with discovery, objections and closing
          lines; change them to match how you sell.
        </p>
      </Panel>
    </div>
  );
}

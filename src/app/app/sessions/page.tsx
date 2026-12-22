import Link from "next/link";
import { requireUser } from "@/lib/guards";
import { db } from "@/lib/db";
import { createSession } from "@/app/actions/sessions";
import { SubmitButton } from "@/components/SubmitButton";
import {
  Badge,
  EmptyState,
  InfoRow,
  PageHead,
  Panel,
} from "@/components/ui";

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
      <PageHead
        title="Coaching history"
        description="Every coached call and every customer question, with the answers you were given."
        action={
          <Link href="/app/coach" className="btn">
            Start a call
          </Link>
        }
      />

      <Panel title="Ask a customer question" meta={<Badge>Q&amp;A</Badge>}>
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
      </Panel>

      <Panel title="History" meta={<Badge>{sessions.length}</Badge>} tight>
        {sessions.length === 0 ? (
          <EmptyState>
            Nothing here yet.{" "}
            <Link href="/app/coach" className="btn-link">
              Start a call
            </Link>{" "}
            with the next client conversation, or ask a customer question
            above.
          </EmptyState>
        ) : (
          sessions.map((session) => (
            <InfoRow
              key={session.id}
              href={`/app/sessions/${session.id}`}
              icon={session.mode === "coach" ? "C" : "Q"}
              title={session.title}
              subtitle={`${session.customerName ?? "No client named"} · ${
                session.durationSeconds
                  ? `${Math.ceil(session.durationSeconds / 60)} min`
                  : "no duration"
              } · ${session._count.messages} lines · ${when(session.createdAt)}`}
              trailing={
                <Badge tone={session.mode === "coach" ? "dark" : "neutral"}>
                  {session.mode === "coach" ? "Coached" : "Q&A"}
                </Badge>
              }
            />
          ))
        )}
      </Panel>
    </div>
  );
}

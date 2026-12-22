import Link from "next/link";
import { requireUser } from "@/lib/guards";
import { db } from "@/lib/db";
import { createSession } from "@/app/actions/sessions";
import { SubmitButton } from "@/components/SubmitButton";
import { combineWhere, parseCoachingFilter } from "@/lib/sessions-filter";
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

const COACHING_OPTIONS = [
  { key: "all", label: "All", href: "/app/sessions" },
  { key: "coached", label: "Coached", href: "/app/sessions?coaching=coached" },
] as const;

type SearchParams =
  | Promise<{ coaching?: string | string[] }>
  | { coaching?: string | string[] };

export default async function SessionsPage({
  searchParams,
}: {
  searchParams?: SearchParams;
}) {
  const user = await requireUser();
  const params = (await searchParams) ?? {};
  const coaching = parseCoachingFilter(params.coaching);
  const coachedOnly = coaching === "coached";

  const sessions = await db.session.findMany({
    where: combineWhere(user.companyId, coaching),
    orderBy: { createdAt: "desc" },
    include: { _count: { select: { messages: true } } },
  });

  return (
    <div>
      <PageHead
        title="Calls"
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

      <nav
        aria-label="Filter calls by coaching status"
        style={{
          display: "flex",
          alignItems: "center",
          gap: 8,
          flexWrap: "wrap",
          margin: "0 0 12px",
        }}
      >
        <span className="small muted">Coaching status</span>
        {COACHING_OPTIONS.map((option) => {
          const active = option.key === coaching;
          return (
            <Link
              key={option.key}
              href={option.href}
              aria-current={active ? "true" : undefined}
              className={active ? "btn" : "btn-link"}
            >
              {option.label}
            </Link>
          );
        })}
        {coachedOnly ? (
          <Link href="/app/sessions" className="btn-link">
            Clear filter
          </Link>
        ) : null}
      </nav>

      {coachedOnly ? (
        <p className="small muted" style={{ margin: "0 0 12px" }}>
          Showing coached calls only.{" "}
          <Link href="/app/sessions" className="btn-link">
            Clear filter
          </Link>{" "}
          to see every call again.
        </p>
      ) : null}

      <Panel title="History" meta={<Badge>{sessions.length}</Badge>} tight>
        {sessions.length === 0 ? (
          coachedOnly ? (
            <EmptyState>
              No coached calls match this filter yet.{" "}
              <Link href="/app/sessions" className="btn-link">
                Clear the filter
              </Link>{" "}
              to see every call again.
            </EmptyState>
          ) : (
            <EmptyState>
              Nothing here yet.{" "}
              <Link href="/app/coach" className="btn-link">
                Start a call
              </Link>{" "}
              with the next client conversation, or ask a customer question
              above.
            </EmptyState>
          )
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

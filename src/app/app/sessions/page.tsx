import Link from "next/link";
import { requireUser } from "@/lib/guards";
import { db } from "@/lib/db";
import { createSession } from "@/app/actions/sessions";
import { SubmitButton } from "@/components/SubmitButton";
import { SessionsTable } from "@/components/SessionsTable";
import { Badge, EmptyState, PageHead, Panel } from "@/components/ui";

export const dynamic = "force-dynamic";

export default async function SessionsPage({
  searchParams,
}: {
  searchParams?:
    | Record<string, string | string[] | undefined>
    | Promise<Record<string, string | string[] | undefined>>;
}) {
  const user = await requireUser();
  const params = await Promise.resolve(searchParams);
  const rawView = params?.view;
  const view =
    (Array.isArray(rawView) ? rawView[0] : rawView) === "archived"
      ? "archived"
      : "active";

  const sessions = await db.session.findMany({
    where: {
      companyId: user.companyId,
      archivedAt: view === "archived" ? { not: null } : null,
    },
    orderBy: { createdAt: "desc" },
    include: { _count: { select: { messages: true } } },
  });

  const role =
    (user as unknown as { role?: string; companyRole?: string }).role ??
    (user as unknown as { companyRole?: string }).companyRole;
  const canArchive =
    role === undefined || role.toUpperCase() !== "MEMBER";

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

      <Panel
        title={view === "archived" ? "Archived calls" : "History"}
        meta={<Badge>{sessions.length}</Badge>}
        action={
          <div style={{ display: "flex", gap: "8px" }}>
            <Link
              href="/app/sessions"
              className={view === "active" ? "btn" : "btn-link"}
              aria-current={view === "active" ? "page" : undefined}
            >
              Active
            </Link>
            <Link
              href="/app/sessions?view=archived"
              className={view === "archived" ? "btn" : "btn-link"}
              aria-current={view === "archived" ? "page" : undefined}
            >
              Archived
            </Link>
          </div>
        }
        tight
      >
        {sessions.length === 0 ? (
          <EmptyState>
            {view === "archived" ? (
              "No archived calls yet. Calls you archive will stay here until you restore them."
            ) : (
              <>
                Nothing here yet.{" "}
                <Link href="/app/coach" className="btn-link">
                  Start a call
                </Link>{" "}
                with the next client conversation, or ask a customer question
                above.
              </>
            )}
          </EmptyState>
        ) : (
          <SessionsTable
            sessions={sessions}
            view={view}
            canArchive={canArchive}
          />
        )}
      </Panel>
    </div>
  );
}

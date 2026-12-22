import Link from "next/link";
import { requireUser } from "@/lib/guards";
import { db } from "@/lib/db";
import { logout } from "@/app/actions/auth";
import { DeleteWorkspaceForm } from "./DeleteWorkspaceForm";
import { ChangePasswordForm } from "./ChangePasswordForm";
import { TeamInvites } from "./TeamInvites";
import { Badge, InfoRow, PageHead, Panel } from "@/components/ui";

export const dynamic = "force-dynamic";

export default async function SettingsPage() {
  const user = await requireUser();
  const [documents, chunks, sessions, membership] = await Promise.all([
    db.document.count({ where: { companyId: user.companyId } }),
    db.documentChunk.count({ where: { companyId: user.companyId } }),
    db.session.count({ where: { companyId: user.companyId } }),
    db.membership.findUnique({
      where: {
        userId_companyId: { userId: user.id, companyId: user.companyId },
      },
      select: { role: true },
    }),
  ]);

  const isAdmin =
    membership?.role === "OWNER" || membership?.role === "ADMIN";

  const invites = isAdmin
    ? await db.invite.findMany({
        where: { companyId: user.companyId, status: "pending" },
        orderBy: { createdAt: "desc" },
        select: { id: true, email: true, role: true, createdAt: true },
      })
    : [];

  return (
    <div>
      <PageHead
        title="Settings"
        description="Workspace, sources and sign-in."
      />

      <Panel
        title="Workspace"
        meta={<Badge tone="dark">{user.companyName}</Badge>}
        tight
      >
        <InfoRow
          icon="CO"
          title={user.companyName}
          subtitle="Company workspace"
          trailing={<Badge>{sessions} calls</Badge>}
        />
        <InfoRow
          icon="YO"
          title={user.name ?? "You"}
          subtitle={`${user.email} · Owner`}
        />
      </Panel>

      {isAdmin ? (
        <Panel
          title="Team invites"
          meta={
            <Badge>
              {invites.length === 1 ? "1 pending" : `${invites.length} pending`}
            </Badge>
          }
        >
          <TeamInvites
            invites={invites.map((invite) => ({
              id: invite.id,
              email: invite.email,
              role: invite.role,
              createdAt: invite.createdAt.toISOString(),
            }))}
          />
        </Panel>
      ) : null}

      <Panel
        title="Sources"
        meta={<Badge>{documents} documents</Badge>}
      >
        <p style={{ marginTop: 0, color: "var(--muted)", fontSize: 13.5 }}>
          {documents} documents are indexed into {chunks} passages. Answers are
          retrieved only from these files.
        </p>
        <Link href="/app/documents" className="btn secondary small">
          Manage documents
        </Link>
      </Panel>

      <Panel title="Session">
        <form action={logout}>
          <button className="btn secondary" type="submit">
            Sign out
          </button>
        </form>
      </Panel>

      <Panel title="Password">
        <ChangePasswordForm />
      </Panel>

      <Panel title="Delete workspace" meta={<Badge tone="warn">Permanent</Badge>}>
        <DeleteWorkspaceForm email={user.email} />
      </Panel>
    </div>
  );
}

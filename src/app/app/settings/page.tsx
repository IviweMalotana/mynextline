import Link from "next/link";
import { requireUser } from "@/lib/guards";
import { db } from "@/lib/db";
import { logout } from "@/app/actions/auth";
import { duplicateDefaultPlaybook } from "@/app/actions/playbook";
import { DeleteWorkspaceForm } from "./DeleteWorkspaceForm";
import { ChangePasswordForm } from "./ChangePasswordForm";
import { SubmitButton } from "@/components/SubmitButton";
import { Badge, InfoRow, PageHead, Panel } from "@/components/ui";

export const dynamic = "force-dynamic";

export default async function SettingsPage() {
  const user = await requireUser();
  const [documents, chunks, sessions, defaultPlaybook, membership] =
    await Promise.all([
      db.document.count({ where: { companyId: user.companyId } }),
      db.documentChunk.count({ where: { companyId: user.companyId } }),
      db.session.count({ where: { companyId: user.companyId } }),
      db.playbook.findFirst({
        where: { companyId: user.companyId, isDefault: true },
        orderBy: { createdAt: "asc" },
      }),
      db.membership.findFirst({
        where: { userId: user.id, companyId: user.companyId },
      }),
    ]);

  const canCreatePlaybooks = membership?.role === "OWNER";
  const canDuplicateDefault = canCreatePlaybooks && !!defaultPlaybook?.isDefault;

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

      <Panel
        title="Playbooks"
        meta={<Badge>{defaultPlaybook ? "Default available" : "None"}</Badge>}
      >
        <p style={{ marginTop: 0, color: "var(--muted)", fontSize: 13.5 }}>
          Duplicate the default playbook to create an independent copy you can
          open and edit without changing the original.
        </p>
        {defaultPlaybook ? (
          <InfoRow
            icon="PB"
            title={defaultPlaybook.name}
            subtitle="Default playbook · used as the starting point for copies"
            trailing={
              canDuplicateDefault ? (
                <form action={duplicateDefaultPlaybook}>
                  <SubmitButton className="btn secondary small" pendingText="Duplicating...">
                    Duplicate
                  </SubmitButton>
                </form>
              ) : undefined
            }
          />
        ) : (
          <p style={{ color: "var(--muted)", fontSize: 13.5 }}>
            No default playbook has been created for this workspace yet.
          </p>
        )}
        <div style={{ marginTop: 12 }}>
          <Link href="/app/playbook" className="btn secondary small">
            Open playbook
          </Link>
        </div>
      </Panel>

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

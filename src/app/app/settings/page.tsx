import Link from "next/link";
import { requireUser } from "@/lib/guards";
import { db } from "@/lib/db";
import { logout } from "@/app/actions/auth";
import { duplicatePlaybook } from "@/app/actions/playbook";
import { DeleteWorkspaceForm } from "./DeleteWorkspaceForm";
import { ChangePasswordForm } from "./ChangePasswordForm";
import { Badge, InfoRow, PageHead, Panel } from "@/components/ui";

export const dynamic = "force-dynamic";

export default async function SettingsPage({
  searchParams,
}: {
  searchParams?:
    | { copied?: string | string[]; copyError?: string | string[] }
    | Promise<{ copied?: string | string[]; copyError?: string | string[] }>;
}) {
  const user = await requireUser();
  const params = (await searchParams) ?? {};
  const copiedRaw = params.copied;
  const copiedName = Array.isArray(copiedRaw) ? copiedRaw[0] : copiedRaw;
  const copyError = Boolean(params.copyError);

  const [documents, chunks, sessions] = await Promise.all([
    db.document.count({ where: { companyId: user.companyId } }),
    db.documentChunk.count({ where: { companyId: user.companyId } }),
    db.session.count({ where: { companyId: user.companyId } }),
  ]);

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

      <Panel title="Playbook" meta={<Badge>Default</Badge>}>
        {copiedName ? (
          <p
            role="status"
            style={{ marginTop: 0, color: "var(--muted)", fontSize: 13.5 }}
          >
            Created &ldquo;{copiedName}&rdquo;. You own this copy — the default
            playbook is unchanged.
          </p>
        ) : null}
        {copyError ? (
          <p style={{ marginTop: 0, color: "var(--muted)", fontSize: 13.5 }}>
            Could not create a copy just now. Please try again.
          </p>
        ) : null}
        <p style={{ marginTop: 0, color: "var(--muted)", fontSize: 13.5 }}>
          Make your own copy of the default coaching playbook. The default is
          never changed, so other users keep the standard content.
        </p>
        <form action={duplicatePlaybook}>
          <button className="btn secondary" type="submit">
            Duplicate default playbook
          </button>
        </form>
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

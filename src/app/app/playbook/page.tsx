import Link from "next/link";
import { requireUser } from "@/lib/guards";
import { db } from "@/lib/db";
import { DEFAULT_PLAYBOOK, ensurePlaybook } from "@/lib/coaching/playbook";
import { PlaybookForm } from "@/components/PlaybookForm";

export const dynamic = "force-dynamic";

type PlaybookSearchParams = { id?: string; created?: string };

export default async function PlaybookPage({
  searchParams,
}: {
  searchParams?: Promise<PlaybookSearchParams> | PlaybookSearchParams;
}) {
  const user = await requireUser();
  const sp: PlaybookSearchParams = (await searchParams) ?? {};

  await ensurePlaybook(user.companyId);

  const playbooks = await db.playbook.findMany({
    where: { companyId: user.companyId },
    orderBy: { createdAt: "asc" },
  });

  const requestedId = typeof sp.id === "string" ? sp.id : "";
  const selected =
    playbooks.find((p) => p.id === requestedId) ??
    playbooks.find((p) => p.isDefault) ??
    playbooks[0];

  return (
    <div>
      <div className="page-head">
        <div>
          <h1>Playbook</h1>
          <p>
            How you want to be coached: discovery, objections, closing, and the words
            you actually use. The first draft is a starting point; replace it with your own words.
          </p>
        </div>
        <Link href="/app/settings" className="btn secondary small">
          Duplicate in Settings
        </Link>
      </div>

      {sp.created === "1" && selected && (
        <div className="panel" style={{ marginBottom: 14 }}>
          <div
            className="panel-body row"
            style={{ gap: 10, alignItems: "center", flexWrap: "wrap" }}
          >
            <span className="badge accent">Created</span>
            <span>
              {selected.name} is ready. It is an independent copy — edits here never
              change the default playbook.
            </span>
          </div>
        </div>
      )}

      {playbooks.length > 1 && (
        <div
          className="row"
          style={{ gap: 8, marginBottom: 14, flexWrap: "wrap" }}
        >
          {playbooks.map((p) => (
            <Link
              key={p.id}
              href={`/app/playbook?id=${encodeURIComponent(p.id)}`}
              className={p.id === selected?.id ? "badge accent" : "badge"}
            >
              {p.name}
            </Link>
          ))}
        </div>
      )}

      {selected ? (
        <PlaybookForm
          key={selected.id}
          playbookId={selected.id}
          name={selected.name}
          content={selected.content}
          defaultContent={DEFAULT_PLAYBOOK}
          isDefault={selected.isDefault}
        />
      ) : (
        <div className="panel">
          <div className="panel-body">
            <p className="small muted" style={{ margin: 0 }}>
              No playbook is available for this workspace yet.
            </p>
          </div>
        </div>
      )}
    </div>
  );
}

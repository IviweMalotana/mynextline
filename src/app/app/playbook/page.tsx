import { requireUser } from "@/lib/guards";
import { DEFAULT_PLAYBOOK, ensurePlaybook } from "@/lib/coaching/playbook";
import { PlaybookForm } from "@/components/PlaybookForm";

export const dynamic = "force-dynamic";

export default async function PlaybookPage() {
  const user = await requireUser();
  const content = await ensurePlaybook(user.companyId);

  return (
    <div>
      <div className="page-head">
        <div>
          <h1
            style={{
              display: "flex",
              flexWrap: "wrap",
              alignItems: "center",
              gap: 8,
            }}
          >
            Playbook
            <span
              style={{
                display: "inline-block",
                whiteSpace: "nowrap",
                padding: "3px 9px",
                borderRadius: 999,
                border: "1px solid var(--line)",
                background: "var(--sand)",
                color: "var(--ink)",
                fontSize: 10.5,
                fontWeight: 700,
                letterSpacing: "0.06em",
                lineHeight: 1.4,
              }}
            >
              Beta
            </span>
          </h1>
          <p>
            How you want to be coached: discovery, objections, closing, and the words
            you actually use. The first draft is a starting point; replace it with your own words.
          </p>
        </div>
      </div>
      <PlaybookForm content={content} defaultContent={DEFAULT_PLAYBOOK} />
    </div>
  );
}

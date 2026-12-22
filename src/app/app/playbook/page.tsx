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
          <h1>
            Playbook{" "}
            <span
              className="badge"
              style={{ marginLeft: 8, fontStyle: "normal" }}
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

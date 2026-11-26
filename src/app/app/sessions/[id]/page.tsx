import Link from "next/link";
import { notFound } from "next/navigation";
import { requireUser } from "@/lib/guards";
import { db } from "@/lib/db";
import { AskForm } from "@/components/AskForm";
import { deleteSession } from "@/app/actions/sessions";

export const dynamic = "force-dynamic";

interface Citation {
  chunkId?: string;
  documentId?: string;
  documentName?: string;
  text?: string;
}

function parseCitations(raw: string): Citation[] {
  try {
    const value = JSON.parse(raw);
    return Array.isArray(value) ? value : [];
  } catch {
    return [];
  }
}

/** Citations are excerpts, not documents. Strip Markdown noise for reading. */
function cleanSource(text: string): string {
  return text
    .replace(/^#{1,6}\s*/gm, "")
    .replace(/^[-*]\s*/gm, "")
    .replace(/\n+/g, " ")
    .replace(/\s{2,}/g, " ")
    .trim();
}

function cleanAnswer(text: string): string {
  return text.replace(/(^|\n)_([^_]+)_/g, "$1$2");
}

export default async function SessionPage({
  params,
}: {
  params: { id: string };
}) {
  const user = await requireUser();
  const session = await db.session.findFirst({
    where: { id: params.id, companyId: user.companyId },
    include: { messages: { orderBy: { createdAt: "asc" } } },
  });
  if (!session) notFound();

  return (
    <div>
      <div className="page-head">
        <div>
          <Link
            href="/app/sessions"
            style={{ color: "var(--muted)", fontSize: 12 }}
          >
            ← Conversations
          </Link>
          <h1 style={{ marginTop: 6 }}>{session.title}</h1>
          <p>
            {session.customerName ?? "No customer named"} ·{" "}
            {session.messages.length} messages
          </p>
        </div>
        <div className="page-actions">
          <form action={deleteSession}>
            <input type="hidden" name="id" value={session.id} />
            <button className="btn danger small" type="submit">
              Delete conversation
            </button>
          </form>
        </div>
      </div>

      <div className="panel" style={{ overflow: "visible" }}>
        <div className="thread">
          {session.messages.length === 0 && (
            <div className="empty" style={{ width: "100%" }}>
              <strong style={{ display: "block", marginBottom: 6, color: "var(--ink)" }}>
                Ask the first question.
              </strong>
              Paste the customer&apos;s message below. Sales Assist will answer from
              your uploaded files and show which passages it used.
              <div
                style={{
                  marginTop: 14,
                  display: "flex",
                  flexWrap: "wrap",
                  gap: 8,
                  justifyContent: "center",
                  color: "var(--muted)",
                  fontSize: 12,
                }}
              >
                <span className="file-chip">What does the implementation fee cover?</span>
                <span className="file-chip">Where is the data hosted?</span>
                <span className="file-chip">What is the support SLA?</span>
              </div>
            </div>
          )}

          {session.messages.map((message) => {
            const citations = parseCitations(message.citations);
            return (
              <div
                key={message.id}
                className={`msg ${message.role === "user" ? "user" : "assistant"}`}
              >
                <span className="msg-avatar">
                  {message.role === "user" ? "You" : "SA"}
                </span>
                <div className="msg-body">
                  <div className="msg-name">
                    {message.role === "user" ? "You" : "Sales Assist"}
                  </div>
                  <div className="bubble">{cleanAnswer(message.content)}</div>
                  {message.role === "assistant" && citations.length > 0 && (
                    <div className="citations">
                      {citations.map((citation, index) => (
                        <div className="citation" key={citation.chunkId ?? index}>
                          <div className="citation-head">
                            <span>[{index + 1}]</span>
                            {citation.documentName ?? "Source"}
                          </div>
                          {citation.text && (
                            <div className="citation-text">
                              {cleanSource(citation.text).slice(0, 360)}
                              {cleanSource(citation.text).length > 360 ? "..." : ""}
                            </div>
                          )}
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              </div>
            );
          })}
          <div id="latest" />
        </div>

        <AskForm sessionId={session.id} />
      </div>
    </div>
  );
}

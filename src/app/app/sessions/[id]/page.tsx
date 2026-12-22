import Link from "next/link";
import { notFound } from "next/navigation";
import { requireUser } from "@/lib/guards";
import { db } from "@/lib/db";
import { AskForm } from "@/components/AskForm";
import { DownloadTranscriptButton } from "@/components/DownloadTranscriptButton";
import { deleteSession } from "@/app/actions/sessions";
import { parseRecap } from "@/lib/coaching/recap";
import { Badge, EmptyState, Panel } from "@/components/ui";

export const dynamic = "force-dynamic";

interface Cue {
  kind?: string;
  title?: string;
  say?: string;
  why?: string;
}

function parseCues(raw: string): Cue[] | null {
  try {
    const value = JSON.parse(raw) as { cues?: Cue[] };
    return Array.isArray(value.cues) ? value.cues : null;
  } catch {
    return null;
  }
}

interface Citation {
  documentName?: string;
  text?: string;
}

function parseCitations(raw: string): Citation[] {
  try {
    const value = JSON.parse(raw) as unknown;
    if (!Array.isArray(value)) return [];
    return value.filter((item): item is Citation => Boolean(item && typeof item === "object"));
  } catch {
    return [];
  }
}

export default async function SessionPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  const user = await requireUser();
  const session = await db.session.findFirst({
    where: { id, companyId: user.companyId },
    include: { messages: { orderBy: { createdAt: "asc" } } },
  });
  if (!session) notFound();

  const isCoach = session.mode === "coach";
  const hasTranscript = session.messages.length > 0;
  const recap = isCoach
    ? session.messages
        .map((message) => (message.role === "recap" ? parseRecap(message.content) : null))
        .find((value) => value !== null) ?? null
    : null;

  return (
    <div>
      <div className="page-head">
        <div>
          <Link href="/app/sessions" className="btn-link">
            ← Calls
          </Link>
          <h1 style={{ marginTop: 8 }}>{session.title}</h1>
          <p>
            {session.customerName ?? "No client named"} ·{" "}
            {session.durationSeconds
              ? `${Math.ceil(session.durationSeconds / 60)} minutes`
              : "no duration"}{" "}
            · {session.messages.length} lines
          </p>
        </div>
        <div className="page-actions">
          {hasTranscript ? (
            <DownloadTranscriptButton sessionId={session.id} />
          ) : (
            <button
              className="btn secondary small"
              type="button"
              disabled
              title="No transcript yet"
            >
              Download transcript
            </button>
          )}
          <form action={deleteSession}>
            <input type="hidden" name="id" value={session.id} />
            <button className="btn danger small" type="submit">
              Delete
            </button>
          </form>
        </div>
      </div>

      {recap && (
        <Panel
          title="Recap"
          meta={
            <Badge>
              {recap.generatedBy === "fallback" ? "Auto" : recap.generatedBy}
            </Badge>
          }
        >
          <p style={{ marginTop: 0 }}>{recap.summary}</p>
          {recap.objections.length > 0 && (
            <>
              <h3 className="recap-label">Objections</h3>
              <ul className="recap-list">
                {recap.objections.map((item, i) => (
                  <li key={i}>{item}</li>
                ))}
              </ul>
            </>
          )}
          {recap.nextSteps.length > 0 && (
            <>
              <h3 className="recap-label">Next steps</h3>
              <ul className="recap-list">
                {recap.nextSteps.map((item, i) => (
                  <li key={i}>{item}</li>
                ))}
              </ul>
            </>
          )}
        </Panel>
      )}

      {isCoach ? (
        <div className="coach-transcript">
          {session.messages.length === 0 && (
            <Panel>
              <EmptyState>
                This call has no transcript. Start a new call and speak, or type
                the client&apos;s lines.
              </EmptyState>
            </Panel>
          )}

          {session.messages.map((message) => {
            if (message.role === "client") {
              return (
                <div key={message.id} className="transcript-line">
                  <span className="coach-who">
                    {message.createdAt.toLocaleTimeString("en-GB", {
                      hour: "2-digit",
                      minute: "2-digit",
                    })}
                  </span>
                  <p>{message.content}</p>
                </div>
              );
            }

            const cues = parseCues(message.content);
            if (!cues) return null;
            return (
              <div key={message.id} className="transcript-cues">
                {cues.map((cue, i) => (
                  <article key={i} className="cue">
                    <div className="cue-top">
                      <span className={`cue-kind ${cue.kind ?? "note"}`}>
                        {cue.kind ?? "note"}
                      </span>
                      <strong>{cue.title ?? "Next move"}</strong>
                    </div>
                    <p className="cue-say">{cue.say}</p>
                    {cue.why && <p className="cue-why">{cue.why}</p>}
                  </article>
                ))}
              </div>
            );
          })}
        </div>
      ) : (
        <Panel>
          <div className="thread">
            {session.messages.length === 0 && (
              <EmptyState>
                Ask the first question. Answers are grounded in your uploaded
                files.
              </EmptyState>
            )}
            {session.messages.map((message) => {
              const citations =
                message.role === "user" ? [] : parseCitations(message.citations);
              return (
                <div
                  key={message.id}
                  className={`msg ${message.role === "user" ? "user" : "assistant"}`}
                >
                  <span className="msg-avatar">
                    {message.role === "user" ? "You" : "W"}
                  </span>
                  <div className="msg-body">
                    <div className="msg-name">
                      {message.role === "user" ? "You" : "whatsmynextline"}
                    </div>
                    <div className="bubble">{message.content}</div>
                    {citations.length > 0 && (
                      <div className="citations">
                        {citations.map((citation, i) => (
                          <div key={`${message.id}-${i}`} className="citation">
                            <div className="citation-head">
                              Source · {citation.documentName ?? "Company file"}
                            </div>
                            <div className="citation-text">
                              {citation.text ?? ""}
                            </div>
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
        </Panel>
      )}
    </div>
  );
}

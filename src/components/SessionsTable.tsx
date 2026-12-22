"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Badge, EmptyState, InfoRow, Notice } from "@/components/ui";
import { bulkArchiveSessions, bulkRestoreSessions } from "@/app/actions/sessions";

export type SessionsTableSession = {
  id: string;
  title: string;
  customerName: string | null;
  mode: string;
  durationSeconds: number;
  createdAt: Date;
  _count: { messages: number };
};

function when(date: Date): string {
  return date.toLocaleDateString("en-GB", {
    day: "numeric",
    month: "short",
    year: "numeric",
  });
}

function plural(count: number, singular: string): string {
  return `${count} ${count === 1 ? singular : `${singular}s`}`;
}

export function SessionsTable({
  sessions,
  view,
  canArchive,
}: {
  sessions: SessionsTableSession[];
  view: "active" | "archived";
  canArchive: boolean;
}) {
  const router = useRouter();
  const [selected, setSelected] = useState<string[]>([]);
  const [pending, setPending] = useState(false);
  const [message, setMessage] = useState<{
    tone: "neutral" | "danger";
    text: string;
  } | null>(null);
  const selectAllRef = useRef<HTMLInputElement>(null);

  const sessionIds = useMemo(
    () => new Set(sessions.map((session) => session.id)),
    [sessions],
  );

  const selectedIds = useMemo(
    () => selected.filter((id) => sessionIds.has(id)),
    [selected, sessionIds],
  );
  const selectedCount = selectedIds.length;
  const allSelected =
    sessions.length > 0 && selectedCount === sessions.length;

  useEffect(() => {
    setSelected((prev) => {
      const next = prev.filter((id) => sessionIds.has(id));
      return next.length === prev.length ? prev : next;
    });
  }, [sessionIds]);

  useEffect(() => {
    if (selectAllRef.current) {
      selectAllRef.current.indeterminate =
        selectedCount > 0 && !allSelected;
    }
  }, [selectedCount, allSelected]);

  const toggle = (id: string) => {
    setSelected((prev) =>
      prev.includes(id)
        ? prev.filter((value) => value !== id)
        : [...prev, id],
    );
  };

  const toggleAll = () => {
    setSelected(allSelected ? [] : sessions.map((session) => session.id));
  };

  const archiveAction = view === "active";
  const actionLabel = archiveAction ? "Archive" : "Restore";
  const pendingLabel = archiveAction ? "Archiving..." : "Restoring...";

  const handleBulk = async () => {
    if (pending) return;
    const ids = selectedIds;
    if (ids.length === 0) return;

    const verb = archiveAction ? "archive" : "restore";
    const prompt = archiveAction
      ? `Archive ${plural(ids.length, "call")}? You can restore them from the Archived view.`
      : `Restore ${plural(ids.length, "call")}? They will return to the active Calls list.`;
    if (!window.confirm(prompt)) return;

    setPending(true);
    setMessage(null);

    try {
      const result = archiveAction
        ? await bulkArchiveSessions(ids)
        : await bulkRestoreSessions(ids);

      const done = "archived" in result ? result.archived : result.restored;
      const past = archiveAction ? "archived" : "restored";
      const already = archiveAction ? "archived" : "active";
      const parts: string[] = [];

      if (done > 0) {
        parts.push(
          `${archiveAction ? "Archived" : "Restored"} ${plural(done, "call")}.`,
        );
      } else {
        parts.push(`No calls were ${past}.`);
      }

      if (result.skipped.length > 0) {
        parts.push(
          `${plural(result.skipped.length, "call")} ${
            result.skipped.length === 1 ? "was" : "were"
          } already ${already}.`,
        );
      }

      if (result.denied.length > 0) {
        parts.push(
          `${plural(result.denied.length, "call")} could not be ${past} because you do not have permission.`,
        );
      }

      setMessage({
        tone: result.denied.length > 0 ? "danger" : "neutral",
        text: parts.join(" "),
      });
      setSelected([]);
      router.refresh();
    } catch {
      setMessage({
        tone: "danger",
        text: `Could not ${verb} the selected calls. Please try again.`,
      });
    } finally {
      setPending(false);
    }
  };

  return (
    <div>
      {message && (
        <div style={{ marginBottom: 12 }}>
          <Notice tone={message.tone}>{message.text}</Notice>
        </div>
      )}

      {canArchive && sessions.length > 0 && (
        <div
          style={{
            display: "flex",
            alignItems: "center",
            justifyContent: "space-between",
            gap: 12,
            flexWrap: "wrap",
            padding: "10px 12px",
          }}
        >
          <label
            style={{
              display: "inline-flex",
              alignItems: "center",
              gap: 8,
              cursor: "pointer",
            }}
          >
            <input
              ref={selectAllRef}
              type="checkbox"
              checked={allSelected}
              onChange={toggleAll}
              disabled={pending}
              aria-label="Select all calls"
            />
            <span className="small">Select all ({sessions.length})</span>
          </label>

          <div
            style={{
              display: "flex",
              alignItems: "center",
              gap: 12,
              flexWrap: "wrap",
            }}
          >
            <span className="small muted">
              {selectedCount === 0
                ? `0 of ${sessions.length} selected`
                : allSelected
                  ? `All ${sessions.length} selected`
                  : `${selectedCount} of ${sessions.length} selected`}
            </span>
            <button
              type="button"
              className="btn"
              onClick={handleBulk}
              disabled={selectedCount === 0 || pending}
              style={{
                opacity: selectedCount === 0 || pending ? 0.55 : 1,
                cursor:
                  selectedCount === 0 || pending ? "not-allowed" : "pointer",
              }}
            >
              {pending
                ? pendingLabel
                : `${actionLabel}${selectedCount > 0 ? ` (${selectedCount})` : ""}`}
            </button>
          </div>
        </div>
      )}

      {sessions.length === 0 ? (
        <EmptyState>
          {view === "archived"
            ? "No archived calls."
            : "Nothing here yet. Start a call with the next client conversation."}
        </EmptyState>
      ) : (
        sessions.map((session) => (
          <InfoRow
            key={session.id}
            icon={
              canArchive ? (
                <input
                  type="checkbox"
                  checked={selectedIds.includes(session.id)}
                  onChange={() => toggle(session.id)}
                  disabled={pending}
                  aria-label={`Select ${session.title}`}
                />
              ) : session.mode === "coach" ? (
                "C"
              ) : (
                "Q"
              )
            }
            title={
              <Link
                href={`/app/sessions/${session.id}`}
                className="btn-link"
              >
                {session.title}
              </Link>
            }
            subtitle={`${session.customerName ?? "No client named"} · ${
              session.durationSeconds
                ? `${Math.ceil(session.durationSeconds / 60)} min`
                : "no duration"
            } · ${session._count.messages} lines · ${when(
              session.createdAt,
            )}`}
            trailing={
              <Badge tone={session.mode === "coach" ? "dark" : "neutral"}>
                {session.mode === "coach" ? "Coached" : "Q&A"}
              </Badge>
            }
          />
        ))
      )}
    </div>
  );
}

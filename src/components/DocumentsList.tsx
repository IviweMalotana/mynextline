"use client";

import { useRef, useState } from "react";
import { deleteDocument } from "@/app/actions/documents";
import { Badge, EmptyState, InfoRow, Panel } from "@/components/ui";

export type DocumentListItem = {
  id: string;
  name: string;
  size: number;
  status: string;
  chunkCount: number;
  error: string | null;
  created: string;
};

function size(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${Math.round(bytes / 1024)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

export function DocumentsList({
  documents,
}: {
  documents: DocumentListItem[];
}) {
  const [query, setQuery] = useState("");
  const inputRef = useRef<HTMLInputElement>(null);

  // Whitespace-only input does not count as text, so it neither filters nor
  // shows the clear action.
  const term = query.trim();
  const hasQuery = term.length > 0;
  const needle = term.toLowerCase();
  const filtered = hasQuery
    ? documents.filter((doc) => doc.name.toLowerCase().includes(needle))
    : documents;

  const countLabel = hasQuery
    ? `${filtered.length} of ${documents.length} document${
        documents.length === 1 ? "" : "s"
      }`
    : `${documents.length} document${documents.length === 1 ? "" : "s"}`;

  function clearSearch() {
    setQuery("");
    inputRef.current?.focus();
  }

  return (
    <Panel title="Your files" meta={<Badge>{countLabel}</Badge>} tight>
      <div
        style={{
          padding: "14px 20px",
          borderBottom: "1px solid var(--line)",
        }}
      >
        <input
          ref={inputRef}
          type="text"
          value={query}
          onChange={(event) => setQuery(event.target.value)}
          placeholder="Search documents"
          aria-label="Search documents"
          style={{ width: "100%", minHeight: 40, padding: "8px 12px" }}
        />
        {hasQuery && (
          <button
            type="button"
            className="btn-link"
            onClick={clearSearch}
            style={{ padding: 0, marginTop: 8, display: "inline-block" }}
          >
            Clear search
          </button>
        )}
      </div>
      {documents.length === 0 ? (
        <EmptyState>
          Nothing uploaded yet. Add a pricing sheet, a product one-pager or
          your security FAQ.
        </EmptyState>
      ) : filtered.length === 0 ? (
        <EmptyState>No documents match “{term}”.</EmptyState>
      ) : (
        filtered.map((doc) => (
          <InfoRow
            key={doc.id}
            icon="DOC"
            title={doc.name}
            subtitle={
              <>
                {doc.status === "ready"
                  ? `${doc.chunkCount} passages · ${size(doc.size)}`
                  : doc.error ?? "Could not read this file"}
                {" · "}
                {doc.created}
              </>
            }
            trailing={
              <>
                <Badge tone={doc.status === "ready" ? "dark" : "warn"}>
                  {doc.status === "ready" ? "Indexed" : "Failed"}
                </Badge>
                <form action={deleteDocument}>
                  <input type="hidden" name="id" value={doc.id} />
                  <button className="btn danger small" type="submit">
                    Remove
                  </button>
                </form>
              </>
            }
          />
        ))
      )}
    </Panel>
  );
}

"use client";

import { useState } from "react";
import { deleteDocument } from "@/app/actions/documents";
import { filterDocumentsByName } from "@/lib/document-search";
import { Badge, InfoRow } from "@/components/ui";

export type DocumentListItem = {
  id: string;
  name: string;
  subtitle: string;
  ready: boolean;
};

export function DocumentList({
  documents,
}: {
  documents: DocumentListItem[];
}) {
  const [query, setQuery] = useState("");
  const visible = filterDocumentsByName(documents, query);

  return (
    <>
      <div
        style={{
          display: "flex",
          flexDirection: "column",
          gap: 6,
          padding: "12px 16px",
        }}
      >
        <label
          htmlFor="document-search"
          style={{ fontSize: 12, fontWeight: 600 }}
        >
          Search documents by name
        </label>
        <input
          id="document-search"
          type="search"
          value={query}
          onChange={(event) => setQuery(event.target.value)}
          placeholder="Type part of a file name"
          style={{ width: "100%" }}
        />
      </div>

      {visible.length === 0 ? (
        <div style={{ padding: "24px 16px", textAlign: "center" }}>
          <p
            style={{
              margin: "0 0 12px",
              color: "var(--faint, #6b7280)",
              fontSize: 14,
            }}
          >
            No documents match your search
          </p>
          <button
            className="btn secondary small"
            type="button"
            onClick={() => setQuery("")}
          >
            Clear search
          </button>
        </div>
      ) : (
        visible.map((doc) => (
          <InfoRow
            key={doc.id}
            icon="DOC"
            title={doc.name}
            subtitle={doc.subtitle}
            trailing={
              <>
                <Badge tone={doc.ready ? "dark" : "warn"}>
                  {doc.ready ? "Indexed" : "Failed"}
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
    </>
  );
}

import Link from "next/link";
import { requireUser } from "@/lib/guards";
import { db } from "@/lib/db";
import { UploadForm } from "@/components/UploadForm";
import { deleteDocument } from "@/app/actions/documents";

export const dynamic = "force-dynamic";

function size(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${Math.round(bytes / 1024)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

export default async function DocumentsPage() {
  const user = await requireUser();
  const documents = await db.document.findMany({
    where: { companyId: user.companyId },
    orderBy: { createdAt: "desc" },
    select: {
      id: true,
      name: true,
      mime: true,
      size: true,
      status: true,
      chunkCount: true,
      createdAt: true,
      error: true,
    },
  });

  return (
    <div>
      <div className="page-head">
        <div>
          <h1>Documents</h1>
          <p>
            The source of truth for every answer. Upload the files a good
            colleague would reach for.
          </p>
        </div>
        <Link href="/app/sessions" className="btn secondary small">
          Ask a question
        </Link>
      </div>

      <div className="panel">
        <div className="panel-head">
          <h2>Add a document</h2>
          <span className="badge accent">Private to {user.companyName}</span>
        </div>
        <div className="panel-body">
          <UploadForm />
          <p style={{ margin: "12px 0 0", color: "var(--faint)", fontSize: 11.5 }}>
            Scanned PDFs with no text layer will not index. Export a text PDF or
            paste the text into a .txt file.
          </p>
        </div>
      </div>

      <div className="panel">
        <div className="panel-head">
          <h2>Your files</h2>
          <span className="badge">
            {documents.length} document{documents.length === 1 ? "" : "s"}
          </span>
        </div>
        <div className="panel-body tight">
          {documents.length === 0 ? (
            <div style={{ padding: 18 }}>
              <div className="empty">
                Nothing uploaded yet. Add a pricing sheet, a product one-pager or
                your security FAQ.
              </div>
            </div>
          ) : (
            <div className="row-list">
              {documents.map((doc) => (
                <div key={doc.id} className="row-item">
                  <span className="doc-icon">DOC</span>
                  <span className="row-main">
                    <span className="row-title">{doc.name}</span>
                    <span className="row-sub">
                      {doc.status === "ready"
                        ? `${doc.chunkCount} passages · ${size(doc.size)}`
                        : doc.error ?? "Could not read this file"}
                      {" · "}
                      {doc.createdAt.toLocaleDateString("en-GB", {
                        day: "numeric",
                        month: "short",
                        year: "numeric",
                      })}
                    </span>
                  </span>
                  <span className={`badge ${doc.status === "ready" ? "accent" : "warn"}`}>
                    {doc.status === "ready" ? "Indexed" : "Failed"}
                  </span>
                  <form action={deleteDocument}>
                    <input type="hidden" name="id" value={doc.id} />
                    <button className="btn danger small" type="submit">
                      Remove
                    </button>
                  </form>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

import Link from "next/link";
import { requireUser } from "@/lib/guards";
import { db } from "@/lib/db";
import { UploadForm } from "@/components/UploadForm";
import { DocumentList } from "@/components/DocumentList";
import {
  Badge,
  EmptyState,
  PageHead,
  Panel,
} from "@/components/ui";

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

  const items = documents.map((doc) => {
    const statusText =
      doc.status === "ready"
        ? `${doc.chunkCount} passages · ${size(doc.size)}`
        : doc.error ?? "Could not read this file";
    const created = doc.createdAt.toLocaleDateString("en-GB", {
      day: "numeric",
      month: "short",
      year: "numeric",
    });
    return {
      id: doc.id,
      name: doc.name,
      subtitle: `${statusText} · ${created}`,
      ready: doc.status === "ready",
    };
  });

  return (
    <div>
      <PageHead
        title="Documents"
        description="The source of truth for every answer. Upload the files a good colleague would reach for."
        action={
          <Link href="/app/sessions" className="btn secondary small">
            Ask a question
          </Link>
        }
      />

      <Panel
        title="Add a document"
        meta={<Badge tone="dark">Private to {user.companyName}</Badge>}
      >
        <UploadForm />
        <p style={{ margin: "12px 0 0", color: "var(--faint)", fontSize: 12 }}>
          Scanned PDFs with no text layer will not index. Export a text PDF or
          paste the text into a .txt file.
        </p>
      </Panel>

      <Panel
        title="Your files"
        meta={
          <Badge>
            {documents.length} document{documents.length === 1 ? "" : "s"}
          </Badge>
        }
        tight
      >
        {documents.length === 0 ? (
          <EmptyState>
            Nothing uploaded yet. Add a pricing sheet, a product one-pager or
            your security FAQ.
          </EmptyState>
        ) : (
          <DocumentList documents={items} />
        )}
      </Panel>
    </div>
  );
}

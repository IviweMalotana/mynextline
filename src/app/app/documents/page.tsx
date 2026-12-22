import Link from "next/link";
import { requireUser } from "@/lib/guards";
import { db } from "@/lib/db";
import { UploadForm } from "@/components/UploadForm";
import { DocumentsList } from "@/components/DocumentsList";
import { Badge, PageHead, Panel } from "@/components/ui";

export const dynamic = "force-dynamic";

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

      <DocumentsList
        documents={documents.map((doc) => ({
          id: doc.id,
          name: doc.name,
          size: doc.size,
          status: doc.status,
          chunkCount: doc.chunkCount,
          error: doc.error,
          created: doc.createdAt.toLocaleDateString("en-GB", {
            day: "numeric",
            month: "short",
            year: "numeric",
          }),
        }))}
      />
    </div>
  );
}

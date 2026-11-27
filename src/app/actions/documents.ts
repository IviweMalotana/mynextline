"use server";

import { revalidatePath } from "next/cache";
import { requireUser } from "@/lib/guards";
import { db } from "@/lib/db";
import { chunkText, extractText, normalizeText } from "@/lib/files";
import { planFor } from "@/lib/plans";

export type DocumentState = { error?: string; ok?: boolean } | undefined;

const MAX_BYTES = 12 * 1024 * 1024;

export async function uploadDocument(
  _prev: DocumentState,
  formData: FormData
): Promise<DocumentState> {
  const user = await requireUser();
  const file = formData.get("file");

  if (!(file instanceof File) || file.size === 0) {
    return { error: "Choose a file to upload." };
  }
  if (file.size > MAX_BYTES) {
    return { error: "That file is over 12 MB. Split it or upload the relevant section." };
  }

  const [company, existing] = await Promise.all([
    db.company.findUnique({ where: { id: user.companyId }, select: { plan: true } }),
    db.document.count({ where: { companyId: user.companyId } }),
  ]);
  const plan = planFor(company?.plan);
  if (existing >= plan.documents) {
    return {
      error: `Your ${plan.name} plan includes ${plan.documents} files. Remove one, or upgrade in Plan & usage.`,
    };
  }

  try {
    const parsed = await extractText(file);
    const text = normalizeText(parsed.text);
    if (text.length < 40) {
      return { error: "I could not read any text from that file. If it is a scan, export a text PDF or paste the text into a .txt file." };
    }

    const chunks = chunkText(text);
    await db.document.create({
      data: {
        companyId: user.companyId,
        name: file.name,
        mime: parsed.mime,
        size: file.size,
        status: "ready",
        text,
        chunkCount: chunks.length,
        chunks: {
          create: chunks.map((chunk, ordinal) => ({
            companyId: user.companyId,
            ordinal,
            text: chunk,
          })),
        },
      },
    });

    revalidatePath("/app/documents");
    revalidatePath("/app");
    return { ok: true };
  } catch (err) {
    return { error: (err as Error).message };
  }
}

export async function deleteDocument(formData: FormData): Promise<void> {
  const user = await requireUser();
  const id = String(formData.get("id") ?? "");
  if (!id) return;
  await db.document.deleteMany({ where: { id, companyId: user.companyId } });
  revalidatePath("/app/documents");
  revalidatePath("/app");
}

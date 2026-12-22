"use server";

import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { requireUser } from "@/lib/guards";
import { db } from "@/lib/db";
import { retrieve } from "@/lib/retrieval";
import { answerQuestion, type HistoryMessage } from "@/lib/ai";

export type BulkArchiveResult = {
  archived: number;
  skipped: string[];
  denied: string[];
};

export type BulkRestoreResult = {
  restored: number;
  skipped: string[];
  denied: string[];
};

const MAX_BULK_IDS = 500;

function normalizeIds(ids: unknown): string[] {
  if (!Array.isArray(ids)) return [];
  const unique = new Set<string>();
  for (const raw of ids) {
    if (typeof raw !== "string") continue;
    const id = raw.trim();
    if (!id) continue;
    unique.add(id);
    if (unique.size >= MAX_BULK_IDS) break;
  }
  return [...unique];
}

export async function createSession(formData: FormData): Promise<void> {
  const user = await requireUser();
  const title = String(formData.get("title") ?? "").trim() || "Untitled conversation";
  const customerName = String(formData.get("customerName") ?? "").trim() || null;

  const session = await db.session.create({
    data: { companyId: user.companyId, title, customerName },
  });

  redirect(`/app/sessions/${session.id}`);
}

export async function askQuestion(formData: FormData): Promise<void> {
  const user = await requireUser();
  const sessionId = String(formData.get("sessionId") ?? "");
  const question = String(formData.get("question") ?? "").trim();
  if (!sessionId || question.length < 2) {
    redirect(`/app/sessions/${sessionId}`);
  }

  const session = await db.session.findFirst({
    where: { id: sessionId, companyId: user.companyId },
    include: { messages: { orderBy: { createdAt: "asc" } } },
  });
  if (!session) redirect("/app/sessions");

  // Save the question first so it is never lost if the answer call fails.
  await db.message.create({
    data: { sessionId, role: "user", content: question },
  });

  const history: HistoryMessage[] = session.messages.slice(-8).map((m) => ({
    role: m.role === "user" ? "user" : "assistant",
    content: m.content,
  }));

  const chunks = await retrieve(user.companyId, question);
  const result = await answerQuestion(question, chunks, history);

  await db.message.create({
    data: {
      sessionId,
      role: "assistant",
      content: result.answer,
      citations: JSON.stringify(result.citations),
    },
  });

  await db.session.update({
    where: { id: sessionId },
    data: { updatedAt: new Date() },
  });

  revalidatePath(`/app/sessions/${sessionId}`);
  revalidatePath("/app/sessions");
  redirect(`/app/sessions/${sessionId}#latest`);
}

export async function deleteSession(formData: FormData): Promise<void> {
  const user = await requireUser();
  const id = String(formData.get("id") ?? "");
  if (!id) return;
  await db.session.deleteMany({ where: { id, companyId: user.companyId } });
  revalidatePath("/app/sessions");
  redirect("/app/sessions");
}

export async function bulkArchiveSessions(
  ids: string[],
): Promise<BulkArchiveResult> {
  const user = await requireUser();
  const wanted = normalizeIds(ids);
  if (wanted.length === 0) return { archived: 0, skipped: [], denied: [] };

  const owned = await db.session.findMany({
    where: { companyId: user.companyId, id: { in: wanted } },
    select: { id: true, archivedAt: true },
  });

  const ownedIds = new Set(owned.map((s) => s.id));
  const denied = wanted.filter((id) => !ownedIds.has(id));
  const skipped = owned
    .filter((s) => s.archivedAt !== null)
    .map((s) => s.id);
  const targetIds = owned
    .filter((s) => s.archivedAt === null)
    .map((s) => s.id);

  let archived = 0;
  if (targetIds.length > 0) {
    const result = await db.session.updateMany({
      where: {
        companyId: user.companyId,
        archivedAt: null,
        id: { in: targetIds },
      },
      data: { archivedAt: new Date() },
    });
    archived = result.count;
  }

  revalidatePath("/app/sessions");
  revalidatePath("/app/sessions?view=archived");
  if (archived > 0) {
    for (const id of targetIds) revalidatePath(`/app/sessions/${id}`);
  }

  return { archived, skipped, denied };
}

export async function bulkRestoreSessions(
  ids: string[],
): Promise<BulkRestoreResult> {
  const user = await requireUser();
  const wanted = normalizeIds(ids);
  if (wanted.length === 0) return { restored: 0, skipped: [], denied: [] };

  const owned = await db.session.findMany({
    where: { companyId: user.companyId, id: { in: wanted } },
    select: { id: true, archivedAt: true },
  });

  const ownedIds = new Set(owned.map((s) => s.id));
  const denied = wanted.filter((id) => !ownedIds.has(id));
  const skipped = owned
    .filter((s) => s.archivedAt === null)
    .map((s) => s.id);
  const targetIds = owned
    .filter((s) => s.archivedAt !== null)
    .map((s) => s.id);

  let restored = 0;
  if (targetIds.length > 0) {
    const result = await db.session.updateMany({
      where: {
        companyId: user.companyId,
        archivedAt: { not: null },
        id: { in: targetIds },
      },
      data: { archivedAt: null },
    });
    restored = result.count;
  }

  revalidatePath("/app/sessions");
  revalidatePath("/app/sessions?view=archived");
  if (restored > 0) {
    for (const id of targetIds) revalidatePath(`/app/sessions/${id}`);
  }

  return { restored, skipped, denied };
}

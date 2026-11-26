"use server";

import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { requireUser } from "@/lib/guards";
import { db } from "@/lib/db";
import { retrieve } from "@/lib/retrieval";
import { answerQuestion, type HistoryMessage } from "@/lib/ai";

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

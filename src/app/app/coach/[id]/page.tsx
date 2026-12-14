import { notFound, redirect } from "next/navigation";
import { requireUser } from "@/lib/guards";
import { db } from "@/lib/db";
import { usageState } from "@/lib/billing";
import { features } from "@/lib/env";
import { CoachRoom } from "@/components/CoachRoom";

export const dynamic = "force-dynamic";

export default async function CoachSessionPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  const user = await requireUser();
  const [session, company] = await Promise.all([
    db.session.findFirst({
      where: { id, companyId: user.companyId },
    }),
    db.company.findUnique({ where: { id: user.companyId } }),
  ]);

  if (!session || session.mode !== "coach") notFound();
  if (session.endedAt) redirect(`/app/sessions/${session.id}`);
  if (!company) redirect("/login");

  const usage = usageState(company);

  return (
    <CoachRoom
      sessionId={session.id}
      title={session.title}
      customerName={session.customerName}
      deepgramEnabled={features.deepgram}
      remainingMinutes={usage.remaining}
      initialSpeakerRole={session.speakerRole ?? null}
    />
  );
}

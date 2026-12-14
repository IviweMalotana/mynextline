import { db } from "./db";
import { features } from "./env";
import { usageState } from "./billing";
import { money, planFor } from "./plans";
import { sendMail } from "./mail";

/**
 * Lifecycle email, sent lazily when the owner next opens the app. That avoids a
 * scheduler and is accurate enough at this scale: the flags make each message
 * fire once per trial or period.
 */
export async function maybeSendAccountEmails(companyId: string): Promise<void> {
  if (!features.mail) return;

  const company = await db.company.findUnique({ where: { id: companyId } });
  if (!company) return;

  const membership = await db.membership.findFirst({
    where: { companyId },
    orderBy: { createdAt: "asc" },
    include: { user: { select: { email: true, name: true } } },
  });
  const email = membership?.user.email;
  if (!email) return;

  const usage = usageState(company);
  const now = Date.now();

  if (
    company.plan === "trial" &&
    company.trialEndsAt &&
    !company.trialReminderSentAt
  ) {
    const daysLeft = Math.ceil((company.trialEndsAt.getTime() - now) / 86_400_000);
    if (daysLeft >= 0 && daysLeft <= 3) {
      const marked = await db.company.updateMany({
        where: { id: companyId, trialReminderSentAt: null },
        data: { trialReminderSentAt: new Date() },
      });
      if (marked.count > 0) {
        await sendMail({
          to: email,
          subject:
            daysLeft === 0
              ? "Your whatsmynextline trial ends today"
              : `Your whatsmynextline trial ends in ${daysLeft} day${daysLeft === 1 ? "" : "s"}`,
          text: [
            `Hi ${membership?.user.name?.split(" ")[0] ?? "there"},`,
            "",
            daysLeft === 0
              ? "Your free trial ends today. Pick a plan to keep the coach in your ear."
              : `Your free trial ends in ${daysLeft} day${daysLeft === 1 ? "" : "s"}. Pick a plan to keep the coach in your ear.`,
            "",
            "Plans start at R599 a month and include a 30-day guarantee.",
            "",
            "Open your billing page to choose one.",
          ].join("\n"),
        });
      }
    }
  }

  const lowThreshold = Math.max(20, Math.round(usage.limit * 0.15));
  const notifiedThisPeriod =
    company.lowMinutesNotifiedAt !== null &&
    company.lowMinutesNotifiedAt >= company.periodStartedAt;

  if (
    company.plan !== "trial" &&
    !usage.blocked &&
    usage.remaining > 0 &&
    usage.remaining <= lowThreshold &&
    !notifiedThisPeriod
  ) {
    const marked = await db.company.updateMany({
      where: {
        id: companyId,
        OR: [
          { lowMinutesNotifiedAt: null },
          { lowMinutesNotifiedAt: { lt: company.periodStartedAt } },
        ],
      },
      data: { lowMinutesNotifiedAt: new Date() },
    });
    if (marked.count > 0) {
      await sendMail({
        to: email,
        subject: "You are running low on coached minutes",
        text: [
          `Hi ${membership?.user.name?.split(" ")[0] ?? "there"},`,
          "",
          `You have ${usage.remaining} of ${usage.limit} coached minutes left on ${planFor(company.plan).name}.`,
          "Top up from R179, or move up a plan, so the next call still has a coach.",
          "",
          `Top-ups: 200 minutes ${money(179)}, 500 minutes ${money(399)}, 1,200 minutes ${money(849)}.`,
        ].join("\n"),
      });
    }
  }
}

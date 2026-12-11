import { db } from "./db";
import { disableSubscription } from "./paystack";

export interface DeleteWorkspaceResult {
  subscriptionDisabled: boolean;
}

/**
 * Remove a workspace on the owner's request.
 *
 * Customer content (documents, transcripts, playbook, usage) is destroyed. The
 * company row itself is anonymised rather than removed so payments stay for
 * accounting and tax; the name, slug and Paystack identifiers are gone. Any
 * user left without a membership is deleted as well.
 */
export async function deleteWorkspaceData(
  companyId: string
): Promise<DeleteWorkspaceResult> {
  const company = await db.company.findUnique({
    where: { id: companyId },
    select: { paystackSubscriptionCode: true },
  });
  if (!company) return { subscriptionDisabled: false };

  let subscriptionDisabled = false;
  if (company.paystackSubscriptionCode) {
    try {
      subscriptionDisabled = await disableSubscription(
        company.paystackSubscriptionCode
      );
    } catch (error) {
      // Deleting the workspace must still succeed if Paystack is unreachable.
      console.error("could not stop the subscription", error);
    }
  }

  await db.$transaction(async (tx) => {
    const members = await tx.membership.findMany({
      where: { companyId },
      select: { userId: true },
    });

    await tx.session.deleteMany({ where: { companyId } });
    await tx.document.deleteMany({ where: { companyId } });
    await tx.documentChunk.deleteMany({ where: { companyId } });
    await tx.playbook.deleteMany({ where: { companyId } });
    await tx.usageEvent.deleteMany({ where: { companyId } });
    await tx.minuteCredit.deleteMany({ where: { companyId } });
    await tx.membership.deleteMany({ where: { companyId } });

    await tx.company.update({
      where: { id: companyId },
      data: {
        name: "Deleted workspace",
        slug: `deleted-${companyId}`,
        plan: "paused",
        deletedAt: new Date(),
        trialEndsAt: null,
        paystackCustomerCode: null,
        paystackSubscriptionCode: null,
        paystackEmailToken: null,
        cancelAtPeriodEnd: true,
        paymentFailedAt: null,
        lastActiveAt: null,
        monthlyMinutes: 0,
        bonusMinutes: 0,
        carryOverMinutes: 0,
        minutesUsed: 0,
      },
    });

    // Keep the attribution ledger balance but drop the link to the workspace.
    await tx.paymentEvent.updateMany({
      where: { companyId },
      data: { companyId: null },
    });

    for (const member of members) {
      const remaining = await tx.membership.count({
        where: { userId: member.userId },
      });
      if (remaining === 0) {
        await tx.user.delete({ where: { id: member.userId } });
      }
    }
  });

  return { subscriptionDisabled };
}

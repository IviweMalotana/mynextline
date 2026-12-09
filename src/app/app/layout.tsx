import type { ReactNode } from "react";
import { requireUser } from "@/lib/guards";
import { isPlatformAdmin } from "@/lib/platform";
import { db } from "@/lib/db";
import { usageState } from "@/lib/billing";
import { AppShell } from "@/components/AppShell";
import { Sidebar } from "@/components/Sidebar";

export const dynamic = "force-dynamic";

const localEdition = process.env.LOCAL_EDITION === "1";

export default async function AppLayout({ children }: { children: ReactNode }) {
  const user = await requireUser();

  const company = await db.company.findUnique({
    where: { id: user.companyId },
    select: {
      plan: true,
      trialEndsAt: true,
      monthlyMinutes: true,
      bonusMinutes: true,
      carryOverMinutes: true,
      minutesUsed: true,
      paymentFailedAt: true,
    },
  });
  const wallet = company ? usageState(company) : null;

  return (
    <AppShell
      sidebar={
        <Sidebar
          companyName={user.companyName}
          user={{ name: user.name, email: user.email }}
          isAdmin={isPlatformAdmin(user.email)}
          meter={
            wallet && !localEdition
              ? {
                  remaining: wallet.remaining,
                  limit: wallet.limit,
                  percent: wallet.percent,
                  blocked: wallet.blocked,
                }
              : undefined
          }
        />
      }
    >
      {children}
    </AppShell>
  );
}

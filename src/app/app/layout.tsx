import type { ReactNode } from "react";
import { requireUser } from "@/lib/guards";
import { isPlatformAdmin } from "@/lib/platform";
import { AppShell } from "@/components/AppShell";
import { Sidebar } from "@/components/Sidebar";

export const dynamic = "force-dynamic";

export default async function AppLayout({ children }: { children: ReactNode }) {
  const user = await requireUser();

  return (
    <AppShell
      sidebar={
        <Sidebar
          companyName={user.companyName}
          user={{ name: user.name, email: user.email }}
          isAdmin={isPlatformAdmin(user.email)}
        />
      }
    >
      {children}
    </AppShell>
  );
}

import Link from "next/link";
import { notFound } from "next/navigation";
import { requireUser } from "@/lib/guards";
import { isPlatformAdmin } from "@/lib/platform";
import { db } from "@/lib/db";
import { PLANS, PAID_PLANS, planFor } from "@/lib/plans";
import { resetCompanyUsage, updateCompanyPlan } from "@/app/actions/admin";

export const dynamic = "force-dynamic";

export default async function AdminPage() {
  const user = await requireUser();
  if (!isPlatformAdmin(user.email)) notFound();

  const companies = await db.company.findMany({
    orderBy: { createdAt: "desc" },
    include: {
      members: { include: { user: true }, take: 1 },
      _count: { select: { documents: true, sessions: true } },
      usage: { select: { costUsd: true, seconds: true, tokensIn: true, tokensOut: true } },
    },
  });

  const totalCost = companies.reduce(
    (sum, c) => sum + c.usage.reduce((s, u) => s + u.costUsd, 0),
    0
  );
  const totalMinutes = companies.reduce((sum, c) => sum + c.minutesUsed, 0);

  return (
    <div className="admin-page">
      <header className="admin-head">
        <div>
          <p className="small muted">Owner portal</p>
          <h1>Workspaces &amp; AI spend</h1>
          <p className="small muted">
            {companies.length} workspaces · {totalMinutes} coached minutes this period ·
            ${totalCost.toFixed(2)} estimated provider cost
          </p>
        </div>
        <Link href="/app" className="btn secondary small">
          Back to app
        </Link>
      </header>

      <div className="panel">
        <div className="panel-head">
          <h2>Workspaces</h2>
          <span className="badge">{companies.length}</span>
        </div>
        <div className="panel-body tight admin-table-wrap">
          <table className="admin-table">
            <thead>
              <tr>
                <th>Workspace</th>
                <th>Owner</th>
                <th>Plan</th>
                <th>Minutes</th>
                <th>Files / calls</th>
                <th>Est. cost</th>
                <th>Change</th>
              </tr>
            </thead>
            <tbody>
              {companies.map((company) => {
                const owner = company.members[0]?.user;
                const usage = planFor(company.plan);
                const cost = company.usage.reduce((s, u) => s + u.costUsd, 0);
                return (
                  <tr key={company.id}>
                    <td>
                      <strong>{company.name}</strong>
                      <div className="small muted">
                        {company.plan === "trial" && company.trialEndsAt
                          ? `trial ends ${company.trialEndsAt.toLocaleDateString("en-GB")}`
                          : company.plan}
                      </div>
                    </td>
                    <td className="small">
                      {owner?.name ?? "—"}
                      <div className="muted">{owner?.email ?? ""}</div>
                    </td>
                    <td>
                      <span className="badge">{usage.name}</span>
                    </td>
                    <td>
                      {company.minutesUsed} / {company.monthlyMinutes}
                    </td>
                    <td>
                      {company._count.documents} / {company._count.sessions}
                    </td>
                    <td>${cost.toFixed(3)}</td>
                    <td>
                      <form action={updateCompanyPlan} className="admin-actions">
                        <input type="hidden" name="companyId" value={company.id} />
                        <select name="plan" defaultValue={company.plan}>
                          <option value="trial">Trial</option>
                          {PAID_PLANS.map((id) => (
                            <option key={id} value={id}>
                              {PLANS[id].name}
                            </option>
                          ))}
                          <option value="paused">Paused</option>
                        </select>
                        <button className="btn small" type="submit">
                          Save
                        </button>
                      </form>
                      <form action={resetCompanyUsage} style={{ marginTop: 6 }}>
                        <input type="hidden" name="companyId" value={company.id} />
                        <button className="link-button" type="submit">
                          Reset usage
                        </button>
                      </form>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </div>

      <p className="small muted" style={{ marginTop: 12 }}>
        Cost is estimated from DeepSeek tokens and Deepgram minutes at the rates in
        <span className="mono"> src/lib/env.ts</span>. It is a budget number, not an invoice.
      </p>
    </div>
  );
}

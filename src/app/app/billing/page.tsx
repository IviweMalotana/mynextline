import Link from "next/link";
import { requireUser } from "@/lib/guards";
import { db } from "@/lib/db";
import { usageState } from "@/lib/billing";
import { PAID_PLANS, PLANS, planFor } from "@/lib/plans";
import { features } from "@/lib/env";

export const dynamic = "force-dynamic";

export default async function BillingPage({
  searchParams,
}: {
  searchParams: { demo?: string; limit?: string; paid?: string };
}) {
  const user = await requireUser();
  const company = await db.company.findUnique({ where: { id: user.companyId } });
  if (!company) return null;

  const usage = usageState(company);
  const current = planFor(company.plan);
  const pct = Math.min(100, Math.round((usage.used / Math.max(1, usage.limit)) * 100));

  return (
    <div>
      <div className="page-head">
        <div>
          <h1>Plan &amp; usage</h1>
          <p>Coached minutes reset every 30 days. Unused minutes do not roll over.</p>
        </div>
        <span className={`badge ${usage.blocked ? "warn" : "accent"}`}>
          {usage.planName}
        </span>
      </div>

      {searchParams.limit && (
        <div className="notice" style={{ marginBottom: 14 }}>
          You have used all the minutes on this plan. Choose one below to keep coaching.
        </div>
      )}
      {searchParams.demo && (
        <div className="notice" style={{ marginBottom: 14 }}>
          Billing is not connected on this deployment yet. The buttons below are ready
          for Paystack keys and plan codes; nothing will be charged.
        </div>
      )}
      {searchParams.paid && (
        <div className="notice" style={{ marginBottom: 14 }}>
          Payment received. Paystack confirms the subscription on the webhook and the
          plan updates automatically.
        </div>
      )}

      <div className="panel">
        <div className="panel-head">
          <h2>This period</h2>
          <span className="small muted">
            {company.plan === "trial" && company.trialEndsAt
              ? `Trial ends ${company.trialEndsAt.toLocaleDateString("en-GB")}`
              : `Resets ${new Date(company.periodStartedAt.getTime() + 30 * 86400000).toLocaleDateString("en-GB")}`}
          </span>
        </div>
        <div className="panel-body">
          <div className="usage-line">
            <strong>
              {usage.used} / {usage.limit} minutes
            </strong>
            <span className="muted small">{usage.remaining} left</span>
          </div>
          <div className="usage-bar">
            <span style={{ width: `${pct}%` }} />
          </div>
          <p className="small muted" style={{ marginTop: 12 }}>
            {current.name} · {current.seats} seat{current.seats === 1 ? "" : "s"} ·{" "}
            {current.documents} files
          </p>
        </div>
      </div>

      <div className="plan-grid">
        {PAID_PLANS.map((id) => {
          const plan = PLANS[id];
          const isCurrent = company.plan === id;
          return (
            <article key={id} className={`plan-card${isCurrent ? " current" : ""}`}>
              <p className="eyebrow">{plan.name}</p>
              <div className="plan-price">
                ${plan.priceUsd}
                <span>/mo</span>
              </div>
              <p className="small muted">{plan.blurb}</p>
              <ul>
                {plan.features.map((f) => (
                  <li key={f}>{f}</li>
                ))}
              </ul>
              {isCurrent ? (
                <span className="badge accent">Current plan</span>
              ) : (
                <Link
                  className="btn small"
                  href={`/api/billing/checkout?plan=${id}`}
                >
                  Choose {plan.name}
                </Link>
              )}
            </article>
          );
        })}
      </div>

      <p className="small muted" style={{ marginTop: 14 }}>
        Prices are placeholders. Billing runs on Paystack as a recurring subscription;
        the free trial does not ask for a card.
        {!features.paystack && " Paystack is not configured on this deployment."}
      </p>
    </div>
  );
}

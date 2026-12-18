import Link from "next/link";
import { notFound } from "next/navigation";
import { requireUser } from "@/lib/guards";
import { isPlatformAdmin } from "@/lib/platform";
import { db } from "@/lib/db";
import { PLANS, PAID_PLANS, isPaidPlan, money, normalizePlanId, planFor } from "@/lib/plans";
import { usageState } from "@/lib/billing";
import {
  cancelCompanySubscription,
  grantCompanyMinutes,
  refundCompanyPayment,
  resetCompanyUsage,
  sendTestEmail,
  updateCompanyPlan,
} from "@/app/actions/admin";
import { features, env } from "@/lib/env";
import { sendMailWithError } from "@/lib/mail";
import { ConfirmButton } from "@/components/ConfirmButton";
import { StatCard } from "@/components/ui";
import { Table } from "@radix-ui/themes";

export const dynamic = "force-dynamic";

const DAY = 24 * 60 * 60 * 1000;

function zar(value: number, decimals = 2): string {
  return money(value, decimals);
}

function ago(date: Date | null): string {
  if (!date) return "never";
  const days = Math.floor((Date.now() - date.getTime()) / DAY);
  if (days <= 0) return "today";
  if (days === 1) return "yesterday";
  return `${days}d ago`;
}

export default async function AdminPage({
  searchParams: searchParamsPromise,
}: {
  searchParams: Promise<{ refund?: string; cancel?: string; mail?: string; mailtest?: string; confirm?: string }>;
}) {
  const searchParams = await searchParamsPromise;
  const user = await requireUser();
  if (!isPlatformAdmin(user.email)) notFound();

  const mailTest =
    searchParams.mailtest === "1"
      ? await sendMailWithError({
          to: user.email,
          subject: "whatsmynextline SMTP check",
          text: "Diagnostic send from /admin?mailtest=1.",
        })
      : null;

  const cutoff = new Date(Date.now() - 30 * DAY);

  const companies = await db.company.findMany({
    where: { deletedAt: null },
    orderBy: { createdAt: "desc" },
    include: {
      members: { include: { user: true }, take: 1 },
      _count: { select: { documents: true, sessions: true } },
      usage: {
        where: { createdAt: { gte: cutoff } },
        select: { costUsd: true },
      },
      payments: { orderBy: { createdAt: "desc" }, take: 1 },
    },
  });

  const rows = companies.map((company) => {
    const wallet = usageState(company);
    const plan = planFor(company.plan);
    const revenue = isPaidPlan(company.plan)
      ? company.billingInterval === "year"
        ? Math.round(plan.priceYear / 12)
        : plan.price
      : 0;
    // Provider costs are billed in USD; the console reports rand.
    const costUsd = company.usage.reduce((sum, u) => sum + u.costUsd, 0);
    const cost = costUsd * env.USD_TO_ZAR;
    const owner = company.members[0]?.user ?? null;
    const silent =
      Boolean(company.lastActiveAt) &&
      Date.now() - company.lastActiveAt!.getTime() > 14 * DAY;

    return {
      company,
      wallet,
      plan,
      revenue,
      cost,
      margin: revenue - cost,
      owner,
      silent,
      negative: revenue > 0 && cost > revenue,
      nearLimit: wallet.percent >= 90 && company.plan !== "paused",
    };
  });

  const paying = rows.filter((r) => r.revenue > 0);
  const mrr = paying.reduce((sum, r) => sum + r.revenue, 0);
  const providerCost = rows.reduce((sum, r) => sum + r.cost, 0);
  const margin = mrr - providerCost;
  const trialCount = rows.filter((r) => r.company.plan === "trial").length;
  const pausedCount = rows.filter((r) => r.company.plan === "paused").length;

  const attention = rows.filter((r) => r.negative || r.silent || r.nearLimit);

  const [paymentEvents, paymentTotals] = await Promise.all([
    db.paymentEvent.findMany({ orderBy: { createdAt: "desc" }, take: 20 }),
    db.paymentEvent.groupBy({
      by: ["product"],
      where: { createdAt: { gte: cutoff } },
      _count: { _all: true },
      _sum: { amount: true },
    }),
  ]);

  const audits = await db.adminAudit.findMany({
    orderBy: { createdAt: "desc" },
    take: 8,
  });
  const companyNames = new Map(rows.map((r) => [r.company.id, r.company.name]));

  const monthlyCodes = [
    env.PAYSTACK_PLAN_CLOSER,
    env.PAYSTACK_PLAN_CLOSER_PRO,
    env.PAYSTACK_PLAN_CLOSER_ELITE,
  ].filter(Boolean).length;
  const annualCodes = [
    env.PAYSTACK_PLAN_CLOSER_ANNUAL,
    env.PAYSTACK_PLAN_CLOSER_PRO_ANNUAL,
    env.PAYSTACK_PLAN_CLOSER_ELITE_ANNUAL,
  ].filter(Boolean).length;

  return (
    <div className="admin-page">
      <header className="admin-head">
        <div>
          <p className="small muted">Owner console</p>
          <h1>Revenue, spend &amp; minutes</h1>
          <p className="small muted">
            {paying.length} paying · {trialCount} trial · {pausedCount} paused ·
            provider spend for the last 30 days
          </p>
        </div>
        <Link href="/app" className="btn secondary small">
          Back to app
        </Link>
      </header>

      {searchParams.refund && (
        <div className="notice" style={{ marginBottom: 14 }}>
          {searchParams.refund === "ok" &&
            "Refund queued with Paystack. The workspace is paused."}
          {searchParams.refund === "topup" &&
            "Refund queued with Paystack. Credited minutes stay in the wallet."}
          {searchParams.refund === "failed" &&
            "Paystack refused the refund. Check the transaction in the dashboard."}
          {searchParams.refund === "no-payment" &&
            "There is no successful payment on this workspace to refund."}
        </div>
      )}
      {searchParams.cancel && (
        <div className="notice" style={{ marginBottom: 14 }}>
          {searchParams.cancel === "ok" &&
            "Subscription disabled. Access continues until the paid period ends."}
          {searchParams.cancel === "failed" &&
            "Paystack could not disable the subscription. Check the dashboard."}
          {searchParams.cancel === "no-subscription" &&
            "No Paystack subscription code is stored for this workspace."}
        </div>
      )}
      {mailTest && (
        <div className="notice" style={{ marginBottom: 14 }}>
          {mailTest.ok
            ? "SMTP check: the message was accepted by the server."
            : `SMTP check failed: ${mailTest.error ?? "unknown error"}`}
        </div>
      )}
      {searchParams.confirm === "failed" && (
        <div className="notice" style={{ marginBottom: 14 }}>
          That password did not match, so the money action was not performed.
        </div>
      )}
      {searchParams.mail && (
        <div className="notice" style={{ marginBottom: 14 }}>
          {searchParams.mail === "ok"
            ? "Test email sent to your admin address."
            : "The test email failed. Check the SMTP settings and the server log."}
        </div>
      )}

      <div className="stat-grid">
        <StatCard label="MRR" value={zar(mrr)} sub={`${paying.length} paying workspaces`} />
        <StatCard
          label="Provider cost"
          value={zar(providerCost)}
          sub="Deepgram + model, last 30 days"
        />
        <StatCard
          label="Gross margin"
          value={mrr > 0 ? `${Math.round((margin / mrr) * 100)}%` : "—"}
          sub={`${zar(margin)} left after providers`}
        />
      </div>

      <div className="panel">
        <div className="panel-head">
          <h2>Payments across products</h2>
          <span className="badge">Last 30 days</span>
        </div>
        <div className="panel-body">
          <div className="product-totals">
            {paymentTotals.length === 0 && (
              <span className="small muted">No payment events recorded yet.</span>
            )}
            {paymentTotals.map((row) => (
              <div key={row.product} className="product-total">
                <span className={`product-tag ${row.product}`}>
                  {row.product === "sales" ? "whatsmynextline" : "Baton"}
                </span>
                <strong>{zar((row._sum.amount ?? 0) / 100)}</strong>
                <span className="small muted">{row._count._all} events</span>
              </div>
            ))}
          </div>

          {paymentEvents.length > 0 && (
            <div className="admin-table-wrap" style={{ marginTop: 14 }}>
              <Table.Root size="1" variant="surface" className="admin-radix-table" style={{ minWidth: 620 }}>
                <Table.Header>
                  <Table.Row>
                    <Table.ColumnHeaderCell>When</Table.ColumnHeaderCell>
                    <Table.ColumnHeaderCell>Product</Table.ColumnHeaderCell>
                    <Table.ColumnHeaderCell>Event</Table.ColumnHeaderCell>
                    <Table.ColumnHeaderCell>Reference</Table.ColumnHeaderCell>
                    <Table.ColumnHeaderCell>Amount</Table.ColumnHeaderCell>
                    <Table.ColumnHeaderCell>Status</Table.ColumnHeaderCell>
                  </Table.Row>
                </Table.Header>
                <Table.Body>
                  {paymentEvents.map((event) => (
                    <Table.Row key={event.id}>
                      <Table.Cell className="small">
                        {event.createdAt.toLocaleDateString("en-GB")}{" "}
                        {event.createdAt.toLocaleTimeString("en-GB", {
                          hour: "2-digit",
                          minute: "2-digit",
                        })}
                      </Table.Cell>
                      <Table.Cell>
                        <span className={`product-tag ${event.product}`}>
                          {event.product === "sales" ? "whatsmynextline" : "Baton"}
                        </span>
                      </Table.Cell>
                      <Table.Cell className="small">{event.event}</Table.Cell>
                      <Table.Cell className="small mono">{event.reference ?? "—"}</Table.Cell>
                      <Table.Cell className="small">
                        {event.amount !== null
                          ? zar(event.amount / 100)
                          : "—"}
                      </Table.Cell>
                      <Table.Cell>
                        <span
                          className={`flag ${
                            event.status === "failed" ? "danger" : ""
                          }`}
                        >
                          {event.status}
                        </span>
                      </Table.Cell>
                    </Table.Row>
                  ))}
                </Table.Body>
              </Table.Root>
            </div>
          )}
        </div>
      </div>

      {audits.length > 0 && (
        <div className="panel">
          <div className="panel-head">
            <h2>Recent admin actions</h2>
            <span className="badge">{audits.length}</span>
          </div>
          <div className="panel-body">
            <ul className="console-flags">
              {audits.map((entry) => (
                <li key={entry.id}>
                  <span className="flag">{entry.action}</span>
                  <strong>
                    {entry.companyId
                      ? companyNames.get(entry.companyId) ?? entry.companyId
                      : "—"}
                  </strong>
                  <span className="small muted">{entry.detail}</span>
                  <span className="small muted">
                    {entry.createdAt.toLocaleDateString("en-GB")}{" "}
                    {entry.createdAt.toLocaleTimeString("en-GB", {
                      hour: "2-digit",
                      minute: "2-digit",
                    })}{" "}
                    · {entry.actorEmail}
                  </span>
                </li>
              ))}
            </ul>
          </div>
        </div>
      )}

      <div className="panel">
        <div className="panel-head">
          <h2>Billing setup</h2>          <span className={`badge ${features.paystack ? "accent" : "warn"}`}>
            {features.paystack ? "Paystack connected" : "No secret key"}
          </span>
        </div>
        <div className="panel-body small muted">
          <p style={{ marginTop: 0 }}>
            Monthly plan codes: {monthlyCodes}/3 · annual plan codes:{" "}
            {annualCodes}/3 · email{" "}
            {features.mail ? "connected" : "not configured"} · webhook{" "}
            <span className="mono">/api/paystack/webhook</span> · callback{" "}
            <span className="mono">/api/billing/callback</span>
          </p>
          <p style={{ margin: 0 }}>
            Refunds and cancellations call Paystack directly. A refund pauses the
            workspace; a cancellation keeps access until the paid period ends.
          </p>
          <form action={sendTestEmail} style={{ marginTop: 12 }}>
            <button className="btn secondary small" type="submit">
              Email me a test
            </button>
          </form>
        </div>
      </div>

      {attention.length > 0 && (        <div className="panel">
          <div className="panel-head">
            <h2>Needs a look</h2>
            <span className="badge warn">{attention.length}</span>
          </div>
          <div className="panel-body">
            <ul className="console-flags">
              {attention.map((row) => (
                <li key={row.company.id}>
                  <strong>{row.company.name}</strong>
                  {row.negative && (
                    <span className="flag danger">
                      cost {zar(row.cost)} &gt; plan {zar(row.revenue)}
                    </span>
                  )}
                  {row.nearLimit && (
                    <span className="flag">
                      {row.wallet.remaining} min left
                    </span>
                  )}
                  {row.silent && (
                    <span className="flag">silent since {ago(row.company.lastActiveAt)}</span>
                  )}
                </li>
              ))}
            </ul>
          </div>
        </div>
      )}

      <div className="panel">
        <div className="panel-head">
          <h2>Workspaces</h2>
          <span className="badge">{rows.length}</span>
        </div>
        <div className="panel-body tight admin-table-wrap">
          <Table.Root size="1" variant="surface" className="admin-radix-table">
            <Table.Header>
              <Table.Row>
                <Table.ColumnHeaderCell>Workspace</Table.ColumnHeaderCell>
                <Table.ColumnHeaderCell>Plan</Table.ColumnHeaderCell>
                <Table.ColumnHeaderCell>Minutes</Table.ColumnHeaderCell>
                <Table.ColumnHeaderCell>Revenue</Table.ColumnHeaderCell>
                <Table.ColumnHeaderCell>Cost</Table.ColumnHeaderCell>
                <Table.ColumnHeaderCell>Margin</Table.ColumnHeaderCell>
                <Table.ColumnHeaderCell>Billing</Table.ColumnHeaderCell>
                <Table.ColumnHeaderCell>Last active</Table.ColumnHeaderCell>
                <Table.ColumnHeaderCell>Actions</Table.ColumnHeaderCell>
              </Table.Row>
            </Table.Header>
            <Table.Body>
              {rows.map((row) => {
                const { company, wallet } = row;
                const selectedPlan =
                  company.plan === "paused"
                    ? "paused"
                    : normalizePlanId(company.plan) ?? "trial";
                return (
                  <Table.Row key={company.id}>
                    <Table.Cell>
                      <strong>{company.name}</strong>
                      <div className="small muted">
                        {row.owner?.email ?? "no owner"}
                      </div>
                      <div className="small muted">
                        {company._count.documents} files · {company._count.sessions} sessions
                      </div>
                    </Table.Cell>
                    <Table.Cell>
                      <span className="badge">{wallet.planName}</span>
                      {company.trialEndsAt && company.plan === "trial" && (
                        <div className="small muted">
                          ends {company.trialEndsAt.toLocaleDateString("en-GB")}
                        </div>
                      )}
                    </Table.Cell>
                    <Table.Cell>
                      <strong>{wallet.used}</strong>
                      <span className="muted"> / {wallet.limit}</span>
                      <div className="small muted">{wallet.remaining} left</div>
                      <div className="usage-bar" style={{ marginTop: 6, width: 90 }}>
                        <span
                          className={wallet.percent >= 90 ? "danger" : undefined}
                          style={{ width: `${wallet.percent}%` }}
                        />
                      </div>
                      {wallet.bonus > 0 && (
                        <div className="small muted">+{wallet.bonus} credits</div>
                      )}
                    </Table.Cell>
                    <Table.Cell>
                      {row.revenue > 0 ? zar(row.revenue) : "—"}
                      <div className="small muted">{company.plan}</div>
                    </Table.Cell>
                    <Table.Cell>{zar(row.cost)}</Table.Cell>
                    <Table.Cell className={row.margin < 0 ? "console-negative" : undefined}>
                      {row.revenue > 0 ? zar(row.margin) : "—"}
                    </Table.Cell>
                    <Table.Cell className="small">
                      {row.company.payments[0] ? (
                        <>
                          <div>
                            {zar(row.company.payments[0].amountCents / 100)} ·{" "}
                            {row.company.payments[0].interval}
                          </div>
                          <div className="muted">
                            {row.company.payments[0].createdAt.toLocaleDateString(
                              "en-GB"
                            )}{" "}
                            · {row.company.payments[0].status}
                          </div>
                          {row.company.payments[0].status === "success" && (
                            <form
                              action={refundCompanyPayment}
                              style={{ marginTop: 6 }}
                            >
                              <input
                                type="hidden"
                                name="companyId"
                                value={company.id}
                              />
                              <input
                                type="password"
                                name="confirmPassword"
                                placeholder="Your password"
                                aria-label="Confirm your password"
                                autoComplete="current-password"
                                required
                              />
                              <ConfirmButton
                                className="link-button"
                                message={
                                  row.company.payments[0].interval === "once"
                                    ? `Refund ${(
                                        row.company.payments[0].amountCents / 100
                                      ).toFixed(2)} ${row.company.payments[0].currency}? Credited minutes stay in the wallet.`
                                    : `Refund ${(
                                        row.company.payments[0].amountCents / 100
                                      ).toFixed(2)} ${row.company.payments[0].currency}? The workspace will be paused.`
                                }
                              >
                                Refund last payment
                              </ConfirmButton>
                            </form>
                          )}
                        </>
                      ) : (
                        <span className="muted">no payments</span>
                      )}
                      {company.paystackSubscriptionCode && !company.cancelAtPeriodEnd && (
                        <form action={cancelCompanySubscription} style={{ marginTop: 6 }}>
                          <input type="hidden" name="companyId" value={company.id} />
                          <ConfirmButton
                            className="link-button"
                            message="Cancel this subscription? Access continues until the paid period ends and no further charges are made."
                          >
                            Cancel subscription
                          </ConfirmButton>
                        </form>
                      )}
                      {company.cancelAtPeriodEnd && (
                        <div className="flag" style={{ marginTop: 6 }}>
                          cancels at period end
                        </div>
                      )}
                    </Table.Cell>
                    <Table.Cell className="small">{ago(company.lastActiveAt)}</Table.Cell>
                    <Table.Cell>
                      <form action={updateCompanyPlan} className="admin-actions">
                        <input type="hidden" name="companyId" value={company.id} />
                        <select name="plan" defaultValue={selectedPlan}>
                          <option value="trial">Trial</option>
                          <option value="test">Test (not billed)</option>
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
                      <form action={grantCompanyMinutes} className="admin-actions">
                        <input type="hidden" name="companyId" value={company.id} />
                        <input
                          name="minutes"
                          type="number"
                          min={1}
                          max={10000}
                          placeholder="Minutes"
                          aria-label="Minutes to credit"
                        />
                        <input
                          type="password"
                          name="confirmPassword"
                          placeholder="Your password"
                          aria-label="Confirm your password"
                          autoComplete="current-password"
                          required
                        />
                        <button className="link-button" type="submit">
                          Add credit
                        </button>
                      </form>
                      <form action={resetCompanyUsage} style={{ marginTop: 6 }}>
                        <input type="hidden" name="companyId" value={company.id} />
                        <button className="link-button" type="submit">
                          Reset usage
                        </button>
                      </form>
                    </Table.Cell>
                  </Table.Row>
                );
              })}
            </Table.Body>
          </Table.Root>
        </div>
      </div>

      <p className="small muted" style={{ marginTop: 12 }}>
        Provider cost is estimated in USD from DeepSeek tokens and Deepgram minutes,
        then converted at R{env.USD_TO_ZAR}/$ (<span className="mono">USD_TO_ZAR</span>
        ). It is a budget number, not an invoice.
      </p>
    </div>
  );
}

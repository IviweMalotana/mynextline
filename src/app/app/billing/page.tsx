import Link from "next/link";
import { requireUser } from "@/lib/guards";
import { db } from "@/lib/db";
import { usageState } from "@/lib/billing";
import {
  FOUNDING_SEATS,
  GUARANTEE,
  PAID_PLANS,
  PLANS,
  TOP_UPS,
  isPaidPlan,
  money,
  normalizePlanId,
  planFor,
} from "@/lib/plans";
import { env, features } from "@/lib/env";
import { legal } from "@/lib/legal";
import { rollPeriod } from "@/lib/meter";
import { cancelSubscription } from "@/app/actions/billing";

export const dynamic = "force-dynamic";

const localEdition = process.env.LOCAL_EDITION === "1";

export default async function BillingPage({
  searchParams: searchParamsPromise,
}: {
  searchParams: Promise<{
    demo?: string;
    limit?: string;
    paid?: string;
    paused?: string;
    trialcalls?: string;
    failed?: string;
    cancelFailed?: string;
    switch?: string;
    interval?: string;
    samePlan?: string;
    manageFailed?: string;
    topup?: string;
    topupFailed?: string;
  }>;
}) {
  const searchParams = await searchParamsPromise;
  const user = await requireUser();
  await rollPeriod(user.companyId);

  const company = await db.company.findUnique({ where: { id: user.companyId } });
  if (!company) return null;

  const payments = await db.payment.findMany({
    where: { companyId: user.companyId },
    orderBy: { createdAt: "desc" },
    take: 12,
  });

  const usage = usageState(company);
  const current = planFor(company.plan);
  const resets = new Date(company.periodStartedAt.getTime() + 30 * 86400000);

  return (
    <div>
      <div className="page-head">
        <div>
          <h1>Plan &amp; minutes</h1>
          <p>
            One more closed deal a month, with a coach in your ear. Minutes reset
            every 30 days; unused plan minutes roll over once.
          </p>
        </div>
        <span className={`badge ${usage.blocked ? "warn" : "accent"}`}>
          {usage.planName}
        </span>
      </div>

      {searchParams.paused && (
        <div className="notice" style={{ marginBottom: 14 }}>
          This workspace is paused. Pick a plan below to start coaching again.
        </div>
      )}
      {searchParams.trialcalls && (
        <div className="notice" style={{ marginBottom: 14 }}>
          The free trial includes {env.TRIAL_CALLS} live calls. Pick a plan below to
          keep coaching.
        </div>
      )}
      {company.cancelAtPeriodEnd && (
        <div className="notice" style={{ marginBottom: 14 }}>
          Subscription cancelled. You keep access until{" "}
          {resets.toLocaleDateString("en-GB")}; nothing renews after that.
        </div>
      )}
      {searchParams.failed && (
        <div className="notice" style={{ marginBottom: 14 }}>
          The payment was not completed, so nothing changed. You can try again
          below.
        </div>
      )}
      {searchParams.cancelFailed && (
        <div className="notice" style={{ marginBottom: 14 }}>
          We could not reach Paystack to cancel. Email us and we will stop it
          manually.
        </div>
      )}

      {searchParams.samePlan && (
        <div className="notice" style={{ marginBottom: 14 }}>
          That is already your current plan.
        </div>
      )}

      {usage.pastDue && usage.graceEndsAt && (
        <div className="notice" style={{ marginBottom: 14 }}>
          <strong>Payment failed.</strong> Your card was declined, so coaching
          stops on {usage.graceEndsAt.toLocaleDateString("en-GB")}.{" "}
          <a className="btn-link" href="/api/billing/manage">
            Update your card
          </a>
          .
        </div>
      )}

      {usage.graceExpired && (
        <div className="notice" style={{ marginBottom: 14 }}>
          <strong>Payment failed and the grace period has ended.</strong>{" "}
          <a className="btn-link" href="/api/billing/manage">
            Update your card
          </a>{" "}
          to start again.
        </div>
      )}

      {searchParams.manageFailed && (
        <div className="notice" style={{ marginBottom: 14 }}>
          Could not open the card update page. Email us and we will send you a
          link.
        </div>
      )}

      {searchParams.topup === "ok" && (
        <div className="notice" style={{ marginBottom: 14 }}>
          Payment received. Your minutes are in the wallet.
        </div>
      )}

      {searchParams.topupFailed && (
        <div className="notice" style={{ marginBottom: 14 }}>
          That top-up did not go through. Nothing was charged.
        </div>
      )}

      {searchParams.switch && isPaidPlan(searchParams.switch) && (
          <div className="panel" style={{ marginBottom: 14 }}>
            <div className="panel-head">
              <h2>Switch to {planFor(searchParams.switch).name}?</h2>
            </div>
            <div className="panel-body">
              <p className="small muted" style={{ marginTop: 0 }}>
                Switching cancels your current subscription and starts this one
                now, so you are charged the{" "}
                {searchParams.interval === "year" ? "annual" : "monthly"} price
                immediately. Unused time on the old plan is not credited.
              </p>
              <div className="row" style={{ gap: 8 }}>
                <a
                  className="btn small"
                  href={`/api/billing/checkout?plan=${searchParams.switch}&interval=${
                    searchParams.interval === "year" ? "year" : "month"
                  }&switch=1`}
                >
                  Switch and pay
                </a>
                <a className="btn secondary small" href="/app/billing">
                  Keep my current plan
                </a>
              </div>
            </div>
          </div>
        )}
      {searchParams.limit && (
        <div className="notice" style={{ marginBottom: 14 }}>
          You have used every minute on this plan. Top up or move up a plan to keep
          coaching.
        </div>
      )}
      {searchParams.demo && (
        <div className="notice" style={{ marginBottom: 14 }}>
          Billing is not connected on this deployment yet. The buttons below are ready
          for Paystack plan codes; nothing will be charged.
        </div>
      )}
      {searchParams.paid && (
        <div className="notice" style={{ marginBottom: 14 }}>
          Payment received. Paystack confirms the subscription on the webhook and the
          plan updates automatically.
        </div>
      )}

      <div className="wallet-grid">
        <div className="panel">
          <div className="panel-head">
            <h2>This period</h2>
            <span className="small muted">
              {company.plan === "trial" && company.trialEndsAt
                ? `Trial ends ${company.trialEndsAt.toLocaleDateString("en-GB")}`
                : `Resets ${resets.toLocaleDateString("en-GB")}`}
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
              <span
                className={usage.percent >= 90 ? "danger" : undefined}
                style={{ width: `${usage.percent}%` }}
              />
            </div>
            <dl className="wallet-breakdown">
              <div>
                <dt>Plan grant</dt>
                <dd>{usage.included} min</dd>
              </div>
              <div>
                <dt>Carried over</dt>
                <dd>{usage.carry} min</dd>
              </div>
              <div>
                <dt>Top-ups &amp; credits</dt>
                <dd>{usage.bonus} min</dd>
              </div>
              <div>
                <dt>Used</dt>
                <dd>{usage.used} min</dd>
              </div>
            </dl>
            <p className="small muted" style={{ margin: "12px 0 0" }}>
              {current.name} · {current.minutes.toLocaleString("en-GB")} coached
              minutes · {current.documents} company files
            </p>
          </div>
        </div>

        <div className="panel">
          <div className="panel-head">
            <h2>Top-up packs</h2>
            <span className="badge">One-off</span>
          </div>
          <div className="panel-body">
            <div className="topup-list">
              {TOP_UPS.map((pack) => (
                <div key={pack.minutes} className="topup-row">
                  <span>
                    <strong>{pack.minutes} min</strong>
                    <span className="small muted">
                      {" "}
                      · {money(pack.price / pack.minutes, 2)}/min
                    </span>
                  </span>
                  <span className="topup-actions">
                    <span className="small">{money(pack.price)}</span>
                    {!localEdition && features.paystack && (
                      <a
                        className="btn small"
                        href={`/api/billing/topup?pack=${pack.minutes}`}
                      >
                        Buy
                      </a>
                    )}
                  </span>
                </div>
              ))}
            </div>
            <p className="small muted" style={{ margin: "12px 0 0" }}>
              Top-ups land in your wallet and never expire. They are one-off
              charges, not a subscription.
              {!features.paystack &&
                " Paystack is not configured here, so ask support to credit your account."}
            </p>
          </div>
        </div>
      </div>

      <div className="panel">
        <div className="panel-head">
          <h2>Payments</h2>
          <span className="badge">{payments.length}</span>
        </div>
        <div className="panel-body tight">
          {payments.length === 0 ? (
            <p className="small muted" style={{ padding: 18, margin: 0 }}>
              No payments yet. Your receipts appear here after the first charge.
            </p>
          ) : (
            <div className="admin-table-wrap">
              <table className="receipt-table">
                <thead>
                  <tr>
                    <th>Date</th>
                    <th>Description</th>
                    <th>Amount</th>
                    <th>Status</th>
                    <th></th>
                  </tr>
                </thead>
                <tbody>
                  {payments.map((payment) => (
                    <tr key={payment.id}>
                      <td>{payment.createdAt.toLocaleDateString("en-GB")}</td>
                      <td>
                        {payment.note ??
                          (payment.plan
                            ? planFor(payment.plan).name
                            : "Subscription")}
                      </td>
                      <td>{money(payment.amountCents / 100)}</td>
                      <td>
                        <span
                          className={`flag ${
                            payment.status === "refunded" ? "danger" : ""
                          }`}
                        >
                          {payment.status}
                        </span>
                      </td>
                      <td>
                        <a
                          className="btn-link"
                          href={`/api/billing/receipt/${payment.id}`}
                          target="_blank"
                          rel="noreferrer"
                        >
                          Receipt
                        </a>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
          <p className="small muted" style={{ padding: "0 18px 16px", margin: 0 }}>
            All amounts include VAT. Need an invoice with your company details?
            Email {legal.email}.
          </p>
        </div>
      </div>

      {localEdition ? (
        <div className="panel">
          <div className="panel-head">
            <h2>Local edition</h2>
          </div>
          <div className="panel-body">
            <p className="small muted" style={{ margin: 0 }}>
              This copy of whatsmynextline runs on your PC, with no plan limits and no
              billing. Add or change your Deepgram and AI keys from{" "}
              <strong>File &rarr; Settings</strong> in the desktop app.
            </p>
          </div>
        </div>
      ) : (
        <>
          <div className="guarantee">
            <strong>30-day guarantee.</strong> {GUARANTEE}
          </div>

          <p className="small muted" style={{ margin: "18px 0 0" }}>
            Founding-cohort pricing, locked for life for the first {FOUNDING_SEATS}{" "}
            users. The struck-through price is what it becomes afterwards.
          </p>

          <div className="plan-grid plan-grid-three">
            {PAID_PLANS.map((id) => {
              const plan = PLANS[id];
              const isCurrent = normalizePlanId(company.plan) === id;
              const isPopular = id === "closer_pro";
              return (
                <article
                  key={id}
                  className={`plan-card${isCurrent ? " current" : ""}${
                    isPopular ? " popular" : ""
                  }`}
                >
                  {isPopular && <span className="plan-flag">Most reps pick this</span>}
                  <p className="eyebrow">{plan.name}</p>
                  <div className="plan-price">
                    {money(plan.price)}
                    <span>/mo</span>
                    <s className="price-anchor">{money(plan.listPrice)}</s>
                  </div>
                  <p className="small muted">{plan.tagline}</p>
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
                      Start on {plan.name}
                    </Link>
                  )}
                  <Link
                    className="plan-annual"
                    href={`/api/billing/checkout?plan=${id}&interval=year`}
                  >
                    or {money(plan.priceYear)}/year — two months free
                  </Link>
                </article>
              );
            })}
          </div>

          <p className="small muted" style={{ marginTop: 14 }}>
            Billing runs on Paystack as a recurring subscription.
            {!features.paystack && " Paystack is not configured on this deployment."}
          </p>

          {isPaidPlan(company.plan) &&
            company.paystackSubscriptionCode &&
            !company.cancelAtPeriodEnd && (
              <div className="panel" style={{ marginTop: 14 }}>
                <div className="panel-head">
                  <h2>Subscription</h2>
                </div>
                <div className="panel-body">
                  <p className="small muted" style={{ marginTop: 0 }}>
                    Cancelling stops future charges. You keep access until{" "}
                    {resets.toLocaleDateString("en-GB")}.
                  </p>
                  <form action={cancelSubscription}>
                    <button className="btn secondary small" type="submit">
                      Cancel subscription
                    </button>
                  </form>
                </div>
              </div>
            )}
        </>
      )}
    </div>
  );
}

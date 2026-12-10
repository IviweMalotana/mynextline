import crypto from "node:crypto";
import { env, features } from "./env";

export interface PaystackInit {
  authorizationUrl: string;
  reference: string;
}

interface PaystackResponse<T> {
  status?: boolean;
  message?: string;
  data?: T;
}

async function call<T>(
  path: string,
  init: RequestInit = {}
): Promise<PaystackResponse<T> | null> {
  if (!features.paystack) return null;

  try {
    const res = await fetch(`https://api.paystack.co${path}`, {
      ...init,
      headers: {
        authorization: `Bearer ${env.PAYSTACK_SECRET_KEY}`,
        "content-type": "application/json",
        ...(init.headers ?? {}),
      },
      cache: "no-store",
    });

    if (!res.ok) {
      console.error(
        "[paystack]",
        path,
        res.status,
        (await res.text().catch(() => "")).slice(0, 300)
      );
      return null;
    }

    return (await res.json()) as PaystackResponse<T>;
  } catch (error) {
    console.error("[paystack]", path, (error as Error).message);
    return null;
  }
}

/**
 * Paystack recurring billing.
 *
 * A plan code turns one payment into a subscription, so the checkout is a
 * normal transaction initialize with `plan` set. The webhook then owns the
 * subscription lifecycle, and the callback route records the first charge.
 */
export async function initializeSubscription(args: {
  email: string;
  planCode: string;
  companyId: string;
}): Promise<PaystackInit | null> {
  if (!features.paystack || !args.planCode) return null;

  const body = await call<{ authorization_url?: string; reference?: string }>(
    "/transaction/initialize",
    {
      method: "POST",
      body: JSON.stringify({
        email: args.email,
        plan: args.planCode,
        callback_url: `${env.APP_URL}/api/billing/callback`,
        metadata: { companyId: args.companyId },
      }),
    }
  );

  if (!body?.status || !body.data?.authorization_url || !body.data.reference) {
    return null;
  }

  return {
    authorizationUrl: body.data.authorization_url,
    reference: body.data.reference,
  };
}

export interface VerifiedTransaction {
  reference: string;
  status: string;
  amount: number;
  currency: string;
  customerCode: string | null;
  planCode: string | null;
  companyId: string | null;
  topupMinutes: number | null;
  paidAt: Date | null;
}

/** One-off charge for a minute pack. No plan code, so it never recurs. */
export async function initializeTopUp(args: {
  email: string;
  amountCents: number;
  currency: string;
  companyId: string;
  minutes: number;
}): Promise<PaystackInit | null> {
  if (!features.paystack) return null;

  const body = await call<{ authorization_url?: string; reference?: string }>(
    "/transaction/initialize",
    {
      method: "POST",
      body: JSON.stringify({
        email: args.email,
        amount: args.amountCents,
        currency: args.currency,
        callback_url: `${env.APP_URL}/api/billing/callback`,
        metadata: {
          companyId: args.companyId,
          topupMinutes: args.minutes,
          kind: "topup",
        },
      }),
    }
  );

  if (!body?.status || !body.data?.authorization_url || !body.data.reference) {
    return null;
  }

  return {
    authorizationUrl: body.data.authorization_url,
    reference: body.data.reference,
  };
}

/** Confirm a transaction server-side. Never trust the callback query string. */
export async function verifyTransaction(
  reference: string
): Promise<VerifiedTransaction | null> {
  const body = await call<{
    reference?: string;
    status?: string;
    amount?: number;
    currency?: string;
    paid_at?: string;
    customer?: { customer_code?: string };
    plan?: { plan_code?: string } | string;
    metadata?: { companyId?: string; topupMinutes?: number } | string;
  }>(`/transaction/verify/${encodeURIComponent(reference)}`);

  const data = body?.data;
  if (!body?.status || !data?.reference) return null;

  const planCode =
    typeof data.plan === "string"
      ? data.plan
      : data.plan?.plan_code ?? null;

  const metadata =
    typeof data.metadata === "string"
      ? (() => {
          try {
            return JSON.parse(data.metadata || "{}") as {
              companyId?: string;
              topupMinutes?: number;
            };
          } catch {
            return {} as { companyId?: string; topupMinutes?: number };
          }
        })()
      : data.metadata ?? {};

  return {
    reference: data.reference,
    status: data.status ?? "unknown",
    amount: data.amount ?? 0,
    currency: data.currency ?? "ZAR",
    customerCode: data.customer?.customer_code ?? null,
    planCode,
    companyId: metadata.companyId ?? null,
    topupMinutes:
      typeof metadata.topupMinutes === "number" ? metadata.topupMinutes : null,
    paidAt: data.paid_at ? new Date(data.paid_at) : null,
  };
}

/** Full refund of a charge. Used by the 30-day guarantee. */
export async function refundTransaction(
  reference: string,
  note: string
): Promise<boolean> {
  const body = await call("/refund", {
    method: "POST",
    body: JSON.stringify({ transaction: reference, merchant_note: note }),
  });
  return Boolean(body?.status);
}

/** The email token is required by Paystack to disable a subscription. */
async function fetchEmailToken(code: string): Promise<string | null> {
  const body = await call<{ email_token?: string }>(
    `/subscription/${encodeURIComponent(code)}`
  );
  return body?.data?.email_token ?? null;
}

/** Hosted page where a customer updates their card or cancels. */
export async function subscriptionManageLink(
  code: string | null | undefined
): Promise<string | null> {
  if (!code) return null;
  const body = await call<{ link?: string }>(
    `/subscription/${encodeURIComponent(code)}/manage/link`
  );
  const link = body?.data?.link;
  if (!link) return null;
  return link.startsWith("http") ? link : `https://${link}`;
}

/** Ask Paystack to email the customer its card-update link. */
export async function sendManageEmail(
  code: string | null | undefined
): Promise<boolean> {
  if (!code) return false;
  const body = await call(`/subscription/${encodeURIComponent(code)}/manage/email`, {
    method: "POST",
  });
  return Boolean(body?.status);
}

/** Stop future charges. Returns false if Paystack refused or no code is stored. */
export async function disableSubscription(
  code: string | null | undefined
): Promise<boolean> {
  if (!code) return false;

  const token = await fetchEmailToken(code);
  if (!token) return false;

  const body = await call("/subscription/disable", {
    method: "POST",
    body: JSON.stringify({ code, token }),
  });
  return Boolean(body?.status);
}

/** Paystack signs the raw webhook body with HMAC-SHA512. */
export function verifyWebhook(rawBody: string, signature: string | null): boolean {
  if (!signature || !features.paystack) return false;
  const hash = crypto
    .createHmac("sha512", env.PAYSTACK_SECRET_KEY)
    .update(rawBody)
    .digest("hex");
  try {
    return crypto.timingSafeEqual(Buffer.from(hash), Buffer.from(signature));
  } catch {
    return false;
  }
}

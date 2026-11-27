import crypto from "node:crypto";
import { env, features } from "./env";

export interface PaystackInit {
  authorizationUrl: string;
  reference: string;
}

/**
 * Paystack recurring billing.
 *
 * A plan code turns one payment into a subscription, so the checkout is a
 * normal transaction initialize with `plan` set. The webhook then owns the
 * subscription lifecycle.
 */
export async function initializeSubscription(args: {
  email: string;
  planCode: string;
  companyId: string;
}): Promise<PaystackInit | null> {
  if (!features.paystack || !args.planCode) return null;

  const res = await fetch("https://api.paystack.co/transaction/initialize", {
    method: "POST",
    headers: {
      authorization: `Bearer ${env.PAYSTACK_SECRET_KEY}`,
      "content-type": "application/json",
    },
    body: JSON.stringify({
      email: args.email,
      plan: args.planCode,
      callback_url: `${env.APP_URL}/app/billing?paid=1`,
      metadata: { companyId: args.companyId },
    }),
    cache: "no-store",
  });

  if (!res.ok) {
    console.error("[paystack] initialize failed", res.status, (await res.text()).slice(0, 300));
    return null;
  }

  const data = (await res.json()) as {
    status?: boolean;
    data?: { authorization_url?: string; reference?: string };
  };
  if (!data.status || !data.data?.authorization_url || !data.data.reference) return null;
  return {
    authorizationUrl: data.data.authorization_url,
    reference: data.data.reference,
  };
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

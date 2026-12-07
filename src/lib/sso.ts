import { createHmac, timingSafeEqual } from "node:crypto";

/**
 * Console single sign-on ticket, kept byte-identical to Baton's.
 * See baton/src/lib/console/sso.ts for the contract.
 */
export type SsoProduct = "baton" | "bdp" | "sales";

export interface SsoTicket {
  v: 1;
  email: string;
  name?: string;
  product: SsoProduct;
  iat: number;
  exp: number;
}

function sign(secret: string, payload: string): string {
  return createHmac("sha256", secret).update(payload).digest("base64url");
}

export function verifySsoTicket(input: {
  secret: string;
  ticket: string | null | undefined;
  product: SsoProduct;
  now?: number;
}): SsoTicket | null {
  if (!input.secret || !input.ticket) return null;
  const [body, signature] = input.ticket.split(".");
  if (!body || !signature) return null;

  const expected = sign(input.secret, body);
  const left = Buffer.from(signature);
  const right = Buffer.from(expected);
  if (left.length !== right.length || !timingSafeEqual(left, right)) return null;

  let ticket: SsoTicket;
  try {
    ticket = JSON.parse(Buffer.from(body, "base64url").toString("utf8"));
  } catch {
    return null;
  }

  const now = Math.floor((input.now ?? Date.now()) / 1000);
  if (ticket.v !== 1) return null;
  if (typeof ticket.email !== "string" || !ticket.email) return null;
  if (ticket.product !== input.product) return null;
  if (!Number.isFinite(ticket.exp) || ticket.exp < now) return null;
  if (Number.isFinite(ticket.iat) && ticket.iat > now + 120) return null;

  return ticket;
}

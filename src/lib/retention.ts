import { db } from "./db";
import { env } from "./env";
import {
  retentionCutoffs,
  type RetentionCutoffs,
  type RetentionWindow,
} from "./retention-window";

export { retentionCutoffs };
export type { RetentionCutoffs, RetentionWindow };

export interface PurgeResult {
  sessions: number;
  usage: number;
  paymentEvents: number;
  ssoTickets: number;
  skipped: boolean;
}

/**
 * Delete data past its retention window. Documents are deliberately kept until
 * the workspace is deleted: they are the product, and silently dropping a
 * customer's pricing file would break answers without warning.
 */
export async function purgeExpiredData(now: Date = new Date()): Promise<PurgeResult> {
  const result: PurgeResult = {
    sessions: 0,
    usage: 0,
    paymentEvents: 0,
    ssoTickets: 0,
    skipped: false,
  };

  if (env.RETENTION_DAYS <= 0) {
    result.skipped = true;
    return result;
  }

  const cutoffs = retentionCutoffs(now);

  const [sessions, usage, paymentEvents, ssoTickets] = await Promise.all([
    db.session.deleteMany({ where: { updatedAt: { lt: cutoffs.transcripts } } }),
    db.usageEvent.deleteMany({ where: { createdAt: { lt: cutoffs.usage } } }),
    db.paymentEvent.deleteMany({ where: { createdAt: { lt: cutoffs.ledger } } }),
    db.ssoRedemption.deleteMany({ where: { createdAt: { lt: cutoffs.sso } } }),
  ]);

  result.sessions = sessions.count;
  result.usage = usage.count;
  result.paymentEvents = paymentEvents.count;
  result.ssoTickets = ssoTickets.count;
  return result;
}

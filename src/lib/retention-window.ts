import { env } from "./env";

const DAY = 24 * 60 * 60 * 1000;

export interface RetentionWindow {
  transcripts: number;
  usage: number;
  ledger: number;
}

export interface RetentionCutoffs {
  transcripts: Date;
  usage: Date;
  ledger: Date;
  sso: Date;
}

export const DAY_MS = DAY;

export function defaultRetentionWindow(): RetentionWindow {
  return {
    transcripts: env.RETENTION_DAYS,
    usage: env.USAGE_RETENTION_DAYS,
    ledger: env.BILLING_LEDGER_DAYS,
  };
}

/**
 * Cutoffs for the nightly purge. Kept pure and database-free so the policy can
 * be tested without a workspace.
 */
export function retentionCutoffs(
  now: Date = new Date(),
  window: RetentionWindow = defaultRetentionWindow()
): RetentionCutoffs {
  return {
    transcripts: new Date(now.getTime() - window.transcripts * DAY),
    usage: new Date(now.getTime() - window.usage * DAY),
    ledger: new Date(now.getTime() - window.ledger * DAY),
    sso: new Date(now.getTime() - DAY),
  };
}

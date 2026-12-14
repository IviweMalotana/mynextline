export const env = {
  APP_URL: process.env.APP_URL ?? "http://localhost:3001",
  AUTH_SECRET: process.env.AUTH_SECRET ?? "",

  // Public link to the Windows installer shown on /download. Empty hides the
  // button and offers the browser app instead.
  DOWNLOAD_URL: process.env.DOWNLOAD_URL ?? "",

  ANTHROPIC_API_KEY: process.env.ANTHROPIC_API_KEY ?? "",
  ANTHROPIC_MODEL: process.env.ANTHROPIC_MODEL ?? "claude-sonnet-4-5",

  DEEPSEEK_API_KEY: process.env.DEEPSEEK_API_KEY ?? "",
  DEEPSEEK_MODEL: process.env.DEEPSEEK_MODEL ?? "deepseek-flash",
  DEEPSEEK_BASE_URL: process.env.DEEPSEEK_BASE_URL ?? "https://api.deepseek.com",

  // Live call capture. The browser streams to /api/deepgram/stream, never here.
  DEEPGRAM_API_KEY: process.env.DEEPGRAM_API_KEY ?? "",
  DEEPGRAM_MODEL: process.env.DEEPGRAM_MODEL ?? "nova-3",

  // Paystack recurring billing. Plan codes are created in the Paystack
  // dashboard; the UI works with placeholder prices until they are set.
  PAYSTACK_SECRET_KEY: process.env.PAYSTACK_SECRET_KEY ?? "",
  PAYSTACK_PUBLIC_KEY: process.env.PAYSTACK_PUBLIC_KEY ?? "",
  PAYSTACK_PLAN_CLOSER: process.env.PAYSTACK_PLAN_CLOSER ?? "",
  PAYSTACK_PLAN_CLOSER_PRO: process.env.PAYSTACK_PLAN_CLOSER_PRO ?? "",
  PAYSTACK_PLAN_CLOSER_ELITE: process.env.PAYSTACK_PLAN_CLOSER_ELITE ?? "",
  PAYSTACK_PLAN_CLOSER_ANNUAL: process.env.PAYSTACK_PLAN_CLOSER_ANNUAL ?? "",
  PAYSTACK_PLAN_CLOSER_PRO_ANNUAL: process.env.PAYSTACK_PLAN_CLOSER_PRO_ANNUAL ?? "",
  PAYSTACK_PLAN_CLOSER_ELITE_ANNUAL: process.env.PAYSTACK_PLAN_CLOSER_ELITE_ANNUAL ?? "",
  // Legacy names still read by the committed plan catalogue. Kept until the
  // rename in src/lib/plans.ts is committed, so the published build typechecks.
  PAYSTACK_PLAN_STARTER: process.env.PAYSTACK_PLAN_STARTER ?? "",
  PAYSTACK_PLAN_TEAM: process.env.PAYSTACK_PLAN_TEAM ?? "",
  PAYSTACK_PLAN_AGENCY: process.env.PAYSTACK_PLAN_AGENCY ?? "",

  // Comma-separated emails that can open the owner portal.
  PLATFORM_ADMIN_EMAILS: process.env.PLATFORM_ADMIN_EMAILS ?? "",

  // Comma-separated Chrome extension IDs allowed to call the API (CORS).
  // Leave empty to refuse every extension origin.
  EXTENSION_IDS: process.env.EXTENSION_IDS ?? "",

  // Outbound email (transactional only). Gmail works with an app password.
  SMTP_HOST: process.env.SMTP_HOST ?? "smtp.gmail.com",
  SMTP_PORT: Number(process.env.SMTP_PORT ?? 465),
  SMTP_USER: process.env.SMTP_USER ?? "",
  SMTP_PASS: process.env.SMTP_PASS ?? "",
  MAIL_FROM: process.env.MAIL_FROM ?? "",
  MAIL_REPLY_TO: process.env.MAIL_REPLY_TO ?? "",

  // Resend sends over HTTPS, which works where outbound SMTP is blocked.
  RESEND_API_KEY: process.env.RESEND_API_KEY ?? "",

  // Platform console (server-to-server aggregate metrics). Server-only.
  CONSOLE_METRICS_SECRET: process.env.CONSOLE_METRICS_SECRET ?? "",

  // Shared console single sign-on secret. Server-only.
  CONSOLE_SSO_SECRET: process.env.CONSOLE_SSO_SECRET ?? "",

  // Bearer secret for the scheduled retention purge. Empty disables the route.
  CRON_SECRET: process.env.CRON_SECRET ?? "",

  // How long data is kept. Transcripts are personal data; the billing ledger is
  // kept longer because it supports invoices and reconciliation.
  RETENTION_DAYS: Number(process.env.RETENTION_DAYS ?? 365),
  USAGE_RETENTION_DAYS: Number(process.env.USAGE_RETENTION_DAYS ?? 730),
  BILLING_LEDGER_DAYS: Number(process.env.BILLING_LEDGER_DAYS ?? 730),

  TRIAL_DAYS: Number(process.env.TRIAL_DAYS ?? 14),
  TRIAL_MINUTES: Number(process.env.TRIAL_MINUTES ?? 60),
  TRIAL_DOCS: Number(process.env.TRIAL_DOCS ?? 3),
  // Live calls a trial may start. Minutes alone do not cap the number of calls.
  TRIAL_CALLS: Number(process.env.TRIAL_CALLS ?? 3),

  // Paystack South Africa settles in rand. Provider costs are quoted in USD,
  // so the console converts them for margin. Update when the rate moves.
  USD_TO_ZAR: Number(process.env.USD_TO_ZAR ?? 20),

  // Cost estimates shown in the owner portal. Deliberately conservative: use
  // Deepgram's regular streaming rate and DeepSeek's peak rate so a margin that
  // looks healthy here stays healthy when promotions end.
  DEEPSEEK_USD_PER_MTOK_IN: Number(process.env.DEEPSEEK_USD_PER_MTOK_IN ?? 0.3),
  DEEPSEEK_USD_PER_MTOK_OUT: Number(process.env.DEEPSEEK_USD_PER_MTOK_OUT ?? 1.2),
  DEEPGRAM_USD_PER_MIN: Number(process.env.DEEPGRAM_USD_PER_MIN ?? 0.0077),
};

export const features = {
  anthropic: Boolean(env.ANTHROPIC_API_KEY),
  deepseek: Boolean(env.DEEPSEEK_API_KEY),
  ai: Boolean(env.ANTHROPIC_API_KEY || env.DEEPSEEK_API_KEY),
  deepgram: Boolean(env.DEEPGRAM_API_KEY),
  paystack: Boolean(env.PAYSTACK_SECRET_KEY),
  mail: Boolean(env.RESEND_API_KEY || (env.SMTP_USER && env.SMTP_PASS)),
};

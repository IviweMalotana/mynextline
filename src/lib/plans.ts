import { env } from "./env";

// The desktop edition runs on the user's own machine with their own keys, so
// plan limits and pricing do not apply. Keep the same shape, change the copy.
const localEdition = process.env.LOCAL_EDITION === "1";

/**
 * Paystack South Africa settles in rand only, so the whole product is priced in
 * rand. Provider costs are still USD; the console converts them for margin.
 */
export const CURRENCY = "ZAR";

export function money(amount: number, decimals = 0): string {
  return `R${amount.toLocaleString("en-GB", {
    minimumFractionDigits: decimals,
    maximumFractionDigits: decimals,
  })}`;
}

export type PlanId = "trial" | "closer" | "closer_pro" | "closer_elite" | "test";

export interface Plan {
  id: PlanId;
  name: string;
  tagline: string;
  /** What we charge now: the founding-cohort price. */
  price: number;
  /** The anchor price, shown struck through. The founding price is locked for life. */
  listPrice: number;
  /** Ten months for twelve. */
  priceYear: number;
  minutes: number;
  documents: number;
  features: string[];
  paystackPlan: string;
  paystackPlanYear: string;
}

/**
 * The Closer's Console. One outcome, three ways to buy it, priced per user.
 *
 * At R20/$ the provider cost is about R0.24 per coached minute, so the founding
 * prices hold roughly 68% / 60% / 52% margin at full usage.
 */
export const PLANS: Record<PlanId, Plan> = {
  trial: {
    id: "trial",
    name: localEdition ? "Local edition" : "Trial",
    tagline: localEdition
      ? "Runs on this PC with your own API keys."
      : `${env.TRIAL_MINUTES} minutes and  calls to hear it work.`,
    price: 0,
    listPrice: 0,
    priceYear: 0,
    minutes: env.TRIAL_MINUTES,
    documents: env.TRIAL_DOCS,
    features: localEdition
      ? [
          "Unlimited coached minutes",
          "Unlimited company files",
          "Your own Deepgram and AI keys",
          "Transcript download",
        ]
      : [
          `${env.TRIAL_MINUTES} coached minutes`,
          "Upload your pricing and objections",
          "Live cues on a real call",
          "Transcript download",
        ],
    paystackPlan: "",
    paystackPlanYear: "",
  },
  closer: {
    id: "closer",
    name: "Closer",
    tagline: "One more closed deal a month, with a coach in your ear.",
    price: 599,
    listPrice: 899,
    priceYear: 5990,
    minutes: 800,
    documents: 25,
    features: [
      "800 coached minutes / month",
      "25 company files",
      "The full Hormozi-style playbook",
      "Chrome side-panel coach",
      "Windows desktop app",
      "Transcript and cue downloads",
      "30-day guarantee",
    ],
    paystackPlan: env.PAYSTACK_PLAN_CLOSER,
    paystackPlanYear: env.PAYSTACK_PLAN_CLOSER_ANNUAL,
  },
  closer_pro: {
    id: "closer_pro",
    name: "Closer Pro",
    tagline: "For reps who are on the phone most of the day.",
    price: 1199,
    listPrice: 1799,
    priceYear: 11990,
    minutes: 2000,
    documents: 100,
    features: [
      "2,000 coached minutes / month",
      "100 company files",
      "Everything in Closer",
      "Priority support",
      "Early access to new coaching modes",
    ],
    paystackPlan: env.PAYSTACK_PLAN_CLOSER_PRO,
    paystackPlanYear: env.PAYSTACK_PLAN_CLOSER_PRO_ANNUAL,
  },
  closer_elite: {
    id: "closer_elite",
    name: "Closer Elite",
    tagline: "Calls all day, every day, and a sparring partner to match.",
    price: 2499,
    listPrice: 3499,
    priceYear: 24990,
    minutes: 5000,
    documents: 300,
    features: [
      "5,000 coached minutes / month",
      "300 company files",
      "Everything in Closer Pro",
      "Playbook reviewed with you once a month",
      "First access to new features",
    ],
    paystackPlan: env.PAYSTACK_PLAN_CLOSER_ELITE,
    paystackPlanYear: env.PAYSTACK_PLAN_CLOSER_ELITE_ANNUAL,
  },
  // Internal only. Never offered on the marketing or billing pages, and never
  // charged; it exists so the team can test the product without a wallet.
  test: {
    id: "test",
    name: "Test",
    tagline: "Internal test workspace. Not billed.",
    price: 0,
    listPrice: 0,
    priceYear: 0,
    minutes: 1_000_000,
    documents: 10_000,
    features: ["Internal only", "Not billed", "No minute or call limit"],
    paystackPlan: "",
    paystackPlanYear: "",
  },
};

export const PAID_PLANS: PlanId[] = ["closer", "closer_pro", "closer_elite"];

export const DEFAULT_PAID_PLAN: PlanId = "closer_pro";

/** How many founding-cohort seats are left, for the page copy. */
export const FOUNDING_SEATS = 50;

export const GUARANTEE =
  "Run it on 10 live calls in your first 30 days. If it has not paid for itself, email us and we refund it. No forms, no interrogation.";

/** One-off minute packs. Priced above the plan rate so plans stay the best deal. */
export interface TopUp {
  minutes: number;
  price: number;
}

export const TOP_UPS: TopUp[] = [
  { minutes: 200, price: 179 },
  { minutes: 500, price: 399 },
  { minutes: 1200, price: 849 },
];

// Plans that existed before the Closer's Console. Existing workspaces keep their
// minutes and data; only the name and price change.
const LEGACY_PLAN_MAP: Record<string, PlanId> = {
  warmup: "closer",
  dial: "closer",
  pitch: "closer",
  close: "closer_pro",
  overtime: "closer_elite",
  starter: "closer",
  team: "closer_pro",
  agency: "closer_elite",
};

export function normalizePlanId(id: string | null | undefined): PlanId | null {
  if (!id) return null;
  if (id in PLANS) return id as PlanId;
  return LEGACY_PLAN_MAP[id] ?? null;
}

export function planFor(id: string | null | undefined): Plan {
  const normalized = normalizePlanId(id);
  return normalized ? PLANS[normalized] : PLANS.trial;
}

export function isPaidPlan(id: string | null | undefined): boolean {
  const normalized = normalizePlanId(id);
  return Boolean(normalized && PAID_PLANS.includes(normalized));
}

export function planLimitMinutes(id: string | null | undefined): number {
  return planFor(id).minutes;
}

export function isTrialExpired(trialEndsAt: Date | null): boolean {
  return Boolean(trialEndsAt && trialEndsAt.getTime() < Date.now());
}

/** Map a Paystack plan code back to the plan and the billing interval. */
export function planForPaystackCode(
  code: string | null | undefined
): { plan: Plan; interval: "month" | "year" } | null {
  if (!code) return null;

  for (const plan of Object.values(PLANS)) {
    if (plan.paystackPlan && plan.paystackPlan === code) {
      return { plan, interval: "month" };
    }
    if (plan.paystackPlanYear && plan.paystackPlanYear === code) {
      return { plan, interval: "year" };
    }
  }

  return null;
}

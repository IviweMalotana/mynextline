import { env } from "./env";

export type PlanId = "trial" | "starter" | "team" | "agency";

export interface Plan {
  id: PlanId;
  name: string;
  priceUsd: number;
  minutes: number;
  seats: number;
  documents: number;
  blurb: string;
  features: string[];
  paystackPlan: string;
}

export const PLANS: Record<PlanId, Plan> = {
  trial: {
    id: "trial",
    name: "Free trial",
    priceUsd: 0,
    minutes: env.TRIAL_MINUTES,
    seats: 1,
    documents: env.TRIAL_DOCS,
    blurb: `${env.TRIAL_DAYS} days of live coaching, no card.`,
    features: [
      `${env.TRIAL_MINUTES} coached minutes`,
      `${env.TRIAL_DOCS} company files`,
      "Default Hormozi-style playbook",
      "Transcript download",
    ],
    paystackPlan: "",
  },
  starter: {
    id: "starter",
    name: "Starter",
    priceUsd: 29,
    minutes: 300,
    seats: 1,
    documents: 10,
    blurb: "For one rep who wants a coach in their ear.",
    features: [
      "300 coached minutes / month",
      "10 company files",
      "Custom playbook",
      "Transcript downloads",
    ],
    paystackPlan: env.PAYSTACK_PLAN_STARTER,
  },
  team: {
    id: "team",
    name: "Team",
    priceUsd: 79,
    minutes: 1000,
    seats: 5,
    documents: 50,
    blurb: "For a small team with one shared playbook.",
    features: [
      "1,000 coached minutes / month",
      "5 seats",
      "50 company files",
      "Shared playbook and transcripts",
    ],
    paystackPlan: env.PAYSTACK_PLAN_TEAM,
  },
  agency: {
    id: "agency",
    name: "Agency",
    priceUsd: 199,
    minutes: 3000,
    seats: 20,
    documents: 200,
    blurb: "For agencies coaching several clients.",
    features: [
      "3,000 coached minutes / month",
      "20 seats",
      "200 company files",
      "Priority support",
    ],
    paystackPlan: env.PAYSTACK_PLAN_AGENCY,
  },
};

export const PAID_PLANS: PlanId[] = ["starter", "team", "agency"];

export function planFor(id: string | null | undefined): Plan {
  if (id && id in PLANS) return PLANS[id as PlanId];
  return PLANS.trial;
}

export function planLimitMinutes(id: string | null | undefined): number {
  return planFor(id).minutes;
}

export function isTrialExpired(trialEndsAt: Date | null): boolean {
  return Boolean(trialEndsAt && trialEndsAt.getTime() < Date.now());
}

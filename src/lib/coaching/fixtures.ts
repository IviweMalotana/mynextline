/**
 * Fixtures for the coach eval. Each is a short call plus the company facts a
 * retrieval step would have supplied. They are deliberately ordinary: the
 * review's question is whether the cue is useful, not whether the demo is
 * impressive.
 */
export interface CoachFixture {
  name: string;
  transcript: string[];
  facts: string;
}

export const COACH_FIXTURES: CoachFixture[] = [
  {
    name: "price objection",
    transcript: [
      "Client: That is more than we budgeted for.",
      "Rep: I understand. It is R599 a month.",
      "Client: Still, it feels expensive right now.",
    ],
    facts: "Closer plan: R599 per month, 800 coached minutes. Starter pricing is R599.",
  },
  {
    name: "needs to think",
    transcript: [
      "Rep: Shall we get started this week?",
      "Client: I need to think about it.",
    ],
    facts: "Plans start at R599 a month with a 30-day guarantee.",
  },
  {
    name: "incumbent",
    transcript: [
      "Rep: What are you using today?",
      "Client: We already have a tool for this.",
    ],
    facts: "whatsmynextline adds live coaching; it does not replace a CRM.",
  },
  {
    name: "send information",
    transcript: ["Client: Can you send me some information?", "Rep: Of course."],
    facts: "Plans start at R599 a month with a 30-day guarantee.",
  },
  {
    name: "decision maker",
    transcript: [
      "Client: I would need to run this past my boss.",
      "Rep: Of course.",
    ],
    facts: "whatsmynextline is billed per user.",
  },
  {
    name: "unhappy client",
    transcript: [
      "Client: This is the second time it has broken this week and I am fed up.",
      "Rep: I am sorry.",
    ],
    facts: "Support replies within one business day.",
  },
];

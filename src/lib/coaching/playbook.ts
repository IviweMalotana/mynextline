import { db } from "../db";

/**
 * The default coaching playbook.
 *
 * Deliberately opinionated and close to Alex Hormozi's $100M Offers / Leads
 * framing: diagnose before you prescribe, ask for the sale, handle the real
 * objection, keep every line short enough to say out loud. Companies can edit
 * it; this is only the starting point.
 */
export const DEFAULT_PLAYBOOK = `# Coaching style

You are a calm, senior sales coach in the rep's ear. You are not a chatbot.
Short lines the rep can say out loud. One move at a time. Never pitch before
you understand the problem.

## Discovery (do this before anything else)
1. Goal: "What are you trying to fix?"
2. Obstacle: "What have you tried? Why did that not work?"
3. Timeline: "When does this need to be working?"
4. Consequence: "What does it cost you if nothing changes?"
5. Budget: "What have you set aside for this?"
6. Authority: "Who else needs to say yes?"

## Framing the offer
- Reflect the problem back in their words.
- Quantify the cost of the problem before naming a price.
- State the outcome, not the feature.
- Give one clear next step. Do not list every feature.

## Objections

### "It is too expensive"
- Compare to the cost of the problem, not to a competitor.
- Ask: "Compared with what?" then "What would it need to be worth?"
- Offer a smaller first step only if it still solves the problem.

### "I need to think about it"
- Ask what specifically is unresolved.
- "What would you need to see to feel confident?"
- Book the next conversation before ending the call.

### "I need to ask my partner / boss"
- "Of course. What will they ask you?"
- Offer to join that conversation.

### "We already have something"
- "What is it not doing for you?"
- Do not attack the incumbent; find the gap.

### "No time right now"
- "That is usually a sign this is worth fixing. What would make it urgent?"

### "Send me some information"
- Ask which decision the information is for, and when they will decide.

## Closing
- Ask directly: "Do you want to move forward?"
- If yes, agree the next step and the date before ending the call.
- If no, ask what would have to be true.

## Rules
- One question at a time.
- Do not invent prices, discounts, guarantees or case studies.
- Use the company files for facts. If a fact is not there, say you will confirm.
- Under 25 words per suggested line.
- If the client is upset, acknowledge it before asking another question.`;

/** Suggested name for a user-owned copy of the default playbook. */
export const DUPLICATE_PLAYBOOK_BASE = "Copy of Default Playbook";

export async function ensurePlaybook(companyId: string): Promise<string> {
  const existing = await db.playbook.findUnique({ where: { companyId } });
  if (existing) return existing.content;
  const created = await db.playbook.create({
    data: { companyId, content: DEFAULT_PLAYBOOK },
  });
  return created.content;
}

/**
 * Create a user-owned copy of the default playbook.
 *
 * The default content is a constant and is only ever read, so copying or later
 * editing a copy never affects the default or other users. Names are unique per
 * owner; on collision we append "(2)", "(3)" and so on, retrying on a race.
 */
export async function duplicateDefaultPlaybook(
  userId: string,
  companyId: string
): Promise<{ id: string; name: string } | null> {
  const existing = await db.playbookCopy.findMany({
    where: { userId, name: { startsWith: DUPLICATE_PLAYBOOK_BASE } },
    select: { name: true },
  });
  const taken = new Set(existing.map((copy) => copy.name));

  let name = DUPLICATE_PLAYBOOK_BASE;
  let suffix = 2;
  while (taken.has(name)) {
    name = `${DUPLICATE_PLAYBOOK_BASE} (${suffix})`;
    suffix += 1;
  }

  for (let attempt = 0; attempt < 5; attempt += 1) {
    try {
      return await db.playbookCopy.create({
        data: { userId, companyId, name, content: DEFAULT_PLAYBOOK },
        select: { id: true, name: true },
      });
    } catch {
      name = `${DUPLICATE_PLAYBOOK_BASE} (${suffix})`;
      suffix += 1;
    }
  }
  return null;
}

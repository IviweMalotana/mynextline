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

export const DEFAULT_PLAYBOOK_NAME = "Default Playbook";
export const COPY_NAME_PREFIX = "Copy of ";

export const MAX_PLAYBOOK_CONTENT = 30000;
const MAX_DUPLICATE_ATTEMPTS = 5;

export interface PlaybookRecord {
  id: string;
  companyId: string;
  name: string;
  isDefault: boolean;
  content: string;
  createdAt: Date;
  updatedAt: Date;
}

/**
 * Derives the next copy name: "Copy of Default Playbook", then
 * "Copy of Default Playbook (2)", "(3)", and so on, skipping any name that is
 * already taken so two copies can never collide.
 */
export function nextCopyName(
  existingNames: string[],
  sourceName: string = DEFAULT_PLAYBOOK_NAME
): string {
  const base = `${COPY_NAME_PREFIX}${sourceName || DEFAULT_PLAYBOOK_NAME}`;
  const taken = new Set(existingNames);
  if (!taken.has(base)) return base;
  let n = 2;
  while (taken.has(`${base} (${n})`)) n += 1;
  return `${base} (${n})`;
}

function isRetryableError(err: unknown): boolean {
  if (typeof err === "object" && err !== null) {
    const code = (err as { code?: unknown }).code;
    if (
      typeof code === "string" &&
      ["P1008", "P2002", "P2028", "P2034"].includes(code)
    ) {
      return true;
    }
    const message = (err as { message?: unknown }).message;
    if (typeof message === "string" && /unique|locked|busy|conflict/i.test(message)) {
      return true;
    }
  }
  return false;
}

async function findDefaultPlaybook(companyId: string): Promise<PlaybookRecord | null> {
  return db.playbook.findFirst({
    where: { companyId, isDefault: true },
    orderBy: { createdAt: "asc" },
  });
}

/**
 * Returns the company's default playbook, creating it from the seeded content
 * when it does not exist yet.
 */
export async function getDefaultPlaybook(companyId: string): Promise<PlaybookRecord> {
  const existing = await findDefaultPlaybook(companyId);
  if (existing) return existing;

  const created = await db.playbook.create({
    data: {
      companyId,
      name: DEFAULT_PLAYBOOK_NAME,
      content: DEFAULT_PLAYBOOK,
      isDefault: true,
    },
  });

  const first = await findDefaultPlaybook(companyId);
  if (first && first.id !== created.id) {
    await db.playbook.delete({ where: { id: created.id } }).catch(() => undefined);
    return first;
  }
  return created;
}

/**
 * All playbooks for a company: the default first, then copies in creation order.
 */
export async function listPlaybooks(companyId: string): Promise<PlaybookRecord[]> {
  await getDefaultPlaybook(companyId);
  return db.playbook.findMany({
    where: { companyId },
    orderBy: [{ isDefault: "desc" }, { createdAt: "asc" }],
  });
}

/**
 * Looks up a single playbook inside the company. Returns null when the id does
 * not belong to this company, so callers cannot reach another workspace's row.
 */
export async function getPlaybookById(
  companyId: string,
  playbookId: string
): Promise<PlaybookRecord | null> {
  if (!playbookId) return null;
  return db.playbook.findFirst({ where: { id: playbookId, companyId } });
}

/**
 * Updates the content of exactly one playbook owned by the company. Other
 * playbooks (including the default) are never touched.
 */
export async function updatePlaybookContent(
  companyId: string,
  playbookId: string,
  content: string
): Promise<PlaybookRecord | null> {
  if (!playbookId) return null;
  const result = await db.playbook.updateMany({
    where: { id: playbookId, companyId },
    data: { content: content.slice(0, MAX_PLAYBOOK_CONTENT) },
  });
  if (result.count === 0) return null;
  return getPlaybookById(companyId, playbookId);
}

/**
 * Creates an independent, collision-safe copy of the company's default
 * playbook. The source row is only ever read; the copy stores its own content
 * string and is never marked as the default.
 */
export async function duplicateDefaultPlaybook(
  companyId: string
): Promise<PlaybookRecord> {
  const source = await getDefaultPlaybook(companyId);
  const sourceName = source.name || DEFAULT_PLAYBOOK_NAME;
  const sourceContent = source.content;

  let lastError: unknown = null;
  for (let attempt = 0; attempt < MAX_DUPLICATE_ATTEMPTS; attempt += 1) {
    try {
      return await db.$transaction(async (tx) => {
        const rows = await tx.playbook.findMany({
          where: { companyId },
          select: { name: true },
        });
        const name = nextCopyName(
          rows.map((row) => row.name),
          sourceName
        );
        return tx.playbook.create({
          data: {
            companyId,
            name,
            content: sourceContent,
            isDefault: false,
          },
        });
      });
    } catch (err) {
      lastError = err;
      if (attempt === MAX_DUPLICATE_ATTEMPTS - 1 || !isRetryableError(err)) {
        throw err;
      }
    }
  }
  throw lastError instanceof Error
    ? lastError
    : new Error("Could not duplicate the default playbook.");
}

export async function ensurePlaybook(companyId: string): Promise<string> {
  const existing = await findDefaultPlaybook(companyId);
  if (existing) return existing.content;

  const fallback = await db.playbook.findFirst({
    where: { companyId },
    orderBy: { createdAt: "asc" },
  });
  if (fallback) return fallback.content;

  try {
    const created = await db.playbook.create({
      data: {
        companyId,
        name: DEFAULT_PLAYBOOK_NAME,
        content: DEFAULT_PLAYBOOK,
        isDefault: true,
      },
    });
    return created.content;
  } catch {
    const after = await db.playbook.findFirst({
      where: { companyId },
      orderBy: { createdAt: "asc" },
    });
    return after?.content ?? DEFAULT_PLAYBOOK;
  }
}

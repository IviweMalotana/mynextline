import bcrypt from "bcryptjs";
import { db } from "./db";
import { chunkText } from "./files";
import { ensurePlaybook } from "./coaching/playbook";

export const DEMO = {
  email: "ada@northwind.test",
  password: "password123",
  ownerName: "Ada Lovelace",
  companyName: "Northwind Studio",
  companySlug: "northwind-studio",
} as const;

const PRICING = `# Northwind Studio: services and pricing

## Engagement models

- Foundation: a six-week implementation for one workspace and up to 25 seats. Price: GBP 18,000.
- Growth: a ten-week implementation for up to 100 seats, with SSO and a shared Slack channel. Price: GBP 34,000.
- Enterprise: an annual licence from GBP 72,000 for unlimited seats, SCIM provisioning, EU or US data residency and a named success manager.

All prices exclude VAT. Payment terms are 40% on signature, 40% at configuration sign-off and 20% at go-live. Annual licences are invoiced upfront.

## What the implementation fee covers

- Discovery workshops with the buying team.
- Configuration of the customer's pipeline, fields, templates and permissions.
- Migration of up to three data sources.
- Two live training sessions and a recorded library for new joiners.
- Thirty days of hypercare after go-live, including a daily stand-up in the first week.

Out of scope and priced separately: custom development, additional data sources at GBP 2,500 each, on-site travel, and historical data older than seven years.

## Lead times

- Foundation: four weeks from a signed order, subject to a named customer owner and timely access.
- Growth: six weeks from a signed order.
- Enterprise: eight to ten weeks, including a security review.

We run a maximum of four implementations at once. A slot is reserved only when the signed order and deposit are received.

## Add-ons

- SSO via SAML 2.0: GBP 4,000 one-off on Foundation. Included in Growth and Enterprise.
- Extra workspace: GBP 6,000 per year.
- Premium support: 20% of the annual licence.
- On-site enablement day: GBP 2,500 plus travel.`;

const FAQ = `# Northwind Studio: implementation and security FAQ

## Security and compliance

- Northwind holds SOC 2 Type II and commissions an annual penetration test. The report summary is shared under NDA.
- Data is encrypted at rest with AES-256 and in transit with TLS 1.2 or newer.
- UK data residency is the default. EU (Frankfurt) and US (Virginia) regions are available on Enterprise.
- Single sign-on uses SAML 2.0. SCIM provisioning is available on Enterprise.
- A data processing agreement is available. The current subprocessor list is shared during security review.
- Role-based access control covers Owner, Admin, Manager and Viewer. Every export is written to the audit log.

## Onboarding

- A named customer owner is required. Our implementation lead runs a kick-off, then weekly 45-minute working sessions.
- The customer provides admin access to the source systems, a sample of real data and a shared Slack or Teams channel.
- We ask for one subject-matter expert per workstream. Missing availability is the most common cause of delay.

## Migration

- Supported sources include CSV, Xero, HubSpot and Salesforce. Other sources need a scoping call.
- Source systems stay read-only. We never delete customer data during a migration.
- A reconciliation report is signed off before go-live. Any record that cannot be mapped is listed, not silently dropped.

## Support

- Standard support is email, 9am to 5pm UK time, with a response within one working day.
- Premium support is a four-hour response, 24 hours a day from Monday to Friday, with a named engineer.
- The status page is public. Planned maintenance is announced at least five working days in advance.

## Uptime and continuity

- The monthly uptime target is 99.9%.
- Backups run hourly and are retained for 35 days.
- A documented disaster recovery plan is tested twice a year. The recovery time objective is four hours and the recovery point objective is one hour.`;

const STORIES = `# Northwind Studio: customer stories

## Acme Studios

Acme Studios moved from spreadsheets to Growth with 60 seats. Quote turnaround fell from three days to four hours, and the sales team stopped rebuilding the same proposal by hand. Acme renewed for three years and added a second workspace for its services division.

## Meridian

Meridian is a 22-person consultancy. It chose Foundation, went live in five weeks and migrated from HubSpot and two CSV exports. The implementation lead cited a clear customer owner and clean sample data as the reason the timeline held.

## Harbour and Co

Harbour and Co is a 140-seat logistics group. It chose Enterprise for SAML SSO, SCIM and EU data residency. The security review added two weeks to the eight-week plan. Harbour now runs quarterly business reviews with its named success manager.`;

interface SeedDoc {
  name: string;
  mime: string;
  text: string;
}

const DOCS: SeedDoc[] = [
  { name: "Northwind - services and pricing.md", mime: "text/markdown", text: PRICING },
  { name: "Northwind - implementation and security FAQ.md", mime: "text/markdown", text: FAQ },
  { name: "Northwind - customer stories.txt", mime: "text/plain", text: STORIES },
];

export async function seedDemoWorkspace(): Promise<boolean> {
  const existing = await db.user.findUnique({ where: { email: DEMO.email } });
  if (existing) return false;

  const owner = await db.user.create({
    data: {
      email: DEMO.email,
      name: DEMO.ownerName,
      passwordHash: await bcrypt.hash(DEMO.password, 10),
      emailVerifiedAt: new Date(),
      memberships: {
        create: {
          role: "OWNER",
          company: { create: { name: DEMO.companyName, slug: DEMO.companySlug } },
        },
      },
    },
    include: { memberships: true },
  });

  const companyId = owner.memberships[0].companyId;

  const created: { documentId: string; chunkId: string; name: string; text: string }[] = [];

  for (const doc of DOCS) {
    const chunks = chunkText(doc.text);
    const record = await db.document.create({
      data: {
        companyId,
        name: doc.name,
        mime: doc.mime,
        size: Buffer.byteLength(doc.text, "utf8"),
        status: "ready",
        text: doc.text,
        chunkCount: chunks.length,
        chunks: {
          create: chunks.map((text, ordinal) => ({ companyId, ordinal, text })),
        },
      },
      include: { chunks: { orderBy: { ordinal: "asc" } } },
    });
    for (const chunk of record.chunks) {
      created.push({
        documentId: record.id,
        chunkId: chunk.id,
        name: record.name,
        text: chunk.text,
      });
    }
  }

  const pricingChunk = created.find((c) => c.name.includes("pricing")) ?? created[0];
  const faqChunk = created.find((c) => c.name.includes("implementation")) ?? created[1];

  const session = await db.session.create({
    data: {
      companyId,
      title: "Acme renewal call",
      customerName: "Jordan at Acme Studios",
    },
  });

  await db.message.createMany({
    data: [
      {
        sessionId: session.id,
        role: "user",
        content:
          "Acme is asking what the implementation fee actually covers, and whether SSO is included in Growth or a separate line item.",
      },
      {
        sessionId: session.id,
        role: "assistant",
        content:
          "The implementation fee covers discovery, configuration, migration of up to three data sources, two training sessions and 30 days of hypercare. Custom development, extra data sources (GBP 2,500 each) and on-site travel are out of scope [1]. SSO is a GBP 4,000 add-on on Foundation, but it is included in Growth and Enterprise, so Acme should not see a separate SSO line on a Growth order [1][2].",
        citations: JSON.stringify([
          {
            chunkId: pricingChunk.chunkId,
            documentId: pricingChunk.documentId,
            documentName: pricingChunk.name,
            text: pricingChunk.text.slice(0, 700),
            score: 9,
          },
          {
            chunkId: faqChunk.chunkId,
            documentId: faqChunk.documentId,
            documentName: faqChunk.name,
            text: faqChunk.text.slice(0, 700),
            score: 6,
          },
        ]),
      },
    ],
  });

  const second = await db.session.create({
    data: {
      companyId,
      title: "Harbour security review",
      customerName: "Priya at Harbour and Co",
    },
  });

  await db.message.create({
    data: {
      sessionId: second.id,
      role: "user",
      content:
        "Harbour wants to know where the data is hosted, what encryption is used, and whether we can support SAML and SCIM.",
    },
  });

  // A coached call, so the demo shows the live product rather than only Q&A.
  const coach = await db.session.create({
    data: {
      companyId,
      title: "Renewal call · Acme",
      customerName: "Jordan at Acme Studios",
      mode: "coach",
      durationSeconds: 19 * 60,
      endedAt: new Date(),
    },
  });

  await db.message.createMany({
    data: [
      {
        sessionId: coach.id,
        role: "client",
        content:
          "We are losing deals at the proposal stage. The team sends the deck, then nothing happens for two weeks.",
      },
      {
        sessionId: coach.id,
        role: "assistant",
        content: JSON.stringify({
          cues: [
            {
              kind: "ask",
              title: "Quantify the leak",
              say: "How many proposals went quiet last quarter, and what was that worth?",
              why: "Put a number on the problem before discussing the fix.",
            },
          ],
        }),
      },
      {
        sessionId: coach.id,
        role: "client",
        content:
          "Maybe six. It is a lot. But honestly the price is the thing they push back on.",
      },
      {
        sessionId: coach.id,
        role: "assistant",
        content: JSON.stringify({
          cues: [
            {
              kind: "objection",
              title: "Price objection",
              say: "Compared with what? And what would it need to be worth for you?",
              why: "Find the reference point before defending the number.",
            },
            {
              kind: "ask",
              title: "Isolate the real blocker",
              say: "If price were not a factor, would this be the right fit?",
              why: "Separate a budget objection from a fit objection.",
            },
          ],
        }),
      },
      {
        sessionId: coach.id,
        role: "client",
        content:
          "Yes, it would. I just need to take it to my partner before we commit.",
      },
      {
        sessionId: coach.id,
        role: "assistant",
        content: JSON.stringify({
          cues: [
            {
              kind: "close",
              title: "Prepare the internal pitch",
              say: "What will they ask you when you take this to them?",
              why: "Handle the partner's objection before the call with them.",
            },
          ],
        }),
      },
    ],
  });

  await ensurePlaybook(companyId);

  return true;
}

import { PrismaClient } from "@prisma/client";
import { DEMO, seedDemoWorkspace } from "../src/lib/demo";

const db = new PrismaClient();

async function main() {
  const created = await seedDemoWorkspace();
  if (!created) {
    console.log("Demo workspace already exists - nothing to do.");
    return;
  }
  console.log(`Seeded ${DEMO.companyName}`);
  console.log(`  Owner  ${DEMO.email} / ${DEMO.password}`);
  console.log("  Documents: 3, conversations: 2");
}

main()
  .catch((e) => {
    console.error(e);
    process.exit(1);
  })
  .finally(async () => {
    await db.$disconnect();
  });

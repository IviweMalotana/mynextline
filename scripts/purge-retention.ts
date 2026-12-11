import { purgeExpiredData, retentionCutoffs } from "../src/lib/retention";

async function main() {
  const cutoffs = retentionCutoffs();
  console.log(
    "cutoffs",
    Object.fromEntries(
      Object.entries(cutoffs).map(([key, value]) => [key, value.toISOString()])
    )
  );

  const result = await purgeExpiredData();
  if (result.skipped) {
    console.log("RETENTION_DAYS is 0; nothing was purged.");
    return;
  }

  console.log(
    `removed ${result.sessions} sessions, ${result.usage} usage rows, ` +
      `${result.paymentEvents} payment events, ${result.ssoTickets} SSO tickets`
  );
}

main()
  .then(() => process.exit(0))
  .catch((error) => {
    console.error(error);
    process.exit(1);
  });

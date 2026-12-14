/**
 * Boot checks. A missing or short AUTH_SECRET in production would let anyone
 * forge a session, so the process refuses to start instead of serving with a
 * public default.
 */
export async function register() {
  if (process.env.NEXT_RUNTIME !== "nodejs") return;

  if (process.env.NODE_ENV === "production") {
    const secret = process.env.AUTH_SECRET ?? "";
    if (secret.length < 32) {
      throw new Error(
        "AUTH_SECRET is missing or shorter than 32 characters. Refusing to start."
      );
    }
  }

  // The desktop edition has no migrations; bring an existing local database up
  // to the columns this build expects before serving any page.
  if (process.env.LOCAL_EDITION === "1") {
    const { upgradeLocalSchema } = await import("./lib/local-schema");
    await upgradeLocalSchema();
  }

  // Email confirmation arrived after launch. Accounts that predate it are
  // treated as confirmed so nobody is locked out; only new sign-ups must verify.
  if (process.env.NODE_ENV === "production") {
    try {
      const { db } = await import("./lib/db");
      await db.user.updateMany({
        where: {
          emailVerifiedAt: null,
          createdAt: { lt: new Date("2026-12-14T00:00:00Z") },
        },
        data: { emailVerifiedAt: new Date() },
      });
    } catch (error) {
      console.error("email verification backfill failed", error);
    }
  }
}

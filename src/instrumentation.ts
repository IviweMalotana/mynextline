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
}

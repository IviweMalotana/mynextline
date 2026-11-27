import { env } from "./env";

/** Owner portal access is an allowlist, not a database role. */
export function isPlatformAdmin(email: string): boolean {
  const allow = env.PLATFORM_ADMIN_EMAILS.split(",")
    .map((e) => e.trim().toLowerCase())
    .filter(Boolean);
  return allow.includes(email.toLowerCase());
}

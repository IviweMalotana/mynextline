import Link from "next/link";
import { consumeEmailVerification } from "@/lib/verification";

export const dynamic = "force-dynamic";
export const metadata = { title: "Confirm your email · whatsmynextline" };

export default async function VerifyEmailPage({
  searchParams,
}: {
  searchParams: Promise<{ token?: string }>;
}) {
  const { token } = await searchParams;
  const confirmed = token ? await consumeEmailVerification(token) : false;

  return (
    <div className="auth-page">
      <div className="auth-panel">
        <Link href="/" className="brand auth-brand">
          whatsmynextline
        </Link>

        <div className="auth-heading">
          <h1>{confirmed ? "Email confirmed" : "That link did not work"}</h1>
          <p>
            {confirmed
              ? "You can start your free calls now."
              : "It may have expired, or already been used. Sign in and ask for a new one."}
          </p>
        </div>

        <div className="auth-card">
          {confirmed ? (
            <Link href="/app" className="btn">
              Open the app
            </Link>
          ) : (
            <Link href="/app/verify" className="btn secondary">
              Send a new link
            </Link>
          )}
        </div>

        <p className="auth-switch">
          <Link href="/login">Back to sign in</Link>
        </p>
      </div>
    </div>
  );
}

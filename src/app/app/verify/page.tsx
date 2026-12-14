import Link from "next/link";
import { requireUser } from "@/lib/guards";
import { db } from "@/lib/db";
import { resendVerification } from "@/app/actions/auth";

export const dynamic = "force-dynamic";

export default async function VerifyPendingPage({
  searchParams,
}: {
  searchParams: Promise<{ sent?: string; slow?: string }>;
}) {
  const user = await requireUser();
  const { sent, slow } = await searchParams;
  const record = await db.user.findUnique({
    where: { id: user.id },
    select: { emailVerifiedAt: true },
  });
  const verified = Boolean(record?.emailVerifiedAt);

  return (
    <div>
      <div className="page-head">
        <div>
          <h1>Confirm your email</h1>
          <p>
            {verified
              ? "This address is confirmed."
              : "Trials need a confirmed address before calls can start."}
          </p>
        </div>
      </div>

      <div className="panel">
        <div className="panel-body">
          {sent && (
            <div className="notice" style={{ marginBottom: 12 }}>
              Sent. Check {user.email}, including the spam folder.
            </div>
          )}
          {slow && (
            <div className="notice" style={{ marginBottom: 12 }}>
              Too many requests. Try again in a few minutes.
            </div>
          )}

          {verified ? (
            <Link href="/app" className="btn">
              Back to the app
            </Link>
          ) : (
            <>
              <p style={{ marginTop: 0 }}>
                We sent a link to <strong>{user.email}</strong>. It works once and
                expires in seven days.
              </p>
              <form action={resendVerification}>
                <button className="btn secondary" type="submit">
                  Send it again
                </button>
              </form>
            </>
          )}
        </div>
      </div>
    </div>
  );
}

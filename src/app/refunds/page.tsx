import Link from "next/link";
import { legal } from "@/lib/legal";

export const metadata = {
  title: "Refund policy · whatsmynextline",
};

export default function RefundsPage() {
  return (
    <main className="legal-page">
      <Link href="/" className="btn-link">
        ← Back to whatsmynextline
      </Link>
      <h1>Refund policy</h1>
      <p className="legal-meta">
        Last updated {legal.updated} · Operated by {legal.entity}
      </p>

      <h2>The 30-day guarantee</h2>
      <p>
        Run whatsmynextline on ten live calls in your first 30 days. If it has not
        paid for itself, email{" "}
        <a href={`mailto:${legal.email}`}>{legal.email}</a> from the address on
        your account and we will refund the most recent subscription payment in
        full. No forms and no interrogation.
      </p>

      <h2>What qualifies</h2>
      <ul>
        <li>Your first subscription payment, within 30 days of the charge.</li>
        <li>One refund per customer or business.</li>
        <li>The request comes from the account&rsquo;s email address.</li>
      </ul>

      <h2>What does not</h2>
      <ul>
        <li>
          Renewal payments after the first 30 days, except where the law requires
          it.
        </li>
        <li>
          Minute packs that have already been used, or partly used.
        </li>
        <li>
          Accounts suspended for breaching the{" "}
          <Link href="/terms">terms of service</Link>.
        </li>
      </ul>

      <h2>How refunds are paid</h2>
      <p>
        Refunds go back to the card or payment method used, through Paystack.
        Once we approve it, Paystack typically completes the reversal within 5
        to 10 business days, depending on your bank. We will confirm by email when
        it has been issued.
      </p>

      <h2>Cancelling instead</h2>
      <p>
        Cancelling is separate from a refund. Cancelling stops future charges and
        you keep access until the end of the period you paid for. You can cancel
        from the billing page or by email.
      </p>

      <h2>Chargebacks</h2>
      <p>
        If you believe a charge is wrong, contact us first. A chargeback usually
        takes longer than a refund and suspends the account while it is
        investigated.
      </p>

      <p className="legal-meta">
        See also the <Link href="/terms">terms of service</Link> and{" "}
        <Link href="/privacy">privacy policy</Link>.
      </p>
    </main>
  );
}

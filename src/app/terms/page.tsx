import Link from "next/link";
import { legal } from "@/lib/legal";

export const metadata = {
  title: "Terms of service · whatsmynextline",
};

export default function TermsPage() {
  return (
    <main className="legal-page">
      <Link href="/" className="btn-link">
        ← Back to whatsmynextline
      </Link>
      <h1>Terms of service</h1>
      <p className="legal-meta">
        Last updated {legal.updated} · Operated by {legal.entity}
      </p>

      <h2>1. What whatsmynextline is</h2>
      <p>
        whatsmynextline listens to a sales call, transcribes it, and suggests lines
        the salesperson can say next. It also answers questions from files you
        upload. It is a coaching aid. It is not legal, financial, medical or
        professional advice, and it can be wrong. Check anything important
        against your own sources before you rely on it.
      </p>

      <h2>2. Accounts</h2>
      <p>
        One subscription covers one user. You are responsible for keeping your
        login details safe and for everything done with your account. You must
        be old enough to enter a contract in your jurisdiction.
      </p>

      <h2>3. Plans, billing and renewal</h2>
      <ul>
        <li>
          Prices are shown in South African rand and include VAT. They are charged
          per user, in advance, through Paystack.
        </li>
        <li>
          Monthly and annual subscriptions renew automatically until cancelled.
        </li>
        <li>
          Cancelling stops future charges. You keep access until the end of the
          period you have already paid for. Unused minutes do not convert to
          cash.
        </li>
        <li>
          Bought minute packs are one-off charges. They sit in your wallet until
          used and do not expire.
        </li>
        <li>
          If a renewal charge fails we keep your access for five days while you
          update your card, then pause the workspace until payment succeeds.
        </li>
        <li>
          We may change prices with at least 30 days&rsquo; notice. Changes never
          apply retroactively to a period you have already paid for.
        </li>
      </ul>

      <h2>4. Trial</h2>
      <p>
        The free trial gives a limited number of coached minutes and company
        files and does not ask for a card. We may change or end the trial at any
        time.
      </p>

      <h2>5. Refunds</h2>
      <p>
        The 30-day guarantee is described in the{" "}
        <Link href="/refunds">refund policy</Link>, which forms part of these
        terms.
      </p>

      <h2>6. Recording and consent</h2>
      <p>
        You must have the legal right to record and transcribe every call you
        put through whatsmynextline. Depending on where you and the other party
        are, that may require their consent. You are responsible for obtaining
        it. Do not use the service to record anyone unlawfully.
      </p>

      <h2>7. Acceptable use</h2>
      <p>
        Do not use whatsmynextline to break the law, to harass anyone, to upload
        material you have no right to, or to attack or overload the service. We
        may suspend an account that does.
      </p>

      <h2>8. Your content</h2>
      <p>
        You keep ownership of the files you upload and the transcripts of your
        calls. You give us permission to process them to provide the service,
        including sending audio to our transcription provider and text to our
        model providers. We do not sell your content or use it to train models.
      </p>

      <h2>9. Availability</h2>
      <p>
        We aim to keep the service running but do not promise uninterrupted
        availability. Third-party providers (transcription, models, payments,
        hosting) can fail or change. Where the law allows, we exclude implied
        warranties and are not liable for indirect or consequential loss. Our
        total liability for any claim is limited to the amount you paid us in
        the three months before the claim.
      </p>

      <h2>10. Ending the agreement</h2>
      <p>
        You can stop using the service and cancel at any time. We may suspend or
        end an account that breaches these terms, or with reasonable notice if
        we discontinue the service.
      </p>

      <h2>11. Governing law</h2>
      <p>
        These terms are governed by the laws of {legal.jurisdiction}. Disputes
        are subject to the courts of {legal.jurisdiction}.
      </p>

      <h2>12. Contact</h2>
      <p>
        Questions about these terms: <a href={`mailto:${legal.email}`}>{legal.email}</a>.
      </p>
    </main>
  );
}

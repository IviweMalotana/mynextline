import Link from "next/link";
import { legal } from "@/lib/legal";

export const metadata = {
  title: "Privacy policy · whatsmynextline",
};

export default function PrivacyPage() {
  return (
    <main className="legal-page">
      <Link href="/" className="btn-link">
        ← Back to whatsmynextline
      </Link>
      <h1>Privacy policy</h1>
      <p className="legal-meta">
        Last updated {legal.updated} · Operated by {legal.entity}
      </p>

      <p>
        This policy explains what whatsmynextline collects, why, and who processes
        it. It is written for South Africa&rsquo;s Protection of Personal
        Information Act (POPIA) and, where it applies, the GDPR.
      </p>

      <h2>What we collect</h2>
      <ul>
        <li>
          <strong>Account details:</strong> your name, email address and a hashed
          password.
        </li>
        <li>
          <strong>Company files:</strong> the text extracted from files you
          upload. The original file is not kept.
        </li>
        <li>
          <strong>Calls:</strong> the transcript of each call, the coaching cues
          shown, and call length.
        </li>
        <li>
          <strong>Usage:</strong> minutes used, files uploaded and provider cost
          estimates.
        </li>
        <li>
          <strong>Payment details:</strong> plan, amount, reference and status.
          Card details are handled by Paystack and never reach us.
        </li>
        <li>
          <strong>Technical:</strong> a session cookie and ordinary server logs.
        </li>
      </ul>

      <h2>Audio</h2>
      <p>
        During a live call the microphone audio is streamed through our server
        to our transcription provider so it can be transcribed in real time. We
        do not store the audio. Only the transcript and cues are saved.
      </p>

      <h2>Why we process it</h2>
      <p>
        To provide the service you asked for (performance of our contract), to
        bill you, to keep the service secure, and to meet legal obligations. We
        do not sell personal information, we do not share it for advertising, and
        we do not use your content to train models.
      </p>

      <h2>We do not sell or share your data</h2>
      <p>
        Your files, transcripts and cues are visible only to the people in your
        workspace and to the processors listed below, who handle them on our
        instructions under contract. We do not sell, rent or trade personal
        information, and we do not disclose it to anyone else unless the law
        requires it.
      </p>

      <h2>Who processes it</h2>
      <ul>
        <li>
          <strong>Deepgram</strong> &mdash; live audio transcription.
        </li>
        <li>
          <strong>DeepSeek</strong> and <strong>Anthropic</strong> &mdash; writing
          coaching cues and answers from the transcript and your excerpts.
        </li>
        <li>
          <strong>Paystack</strong> &mdash; payments and subscription management.
        </li>
        <li>
          <strong>Railway</strong> &mdash; application hosting and the database.
        </li>
        <li>
          <strong>Our own platform services</strong> &mdash; internal billing
          event mirroring between our products.
        </li>
      </ul>
      <p>
        Some of these providers process data outside South Africa. Transfers
        rely on their standard contractual terms and the protections they offer.
      </p>

      <h2>How long we keep it</h2>
      <p>
        Transcripts and files stay until you delete them or close your account.
        Billing records are kept for as long as tax law requires. Server logs are
        kept for 30 days. Encrypted database backups are kept for 30 days on a
        rolling basis, then destroyed.
      </p>
      <p>
        When you delete something, it is removed from the live database
        immediately and disappears from backups within the 30-day window.
      </p>

      <h2>Your rights</h2>
      <p>
        You can ask for a copy of your personal information, ask us to correct or
        delete it, or object to processing. Email{" "}
        <a href={`mailto:${legal.email}`}>{legal.email}</a>. You may also
        complain to the Information Regulator of South Africa.
      </p>

      <h2>Security</h2>
      <p>
        Passwords are hashed, sessions are signed and http-only, and access is
        limited to your workspace. We use encryption in transit. No system is
        perfectly secure; tell us promptly if you suspect a breach.
      </p>

      <h2>Cookies</h2>
      <p>
        We use one essential cookie to keep you signed in. We do not use
        advertising cookies.
      </p>

      <h2>Changes</h2>
      <p>
        We will update this page when the way we handle data changes and note the
        date at the top.
      </p>

      <p className="legal-meta">
        See also the <Link href="/terms">terms of service</Link> and{" "}
        <Link href="/refunds">refund policy</Link>.
      </p>
    </main>
  );
}

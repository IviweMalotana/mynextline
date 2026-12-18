import Link from "next/link";
import { redirect } from "next/navigation";
import { getCurrentUser } from "@/lib/auth";
import { enterDemo } from "@/app/actions/auth";
import {
  FOUNDING_SEATS,
  GUARANTEE,
  PLANS,
  PAID_PLANS,
  money,
} from "@/lib/plans";

export default async function Home() {
  const user = await getCurrentUser();
  if (user) redirect("/app");

  return (
    <div className="site">
      <section className="site-panel hero-dark">
        <header className="site-nav">
          <Link href="/" className="brand" aria-label="whatsmynextline home">
            whatsmynextline
          </Link>
          <nav className="site-links" aria-label="Primary">
            <a href="#how">How it works</a>
            <Link href="/download">Windows app</Link>
            <Link href="/login">Sign in</Link>
            <Link href="/register" className="btn small">
              Get started
            </Link>
          </nav>
        </header>

        <div className="hero">
          <div className="hero-mark" aria-hidden>
            <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round"><path d="M7 17 17 7M9 7h8v8" /></svg>
          </div>
          <p className="site-eyebrow">Live sales coaching</p>
          <h1>Know what to say next on a sales call.</h1>
          <p className="lede">
            It listens to the call, finds the answer in your own files, and shows you a
            line to say while the client is still talking. Free to use.
          </p>
          <div className="hero-actions">
            <Link href="/register" className="btn">
              Start coaching
            </Link>
            <form action={enterDemo}>
              <button className="btn secondary" type="submit">
                See the demo
              </button>
            </form>
          </div>
          <p className="hero-note">
            Free. No card needed.
          </p>
        </div>
      </section>

      <section className="site-panel site-section" id="how">
        <h2>How it works</h2>
        <div className="features">
          <article className="feature">
            <span className="feature-num">01</span>
            <h3>Upload what you sell</h3>
            <p>
              Pricing, objections, product facts. The coach reads your files before
              it says anything.
            </p>
          </article>
          <article className="feature">
            <span className="feature-num">02</span>
            <h3>Start the call</h3>
            <p>
              It transcribes the conversation live and labels who is speaking. Audio
              is never stored; only the transcript.
            </p>
          </article>
          <article className="feature">
            <span className="feature-num">03</span>
            <h3>Take the next line</h3>
            <p>
              It reads the transcript, your playbook and your files, then suggests a
              line you can say right now.
            </p>
          </article>
          <article className="feature">
            <span className="feature-num">04</span>
            <h3>Keep the evidence</h3>
            <p>
              Every call and cue is saved. Download the transcript as Markdown after
              the call.
            </p>
          </article>
        </div>
      </section>

      <section className="site-panel site-section" id="demo">
        <h2>See it in a call.</h2>
        <p className="lede" style={{ maxWidth: 660 }}>
          Forty seconds: the client objects, the coach answers from your files,
          and the call is saved.
        </p>
        <video
          className="demo-video"
          controls
          muted
          playsInline
          preload="metadata"
          poster="/whatsmynextline-demo.jpg"
          width={1920}
          height={1080}
        >
          <source src="/whatsmynextline-demo.mp4" type="video/mp4" />
          Your browser cannot play this video.
        </video>
      </section>

      <section className="site-panel site-section">
        <h2>What it helps with</h2>
        <div className="paths">
          <article className="path">
            <p className="eyebrow">Discovery</p>
            <h3>Diagnose before you pitch</h3>
            <p>
              Goal, obstacle, timeline, consequence, budget, authority. The coach
              keeps you in the problem until the client has said it out loud.
            </p>
          </article>
          <article className="path">
            <p className="eyebrow">Objections</p>
            <h3>Answer the real objection</h3>
            <p>
              Price, “think about it”, an incumbent, a partner who has to approve.
              Each cue is short enough to say without reading.
            </p>
          </article>
          <article className="path">
            <p className="eyebrow">Your playbook</p>
            <h3>A playbook you can edit</h3>
            <p>
              A discovery and closing playbook ships ready to use. Change any line,
              or reset it to the default.
            </p>
          </article>
          <article className="path">
            <p className="eyebrow">Privacy</p>
            <h3>Transcript, not a recording</h3>
            <p>
              The microphone streams through our server to the transcriber. Audio is
              never written to storage; the transcript and cues are yours.
            </p>
          </article>
        </div>
      </section>

      <section className="site-cta">
        <h2>Your next call can have a coach.</h2>
        <p>
          Upload a pricing sheet or your objection notes, open the coach, and
          make the call.
        </p>
        <Link href="/register" className="btn">
          Start coaching
        </Link>
      </section>

      <footer className="site-footer">
        <span>© {new Date().getFullYear()} whatsmynextline.</span>
        <nav aria-label="Footer">
          <Link href="/login">Sign in</Link>
          <Link href="/register">Create account</Link>
          <Link href="/terms">Terms</Link>
          <Link href="/privacy">Privacy</Link>
        </nav>
      </footer>
    </div>
  );
}

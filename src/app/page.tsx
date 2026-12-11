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
      <section className="site-panel">
        <header className="site-nav">
          <Link href="/" className="brand" aria-label="Sales Assist home">
            <span className="brand-dot" aria-hidden />
            Sales Assist
          </Link>
          <nav className="site-links" aria-label="Primary">
            <a href="#how">How it works</a>
            <Link href="/download">Windows app</Link>
            <a href="#pricing">Pricing</a>
            <Link href="/login">Sign in</Link>
            <Link href="/register" className="btn small">
              Start free
            </Link>
          </nav>
        </header>

        <div className="hero">
          <div className="hero-mark" aria-hidden>
            ⌁
          </div>
          <h1>Coach in your ear.</h1>
          <p className="lede">
            Sales Assist listens to the call, reads your files and playbook, and puts
            the next line in front of you while the client is still talking. Handle
            the objection. Ask for the sale. Download the transcript.
          </p>
          <div className="hero-actions">
            <Link href="/register" className="btn">
              Start the free trial
            </Link>
            <form action={enterDemo}>
              <button className="btn secondary" type="submit">
                See the demo
              </button>
            </form>
          </div>
          <p className="hero-note">
            14 days free · 60 coached minutes · no card.
          </p>
        </div>

        <div className="trust" aria-label="Works with">
          <span>Deepgram</span>
          <span>DeepSeek</span>
          <span>Paystack</span>
        </div>
      </section>

      <section className="site-panel site-section" id="how">
        <h2>From “hello” to the next line.</h2>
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
              Deepgram transcribes the conversation live, speaker-labelled. Audio is
              not stored; only the transcript.
            </p>
          </article>
          <article className="feature">
            <span className="feature-num">03</span>
            <h3>Take the next line</h3>
            <p>
              DeepSeek reads the transcript, your playbook and your files, then gives
              one or two lines you can say now.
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
        <h2>Watch a price objection get handled.</h2>
        <p className="lede" style={{ maxWidth: 660 }}>
          Forty seconds of the real flow: the client objects, the coach answers
          from your own pricing file, and the call is saved with its evidence.
        </p>
        <video
          className="demo-video"
          controls
          muted
          playsInline
          preload="metadata"
          poster="/sales-assist-demo.jpg"
          width={1920}
          height={1080}
        >
          <source src="/sales-assist-demo.mp4" type="video/mp4" />
          Your browser cannot play this video.
        </video>
      </section>

      <section className="site-panel site-section">
        <h2>Built for the hard parts.</h2>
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
            <h3>Hormozi by default, yours after</h3>
            <p>
              A $100M-style discovery and closing playbook ships out of the box.
              Edit every line, or reset it when you want the default back.
            </p>
          </article>
          <article className="path">
            <p className="eyebrow">Privacy</p>
            <h3>Transcript, not recording</h3>
            <p>
              The microphone streams through our server to Deepgram. The audio is
              never written to storage; the transcript and cues are yours.
            </p>
          </article>
        </div>
      </section>

      <section className="site-panel site-section" id="pricing">
        <h2>The Closer&rsquo;s Console.</h2>
        <p className="lede">
          One more closed deal a month. Founding pricing is locked for life for the
          first {FOUNDING_SEATS} users — the crossed-out price is what it becomes
          afterwards.
        </p>

        <div className="guarantee">
          <strong>30-day guarantee.</strong> {GUARANTEE}
        </div>

        <div className="plan-grid site-plans">
          <article className="plan-card current">
            <p className="eyebrow">{PLANS.trial.name}</p>
            <div className="plan-price">
              Free<span> · {PLANS.trial.minutes} minutes</span>
            </div>
            <p className="small muted">{PLANS.trial.tagline}</p>
            <ul>
              {PLANS.trial.features.map((f) => (
                <li key={f}>{f}</li>
              ))}
            </ul>
            <Link href="/register" className="btn small">
              Start free
            </Link>
          </article>

          {PAID_PLANS.map((id) => {
            const plan = PLANS[id];
            const popular = id === "closer_pro";
            return (
              <article
                key={id}
                className={`plan-card${popular ? " popular" : ""}`}
              >
                {popular && <span className="plan-flag">Most reps pick this</span>}
                <p className="eyebrow">{plan.name}</p>
                <div className="plan-price">
                  {money(plan.price)}
                  <span>/mo</span>
                  <s className="price-anchor">{money(plan.listPrice)}</s>
                </div>
                <p className="small muted">{plan.tagline}</p>
                <ul>
                  {plan.features.map((f) => (
                    <li key={f}>{f}</li>
                  ))}
                </ul>
                <Link href="/register" className="btn small">
                  Start on {plan.name}
                </Link>
                <span className="plan-annual">
                  or {money(plan.priceYear)}/year — two months free
                </span>
              </article>
            );
          })}
        </div>

        <p className="small muted" style={{ textAlign: "center", marginTop: 18 }}>
          Prices include VAT. Billed per user. The trial does not ask for a card.
        </p>
      </section>

      <section className="site-cta">
        <h2>Your next call can have a coach.</h2>
        <p>
          Upload a pricing sheet, pick a playbook, and start the call. The first
          objection is where it pays for itself.
        </p>
        <Link href="/register" className="btn">
          Start the free trial
        </Link>
      </section>

      <footer className="site-footer">
        <span>© {new Date().getFullYear()} Sales Assist. Coach in your ear.</span>
        <nav aria-label="Footer">
          <Link href="/login">Sign in</Link>
          <Link href="/register">Create account</Link>
          <a href="#pricing">Pricing</a>
          <Link href="/terms">Terms</Link>
          <Link href="/privacy">Privacy</Link>
          <Link href="/refunds">Refunds</Link>
        </nav>
      </footer>
    </div>
  );
}

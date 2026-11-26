import Link from "next/link";
import { redirect } from "next/navigation";
import { getCurrentUser } from "@/lib/auth";
import { enterDemo } from "@/app/actions/auth";

export default async function Home() {
  const user = await getCurrentUser();
  if (user) redirect("/app");

  return (
    <div className="site">
      <header className="site-header">
        <Link href="/" className="brand">
          <span className="brand-mark" aria-hidden>⌁</span> Sales Assist
        </Link>
        <nav className="site-nav" aria-label="Primary">
          <a href="#how">How it works</a>
          <a href="#why">Why it works</a>
          <Link href="/login">Sign in</Link>
          <Link href="/register" className="btn small">
            Start free
          </Link>
        </nav>
      </header>

      <main>
        <section className="hero">
          <div>
            <p className="kicker">Answers from your own files</p>
            <h1>Your best answers are already in your files.</h1>
            <p className="lede">
              Upload the decks, pricing sheets, security FAQs and case studies.
              Sales Assist turns them into grounded answers for the conversation
              in front of you, with the source attached.
            </p>
            <div className="hero-actions">
              <form action={enterDemo}>
                <button className="btn accent" type="submit">
                  Explore the demo workspace
                </button>
              </form>
              <Link href="/register" className="btn secondary">
                Create your workspace
              </Link>
            </div>
            <p className="hero-note">
              No setup, no card. The demo is a populated workspace with company
              files and two live conversations.
            </p>
          </div>

          <div className="chat-card" aria-label="A grounded answer with sources">
            <div className="chat-head">
              <span className="chat-dot" aria-hidden />
              <span>Acme renewal call</span>
              <span className="chat-label">Grounded</span>
            </div>
            <p className="chat-question">
              “What does the implementation fee cover, and is SSO included in
              Growth or a separate line?”
            </p>
            <div className="chat-answer">
              The implementation fee covers discovery, configuration, migration of
              up to three data sources, two training sessions and 30 days of
              hypercare. Custom development and extra data sources are out of
              scope <strong>[1]</strong>. SSO is a GBP 4,000 add-on on Foundation,
              but it is included in Growth and Enterprise, so Acme should not see
              a separate SSO line on a Growth order <strong>[1][2]</strong>.
            </div>
            <div className="chat-sources">
              <div className="chat-source">
                <span>[1]</span> Northwind - services and pricing.md
              </div>
              <div className="chat-source">
                <span>[2]</span> Northwind - implementation and security FAQ.md
              </div>
            </div>
          </div>
        </section>

        <section id="how" className="site-section">
          <div className="section-head">
            <p className="kicker">How it works</p>
            <h2>Three steps from file to answer.</h2>
            <p>
              The knowledge already exists. Sales Assist makes it usable in the
              moment, without asking a colleague or hunting through Drive.
            </p>
          </div>
          <ol className="steps">
            <li className="step">
              <span className="step-n">01</span>
              <h3>Upload what you know</h3>
              <p>
                Pricing, product one-pagers, onboarding notes, security answers,
                case studies. PDF, DOCX, Markdown, TXT, CSV or HTML.
              </p>
            </li>
            <li className="step">
              <span className="step-n">02</span>
              <h3>Ask the customer&apos;s question</h3>
              <p>
                Paste the message, type the question, or keep a running
                conversation per customer. The context stays with the session.
              </p>
            </li>
            <li className="step">
              <span className="step-n">03</span>
              <h3>Answer with the source</h3>
              <p>
                A short, sales-ready answer with numbered citations. If the files
                do not contain the answer, it says so instead of inventing one.
              </p>
            </li>
          </ol>
        </section>

        <section id="why" className="site-section sand">
          <div className="section-head">
            <p className="kicker">Why it works</p>
            <h2>Not a chatbot with an opinion.</h2>
            <p>
              Generic assistants are confident about things your company has never
              said. Sales Assist is deliberately constrained to your files.
            </p>
          </div>
          <div className="value-grid">
            <article className="value-card">
              <h3>Every answer cites its source</h3>
              <p>
                Each claim carries a numbered excerpt from the document it came
                from, so a colleague can check the answer in seconds.
              </p>
            </article>
            <article className="value-card">
              <h3>Built for the customer conversation</h3>
              <p>
                Sessions keep the thread. Ask a follow-up and the assistant uses
                the earlier messages as context.
              </p>
            </article>
            <article className="value-card">
              <h3>One workspace per company</h3>
              <p>
                Documents, conversations and answers stay inside the company.
                New joiners get the same source of truth on day one.
              </p>
            </article>
            <article className="value-card">
              <h3>No migration, no new format</h3>
              <p>
                The files you already have are the knowledge base. Upload a new
                pricing sheet and the next answer uses it.
              </p>
            </article>
          </div>
          <div className="file-strip" aria-label="Example document types">
            <span className="file-chip">Pricing sheets</span>
            <span className="file-chip">Product one-pagers</span>
            <span className="file-chip">Security FAQ</span>
            <span className="file-chip">Implementation notes</span>
            <span className="file-chip">Case studies</span>
            <span className="file-chip">Objection handling</span>
          </div>
        </section>

        <section className="site-cta">
          <h2>Stop answering from memory.</h2>
          <p>
            Open the demo workspace and ask it something a customer asked you this
            week. Then upload one real document and ask again.
          </p>
          <div className="hero-actions">
            <form action={enterDemo}>
              <button className="btn" type="submit">
                Explore the demo
              </button>
            </form>
            <Link href="/register" className="btn secondary">
              Create your workspace
            </Link>
          </div>
        </section>
      </main>

      <footer className="site-footer">
        <span>Sales Assist — answers from your company files.</span>
        <nav aria-label="Footer">
          <Link href="/login">Sign in</Link>
          <Link href="/register">Create account</Link>
          <a href="#how">How it works</a>
        </nav>
      </footer>
    </div>
  );
}

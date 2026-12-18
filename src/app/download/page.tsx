import Link from "next/link";
import { env } from "@/lib/env";

export const metadata = {
  title: "whatsmynextline for Windows · whatsmynextline",
  description:
    "Download the whatsmynextline desktop app for Windows. Sign in with your account and get coached on live calls.",
};

const VERSION = "0.4.0";

// Build the release asset URL from the version so the page can never point at
// an older installer than the one it advertises.
const downloadUrl = `https://github.com/IviweMalotana/mynextline/releases/download/v${VERSION}/whatsmynextline-Setup-${VERSION}.exe`;

// DOWNLOAD_URL can change without a code change, so read it per request rather
// than baking it into a static page at build time.
export const dynamic = "force-dynamic";

export default function DownloadPage() {
  return (
    <div className="site">
      <section className="site-panel hero-dark">
        <header className="site-nav">
          <Link href="/" className="brand" aria-label="whatsmynextline home">
            whatsmynextline
          </Link>
          <nav className="site-links" aria-label="Primary">
            <Link href="/login">Sign in</Link>
            <Link href="/register" className="btn small">
              Create account
            </Link>
          </nav>
        </header>

        <div className="hero">
          <div className="hero-mark" aria-hidden><svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round"><path d="M7 17 17 7M9 7h8v8" /></svg></div>
          <p className="site-eyebrow">Desktop app</p>
          <h1>whatsmynextline for Windows.</h1>
          <p className="lede">
            The same live coach, in its own window so it stays out of your
            browser tabs. Sign in with your whatsmynextline account — there is
            nothing else to install or configure.
          </p>

          <div className="hero-actions">
            {downloadUrl ? (
              <a className="btn" href={downloadUrl} rel="noreferrer">
                Download for Windows
              </a>
            ) : (
              <Link className="btn" href="/register">
                Start in the browser
              </Link>
            )}
            <a className="btn secondary" href={env.APP_URL}>
              Use the web app
            </a>
          </div>

          <p className="hero-note">
            Version {VERSION} · Windows 10 or 11, 64-bit · about 140 MB
            {downloadUrl ? "" : " · the installer link is being set up"}
          </p>
        </div>

        <div className="trust" aria-label="Works with">
          <span>Windows 10/11</span>
          <span>Microphone access</span>
          <span>Your whatsmynextline account</span>
        </div>
      </section>

      <section className="site-panel site-section">
        <h2>Installing it</h2>
        <div className="features">
          <article className="feature">
            <h3>1. Run the installer</h3>
            <p>
              Open <strong>whatsmynextline-Setup-{VERSION}.exe</strong> and follow the
              prompts. It installs for your Windows user, so it does not need
              administrator rights.
            </p>
          </article>
          <article className="feature">
            <h3>2. Sign in</h3>
            <p>
              Use the account you created here. The same files, calls and
              playbook are in the app.
            </p>
          </article>
          <article className="feature">
            <h3>3. Allow the microphone</h3>
            <p>
              Windows asks once. whatsmynextline only listens while a call is
              running, and audio is never written to disk.
            </p>
          </article>
        </div>
      </section>

      <section className="site-panel site-section">
        <h2>If Windows warns you</h2>
        <p style={{ maxWidth: 640 }}>
          The installer is not code-signed yet, so Windows SmartScreen may say
          &ldquo;Windows protected your PC&rdquo;. Choose{" "}
          <strong>More info</strong>, then <strong>Run anyway</strong>. Every
          build is published with a SHA-256 hash so you can check the file you
          downloaded.
        </p>
        <p style={{ maxWidth: 640, color: "var(--muted)", fontSize: 13 }}>
          Prefer the browser? The app works at{" "}
          <a href={env.APP_URL}>{env.APP_URL.replace(/^https?:\/\//, "")}</a>{" "}
          with the same account. The desktop app also has a local mode for
          running against your own API keys; open <strong>File</strong> in the
          app to set that up.
        </p>
      </section>

      <section className="site-panel site-section">
        <h2>Ready when you are</h2>
        <p style={{ maxWidth: 640 }}>
          Free to use. Upload a pricing sheet, choose a playbook, and make the
          next call.
        </p>
        <div className="hero-actions" style={{ justifyContent: "flex-start" }}>
          <Link href="/register" className="btn">
            Create an account
          </Link>
          <Link href="/login" className="btn secondary">
            Sign in
          </Link>
        </div>
      </section>

      <footer style={{ padding: "0 24px 40px", textAlign: "center" }}>
        <p style={{ color: "var(--faint)", fontSize: 12 }}>
          <Link href="/terms">Terms</Link> · <Link href="/privacy">Privacy</Link>
        </p>
      </footer>
    </div>
  );
}

import nodemailer, { type Transporter } from "nodemailer";
import { env, features } from "./env";
import { legal } from "./legal";

let transport: Transporter | null = null;

function getTransport(): Transporter {
  if (!transport) {
    transport = nodemailer.createTransport({
      host: env.SMTP_HOST,
      port: env.SMTP_PORT,
      secure: env.SMTP_PORT === 465,
      auth: { user: env.SMTP_USER, pass: env.SMTP_PASS },
      // Fail fast: a blocked port otherwise hangs the request for minutes.
      connectionTimeout: 8_000,
      greetingTimeout: 8_000,
      socketTimeout: 15_000,
    });
  }
  return transport;
}

export interface MailInput {
  to: string;
  subject: string;
  text: string;
}

/** Strip CR/LF so a value can never inject another header. */
function header(value: string): string {
  return value.replace(/[\r\n]+/g, " ").trim();
}

/** Send one transactional email. Returns false when email is not configured. */
export async function sendMail(input: MailInput): Promise<boolean> {
  const result = await sendMailWithError(input);
  return result.ok;
}

export interface MailResult {
  ok: boolean;
  error?: string;
}

/** Same as sendMail, but keeps the provider's error for diagnostics. */
export async function sendMailWithError(input: MailInput): Promise<MailResult> {
  if (!features.mail) return { ok: false, error: "Email is not configured" };

  const from = env.MAIL_FROM || `${legal.product} <${env.SMTP_USER || "onboarding@resend.dev"}>`;

  if (env.RESEND_API_KEY) {
    try {
      const res = await fetch("https://api.resend.com/emails", {
        method: "POST",
        headers: {
          authorization: `Bearer ${env.RESEND_API_KEY}`,
          "content-type": "application/json",
        },
        body: JSON.stringify({
          from: header(from),
          to: [header(input.to)],
          subject: header(input.subject),
          text: `${input.text}\n\n— ${legal.product}`,
          ...(env.MAIL_REPLY_TO ? { reply_to: [header(env.MAIL_REPLY_TO)] } : {}),
        }),
        cache: "no-store",
        signal: AbortSignal.timeout(10_000),
      });

      if (!res.ok) {
        const detail = await res.text().catch(() => "");
        return {
          ok: false,
          error: `Resend ${res.status}: ${detail.slice(0, 300)}`,
        };
      }
      return { ok: true };
    } catch (error) {
      const message = (error as Error).message;
      console.error("[mail] resend failed", message);
      return { ok: false, error: message };
    }
  }

  try {
    await getTransport().sendMail({
      from: header(from),
      to: header(input.to),
      subject: header(input.subject),
      ...(env.MAIL_REPLY_TO ? { replyTo: header(env.MAIL_REPLY_TO) } : {}),
      text: `${input.text}\n\n— ${legal.product}`,
    });
    return { ok: true };
  } catch (error) {
    const message = (error as Error).message;
    console.error("[mail] send failed", message);
    return { ok: false, error: message };
  }
}

/** Fire-and-forget wrapper for paths where the request should not wait. */
export function queueMail(input: MailInput): void {
  void sendMail(input).catch(() => false);
}

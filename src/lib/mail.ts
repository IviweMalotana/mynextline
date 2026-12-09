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
    });
  }
  return transport;
}

export interface MailInput {
  to: string;
  subject: string;
  text: string;
}

/** Send one transactional email. Returns false when email is not configured. */
export async function sendMail(input: MailInput): Promise<boolean> {
  if (!features.mail) return false;

  try {
    await getTransport().sendMail({
      from: env.MAIL_FROM || `${legal.product} <${env.SMTP_USER}>`,
      to: input.to,
      subject: input.subject,
      text: `${input.text}\n\n— ${legal.product}`,
    });
    return true;
  } catch (error) {
    console.error("[mail] send failed", (error as Error).message);
    return false;
  }
}

/** Fire-and-forget wrapper for paths where the request should not wait. */
export function queueMail(input: MailInput): void {
  void sendMail(input).catch(() => false);
}

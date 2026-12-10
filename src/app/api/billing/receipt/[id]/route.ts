import { db } from "@/lib/db";
import { getCurrentUser } from "@/lib/auth";
import { money, planFor } from "@/lib/plans";
import { legal } from "@/lib/legal";

export const dynamic = "force-dynamic";

function esc(value: string): string {
  return value
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

/** A printable receipt for one payment. Scoped to the signed-in workspace. */
export async function GET(
  _req: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  const { id } = await params;
  const user = await getCurrentUser();
  if (!user) return new Response("Unauthorized", { status: 401 });

  const payment = await db.payment.findFirst({
    where: { id, companyId: user.companyId },
  });
  if (!payment) return new Response("Not found", { status: 404 });

  const company = await db.company.findUnique({
    where: { id: user.companyId },
    select: { name: true },
  });

  const description =
    payment.note ??
    (payment.plan ? `${planFor(payment.plan).name} subscription` : "Payment");

  const html = `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8" />
<meta name="viewport" content="width=device-width, initial-scale=1" />
<title>Receipt ${esc(payment.reference)}</title>
<style>
  body { font-family: "Segoe UI", system-ui, sans-serif; margin: 0; padding: 48px 24px; color: #16181d; background: #fff; }
  .sheet { max-width: 640px; margin: 0 auto; }
  h1 { font-size: 22px; margin: 0 0 4px; }
  .muted { color: #6b7280; }
  .row { display: flex; justify-content: space-between; gap: 16px; padding: 10px 0; border-bottom: 1px solid #e5e7eb; font-size: 14px; }
  .row:last-child { border-bottom: 0; }
  .total { font-size: 18px; font-weight: 700; }
  .label { color: #6b7280; }
  .foot { margin-top: 28px; font-size: 12px; color: #6b7280; line-height: 1.6; }
  @media print { body { padding: 0; } }
</style>
</head>
<body>
  <div class="sheet">
    <p class="muted">${esc(legal.entity)}</p>
    <h1>Receipt</h1>
    <p class="muted">${esc(payment.reference)}</p>

    <div class="row"><span class="label">Date</span><span>${payment.createdAt.toLocaleDateString("en-GB")}</span></div>
    <div class="row"><span class="label">Billed to</span><span>${esc(company?.name ?? user.companyName)} · ${esc(user.email)}</span></div>
    <div class="row"><span class="label">Description</span><span>${esc(description)}</span></div>
    <div class="row"><span class="label">Status</span><span>${esc(payment.status)}</span></div>
    <div class="row"><span class="label">Payment method</span><span>Paystack</span></div>
    <div class="row"><span class="label total">Total</span><span class="total">${money(payment.amountCents / 100, 2)}</span></div>

    <p class="foot">
      Amounts include VAT. This receipt is issued by ${esc(legal.entity)}.
      Questions: ${esc(legal.email)}.
    </p>
    <p class="foot">Use your browser's print dialog to save this as a PDF.</p>
  </div>
</body>
</html>`;

  return new Response(html, {
    headers: {
      "content-type": "text/html; charset=utf-8",
      "cache-control": "no-store",
    },
  });
}

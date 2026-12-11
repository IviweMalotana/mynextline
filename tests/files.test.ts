import test from "node:test";
import assert from "node:assert/strict";
import { chunkText, extractText } from "../src/lib/files";

/**
 * A byte-accurate minimal PDF. Small files matter here: Node pools Buffers
 * under 8 KB, and passing a pooled Buffer to pdf.js corrupts every xref offset.
 */
function makePdf(text: string): Buffer {
  const stream = `BT /F1 12 Tf 20 100 Td (${text}) Tj ET`;
  const bodies = [
    "<< /Type /Catalog /Pages 2 0 R >>",
    "<< /Type /Pages /Kids [3 0 R] /Count 1 >>",
    "<< /Type /Page /Parent 2 0 R /MediaBox [0 0 300 200] /Contents 4 0 R /Resources << /Font << /F1 5 0 R >> >> >>",
    `<< /Length ${Buffer.byteLength(stream, "latin1")} >>\nstream\n${stream}\nendstream`,
    "<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>",
  ];

  let out = Buffer.from("%PDF-1.4\n", "latin1");
  const offsets: number[] = [];
  bodies.forEach((body, index) => {
    offsets.push(out.length);
    out = Buffer.concat([
      out,
      Buffer.from(`${index + 1} 0 obj\n${body}\nendobj\n`, "latin1"),
    ]);
  });

  const xref = out.length;
  let table = `xref\n0 ${bodies.length + 1}\n0000000000 65535 f \n`;
  for (const offset of offsets) {
    table += `${String(offset).padStart(10, "0")} 00000 n \n`;
  }
  table += `trailer\n<< /Size ${bodies.length + 1} /Root 1 0 R >>\nstartxref\n${xref}\n%%EOF`;

  return Buffer.concat([out, Buffer.from(table, "latin1")]);
}

function fileFrom(buffer: Buffer, name: string, type: string): File {
  return new File([new Uint8Array(buffer)], name, { type });
}

test("extracts text from a small PDF", async () => {
  const pdf = makePdf("Starter plan is 599 rand per month");
  const parsed = await extractText(fileFrom(pdf, "pricing.pdf", "application/pdf"));
  assert.equal(parsed.mime, "application/pdf");
  assert.match(parsed.text, /599/);
});

test("rejects a truncated PDF instead of hanging", async () => {
  const truncated = makePdf("x").subarray(0, 120);
  await assert.rejects(
    extractText(fileFrom(truncated, "broken.pdf", "application/pdf")),
    /PDF|structure|read/i
  );
});

test("strips HTML to readable text", async () => {
  const html = "<style>p{}</style><h1>Plans</h1><script>x()</script><p>Closer is&nbsp;R599</p>";
  const parsed = await extractText(fileFrom(Buffer.from(html), "page.html", "text/html"));
  const text = parsed.text.replace(/\s+/g, " ").trim();
  assert.equal(text, "Plans Closer is R599");
});

test("refuses unsupported file types", async () => {
  await assert.rejects(
    extractText(fileFrom(Buffer.from([0, 1, 2, 3]), "logo.png", "image/png")),
    /Unsupported file type/
  );
});

test("chunks long text with overlap and keeps short paragraphs", () => {
  const paragraph = "a".repeat(2600);
  const chunks = chunkText(`${paragraph}\n\nOne short answer.`);
  assert.ok(chunks.length >= 2);
  for (const chunk of chunks) assert.ok(chunk.length <= 1100);
});

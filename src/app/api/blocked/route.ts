/** The image optimiser is disabled; see next.config.js rewrites. */
export function GET() {
  return new Response("Not found", {
    status: 404,
    headers: { "content-type": "text/plain; charset=utf-8" },
  });
}

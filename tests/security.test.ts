import test from "node:test";
import assert from "node:assert/strict";

process.env.EXTENSION_IDS = "a".repeat(32);

async function cors(origin: string) {
  const { corsHeaders } = await import("../src/lib/http");
  return corsHeaders(new Request("http://localhost", { headers: { origin } }));
}

test("CORS allows the configured extension id", async () => {
  const headers = await cors(`chrome-extension://${"a".repeat(32)}`);
  assert.equal(
    headers["access-control-allow-origin"],
    `chrome-extension://${"a".repeat(32)}`
  );
});

test("CORS refuses another extension id", async () => {
  assert.deepEqual(await cors(`chrome-extension://${"b".repeat(32)}`), {});
});

test("CORS refuses a null origin", async () => {
  assert.deepEqual(await cors("null"), {});
});

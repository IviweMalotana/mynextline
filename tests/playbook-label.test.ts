import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { join } from "node:path";

const form = readFileSync(join(process.cwd(), "src/components/PlaybookForm.tsx"), "utf8");

test("PB-LABEL-01: playbook save button reads Save changes", () => {
  assert.match(form, /"Save changes"/);
});

test("PB-LABEL-01: Save playbook no longer appears on the playbook editing screen", () => {
  assert.doesNotMatch(form, /Save playbook/);
});

test("PB-LABEL-01: save behaviour and availability are unchanged", () => {
  assert.match(form, /useActionState<PlaybookState, FormData>\(savePlaybook/);
  assert.match(form, /disabled=\{pending\}/);
});

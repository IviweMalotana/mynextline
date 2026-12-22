import test from "node:test";
import assert from "node:assert/strict";
import { filterDocumentsByName } from "../src/lib/document-search";

const documents = [
  { id: "1", name: "Quarterly Report.pdf" },
  { id: "2", name: "pricing-sheet.pdf" },
  { id: "3", name: "Security FAQ.md" },
];

test("filters file names case-insensitively", () => {
  assert.deepEqual(
    filterDocumentsByName(documents, "REPORT").map((doc) => doc.id),
    ["1"]
  );
});

test("matches partial and trimmed queries", () => {
  assert.deepEqual(
    filterDocumentsByName(documents, "  PRIC ").map((doc) => doc.id),
    ["2"]
  );
});

test("returns every document for an empty or whitespace query", () => {
  assert.equal(filterDocumentsByName(documents, "").length, 3);
  assert.equal(filterDocumentsByName(documents, "   ").length, 3);
});

test("returns no documents when nothing matches", () => {
  assert.deepEqual(filterDocumentsByName(documents, "invoices"), []);
});

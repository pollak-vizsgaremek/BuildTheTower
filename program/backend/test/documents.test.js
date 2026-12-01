import test from "node:test";
import assert from "node:assert/strict";
import {
  documentExtension,
  validateDocument,
} from "../src/utils/documentValidation.js";

const valid = {
  title: "Kiviteli terv M100",
  category: "architecture",
  status: "approved",
  fileName: "terv.pdf",
};

test("document validation accepts known types and strips paths", () => {
  const data = validateDocument(
    { ...valid, fileName: "..\\..\\mappa/Földszint terv.PDF", ownerId: "x" },
    { upload: true },
  );
  assert.equal(data.fileName, "Földszint terv.PDF");
  assert.equal(data.extension, "pdf");
  assert.equal(data.ownerId, undefined);
  assert.equal(documentExtension("rajz.dwg"), "dwg");
});

test("document validation rejects unsafe or invalid input", () => {
  for (const change of [
    { title: "" },
    { category: "admin" },
    { status: "deleted" },
    { projectId: "1 OR 1=1" },
    { fileName: "virus.exe" },
    { fileName: "oldal.html" },
    { fileName: "" },
  ])
    assert.throws(() => validateDocument({ ...valid, ...change }, { upload: true }), {
      status: 400,
    });
});

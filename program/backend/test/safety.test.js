import test from "node:test";
import assert from "node:assert/strict";
import { validateSafety } from "../src/utils/safetyValidation.js";

const valid = {
  type: "hazard",
  title: "Hiányzó védőkorlát",
  date: "2026-12-01",
  severity: "critical",
  status: "open",
  dueDate: "2026-12-03",
};

test("safety validation accepts a complete record and ignores server fields", () => {
  const data = validateSafety({ ...valid, ownerId: "x", closedAt: "2020-01-01", isDemo: true });
  assert.equal(data.title, "Hiányzó védőkorlát");
  assert.equal(data.participants, 0);
  assert.equal(data.ownerId, undefined);
  assert.equal(data.closedAt, undefined);
  assert.equal(data.isDemo, undefined);
});

test("safety validation rejects invalid input", () => {
  for (const change of [
    { title: "" },
    { type: "party" },
    { severity: "extreme" },
    { status: "done" },
    { date: "2026-02-30" },
    { dueDate: "2026-11-01" },
    { participants: -1 },
    { participants: 1.5 },
    { projectId: "1 OR 1=1" },
  ])
    assert.throws(() => validateSafety({ ...valid, ...change }), { status: 400 });
});

import test from "node:test";
import assert from "node:assert/strict";
import {
  validateDashboard,
  dashboardDate,
} from "../src/utils/dashboardValidation.js";

test("dashboard dates, time, money and attendance reject invalid data", () => {
  assert.throws(() => dashboardDate("2025-02-30"));
  assert.throws(() => dashboardDate(["2025-01-01"]));
  assert.equal(dashboardDate("2024-02-29"), "2024-02-29");
  const entry = {
    date: "2025-05-14",
    time: "23:59",
    title: " Ellenőrzés ",
    description: "Rendben.",
    type: "inspection",
    ownerId: "injected",
    isDemo: true,
  };
  assert.equal(validateDashboard("entry", entry).title, "Ellenőrzés");
  assert.equal(validateDashboard("entry", entry).ownerId, undefined);
  assert.equal(validateDashboard("entry", entry).isDemo, undefined);
  assert.throws(() => validateDashboard("entry", { ...entry, time: "24:00" }));
  assert.throws(() =>
    validateDashboard("attendance", {
      date: entry.date,
      ownWorkers: 2.5,
      subcontractors: 0,
    }),
  );
  assert.throws(() =>
    validateDashboard("attendance", {
      date: entry.date,
      ownWorkers: "2",
      subcontractors: -1,
    }),
  );
  const monthly = {
    month: "2025-05",
    budget: 100,
    spent: 110.123,
    equipmentTotal: 8,
    equipmentActive: 7,
  };
  assert.equal(validateDashboard("monthly", monthly).spent, 110.12);
  assert.throws(() =>
    validateDashboard("monthly", { ...monthly, equipmentActive: 9 }),
  );
  assert.throws(() =>
    validateDashboard("monthly", { ...monthly, month: "2025-13" }),
  );
  assert.throws(() =>
    validateDashboard("monthly", { ...monthly, spent: Infinity }),
  );
});

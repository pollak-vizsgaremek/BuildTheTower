import test from "node:test";
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";

test(
  "dashboard persistence, dated snapshots, ownership, sample import and PDF export",
  { skip: !process.env.TEST_DB_NAME },
  async (t) => {
    assert.match(process.env.TEST_DB_NAME, /_test$/);
    process.env.DB_NAME = process.env.TEST_DB_NAME;
    process.env.ACCESS_TOKEN_SECRET =
      "dashboard-integration-test-secret-at-least-32-characters";
    const { app } = await import("../../src/app.js");
    const { sequelize } = await import("../../src/utils/database.js");
    const { User } = await import("../../src/model/User.model.js");
    const { DailyAttendance } =
      await import("../../src/model/Dashboard.model.js");
    const { generateAccessToken } = await import("../../src/utils/jwt.js");
    const { budapestToday } =
      await import("../../src/utils/dashboardValidation.js");
    const { sampleProjects } = await import("../../src/data/sampleProjects.js");
    await sequelize.sync();
    const owners = [];
    const server = app.listen(0, "127.0.0.1");
    await new Promise((resolve) => server.once("listening", resolve));
    const base = `http://127.0.0.1:${server.address().port}/api/v1`;
    t.after(async () => {
      for (const owner of owners) await owner.destroy();
      await new Promise((resolve) => server.close(resolve));
      await sequelize.close();
    });
    for (let i = 0; i < 3; i++) {
      const id = randomUUID().slice(0, 10);
      owners.push(
        await User.create({
          username: `dash_${id}`,
          email: `${id}@example.test`,
          privacyAcceptedAt: new Date(),
          role: 2,
        }),
      );
    }
    const cookies = owners.map(
      (owner) => `btt_session=${generateAccessToken(owner)}`,
    );
    const request = (path = "", method = "GET", body, owner = 0) =>
      fetch(`${base}/dashboard${path}`, {
        method,
        headers: { Cookie: cookies[owner], "Content-Type": "application/json" },
        ...(body ? { body: JSON.stringify(body) } : {}),
      });
    assert.equal((await fetch(`${base}/dashboard`)).status, 401);
    assert.equal((await fetch(`${base}/dashboard/export.pdf`)).status, 401);
    assert.equal((await request("?date=2025-02-30")).status, 400);
    assert.equal((await (await request()).json()).canImportSamples, true);
    const imports = await Promise.all([
      request("/samples", "POST", {}),
      request("/samples", "POST", {}),
    ]);
    assert.deepEqual(
      imports.map((response) => response.status).sort(),
      [201, 409],
    );
    let data = await (await request()).json();
    assert.equal(data.projects.length, 7);
    assert.equal(data.entries.length, 3);
    assert.equal(data.tasks.length, 3);
    assert.equal(
      data.attendance.ownWorkers + data.attendance.subcontractors,
      42,
    );
    assert.equal(data.monthly.spent, 78400000);
    assert.equal(data.monthly.ownerId, undefined);
    assert.equal(
      data.entries.every((item) => item.isDemo),
      true,
    );
    assert.equal(
      (await (await request("", "GET", null, 1)).json()).entries.length,
      0,
    );
    const task = data.tasks[0];
    assert.equal(
      (await request(`/tasks/${task.id}`, "PATCH", { completed: true }, 1))
        .status,
      404,
    );
    assert.equal(
      (await request(`/tasks/${task.id}`, "PUT", task, 1)).status,
      404,
    );
    assert.equal(
      (await request(`/tasks/${task.id}`, "PATCH", { completed: "true" }))
        .status,
      400,
    );
    assert.equal(
      (await request(`/tasks/${task.id}`, "PATCH", { completed: true })).status,
      200,
    );
    data = await (await request()).json();
    assert.equal(
      data.tasks.find((item) => item.id === task.id).completed,
      true,
    );
    assert.ok(data.tasks.find((item) => item.id === task.id).completedAt);
    await request(`/tasks/${task.id}`, "PATCH", { completed: false });
    const values = {
      date: "2026-01-15",
      time: "08:30",
      type: "inspection",
      title: "Árvíztűrő tükörfúrógép",
      description: "Szigetelés ellenőrizve.",
      projectId: data.projects[0].id,
      ownerId: owners[1].id,
      isDemo: true,
    };
    assert.equal((await request("/entries", "POST", values, 1)).status, 404);
    const entry = await (await request("/entries", "POST", values)).json();
    assert.equal(entry.entry.isDemo, false);
    assert.equal(entry.entry.ownerId, undefined);
    assert.equal(
      (await (await request("?date=2026-01-15")).json()).entries[0].title,
      values.title,
    );
    assert.equal(
      (await (await request("?date=2026-01-16")).json()).entries.length,
      0,
    );
    const attendance = { date: "2026-01-15", ownWorkers: 9, subcontractors: 6 };
    const saves = await Promise.all([
      request("/attendance", "PUT", attendance),
      request("/attendance", "PUT", attendance),
    ]);
    assert.deepEqual(
      saves.map((response) => response.status),
      [200, 200],
    );
    assert.equal(
      await DailyAttendance.count({
        where: { ownerId: owners[0].id, date: attendance.date },
      }),
      1,
    );
    await request("/attendance", "PUT", { ...attendance, ownWorkers: 12 });
    assert.equal(
      (await (await request("?date=2026-01-15")).json()).attendance.ownWorkers,
      12,
    );
    assert.equal(
      (await (await request("?date=2026-01-16")).json()).attendance,
      null,
    );
    const monthly = {
      month: "2026-01",
      budget: 100000000,
      spent: 102000000,
      equipmentTotal: 4,
      equipmentActive: 3,
    };
    assert.equal((await request("/monthly", "PUT", monthly)).status, 200);
    assert.equal(
      (await request("/monthly", "PUT", { ...monthly, equipmentActive: 5 }))
        .status,
      400,
    );
    assert.equal(
      (await (await request("?date=2026-01-31")).json()).monthly.spent,
      102000000,
    );
    assert.equal(
      (await (await request("?date=2026-02-01")).json()).monthly,
      null,
    );
    const pdf = await request("/export.pdf?date=2026-01-15");
    assert.equal(pdf.status, 200);
    assert.match(pdf.headers.get("content-type"), /application\/pdf/);
    const bytes = Buffer.from(await pdf.arrayBuffer());
    assert.equal(bytes.subarray(0, 5).toString(), "%PDF-");
    assert.ok(bytes.length > 5000);
    const otherPdf = await request(
      "/export.pdf?date=2026-01-15",
      "GET",
      null,
      1,
    );
    assert.notDeepEqual(Buffer.from(await otherPdf.arrayBuffer()), bytes);
    const newTask = {
      title: "Új feladat",
      description: "",
      dueDate: budapestToday(),
      dueTime: "",
      priority: "high",
      cost: 12000,
      completed: true,
      isDemo: true,
    };
    const createdTask = await (
      await request("/tasks", "POST", newTask, 1)
    ).json();
    assert.equal(createdTask.task.completed, false);
    assert.equal(createdTask.task.isDemo, false);
    await request(
      `/tasks/${createdTask.task.id}`,
      "PUT",
      { ...newTask, title: "Módosított feladat" },
      1,
    );
    assert.equal(
      (await (await request("", "GET", null, 1)).json()).tasks[0].title,
      "Módosított feladat",
    );
    // A real project must never receive fictional site records from demo import.
    const realProject = await fetch(`${base}/projects`, {
      method: "POST",
      headers: { Cookie: cookies[2], "Content-Type": "application/json" },
      body: JSON.stringify(sampleProjects[0]),
    });
    assert.equal(realProject.status, 201);
    assert.equal((await request("/samples", "POST", {}, 2)).status, 409);
    assert.equal(
      (await (await request("", "GET", null, 2)).json()).canImportSamples,
      false,
    );
  },
);

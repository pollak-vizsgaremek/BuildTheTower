import {
  JournalEntry,
  DashboardTask,
  DailyAttendance,
  MonthlySummary,
  publicDashboardRecord as serialize,
} from "../model/Dashboard.model.js";
import { Project, Milestone } from "../model/Project.model.js";
import { User } from "../model/User.model.js";
import { sequelize } from "../utils/database.js";
import { AuthError } from "../utils/validation.js";
import {
  dashboardDate,
  validateDashboard,
} from "../utils/dashboardValidation.js";
import { findProject, listProjects } from "./project.service.js";
import { sampleProjects } from "../data/sampleProjects.js";

export async function getDashboard(ownerId, value) {
  const date = dashboardDate(value);
  const [projects, entries, tasks, attendance, monthly] = await Promise.all([
    listProjects(ownerId),
    JournalEntry.findAll({
      where: { ownerId, date },
      order: [
        ["time", "DESC"],
        ["createdAt", "DESC"],
      ],
    }),
    DashboardTask.findAll({
      where: { ownerId },
      order: [
        ["completed", "ASC"],
        ["dueDate", "ASC"],
        ["dueTime", "ASC"],
        ["createdAt", "ASC"],
      ],
    }),
    DailyAttendance.findOne({ where: { ownerId, date } }),
    MonthlySummary.findOne({ where: { ownerId, month: date.slice(0, 7) } }),
  ]);
  const counts = await Promise.all(
    [JournalEntry, DashboardTask, DailyAttendance, MonthlySummary].map(
      (model) => model.count({ where: { ownerId } }),
    ),
  );
  return {
    date,
    projects,
    entries: entries.map(serialize),
    tasks: tasks.map(serialize),
    attendance: serialize(attendance),
    monthly: serialize(monthly),
    canImportSamples:
      counts.every((count) => count === 0) &&
      projects.every((item) => item.isDemo),
  };
}
export async function saveDashboardRecord(ownerId, kind, body, id) {
  const values = validateDashboard(kind, body);
  if (values.projectId) await findProject(ownerId, values.projectId);
  if (kind === "entry")
    return serialize(await JournalEntry.create({ ...values, ownerId }));
  if (kind === "task") {
    if (!id)
      return serialize(await DashboardTask.create({ ...values, ownerId }));
    const task = await DashboardTask.findOne({ where: { id, ownerId } });
    if (!task) throw new AuthError("A teendő nem található.", 404);
    return serialize(await task.update(values));
  }
  // Serialize inserts and updates for a user's dated snapshots, including concurrent first saves.
  return sequelize.transaction(async (transaction) => {
    await User.findByPk(ownerId, {
      transaction,
      lock: transaction.LOCK.UPDATE,
    });
    const model = kind === "attendance" ? DailyAttendance : MonthlySummary;
    const key = kind === "attendance" ? "date" : "month";
    const existing = await model.findOne({
      where: { ownerId, [key]: values[key] },
      transaction,
    });
    return serialize(
      existing
        ? await existing.update(values, { transaction })
        : await model.create({ ...values, ownerId }, { transaction }),
    );
  });
}
export async function completeTask(ownerId, id, completed) {
  if (typeof completed !== "boolean")
    throw new AuthError("Érvénytelen teendőállapot.");
  const task = await DashboardTask.findOne({ where: { id, ownerId } });
  if (!task) throw new AuthError("A teendő nem található.", 404);
  return serialize(
    await task.update({
      completed,
      completedAt: completed ? new Date() : null,
    }),
  );
}
export async function importDashboardSamples(ownerId) {
  const date = dashboardDate();
  await sequelize.transaction(async (transaction) => {
    await User.findByPk(ownerId, {
      transaction,
      lock: transaction.LOCK.UPDATE,
    });
    for (const model of [
      JournalEntry,
      DashboardTask,
      DailyAttendance,
      MonthlySummary,
    ]) {
      if (await model.count({ where: { ownerId }, transaction }))
        throw new AuthError(
          "Mintaadatok csak üres vezérlőpultba tölthetők be.",
          409,
        );
    }
    let projects = await Project.findAll({ where: { ownerId }, transaction });
    if (projects.some((item) => !item.isDemo))
      throw new AuthError(
        "Saját projektekhez nem tölthetők be fiktív helyszíni adatok.",
        409,
      );
    if (!projects.length) {
      for (const { milestones, ...data } of sampleProjects) {
        const project = await Project.create(
          { ...data, ownerId, isDemo: true },
          { transaction },
        );
        await Milestone.bulkCreate(
          milestones.map((item) => ({ ...item, projectId: project.id })),
          { transaction },
        );
        projects.push(project);
      }
    }
    const projectId = (code) =>
      projects.find((item) => item.code === code)?.id || null;
    const base = { ownerId, isDemo: true };
    await DailyAttendance.create(
      { ...base, date, ownWorkers: 28, subcontractors: 14 },
      { transaction },
    );
    await MonthlySummary.create(
      {
        ...base,
        month: date.slice(0, 7),
        budget: 95000000,
        spent: 78400000,
        equipmentTotal: 8,
        equipmentActive: 7,
      },
      { transaction },
    );
    await DashboardTask.bulkCreate(
      [
        {
          title: "Váci Greens vasalás átvételi nyilatkozat ellenjegyzése",
          description:
            "Felelős műszaki ellenőr aláírására vár a betonozás előtt.",
          projectId: projectId("PRJ-2024-11"),
          priority: "critical",
          dueTime: "14:00",
          cost: 0,
        },
        {
          title: "Megrendelői pótmunka jóváhagyása",
          description: "Villamos elosztónyomvonal módosítása a B szárnyban.",
          projectId: projectId("PRJ-2025-04"),
          priority: "high",
          dueTime: "",
          cost: 1400000,
        },
        {
          title: "Mapei vízszigetelő szállítólevél ellenőrzése",
          description: "Buda Gourmet: szigetelés átvételének igazolása.",
          projectId: projectId("PRJ-2024-02"),
          priority: "normal",
          dueTime: "",
          cost: 0,
        },
      ].map((item) => ({ ...base, ...item, dueDate: date })),
      { transaction },
    );
    await JournalEntry.bulkCreate(
      [
        {
          time: "11:38",
          type: "delivery",
          title: "Betonmixer érkezés és mintavétel",
          projectId: projectId("PRJ-2024-11"),
          description:
            "32 m³ C25/30-XC2-16-F3 minőségű transzportbeton beépítve a 4. emeleti födém A–B mezőibe. Csúszáspróba: 21 cm. Roskadásmérés és 3 próbakocka rögzítve. Felelős műszaki vezető: Szabó B.",
        },
        {
          time: "09:45",
          type: "inspection",
          title: "Műszaki ellenőri látogatás és tervellenőrzés",
          projectId: projectId("PRJ-2025-04"),
          description:
            "Helyszíni bejárás során a homlokzati kőzetgyapot szigetelés dübelezési sűrűségét ellenőriztük. A szerelést az ellenőr jóváhagyta. További javítási igény nem merült fel.",
        },
        {
          time: "07:15",
          type: "safety",
          title: "Munkavédelmi oktatás és napi eligazítás",
          projectId: null,
          description:
            "Napi kockázatértékelési oktatás megtartva a magasban végzett munkákra és a tehermozgatási zónákra. Az egyéni védőeszközök ellenőrzése megtörtént.",
        },
      ].map((item) => ({ ...base, ...item, date })),
      { transaction },
    );
  });
  return getDashboard(ownerId, date);
}

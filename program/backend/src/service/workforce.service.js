import {
  Partner,
  Staff,
  StaffPresence,
  publicWorkforce as serialize,
} from "../model/Workforce.model.js";
import { User } from "../model/User.model.js";
import { Project } from "../model/Project.model.js";
import {
  DailyAttendance,
  publicDashboardRecord,
} from "../model/Dashboard.model.js";
import { sequelize } from "../utils/database.js";
import { AuthError } from "../utils/validation.js";
import { dashboardDate } from "../utils/dashboardValidation.js";
import { validateWorkforce } from "../utils/workforceValidation.js";
import { findProject, listProjects } from "./project.service.js";
import { seedWorkforce } from "../data/sampleWorkforce.js";

export async function findOwned(model, ownerId, id, options = {}) {
  const record = await model.findOne({ where: { ownerId, id }, ...options });
  if (!record) throw new AuthError("A bejegyzés nem található.", 404);
  return record;
}
export async function workforceData(ownerId, value) {
  const date = dashboardDate(value);
  const [staff, partners, presence, projects] = await Promise.all([
    Staff.findAll({
      where: { ownerId },
      order: [
        ["createdAt", "ASC"],
        ["name", "ASC"],
      ],
    }),
    Partner.findAll({
      where: { ownerId },
      order: [
        ["createdAt", "ASC"],
        ["name", "ASC"],
      ],
    }),
    StaffPresence.findAll({ where: { ownerId, date } }),
    listProjects(ownerId),
  ]);
  return {
    date,
    staff: staff.map(serialize),
    partners: partners.map(serialize),
    presence: presence.map(serialize),
    projects,
    canImportSamples: !staff.length && !partners.length,
  };
}
export async function saveWorkforce(ownerId, kind, id, body) {
  const values = validateWorkforce(kind, body);
  return sequelize.transaction(async (transaction) => {
    await User.findByPk(ownerId, {
      transaction,
      lock: transaction.LOCK.UPDATE,
    });
    if (values.projectId)
      await findProject(ownerId, values.projectId, { transaction });
    if (values.partnerId)
      await findOwned(Partner, ownerId, values.partnerId, { transaction });
    const model = kind === "staff" ? Staff : Partner;
    if (!id)
      return serialize(
        await model.create({ ...values, ownerId }, { transaction }),
      );
    const record = await findOwned(model, ownerId, id, { transaction });
    return serialize(await record.update(values, { transaction }));
  });
}
export async function savePresence(ownerId, staffId, body) {
  return sequelize.transaction(async (transaction) => {
    await User.findByPk(ownerId, {
      transaction,
      lock: transaction.LOCK.UPDATE,
    });
    const staff = await findOwned(Staff, ownerId, staffId, { transaction });
    if (staff.archived)
      throw new AuthError(
        "Archivált munkatárs jelenléte nem szerkeszthető. Előbb állítsd vissza az adatlapot.",
        409,
      );
    const values = validateWorkforce("presence", body, staff);
    const existing = await StaffPresence.findOne({
      where: { ownerId, staffId, date: values.date },
      transaction,
    });
    const data = { ...values, kind: staff.kind };
    return serialize(
      existing
        ? await existing.update(data, { transaction })
        : await StaffPresence.create(
            { ...data, ownerId, staffId },
            { transaction },
          ),
    );
  });
}
export async function archiveStaff(ownerId, id, archived) {
  if (typeof archived !== "boolean")
    throw new AuthError("Érvénytelen archiválási állapot.");
  const staff = await findOwned(Staff, ownerId, id);
  await staff.update({ archived });
  return serialize(staff);
}
export async function publishAttendance(ownerId, value) {
  const date = dashboardDate(value);
  return sequelize.transaction(async (transaction) => {
    await User.findByPk(ownerId, {
      transaction,
      lock: transaction.LOCK.UPDATE,
    });
    const records = await StaffPresence.findAll({
      where: { ownerId, date },
      transaction,
    });
    if (!records.length)
      throw new AuthError("Erre a napra még nincs jelenléti adat.", 409);
    const onsite = records.filter((item) => item.status === "onsite");
    const values = {
      ownWorkers: onsite
        .filter((item) => item.kind === "own")
        .reduce((sum, item) => sum + item.headcount, 0),
      subcontractors: onsite
        .filter((item) => item.kind === "subcontractor")
        .reduce((sum, item) => sum + item.headcount, 0),
      isDemo: records.some((item) => item.isDemo),
    };
    const existing = await DailyAttendance.findOne({
      where: { ownerId, date },
      transaction,
    });
    return publicDashboardRecord(
      existing
        ? await existing.update(values, { transaction })
        : await DailyAttendance.create(
            { ...values, date, ownerId },
            { transaction },
          ),
    );
  });
}
export async function importWorkforceSamples(ownerId) {
  await sequelize.transaction(async (transaction) => {
    await User.findByPk(ownerId, {
      transaction,
      lock: transaction.LOCK.UPDATE,
    });
    if (
      (await Staff.count({ where: { ownerId }, transaction })) ||
      (await Partner.count({ where: { ownerId }, transaction }))
    )
      throw new AuthError(
        "Mintaadatok csak üres személyzeti és partnernyilvántartásba tölthetők be.",
        409,
      );
    // Link only demonstration projects; never assign invented workers to real sites.
    const projects = await Project.findAll({
      where: { ownerId, isDemo: true },
      transaction,
    });
    await seedWorkforce(ownerId, dashboardDate(), projects, transaction);
  });
  return workforceData(ownerId);
}

export async function deleteStaff(ownerId, id) {
  await sequelize.transaction(async (transaction) => {
    const staff = await findOwned(Staff, ownerId, id, { transaction });
    await StaffPresence.destroy({ where: { ownerId, staffId: id }, transaction });
    await staff.destroy({ transaction });
  });
}
export async function deletePartner(ownerId, id) {
  await sequelize.transaction(async (transaction) => {
    const partner = await findOwned(Partner, ownerId, id, { transaction });
    // Subcontractor staff must always reference a company, so block instead of orphaning them.
    const linked = await Staff.count({ where: { ownerId, partnerId: id }, transaction });
    if (linked)
      throw new AuthError(
        `A partnerhez ${linked} munkatárs vagy csapat tartozik. Előbb rendeld őket másik céghez, vagy töröld az adatlapjukat. Ha csak szünetel az együttműködés, állítsd a státuszt „Lezárt” értékre.`,
        409,
      );
    await partner.destroy({ transaction });
  });
}

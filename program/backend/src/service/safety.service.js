import { Op } from "sequelize";
import { SafetyRecord, publicSafety } from "../model/Safety.model.js";
import { Partner, Staff } from "../model/Workforce.model.js";
import { Project } from "../model/Project.model.js";
import { User } from "../model/User.model.js";
import { sequelize } from "../utils/database.js";
import { AuthError } from "../utils/validation.js";
import { dashboardDate } from "../utils/dashboardValidation.js";
import { validateSafety } from "../utils/safetyValidation.js";
import { findProject, listProjects } from "./project.service.js";

export const addDays = (date, days) => {
  const value = new Date(`${date}T12:00:00Z`);
  value.setUTCDate(value.getUTCDate() + days);
  return value.toISOString().slice(0, 10);
};

async function findRecord(ownerId, id, options = {}) {
  const record = await SafetyRecord.findOne({ where: { ownerId, id }, ...options });
  if (!record) throw new AuthError("A bejegyzés nem található.", 404);
  return record;
}

export async function safetyData(ownerId) {
  const today = dashboardDate();
  const limit = addDays(today, 30);
  const [records, projects, staff, partners] = await Promise.all([
    SafetyRecord.findAll({ where: { ownerId }, order: [["date", "DESC"], ["createdAt", "DESC"]] }),
    listProjects(ownerId),
    Staff.findAll({
      where: {
        ownerId,
        archived: false,
        qualificationUntil: { [Op.ne]: null, [Op.lte]: limit },
      },
      order: [["qualificationUntil", "ASC"]],
    }),
    Partner.findAll({
      where: {
        ownerId,
        status: "active",
        [Op.or]: [{ insuranceUntil: null }, { insuranceUntil: { [Op.lte]: limit } }],
      },
      order: [["insuranceUntil", "ASC"]],
    }),
  ]);
  return {
    today,
    records: records.map(publicSafety),
    projects,
    // Compliance items come from the workforce register; they are read-only here.
    qualifications: staff.map((item) => ({
      id: item.id,
      name: item.name,
      job: item.job,
      qualification: item.qualification,
      until: item.qualificationUntil,
    })),
    insurances: partners.map((item) => ({
      id: item.id,
      name: item.name,
      provider: item.insuranceProvider,
      until: item.insuranceUntil,
    })),
    canImportSamples: !records.length,
  };
}

async function values(ownerId, body, transaction, existing) {
  const data = validateSafety(body);
  if (data.projectId) await findProject(ownerId, data.projectId, { transaction });
  // closedAt is server-side so the audit trail cannot be back-dated by the client.
  if (data.status === "closed") data.closedAt = existing?.closedAt || new Date();
  else data.closedAt = null;
  return data;
}
export async function saveSafety(ownerId, id, body) {
  return sequelize.transaction(async (transaction) => {
    if (!id)
      return publicSafety(
        await SafetyRecord.create(
          { ...(await values(ownerId, body, transaction)), ownerId },
          { transaction },
        ),
      );
    const record = await findRecord(ownerId, id, { transaction });
    return publicSafety(
      await record.update(await values(ownerId, body, transaction, record), { transaction }),
    );
  });
}
export async function deleteSafety(ownerId, id) {
  const record = await findRecord(ownerId, id);
  await record.destroy();
}

export async function importSafetySamples(ownerId) {
  await sequelize.transaction(async (transaction) => {
    await User.findByPk(ownerId, { transaction, lock: transaction.LOCK.UPDATE });
    if (await SafetyRecord.count({ where: { ownerId }, transaction }))
      throw new AuthError("Mintaadatok csak üres munkavédelmi naplóba tölthetők be.", 409);
    const project = await Project.findOne({
      where: { ownerId, isDemo: true },
      order: [["createdAt", "ASC"]],
      transaction,
    });
    const today = dashboardDate();
    const base = { ownerId, isDemo: true, projectId: project?.id || null };
    const rows = [
      { type: "training", title: "Napi eligazítás és munkavédelmi oktatás", date: today, severity: "low", status: "closed", responsible: "Bemutató munkavédelmi vezető", participants: 24, description: "Magasban végzett munka és tehermozgatás szabályai, egyéni védőeszközök ellenőrzése." },
      { type: "hazard", title: "Hiányos leesés elleni védőkorlát – 4. emelet", date: addDays(today, -1), severity: "critical", status: "in_progress", responsible: "Bemutató állványozó brigád", dueDate: today, description: "A födémszél keleti oldalán 6 m hosszon hiányzik a védőkorlát. A területet lezártuk." },
      { type: "near_miss", title: "Daruról leeső rögzítőheveder", date: addDays(today, -3), severity: "high", status: "closed", responsible: "Bemutató darukezelő", description: "Személyi sérülés nem történt. A hevedereket kicseréltük, a rögzítési utasítást frissítettük." },
      { type: "inspection", title: "Heti munkavédelmi bejárás", date: addDays(today, -2), severity: "medium", status: "open", responsible: "Bemutató műszaki ellenőr", dueDate: addDays(today, 5), description: "3 eltérés: tűzoltó készülék felülvizsgálata, közlekedési út szűkítése, elsősegélydoboz pótlása." },
      { type: "hazard", title: "Csúszásveszély a lépcsőháznál", date: addDays(today, -6), severity: "medium", status: "open", responsible: "Bemutató alvállalkozó", dueDate: addDays(today, -1), description: "Esőzés után sáros a bejárat; csúszásgátló burkolat és takarítás szükséges." },
      { type: "incident", title: "Könnyű kézsérülés vágás közben", date: addDays(today, -41), severity: "medium", status: "closed", responsible: "Bemutató brigádvezető", description: "Vágásálló kesztyű használatát kötelezővé tettük, a dolgozó másnap visszatért." },
    ];
    for (const row of rows)
      await SafetyRecord.create(
        { ...base, ...row, closedAt: row.status === "closed" ? new Date() : null },
        { transaction },
      );
  });
  return safetyData(ownerId);
}

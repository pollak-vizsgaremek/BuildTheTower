import { Op } from "sequelize";
import { Project, Milestone } from "../model/Project.model.js";
import { Partner, Staff, StaffPresence } from "../model/Workforce.model.js";
import { DashboardTask, JournalEntry } from "../model/Dashboard.model.js";
import { Document } from "../model/Document.model.js";
import { SafetyRecord } from "../model/Safety.model.js";
import { dashboardDate } from "../utils/dashboardValidation.js";
import { addDays } from "./safety.service.js";

const WINDOW_DAYS = 30;

// Workspace-wide alerts for the notification bell (milestones are listed by the pages).
export async function notifications(ownerId) {
  const today = dashboardDate();
  const limit = addDays(today, WINDOW_DAYS);
  const [staff, partners, tasks, safety, activeProjects, presence] = await Promise.all([
    Staff.findAll({
      where: { ownerId, archived: false, qualificationUntil: { [Op.ne]: null, [Op.lte]: limit } },
    }),
    Partner.findAll({
      where: {
        ownerId,
        status: "active",
        [Op.or]: [
          { insuranceUntil: { [Op.ne]: null, [Op.lte]: limit } },
          { contractEnd: { [Op.ne]: null, [Op.lte]: limit } },
        ],
      },
    }),
    DashboardTask.findAll({
      where: { ownerId, completed: false, dueDate: { [Op.lte]: today } },
    }),
    SafetyRecord.findAll({
      where: {
        ownerId,
        status: { [Op.ne]: "closed" },
        [Op.or]: [{ severity: "critical" }, { dueDate: { [Op.ne]: null, [Op.lt]: today } }],
      },
    }),
    Project.count({ where: { ownerId, status: "active" } }),
    StaffPresence.findAll({ where: { ownerId, date: today, status: "onsite" } }),
  ]);
  const level = (date) => (date < today ? "danger" : "warning");
  const when = (date) => (date < today ? "lejárt" : date === today ? "ma jár le" : "hamarosan lejár");
  const alerts = [];
  for (const item of staff)
    alerts.push({
      id: `qualification-${item.id}`,
      kind: "qualification",
      level: level(item.qualificationUntil),
      title: `${item.name}: ${item.qualification || "képesítés"} ${when(item.qualificationUntil)}`,
      detail: item.job,
      date: item.qualificationUntil,
      link: "/Munkatarsak",
      query: item.name,
    });
  for (const item of partners) {
    if (item.insuranceUntil && item.insuranceUntil <= limit)
      alerts.push({
        id: `insurance-${item.id}`,
        kind: "insurance",
        level: level(item.insuranceUntil),
        title: `${item.name}: felelősségbiztosítás ${when(item.insuranceUntil)}`,
        detail: item.insuranceProvider || item.trade,
        date: item.insuranceUntil,
        link: "/Munkatarsak",
        query: item.name,
      });
    if (item.contractEnd && item.contractEnd <= limit)
      alerts.push({
        id: `contract-${item.id}`,
        kind: "contract",
        level: level(item.contractEnd),
        title: `${item.name}: szerződés ${when(item.contractEnd)}`,
        detail: item.contractNumber || item.trade,
        date: item.contractEnd,
        link: "/Munkatarsak",
        query: item.name,
      });
  }
  for (const item of tasks)
    alerts.push({
      id: `task-${item.id}`,
      kind: "task",
      level: item.dueDate < today ? "danger" : "warning",
      title: `${item.dueDate < today ? "Lejárt" : "Mai"} teendő: ${item.title}`,
      detail: item.priority === "critical" ? "Sürgős" : item.priority === "high" ? "Fontos" : "Normál",
      date: item.dueDate,
      link: "/Vezerlopult",
      query: item.title,
    });
  for (const item of safety)
    alerts.push({
      id: `safety-${item.id}`,
      kind: "safety",
      level: "danger",
      title:
        item.severity === "critical"
          ? `Kritikus munkavédelmi tétel: ${item.title}`
          : `Lejárt munkavédelmi intézkedés: ${item.title}`,
      detail: item.responsible,
      date: item.dueDate || item.date,
      link: "/Munkavedelem",
      query: item.title,
    });
  alerts.sort(
    (a, b) => Number(b.level === "danger") - Number(a.level === "danger") || a.date.localeCompare(b.date),
  );
  return {
    alerts,
    summary: {
      activeProjects,
      onsiteToday: presence.length
        ? presence.reduce((sum, item) => sum + item.headcount, 0)
        : null,
    },
  };
}

const escapeLike = (value) => value.replace(/[\\%_]/g, (char) => `\\${char}`);

export async function search(ownerId, raw) {
  const q = typeof raw === "string" ? raw.trim().slice(0, 100) : "";
  if (q.length < 2) return { results: [] };
  const like = { [Op.like]: `%${escapeLike(q)}%` };
  const any = (...keys) => ({ ownerId, [Op.or]: keys.map((key) => ({ [key]: like })) });
  const options = { limit: 5 };
  const [projects, milestones, staff, partners, documents, safety, tasks, entries] =
    await Promise.all([
      Project.findAll({ where: any("name", "code", "location"), ...options }),
      Milestone.findAll({
        where: { [Op.or]: [{ title: like }, { responsible: like }] },
        include: [{ model: Project, as: "project", where: { ownerId }, attributes: ["name"] }],
        ...options,
      }),
      Staff.findAll({ where: any("name", "job", "zone"), ...options }),
      Partner.findAll({ where: any("name", "trade", "contactPerson"), ...options }),
      Document.findAll({ where: any("title", "fileName", "author"), ...options }),
      SafetyRecord.findAll({ where: any("title", "description", "responsible"), ...options }),
      DashboardTask.findAll({ where: any("title", "description"), ...options }),
      JournalEntry.findAll({ where: any("title", "description"), ...options }),
    ]);
  const results = [
    ...projects.map((p) => ({ type: "project", id: p.id, title: p.name, subtitle: `${p.code} · ${p.location}`, link: "/Projektek", query: p.name })),
    ...milestones.map((m) => ({ type: "milestone", id: m.id, title: m.title, subtitle: m.project?.name || "Mérföldkő", link: "/Projektek", query: m.title })),
    ...staff.map((s) => ({ type: "staff", id: s.id, title: s.name, subtitle: s.job, link: "/Munkatarsak", query: s.name })),
    ...partners.map((p) => ({ type: "partner", id: p.id, title: p.name, subtitle: p.trade, link: "/Munkatarsak", query: p.name })),
    ...documents.map((d) => ({ type: "document", id: d.id, title: d.title, subtitle: d.fileName, link: "/Dokumentumok", query: d.title })),
    ...safety.map((s) => ({ type: "safety", id: s.id, title: s.title, subtitle: s.responsible || "Munkavédelem", link: "/Munkavedelem", query: s.title })),
    ...tasks.map((t) => ({ type: "task", id: t.id, title: t.title, subtitle: `Teendő · ${t.dueDate}`, link: "/Vezerlopult", query: t.title })),
    ...entries.map((e) => ({ type: "entry", id: e.id, title: e.title, subtitle: `Naplóbejegyzés · ${e.date}`, link: "/Vezerlopult", query: e.title })),
  ];
  return { results };
}

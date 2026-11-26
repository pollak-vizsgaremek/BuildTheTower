import { DataTypes } from "sequelize";
import { sequelize } from "../utils/database.js";
import { User } from "./User.model.js";
import { Project } from "./Project.model.js";

const common = () => ({
  id: {
    type: DataTypes.UUID,
    defaultValue: DataTypes.UUIDV4,
    primaryKey: true,
  },
  ownerId: {
    type: DataTypes.UUID,
    allowNull: false,
    references: { model: User, key: "id" },
    onDelete: "CASCADE",
  },
  isDemo: { type: DataTypes.BOOLEAN, allowNull: false, defaultValue: false },
});
const project = () => ({
  type: DataTypes.UUID,
  allowNull: true,
  references: { model: Project, key: "id" },
  onDelete: "SET NULL",
});
export const JournalEntry = sequelize.define(
  "JournalEntry",
  {
    ...common(),
    projectId: project(),
    date: { type: DataTypes.DATEONLY, allowNull: false },
    time: { type: DataTypes.STRING(5), allowNull: false },
    type: {
      type: DataTypes.ENUM("delivery", "inspection", "safety", "note"),
      allowNull: false,
    },
    title: { type: DataTypes.STRING(200), allowNull: false },
    description: { type: DataTypes.TEXT, allowNull: false },
  },
  {
    tableName: "dashboard_journal",
    indexes: [{ fields: ["ownerId", "date"] }],
  },
);
export const DashboardTask = sequelize.define(
  "DashboardTask",
  {
    ...common(),
    projectId: project(),
    title: { type: DataTypes.STRING(200), allowNull: false },
    description: { type: DataTypes.TEXT, allowNull: false },
    priority: {
      type: DataTypes.ENUM("critical", "high", "normal"),
      allowNull: false,
    },
    dueDate: { type: DataTypes.DATEONLY, allowNull: false },
    dueTime: { type: DataTypes.STRING(5), allowNull: false, defaultValue: "" },
    cost: { type: DataTypes.DECIMAL(15, 2), allowNull: false, defaultValue: 0 },
    completed: {
      type: DataTypes.BOOLEAN,
      allowNull: false,
      defaultValue: false,
    },
    completedAt: { type: DataTypes.DATE, allowNull: true },
  },
  {
    tableName: "dashboard_tasks",
    indexes: [{ fields: ["ownerId", "dueDate"] }],
  },
);
export const DailyAttendance = sequelize.define(
  "DailyAttendance",
  {
    ...common(),
    date: { type: DataTypes.DATEONLY, allowNull: false },
    ownWorkers: { type: DataTypes.INTEGER, allowNull: false },
    subcontractors: { type: DataTypes.INTEGER, allowNull: false },
  },
  {
    tableName: "dashboard_attendance",
    indexes: [{ unique: true, fields: ["ownerId", "date"] }],
  },
);
export const MonthlySummary = sequelize.define(
  "MonthlySummary",
  {
    ...common(),
    month: { type: DataTypes.STRING(7), allowNull: false },
    budget: { type: DataTypes.DECIMAL(15, 2), allowNull: false },
    spent: { type: DataTypes.DECIMAL(15, 2), allowNull: false },
    equipmentTotal: { type: DataTypes.INTEGER, allowNull: false },
    equipmentActive: { type: DataTypes.INTEGER, allowNull: false },
  },
  {
    tableName: "dashboard_monthly",
    indexes: [{ unique: true, fields: ["ownerId", "month"] }],
  },
);

export function publicDashboardRecord(record) {
  if (!record) return null;
  const { ownerId: _owner, ...data } = record.get({ plain: true });
  for (const key of ["budget", "spent", "cost"])
    if (key in data) data[key] = Number(data[key]);
  return data;
}

import { DataTypes } from "sequelize";
import { sequelize } from "../utils/database.js";
import { User } from "./User.model.js";
import { Project } from "./Project.model.js";

const base = () => ({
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
const string = (length = 150) => ({
  type: DataTypes.STRING(length),
  allowNull: false,
  defaultValue: "",
});
export const Partner = sequelize.define(
  "Partner",
  {
    ...base(),
    name: string(),
    trade: string(),
    contactPerson: string(),
    phone: string(40),
    email: string(254),
    status: {
      type: DataTypes.ENUM(
        "active",
        "preparation",
        "contract_pending",
        "suspended",
        "closed",
      ),
      allowNull: false,
      defaultValue: "active",
    },
    contractNumber: string(80),
    contractStart: DataTypes.DATEONLY,
    contractEnd: DataTypes.DATEONLY,
    insuranceProvider: string(),
    insuranceUntil: DataTypes.DATEONLY,
    insuranceLimit: {
      type: DataTypes.DECIMAL(15, 2),
      allowNull: false,
      defaultValue: 0,
    },
    rating: string(10),
    deadlineRate: DataTypes.DECIMAL(5, 2),
    safetyIndex: DataTypes.DECIMAL(3, 1),
    notes: { type: DataTypes.TEXT, allowNull: false, defaultValue: "" },
  },
  { tableName: "workforce_partners", indexes: [{ fields: ["ownerId"] }] },
);
export const Staff = sequelize.define(
  "Staff",
  {
    ...base(),
    name: string(),
    job: string(),
    phone: string(40),
    email: string(254),
    zone: string(),
    kind: { type: DataTypes.ENUM("own", "subcontractor"), allowNull: false },
    entity: {
      type: DataTypes.ENUM("person", "team"),
      allowNull: false,
      defaultValue: "person",
    },
    teamSize: { type: DataTypes.INTEGER, allowNull: false, defaultValue: 1 },
    partnerId: {
      type: DataTypes.UUID,
      references: { model: Partner, key: "id" },
      onDelete: "SET NULL",
    },
    projectId: {
      type: DataTypes.UUID,
      references: { model: Project, key: "id" },
      onDelete: "SET NULL",
    },
    qualification: string(),
    qualificationUntil: DataTypes.DATEONLY,
    notes: { type: DataTypes.TEXT, allowNull: false, defaultValue: "" },
    archived: {
      type: DataTypes.BOOLEAN,
      allowNull: false,
      defaultValue: false,
    },
  },
  {
    tableName: "workforce_staff",
    indexes: [{ fields: ["ownerId", "archived"] }],
  },
);
export const StaffPresence = sequelize.define(
  "StaffPresence",
  {
    ...base(),
    staffId: {
      type: DataTypes.UUID,
      allowNull: false,
      references: { model: Staff, key: "id" },
      onDelete: "CASCADE",
    },
    date: { type: DataTypes.DATEONLY, allowNull: false },
    status: {
      type: DataTypes.ENUM("onsite", "offsite", "leave"),
      allowNull: false,
    },
    arrival: string(5),
    departure: string(5),
    headcount: { type: DataTypes.INTEGER, allowNull: false, defaultValue: 0 },
    kind: { type: DataTypes.ENUM("own", "subcontractor"), allowNull: false },
    notes: { type: DataTypes.STRING(1000), allowNull: false, defaultValue: "" },
  },
  {
    tableName: "workforce_presence",
    indexes: [
      { unique: true, fields: ["staffId", "date"] },
      { fields: ["ownerId", "date"] },
    ],
  },
);
export function publicWorkforce(record) {
  const { ownerId: _owner, ...data } = record.get({ plain: true });
  for (const key of ["insuranceLimit", "deadlineRate", "safetyIndex"])
    if (data[key] != null) data[key] = Number(data[key]);
  return data;
}

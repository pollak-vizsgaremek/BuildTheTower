import { DataTypes } from "sequelize";
import { sequelize } from "../utils/database.js";
import { User } from "./User.model.js";
import { Project } from "./Project.model.js";

export const SafetyRecord = sequelize.define(
  "SafetyRecord",
  {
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
    projectId: {
      type: DataTypes.UUID,
      allowNull: true,
      references: { model: Project, key: "id" },
      onDelete: "SET NULL",
    },
    type: {
      type: DataTypes.ENUM("incident", "near_miss", "hazard", "inspection", "training"),
      allowNull: false,
    },
    title: { type: DataTypes.STRING(200), allowNull: false },
    description: { type: DataTypes.TEXT, allowNull: false, defaultValue: "" },
    date: { type: DataTypes.DATEONLY, allowNull: false },
    severity: {
      type: DataTypes.ENUM("low", "medium", "high", "critical"),
      allowNull: false,
      defaultValue: "low",
    },
    status: {
      type: DataTypes.ENUM("open", "in_progress", "closed"),
      allowNull: false,
      defaultValue: "open",
    },
    responsible: { type: DataTypes.STRING(150), allowNull: false, defaultValue: "" },
    dueDate: { type: DataTypes.DATEONLY, allowNull: true },
    participants: { type: DataTypes.INTEGER, allowNull: false, defaultValue: 0 },
    closedAt: { type: DataTypes.DATE, allowNull: true },
    isDemo: { type: DataTypes.BOOLEAN, allowNull: false, defaultValue: false },
  },
  {
    tableName: "safety_records",
    indexes: [{ fields: ["ownerId", "date"] }, { fields: ["ownerId", "status"] }],
  },
);

export function publicSafety(record) {
  const { ownerId: _owner, ...data } = record.get({ plain: true });
  return data;
}

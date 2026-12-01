import { DataTypes } from "sequelize";
import { sequelize } from "../utils/database.js";
import { User } from "./User.model.js";

const id = () => ({
  type: DataTypes.UUID,
  defaultValue: DataTypes.UUIDV4,
  primaryKey: true,
});
const user = (allowNull = false) => ({
  type: DataTypes.UUID,
  allowNull,
  references: { model: User, key: "id" },
  onDelete: "CASCADE",
});

// Every account owns exactly one workspace; its data rows keep the owner's id.
export const Workspace = sequelize.define(
  "Workspace",
  {
    id: id(),
    ownerId: { ...user(), unique: true },
    name: { type: DataTypes.STRING(120), allowNull: false },
  },
  { tableName: "workspaces" },
);
export const WorkspaceMember = sequelize.define(
  "WorkspaceMember",
  {
    id: id(),
    workspaceId: {
      type: DataTypes.UUID,
      allowNull: false,
      references: { model: Workspace, key: "id" },
      onDelete: "CASCADE",
    },
    // A user can be a guest member of one other workspace at a time.
    userId: { ...user(), unique: true },
    role: {
      type: DataTypes.ENUM("admin", "member", "viewer"),
      allowNull: false,
      defaultValue: "member",
    },
  },
  { tableName: "workspace_members" },
);
export const WorkspaceInvite = sequelize.define(
  "WorkspaceInvite",
  {
    id: id(),
    workspaceId: {
      type: DataTypes.UUID,
      allowNull: false,
      references: { model: Workspace, key: "id" },
      onDelete: "CASCADE",
    },
    codeHash: { type: DataTypes.STRING(64), allowNull: false, unique: true },
    role: {
      type: DataTypes.ENUM("admin", "member", "viewer"),
      allowNull: false,
      defaultValue: "member",
    },
    expiresAt: { type: DataTypes.DATE, allowNull: false },
    createdBy: user(),
  },
  { tableName: "workspace_invites" },
);
WorkspaceMember.belongsTo(User, { foreignKey: "userId", as: "user" });
WorkspaceMember.belongsTo(Workspace, { foreignKey: "workspaceId", as: "workspace" });

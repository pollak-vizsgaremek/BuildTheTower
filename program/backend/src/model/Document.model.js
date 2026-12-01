import { DataTypes } from "sequelize";
import { sequelize } from "../utils/database.js";
import { User } from "./User.model.js";
import { Project } from "./Project.model.js";

export const Document = sequelize.define(
  "Document",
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
    title: { type: DataTypes.STRING(200), allowNull: false },
    fileName: { type: DataTypes.STRING(200), allowNull: false },
    extension: { type: DataTypes.STRING(10), allowNull: false },
    size: { type: DataTypes.INTEGER, allowNull: false },
    category: {
      type: DataTypes.ENUM(
        "architecture",
        "mechanical",
        "permit",
        "report",
        "photo",
        "other",
      ),
      allowNull: false,
      defaultValue: "other",
    },
    status: {
      type: DataTypes.ENUM(
        "approved",
        "revision",
        "pending",
        "official",
        "signed",
      ),
      allowNull: false,
      defaultValue: "pending",
    },
    version: {
      type: DataTypes.STRING(20),
      allowNull: false,
      defaultValue: "",
    },
    author: {
      type: DataTypes.STRING(150),
      allowNull: false,
      defaultValue: "",
    },
    notes: { type: DataTypes.TEXT, allowNull: false, defaultValue: "" },
    // Added by scripts/migrate.js on databases created before folders/revisions.
    folderId: { type: DataTypes.UUID, allowNull: true },
    revision: { type: DataTypes.INTEGER, allowNull: false, defaultValue: 1 },
    isDemo: { type: DataTypes.BOOLEAN, allowNull: false, defaultValue: false },
  },
  {
    tableName: "documents",
    indexes: [{ fields: ["ownerId", "category"] }],
  },
);

// File bytes live in a separate table so listings never load the blobs.
export const DocumentFile = sequelize.define(
  "DocumentFile",
  {
    documentId: {
      type: DataTypes.UUID,
      primaryKey: true,
      references: { model: Document, key: "id" },
      onDelete: "CASCADE",
    },
    data: { type: DataTypes.BLOB("long"), allowNull: false },
  },
  { tableName: "document_files" },
);
Document.hasOne(DocumentFile, {
  foreignKey: "documentId",
  as: "file",
  onDelete: "CASCADE",
});

export const DocumentFolder = sequelize.define(
  "DocumentFolder",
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
    name: { type: DataTypes.STRING(80), allowNull: false },
  },
  { tableName: "document_folders", indexes: [{ fields: ["ownerId"] }] },
);

// Earlier file versions; the current one stays in document_files.
export const DocumentRevision = sequelize.define(
  "DocumentRevision",
  {
    id: {
      type: DataTypes.UUID,
      defaultValue: DataTypes.UUIDV4,
      primaryKey: true,
    },
    documentId: {
      type: DataTypes.UUID,
      allowNull: false,
      references: { model: Document, key: "id" },
      onDelete: "CASCADE",
    },
    revision: { type: DataTypes.INTEGER, allowNull: false },
    fileName: { type: DataTypes.STRING(200), allowNull: false },
    extension: { type: DataTypes.STRING(10), allowNull: false },
    size: { type: DataTypes.INTEGER, allowNull: false },
    version: { type: DataTypes.STRING(20), allowNull: false, defaultValue: "" },
    data: { type: DataTypes.BLOB("long"), allowNull: false },
  },
  {
    tableName: "document_revisions",
    indexes: [{ unique: true, fields: ["documentId", "revision"] }],
  },
);

export function publicDocument(record) {
  const { ownerId: _owner, ...data } = record.get({ plain: true });
  delete data.file;
  return data;
}

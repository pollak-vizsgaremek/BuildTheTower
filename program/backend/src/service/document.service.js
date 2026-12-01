import {
  Document,
  DocumentFile,
  publicDocument,
} from "../model/Document.model.js";
import { sequelize } from "../utils/database.js";
import { AuthError } from "../utils/validation.js";
import {
  MAX_DOCUMENT_BYTES,
  documentTypes,
  validateDocument,
} from "../utils/documentValidation.js";
import { findProject, listProjects } from "./project.service.js";

async function findDocument(ownerId, id, options = {}) {
  const record = await Document.findOne({ where: { ownerId, id }, ...options });
  if (!record) throw new AuthError("A dokumentum nem található.", 404);
  return record;
}

export async function documentData(ownerId) {
  const [documents, projects] = await Promise.all([
    Document.findAll({
      where: { ownerId },
      order: [["updatedAt", "DESC"]],
    }),
    listProjects(ownerId),
  ]);
  return { documents: documents.map(publicDocument), projects };
}

export async function createDocument(ownerId, meta, bytes) {
  const values = validateDocument(meta, { upload: true });
  if (!Buffer.isBuffer(bytes) || !bytes.length)
    throw new AuthError("A fájl üres vagy nem érkezett meg.", 400, {
      file: "Válassz nem üres fájlt.",
    });
  if (bytes.length > MAX_DOCUMENT_BYTES)
    throw new AuthError("A fájl legfeljebb 15 MB lehet.", 413);
  return sequelize.transaction(async (transaction) => {
    if (values.projectId)
      await findProject(ownerId, values.projectId, { transaction });
    const record = await Document.create(
      { ...values, size: bytes.length, ownerId },
      { transaction },
    );
    await DocumentFile.create(
      { documentId: record.id, data: bytes },
      { transaction },
    );
    return publicDocument(record);
  });
}

export async function updateDocument(ownerId, id, body) {
  const values = validateDocument(body);
  return sequelize.transaction(async (transaction) => {
    const record = await findDocument(ownerId, id, { transaction });
    if (values.projectId)
      await findProject(ownerId, values.projectId, { transaction });
    return publicDocument(await record.update(values, { transaction }));
  });
}

export async function deleteDocument(ownerId, id) {
  await sequelize.transaction(async (transaction) => {
    const record = await findDocument(ownerId, id, { transaction });
    await DocumentFile.destroy({ where: { documentId: id }, transaction });
    await record.destroy({ transaction });
  });
}

export async function documentFile(ownerId, id) {
  const record = await findDocument(ownerId, id, {
    include: [{ model: DocumentFile, as: "file" }],
  });
  if (!record.file) throw new AuthError("A fájl tartalma nem érhető el.", 404);
  return {
    fileName: record.fileName,
    contentType: documentTypes[record.extension] || "application/octet-stream",
    data: record.file.data,
  };
}

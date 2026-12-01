import {
  Document,
  DocumentFile,
  DocumentFolder,
  DocumentRevision,
  publicDocument,
} from "../model/Document.model.js";
import { Project } from "../model/Project.model.js";
import { User } from "../model/User.model.js";
import { sequelize } from "../utils/database.js";
import { AuthError } from "../utils/validation.js";
import { pdfPrinter } from "../utils/pdf.js";
import {
  MAX_DOCUMENT_BYTES,
  documentTypes,
  validateDocument,
  validateFileName,
} from "../utils/documentValidation.js";
import { findProject, listProjects } from "./project.service.js";

async function findDocument(ownerId, id, options = {}) {
  const record = await Document.findOne({ where: { ownerId, id }, ...options });
  if (!record) throw new AuthError("A dokumentum nem található.", 404);
  return record;
}
async function findFolder(ownerId, id, options = {}) {
  const folder = await DocumentFolder.findOne({ where: { ownerId, id }, ...options });
  if (!folder) throw new AuthError("A mappa nem található.", 404);
  return folder;
}
function checkBytes(bytes) {
  if (!Buffer.isBuffer(bytes) || !bytes.length)
    throw new AuthError("A fájl üres vagy nem érkezett meg.", 400, {
      file: "Válassz nem üres fájlt.",
    });
  if (bytes.length > MAX_DOCUMENT_BYTES)
    throw new AuthError("A fájl legfeljebb 15 MB lehet.", 413);
}
async function checkReferences(ownerId, values, transaction) {
  if (values.projectId) await findProject(ownerId, values.projectId, { transaction });
  if (values.folderId) await findFolder(ownerId, values.folderId, { transaction });
}

export async function documentData(ownerId) {
  const [documents, folders, projects] = await Promise.all([
    Document.findAll({ where: { ownerId }, order: [["updatedAt", "DESC"]] }),
    DocumentFolder.findAll({ where: { ownerId }, order: [["name", "ASC"]] }),
    listProjects(ownerId),
  ]);
  return {
    documents: documents.map(publicDocument),
    folders: folders.map((folder) => ({ id: folder.id, name: folder.name })),
    projects,
    canImportSamples: !documents.length,
  };
}

export async function createDocument(ownerId, meta, bytes) {
  const values = validateDocument(meta, { upload: true });
  checkBytes(bytes);
  return sequelize.transaction(async (transaction) => {
    await checkReferences(ownerId, values, transaction);
    const record = await Document.create(
      { ...values, size: bytes.length, revision: 1, ownerId },
      { transaction },
    );
    await DocumentFile.create({ documentId: record.id, data: bytes }, { transaction });
    return publicDocument(record);
  });
}

export async function updateDocument(ownerId, id, body) {
  const values = validateDocument(body);
  return sequelize.transaction(async (transaction) => {
    const record = await findDocument(ownerId, id, { transaction });
    await checkReferences(ownerId, values, transaction);
    return publicDocument(await record.update(values, { transaction }));
  });
}

// Uploading a new version archives the current file as a numbered revision.
export async function replaceDocumentFile(ownerId, id, rawName, version, bytes) {
  const { fileName, extension } = validateFileName(rawName);
  checkBytes(bytes);
  const label = typeof version === "string" ? version.trim().slice(0, 20) : "";
  return sequelize.transaction(async (transaction) => {
    const record = await findDocument(ownerId, id, {
      transaction,
      lock: transaction.LOCK.UPDATE,
    });
    const current = await DocumentFile.findByPk(record.id, { transaction });
    if (current)
      await DocumentRevision.create(
        {
          documentId: record.id,
          revision: record.revision,
          fileName: record.fileName,
          extension: record.extension,
          size: record.size,
          version: record.version,
          data: current.data,
        },
        { transaction },
      );
    await DocumentFile.upsert({ documentId: record.id, data: bytes }, { transaction });
    return publicDocument(
      await record.update(
        {
          fileName,
          extension,
          size: bytes.length,
          revision: record.revision + 1,
          version: label || record.version,
          status: record.status === "approved" || record.status === "signed" ? "pending" : record.status,
        },
        { transaction },
      ),
    );
  });
}

export async function documentRevisions(ownerId, id) {
  const record = await findDocument(ownerId, id);
  const revisions = await DocumentRevision.findAll({
    where: { documentId: record.id },
    attributes: ["revision", "fileName", "size", "version", "createdAt"],
    order: [["revision", "DESC"]],
  });
  return revisions.map((item) => item.get({ plain: true }));
}

export async function deleteDocument(ownerId, id) {
  await sequelize.transaction(async (transaction) => {
    const record = await findDocument(ownerId, id, { transaction });
    await DocumentRevision.destroy({ where: { documentId: id }, transaction });
    await DocumentFile.destroy({ where: { documentId: id }, transaction });
    await record.destroy({ transaction });
  });
}

export async function documentFile(ownerId, id, revision) {
  const record = await findDocument(ownerId, id);
  if (revision != null && Number(revision) !== record.revision) {
    const old = await DocumentRevision.findOne({
      where: { documentId: record.id, revision: Number(revision) || 0 },
    });
    if (!old) throw new AuthError("A kért verzió nem található.", 404);
    return {
      fileName: old.fileName,
      contentType: documentTypes[old.extension] || "application/octet-stream",
      data: old.data,
    };
  }
  const file = await DocumentFile.findByPk(record.id);
  if (!file) throw new AuthError("A fájl tartalma nem érhető el.", 404);
  return {
    fileName: record.fileName,
    contentType: documentTypes[record.extension] || "application/octet-stream",
    data: file.data,
  };
}

function folderName(body) {
  const name = typeof body?.name === "string" ? body.name.trim() : "";
  if (!name || name.length > 80)
    throw new AuthError("Ellenőrizd a megadott adatokat.", 400, {
      name: "A mappa neve 1–80 karakter lehet.",
    });
  return name;
}
export async function createFolder(ownerId, body) {
  const name = folderName(body);
  if ((await DocumentFolder.count({ where: { ownerId } })) >= 50)
    throw new AuthError("Legfeljebb 50 saját mappa hozható létre.", 409);
  const folder = await DocumentFolder.create({ ownerId, name });
  return { id: folder.id, name: folder.name };
}
export async function renameFolder(ownerId, id, body) {
  const folder = await findFolder(ownerId, id);
  await folder.update({ name: folderName(body) });
  return { id: folder.id, name: folder.name };
}
// Deleting a folder keeps its documents; they simply become unfiled.
export async function deleteFolder(ownerId, id) {
  await sequelize.transaction(async (transaction) => {
    const folder = await findFolder(ownerId, id, { transaction });
    await Document.update(
      { folderId: null },
      { where: { ownerId, folderId: id }, transaction, silent: true },
    );
    await folder.destroy({ transaction });
  });
}

function samplePdf(title, lines) {
  return new Promise((resolve, reject) => {
    const doc = pdfPrinter.createPdfKitDocument({
      defaultStyle: { font: "Roboto", fontSize: 11 },
      content: [
        { text: "BuildTheTower · MINTADOKUMENTUM", color: "#aa3d08", bold: true, fontSize: 9 },
        { text: title, fontSize: 18, bold: true, margin: [0, 8, 0, 14] },
        ...lines.map((text) => ({ text, margin: [0, 0, 0, 8] })),
        { text: "Fiktív bemutatóadat, nem hivatalos dokumentum.", color: "#777", margin: [0, 20, 0, 0] },
      ],
    });
    const chunks = [];
    doc.on("data", (chunk) => chunks.push(chunk));
    doc.on("end", () => resolve(Buffer.concat(chunks)));
    doc.on("error", reject);
    doc.end();
  });
}

export async function importDocumentSamples(ownerId) {
  const project = await Project.findOne({
    where: { ownerId, isDemo: true },
    order: [["createdAt", "ASC"]],
  });
  const samples = [
    ["Építészeti kiviteli terv – M100", "architecture", "approved", "Rev04", "Bemutató Tervezőiroda", "pdf", ["Alaprajzok, metszetek és homlokzatok M 1:100 léptékben.", "A tervlapjegyzék a 2. oldalon található."]],
    ["Födém zsaluzási és vasalási terv – 4. emelet", "architecture", "revision", "Rev02", "Bemutató Statikus Iroda", "pdf", ["Monolit vasbeton födém, C30/37 beton, B500B betonacél.", "Módosítás alatt: áttörések pontosítása a gépészettel."]],
    ["Gépészeti nyomvonalterv – HVAC szellőzés", "mechanical", "pending", "v3", "Bemutató Gépész Kft.", "pdf", ["Légcsatorna-nyomvonalak és szellőzőgépek elhelyezése.", "Jóváhagyásra vár a megrendelőnél."]],
    ["Építési engedély határozat", "permit", "official", "", "Bemutató Építésügyi Hatóság", "pdf", ["A határozat a bemutató projekt építési engedélyét tartalmazza.", "Jogerős: igen (fiktív)."]],
    ["Műszaki átadás-átvételi jegyzőkönyv – alapozás", "report", "signed", "", "Bemutató műszaki ellenőr", "txt", ["Jegyzőkönyv – alapozás átvétele", "Az alaplemez betonozása a terv szerint elkészült. Eltérés nem volt."]],
  ];
  await sequelize.transaction(async (transaction) => {
    await User.findByPk(ownerId, { transaction, lock: transaction.LOCK.UPDATE });
    if (await Document.count({ where: { ownerId }, transaction }))
      throw new AuthError("Mintaadatok csak üres dokumentumtárba tölthetők be.", 409);
    for (const [title, category, status, version, author, extension, lines] of samples) {
      const bytes =
        extension === "pdf"
          ? await samplePdf(title, lines)
          : Buffer.from(`${lines.join("\n\n")}\n\nFiktív bemutatóadat.\n`, "utf8");
      const record = await Document.create(
        {
          ownerId,
          projectId: project?.id || null,
          title,
          fileName: `${title}.${extension}`,
          extension,
          size: bytes.length,
          category,
          status,
          version,
          author,
          isDemo: true,
        },
        { transaction },
      );
      await DocumentFile.create({ documentId: record.id, data: bytes }, { transaction });
    }
  });
  return documentData(ownerId);
}

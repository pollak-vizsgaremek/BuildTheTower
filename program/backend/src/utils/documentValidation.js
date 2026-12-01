import { AuthError } from "./validation.js";

export const MAX_DOCUMENT_BYTES = 15 * 1024 * 1024;

// The served Content-Type always comes from this list, never from the client.
export const documentTypes = {
  pdf: "application/pdf",
  png: "image/png",
  jpg: "image/jpeg",
  jpeg: "image/jpeg",
  webp: "image/webp",
  dwg: "application/acad",
  dxf: "application/dxf",
  docx: "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
  xlsx: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
  txt: "text/plain; charset=utf-8",
  zip: "application/zip",
};
const categories = [
  "architecture",
  "mechanical",
  "permit",
  "report",
  "photo",
  "other",
];
const statuses = ["approved", "revision", "pending", "official", "signed"];
const uuid = /^[a-f\d]{8}(-[a-f\d]{4}){3}-[a-f\d]{12}$/i;
export const isUuid = (value) => typeof value === "string" && uuid.test(value);

export function documentExtension(fileName) {
  const match = /\.([a-z0-9]{1,10})$/i.exec(String(fileName || ""));
  const extension = match?.[1].toLowerCase();
  return extension && documentTypes[extension] ? extension : null;
}

// Strip any path component and control characters from the stored name.
export function cleanFileName(value) {
  return String(value || "")
    .split(/[\\/]/)
    .pop()
    .replace(/[\u0000-\u001f\u007f"]/g, "")
    .trim()
    .slice(0, 200);
}

export function validateFileName(value) {
  const fileName = cleanFileName(value);
  const extension = documentExtension(fileName);
  if (!fileName)
    throw new AuthError("Ellenőrizd a megadott adatokat.", 400, {
      file: "Válassz feltöltendő fájlt.",
    });
  if (!extension)
    throw new AuthError("Ellenőrizd a megadott adatokat.", 400, {
      file: "Nem támogatott fájltípus. Engedélyezett: PDF, PNG, JPG, WEBP, DWG, DXF, DOCX, XLSX, TXT, ZIP.",
    });
  return { fileName, extension };
}

export function validateDocument(input, { upload = false } = {}) {
  const body = input && typeof input === "object" ? input : {};
  const result = {};
  const fields = {};
  const text = (key, max, required = false) => {
    result[key] = typeof body[key] === "string" ? body[key].trim() : "";
    if ((required && !result[key]) || result[key].length > max)
      fields[key] =
        `A mező ${required ? "1–" : "legfeljebb "}${max} karakter lehet.`;
  };
  text("title", 200, true);
  text("version", 20);
  text("author", 150);
  text("notes", 5000);
  result.category = body.category;
  if (!categories.includes(body.category))
    fields.category = "Válassz érvényes kategóriát.";
  result.status = body.status;
  if (!statuses.includes(body.status))
    fields.status = "Válassz érvényes státuszt.";
  result.projectId = body.projectId || null;
  if (result.projectId && !isUuid(result.projectId))
    fields.projectId = "Érvénytelen projekt.";
  result.folderId = body.folderId || null;
  if (result.folderId && !isUuid(result.folderId))
    fields.folderId = "Érvénytelen mappa.";
  if (upload) {
    try {
      Object.assign(result, validateFileName(body.fileName));
    } catch (error) {
      Object.assign(fields, error.fields);
    }
  }
  if (Object.keys(fields).length)
    throw new AuthError("Ellenőrizd a megadott adatokat.", 400, fields);
  return result;
}

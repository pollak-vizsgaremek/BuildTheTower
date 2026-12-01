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

export function documentExtension(fileName) {
  const match = /\.([a-z0-9]{1,10})$/i.exec(String(fileName || ""));
  const extension = match?.[1].toLowerCase();
  return extension && documentTypes[extension] ? extension : null;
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
  if (
    result.projectId &&
    (typeof result.projectId !== "string" || !uuid.test(result.projectId))
  )
    fields.projectId = "Érvénytelen projekt.";
  if (upload) {
    // Strip any path component and control characters from the stored name.
    const name = String(body.fileName || "")
      .split(/[\\/]/)
      .pop()
      .replace(/[\u0000-\u001f\u007f"]/g, "")
      .trim();
    result.fileName = name.slice(0, 200);
    result.extension = documentExtension(name);
    if (!name) fields.file = "Válassz feltöltendő fájlt.";
    else if (!result.extension)
      fields.file =
        "Nem támogatott fájltípus. Engedélyezett: PDF, PNG, JPG, WEBP, DWG, DXF, DOCX, XLSX, TXT, ZIP.";
  }
  if (Object.keys(fields).length)
    throw new AuthError("Ellenőrizd a megadott adatokat.", 400, fields);
  return result;
}

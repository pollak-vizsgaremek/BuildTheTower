import { AuthError } from "./validation.js";
import { validDate } from "./projectValidation.js";

export const budapestToday = () =>
  new Intl.DateTimeFormat("sv-SE", { timeZone: "Europe/Budapest" }).format(
    new Date(),
  );
export function dashboardDate(value = budapestToday()) {
  if (!validDate(value)) throw new AuthError("Érvénytelen dátum.");
  return value;
}
export function validateDashboard(kind, body = {}) {
  if (!body || typeof body !== "object") throw new AuthError("Hiányzó adatok.");
  const fields = {},
    result = {};
  const text = (key, max, required = true) => {
    const value = typeof body[key] === "string" ? body[key].trim() : "";
    if ((required && !value) || value.length > max)
      fields[key] =
        `Adj meg ${required ? "1–" : "legfeljebb "}${max} karaktert.`;
    result[key] = value;
  };
  const number = (key, integer = false) => {
    const value = body[key];
    if (
      typeof value !== "number" ||
      !Number.isFinite(value) ||
      value < 0 ||
      value > (integer ? 100000 : 999999999999) ||
      (integer && !Number.isInteger(value))
    )
      fields[key] = "Érvénytelen, negatív vagy túl nagy érték.";
    result[key] = integer ? value : Math.round(value * 100) / 100;
  };
  const date = (key) => {
    if (!validDate(body[key])) fields[key] = "Adj meg érvényes dátumot.";
    result[key] = body[key];
  };
  const choice = (key, values) => {
    if (!values.includes(body[key]))
      fields[key] = "Válassz a felsorolt értékek közül.";
    result[key] = body[key];
  };
  if (kind === "entry" || kind === "task") {
    text("title", 200);
    text("description", 5000, kind === "entry");
    result.projectId = body.projectId || null;
    if (
      result.projectId !== null &&
      (typeof result.projectId !== "string" ||
        !/^[0-9a-f-]{36}$/i.test(result.projectId))
    )
      fields.projectId = "Érvénytelen projekt.";
    const key = kind === "entry" ? "time" : "dueTime";
    result[key] = body[key] || "";
    if (
      (kind === "entry" || result[key]) &&
      (typeof result[key] !== "string" ||
        !/^([01]\d|2[0-3]):[0-5]\d$/.test(result[key]))
    )
      fields[key] = "Érvénytelen időpont.";
    if (kind === "entry") {
      date("date");
      choice("type", ["delivery", "inspection", "safety", "note"]);
    } else {
      date("dueDate");
      choice("priority", ["critical", "high", "normal"]);
      number("cost");
    }
  } else if (kind === "attendance") {
    date("date");
    number("ownWorkers", true);
    number("subcontractors", true);
  } else if (kind === "monthly") {
    if (
      typeof body.month !== "string" ||
      !/^\d{4}-\d{2}$/.test(body.month) ||
      !validDate(`${body.month}-01`)
    )
      fields.month = "Érvénytelen hónap.";
    result.month = body.month;
    number("budget");
    number("spent");
    number("equipmentTotal", true);
    number("equipmentActive", true);
    if (result.equipmentActive > result.equipmentTotal)
      fields.equipmentActive =
        "Az aktív gépek száma nem lehet több az összesnél.";
  } else throw new AuthError("Ismeretlen adattípus.");
  if (Object.keys(fields).length)
    throw new AuthError("Ellenőrizd a megadott adatokat.", 400, fields);
  return result;
}

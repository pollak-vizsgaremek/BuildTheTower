import { AuthError } from "./validation.js";
import { validDate } from "./projectValidation.js";

export const safetyTypes = ["incident", "near_miss", "hazard", "inspection", "training"];
const severities = ["low", "medium", "high", "critical"];
const statuses = ["open", "in_progress", "closed"];
const uuid = /^[a-f\d]{8}(-[a-f\d]{4}){3}-[a-f\d]{12}$/i;

export function validateSafety(input) {
  const body = input && typeof input === "object" ? input : {};
  const result = {};
  const fields = {};
  const text = (key, max, required = false) => {
    result[key] = typeof body[key] === "string" ? body[key].trim() : "";
    if ((required && !result[key]) || result[key].length > max)
      fields[key] = `A mező ${required ? "1–" : "legfeljebb "}${max} karakter lehet.`;
  };
  const choice = (key, list) => {
    result[key] = body[key];
    if (!list.includes(body[key])) fields[key] = "Válassz érvényes értéket.";
  };
  text("title", 200, true);
  text("description", 5000);
  text("responsible", 150);
  choice("type", safetyTypes);
  choice("severity", severities);
  choice("status", statuses);
  result.date = body.date;
  if (!validDate(body.date)) fields.date = "Érvényes dátum szükséges.";
  result.dueDate = body.dueDate || null;
  if (result.dueDate && !validDate(result.dueDate))
    fields.dueDate = "Érvényes dátum szükséges.";
  else if (result.dueDate && result.date && result.dueDate < result.date)
    fields.dueDate = "A határidő nem előzheti meg az esemény napját.";
  result.participants = body.participants ?? 0;
  if (
    !Number.isInteger(result.participants) ||
    result.participants < 0 ||
    result.participants > 10000
  )
    fields.participants = "0–10000 közötti egész szám szükséges.";
  result.projectId = body.projectId || null;
  if (result.projectId && (typeof result.projectId !== "string" || !uuid.test(result.projectId)))
    fields.projectId = "Érvénytelen projekt.";
  if (Object.keys(fields).length)
    throw new AuthError("Ellenőrizd a megadott adatokat.", 400, fields);
  return result;
}

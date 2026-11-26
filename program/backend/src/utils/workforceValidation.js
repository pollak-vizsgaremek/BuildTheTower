import { AuthError } from "./validation.js";
import { validDate } from "./projectValidation.js";

export function validateWorkforce(kind, input, staff) {
  const body = input && typeof input === "object" ? input : {},
    result = {},
    fields = {};
  const text = (key, max, required = false) => {
    result[key] = typeof body[key] === "string" ? body[key].trim() : "";
    if ((required && !result[key]) || result[key].length > max)
      fields[key] =
        `A mező ${required ? "1–" : "legfeljebb "}${max} karakter lehet.`;
  };
  const choice = (key, choices) => {
    result[key] = body[key];
    if (!choices.includes(body[key])) fields[key] = "Válassz érvényes értéket.";
  };
  const number = (key, max, integer = false, nullable = false) => {
    const value = body[key];
    result[key] = nullable && (value === "" || value == null) ? null : value;
    if (result[key] === null && nullable) return;
    if (
      typeof value !== "number" ||
      !Number.isFinite(value) ||
      value < 0 ||
      value > max ||
      (integer && !Number.isInteger(value))
    )
      fields[key] =
        `0–${max} közötti ${integer ? "egész " : ""}szám szükséges.`;
  };
  const date = (key, required = false) => {
    result[key] = body[key] || null;
    if ((required || result[key]) && !validDate(result[key]))
      fields[key] = "Érvényes dátum szükséges.";
  };
  const id = (key) => {
    result[key] = body[key] || null;
    if (
      result[key] &&
      (typeof result[key] !== "string" ||
        !/^[a-f\d]{8}(-[a-f\d]{4}){3}-[a-f\d]{12}$/i.test(result[key]))
    )
      fields[key] = "Érvénytelen hivatkozás.";
  };
  if (kind === "staff" || kind === "partner") {
    text("name", 150, true);
    text("phone", 40);
    text("email", 254);
    text("notes", 5000);
    if (result.phone && !/^\+?[\d\s()./-]{5,40}$/.test(result.phone))
      fields.phone = "Érvénytelen telefonszám.";
    if (result.email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(result.email))
      fields.email = "Érvénytelen e-mail cím.";
  }
  if (kind === "staff") {
    text("job", 150, true);
    text("zone", 150);
    text("qualification", 150);
    date("qualificationUntil");
    choice("kind", ["own", "subcontractor"]);
    choice("entity", ["person", "team"]);
    number("teamSize", 10000, true);
    id("partnerId");
    id("projectId");
    if (
      result.teamSize < 1 ||
      (result.entity === "person" && result.teamSize !== 1)
    )
      fields.teamSize = "Személynél 1, csapatnál legalább 1 fő szükséges.";
    if (result.kind === "subcontractor" && !result.partnerId)
      fields.partnerId = "Válassz alvállalkozó céget.";
    if (result.kind === "own") result.partnerId = null;
    if (result.entity === "team" && result.kind !== "subcontractor")
      fields.entity = "Csapatot alvállalkozóhoz rögzíthetsz.";
    if (result.qualificationUntil && !result.qualification)
      fields.qualification = "Add meg a képesítés megnevezését.";
  } else if (kind === "partner") {
    text("trade", 150, true);
    text("contactPerson", 150);
    text("contractNumber", 80);
    date("contractStart");
    date("contractEnd");
    text("insuranceProvider", 150);
    date("insuranceUntil");
    number("insuranceLimit", 999999999999);
    choice("status", [
      "active",
      "preparation",
      "contract_pending",
      "suspended",
      "closed",
    ]);
    text("rating", 10);
    if (!["", "A+", "A", "B+", "B", "C"].includes(result.rating))
      fields.rating = "Érvénytelen minősítés.";
    number("deadlineRate", 100, false, true);
    number("safetyIndex", 10, false, true);
    if (
      result.contractStart &&
      result.contractEnd &&
      result.contractEnd < result.contractStart
    )
      fields.contractEnd = "A lejárat nem előzheti meg a kezdetet.";
  } else if (kind === "presence") {
    date("date", true);
    choice("status", ["onsite", "offsite", "leave"]);
    number("headcount", staff?.teamSize || 1, true);
    text("arrival", 5);
    text("departure", 5);
    text("notes", 1000);
    for (const key of ["arrival", "departure"])
      if (result[key] && !/^([01]\d|2[0-3]):[0-5]\d$/.test(result[key]))
        fields[key] = "Érvényes időpont szükséges.";
    if (result.status === "onsite") {
      if (!result.arrival) fields.arrival = "Add meg az érkezés időpontját.";
      if (result.departure)
        fields.departure = "Terepen lévő személynél nincs távozási idő.";
      if (!result.headcount)
        fields.headcount = "Legalább 1 jelenlévő szükséges.";
    } else if (result.headcount !== 0)
      fields.headcount = "Távollétnél a jelenlévő létszám 0.";
    if (
      result.departure &&
      (!result.arrival || result.departure < result.arrival)
    )
      fields.departure = "A távozás nem előzheti meg az érkezést.";
    if (result.status === "leave" && (result.arrival || result.departure))
      fields.arrival = "Szabadságnál nem rögzíthető belépési idő.";
  } else throw new AuthError("Ismeretlen adattípus.");
  if (Object.keys(fields).length)
    throw new AuthError("Ellenőrizd a megadott adatokat.", 400, fields);
  return result;
}

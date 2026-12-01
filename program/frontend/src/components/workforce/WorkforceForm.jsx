import { useState } from "react";
import { Save, Trash2 } from "lucide-react";
import Dialog from "../Dialog";
import { workforceApi } from "../../lib/api";
import { today } from "../../lib/projects";

export const staffKinds = { own: "Saját állomány", subcontractor: "Alvállalkozó" };
export const presenceStatuses = {
  onsite: "Terepen",
  offsite: "Távol / távozott",
  leave: "Szabadságon",
};
export const partnerStatuses = {
  active: "Aktív szerződés",
  preparation: "Előkészítés",
  contract_pending: "Szerződéskötés alatt",
  suspended: "Felfüggesztve",
  closed: "Lezárt",
};
const ratings = ["", "A+", "A", "B+", "B", "C"];
const nowTime = () =>
  new Intl.DateTimeFormat("hu-HU", {
    timeZone: "Europe/Budapest",
    hour: "2-digit",
    minute: "2-digit",
  }).format(new Date());

function initial(kind, record, date) {
  if (kind === "staff")
    return {
      name: "",
      job: "",
      kind: "own",
      entity: "person",
      teamSize: 1,
      partnerId: "",
      projectId: "",
      zone: "",
      phone: "",
      email: "",
      qualification: "",
      qualificationUntil: "",
      notes: "",
      ...record,
    };
  if (kind === "partner")
    return {
      name: "",
      trade: "",
      contactPerson: "",
      phone: "",
      email: "",
      status: "active",
      contractNumber: "",
      contractStart: "",
      contractEnd: "",
      insuranceProvider: "",
      insuranceUntil: "",
      rating: "",
      deadlineRate: "",
      safetyIndex: "",
      notes: "",
      ...record,
      insuranceLimit: record ? record.insuranceLimit / 1e6 : 0,
    };
  return {
    date,
    status: "onsite",
    headcount: record?.staff.teamSize || 1,
    arrival: nowTime(),
    departure: "",
    notes: "",
    ...record?.presence,
  };
}

export default function WorkforceForm({
  kind,
  record,
  date = today(),
  partners = [],
  projects = [],
  onClose,
  onSaved,
}) {
  const [values, setValues] = useState(() => initial(kind, record, date));
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [fields, setFields] = useState({});
  const set = (patch) => {
    setValues((current) => ({ ...current, ...patch }));
    setFields((current) => {
      const next = { ...current };
      for (const key of Object.keys(patch)) delete next[key];
      return next;
    });
  };
  const staff = kind === "presence" ? record.staff : null;
  // Keep dependent fields consistent with the server-side rules.
  function choose(key, value) {
    if (kind === "presence" && key === "status") {
      if (value === "onsite")
        return set({
          status: value,
          headcount: staff.teamSize,
          departure: "",
          arrival: values.arrival || nowTime(),
        });
      if (value === "leave")
        return set({ status: value, headcount: 0, arrival: "", departure: "" });
      return set({ status: value, headcount: 0 });
    }
    if (kind === "staff" && key === "kind" && value === "own")
      return set({ kind: value, entity: "person", teamSize: 1, partnerId: "" });
    if (kind === "staff" && key === "entity" && value === "person")
      return set({ entity: value, teamSize: 1 });
    set({ [key]: value });
  }

  function input(key, label, type = "text", props = {}) {
    const id = `wf-${key}`;
    return (
      <label className={`editor-field ${props.wide ? "field-span" : ""}`} key={key}>
        <span>{label}</span>
        <input
          id={id}
          type={type}
          value={values[key] ?? ""}
          onChange={(event) =>
            set({
              [key]:
                type === "number" && event.target.value !== ""
                  ? Number(event.target.value)
                  : event.target.value,
            })
          }
          aria-invalid={!!fields[key]}
          aria-describedby={fields[key] ? `${id}-error` : undefined}
          {...{ ...props, wide: undefined }}
        />
        {fields[key] && (
          <small id={`${id}-error`} className="field-error">
            {fields[key]}
          </small>
        )}
      </label>
    );
  }
  function select(key, label, options, props = {}) {
    const id = `wf-${key}`;
    return (
      <label className={`editor-field ${props.wide ? "field-span" : ""}`} key={key}>
        <span>{label}</span>
        <select
          id={id}
          value={values[key] ?? ""}
          onChange={(event) => choose(key, event.target.value)}
          aria-invalid={!!fields[key]}
          aria-describedby={fields[key] ? `${id}-error` : undefined}
          disabled={props.disabled}
        >
          {options.map(([value, text]) => (
            <option key={value} value={value}>
              {text}
            </option>
          ))}
        </select>
        {fields[key] && (
          <small id={`${id}-error`} className="field-error">
            {fields[key]}
          </small>
        )}
      </label>
    );
  }
  function notes(max) {
    return (
      <label className="editor-field field-span">
        <span>Megjegyzés</span>
        <textarea
          rows={3}
          maxLength={max}
          value={values.notes}
          onChange={(event) => set({ notes: event.target.value })}
          aria-invalid={!!fields.notes}
        />
        {fields.notes && <small className="field-error">{fields.notes}</small>}
      </label>
    );
  }

  async function submit(event) {
    event.preventDefault();
    if (busy) return;
    setBusy(true);
    setError("");
    setFields({});
    let path, method, body;
    if (kind === "staff") {
      body = { ...values, teamSize: Number(values.teamSize) };
      path = `/staff${record ? `/${record.id}` : ""}`;
    } else if (kind === "partner") {
      body = {
        ...values,
        insuranceLimit: Math.round(Number(values.insuranceLimit) * 1e8) / 100,
      };
      path = `/partners${record ? `/${record.id}` : ""}`;
    } else {
      body = { ...values, headcount: Number(values.headcount) };
      path = `/staff/${staff.id}/presence`;
    }
    method = kind === "presence" || record ? "PUT" : "POST";
    try {
      await workforceApi(path, { method, body: JSON.stringify(body) });
      onSaved(
        kind === "presence"
          ? "A napi jelenlét mentve."
          : record
            ? "Az adatlap frissítve."
            : kind === "staff"
              ? "Az új munkatárs felvéve."
              : "Az új partner felvéve.",
      );
    } catch (err) {
      setError(err.message);
      setFields(err.fields || {});
    } finally {
      setBusy(false);
    }
  }

  async function remove() {
    const label = kind === "staff" ? "munkatárs adatlapját" : "partnert";
    if (busy || !window.confirm(`Biztosan véglegesen törlöd ezt a ${label}? A művelet nem vonható vissza.`))
      return;
    setBusy(true);
    setError("");
    try {
      await workforceApi(`/${kind === "staff" ? "staff" : "partners"}/${record.id}`, {
        method: "DELETE",
      });
      onSaved(kind === "staff" ? "A munkatárs adatlapja törölve." : "A partner törölve.");
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  }

  const title =
    kind === "presence"
      ? `Napi jelenlét – ${staff.name}`
      : kind === "staff"
        ? record
          ? "Munkatárs adatlapja"
          : "Új munkatárs / csapat felvétele"
        : record
          ? "Partner adatlapja"
          : "Új alvállalkozó partner";

  return (
    <Dialog title={title} onClose={onClose} wide={kind !== "presence"}>
      <form onSubmit={submit} noValidate>
        <fieldset disabled={busy}>
          {kind === "staff" && (
            <div className="editor-grid">
              {input("name", "Név / csapat megnevezése", "text", { maxLength: 150, required: true })}
              {input("job", "Munkakör / szakma", "text", { maxLength: 150, required: true })}
              {select("kind", "Típus", Object.entries(staffKinds))}
              {select(
                "entity",
                "Nyilvántartás módja",
                [
                  ["person", "Egy személy"],
                  ["team", "Csapat (összevont létszám)"],
                ],
                { disabled: values.kind !== "subcontractor" },
              )}
              {values.kind === "subcontractor" &&
                select("partnerId", "Alvállalkozó cég", [
                  ["", partners.length ? "Válassz céget…" : "Előbb vegyél fel partnert"],
                  ...partners.map((partner) => [partner.id, partner.name]),
                ])}
              {values.entity === "team" &&
                values.kind === "subcontractor" &&
                input("teamSize", "Csapatlétszám (fő)", "number", { min: 1, max: 10000 })}
              {select("projectId", "Projekt", [
                ["", "Nincs hozzárendelve"],
                ...projects.map((project) => [project.id, project.name]),
              ])}
              {input("zone", "Helyszín / zóna", "text", { maxLength: 150 })}
              {input("phone", "Telefon", "tel", { maxLength: 40 })}
              {input("email", "E-mail", "email", { maxLength: 254 })}
              {input("qualification", "Képesítés / jogosultság", "text", { maxLength: 150 })}
              {input("qualificationUntil", "Érvényes eddig", "date", { min: "2000-01-01", max: "2100-12-31" })}
              {notes(5000)}
            </div>
          )}
          {kind === "partner" && (
            <div className="editor-grid">
              {input("name", "Cégnév", "text", { maxLength: 150, required: true })}
              {input("trade", "Szakterület", "text", { maxLength: 150, required: true })}
              {input("contactPerson", "Kapcsolattartó", "text", { maxLength: 150 })}
              {select("status", "Státusz", Object.entries(partnerStatuses))}
              {input("phone", "Telefon", "tel", { maxLength: 40 })}
              {input("email", "E-mail", "email", { maxLength: 254 })}
              {input("contractNumber", "Szerződésszám", "text", { maxLength: 80 })}
              {select("rating", "Minősítés", ratings.map((value) => [value, value || "Nincs minősítve"]))}
              {input("contractStart", "Szerződés kezdete", "date", { min: "2000-01-01", max: "2100-12-31" })}
              {input("contractEnd", "Szerződés lejárata", "date", { min: "2000-01-01", max: "2100-12-31" })}
              {input("insuranceProvider", "Felelősségbiztosító", "text", { maxLength: 150 })}
              {input("insuranceUntil", "Biztosítás érvényessége", "date", { min: "2000-01-01", max: "2100-12-31" })}
              {input("insuranceLimit", "Kötvénykeret (M Ft)", "number", { min: 0, max: 999999, step: "0.01" })}
              {input("deadlineRate", "Határidő-tartás (%)", "number", { min: 0, max: 100, step: "0.1" })}
              {input("safetyIndex", "Munkabiztonsági index (0–10)", "number", { min: 0, max: 10, step: "0.1" })}
              {notes(5000)}
            </div>
          )}
          {kind === "presence" && (
            <div className="editor-grid">
              <p className="editor-help field-span">
                {values.date} · {staff.entity === "team" ? `${staff.teamSize} fős csapat` : staff.job}
              </p>
              {select("status", "Napi státusz", Object.entries(presenceStatuses))}
              {input("headcount", "Jelenlévő létszám (fő)", "number", {
                min: 0,
                max: staff.teamSize,
                readOnly: staff.entity !== "team" || values.status !== "onsite",
              })}
              {values.status !== "leave" &&
                input("arrival", "Érkezés", "time")}
              {values.status === "offsite" &&
                input("departure", "Távozás", "time")}
              {notes(1000)}
            </div>
          )}
        </fieldset>
        {error && (
          <p className="form-error" role="alert">
            {error}
          </p>
        )}
        <div className="dialog-actions">
          {record && kind !== "presence" && (
            <button
              type="button"
              className="secondary-action danger-text download-note"
              disabled={busy}
              onClick={remove}
            >
              <Trash2 size={15} />
              Törlés
            </button>
          )}
          <button type="button" className="secondary-action" onClick={onClose}>
            Mégse
          </button>
          <button className="accent-button" disabled={busy}>
            <Save size={16} />
            {busy ? "Mentés…" : "Mentés"}
          </button>
        </div>
      </form>
    </Dialog>
  );
}


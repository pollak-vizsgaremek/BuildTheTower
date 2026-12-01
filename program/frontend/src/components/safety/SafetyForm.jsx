import { useState } from "react";
import { Save, Trash2 } from "lucide-react";
import Dialog from "../Dialog";
import { safetyApi } from "../../lib/api";
import { today } from "../../lib/projects";

export const safetyTypes = {
  incident: "Baleset",
  near_miss: "Majdnem baleset",
  hazard: "Veszélyforrás",
  inspection: "Munkavédelmi bejárás",
  training: "Oktatás / eligazítás",
};
export const safetySeverities = {
  low: "Alacsony",
  medium: "Közepes",
  high: "Magas",
  critical: "Kritikus",
};
export const safetyStatuses = {
  open: "Nyitott",
  in_progress: "Intézkedés folyamatban",
  closed: "Lezárva",
};

export default function SafetyForm({ record, type, projects, onClose, onSaved, canEdit = true }) {
  const [values, setValues] = useState(() => ({
    type: type || "hazard",
    title: "",
    description: "",
    date: today(),
    severity: type === "training" ? "low" : "medium",
    status: type === "training" ? "closed" : "open",
    responsible: "",
    participants: 0,
    ...record,
    projectId: record?.projectId || "",
    dueDate: record?.dueDate || "",
  }));
  const [busy, setBusy] = useState("");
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
  async function submit(event) {
    event.preventDefault();
    if (busy) return;
    setBusy("save");
    setError("");
    setFields({});
    try {
      await safetyApi(record ? `/${record.id}` : "", {
        method: record ? "PUT" : "POST",
        body: JSON.stringify({ ...values, participants: Number(values.participants) || 0 }),
      });
      onSaved(record ? "A munkavédelmi bejegyzés frissítve." : "A munkavédelmi bejegyzés rögzítve.");
    } catch (err) {
      setError(err.message);
      setFields(err.fields || {});
    } finally {
      setBusy("");
    }
  }
  async function remove() {
    if (busy || !window.confirm("Biztosan törlöd ezt a munkavédelmi bejegyzést?")) return;
    setBusy("delete");
    setError("");
    try {
      await safetyApi(`/${record.id}`, { method: "DELETE" });
      onSaved("A bejegyzés törölve.");
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy("");
    }
  }
  const select = (key, label, options) => (
    <label className="editor-field">
      <span>{label}</span>
      <select
        value={values[key]}
        onChange={(event) => set({ [key]: event.target.value })}
        aria-invalid={!!fields[key]}
      >
        {options.map(([value, text]) => (
          <option key={value} value={value}>
            {text}
          </option>
        ))}
      </select>
      {fields[key] && <small className="field-error">{fields[key]}</small>}
    </label>
  );
  const input = (key, label, typeName = "text", props = {}) => (
    <label className={`editor-field ${props.wide ? "field-span" : ""}`}>
      <span>{label}</span>
      <input
        type={typeName}
        value={values[key]}
        onChange={(event) =>
          set({ [key]: typeName === "number" ? Number(event.target.value) : event.target.value })
        }
        aria-invalid={!!fields[key]}
        aria-describedby={fields[key] ? `safety-${key}-error` : undefined}
        maxLength={props.maxLength}
        min={props.min}
        max={props.max}
      />
      {fields[key] && (
        <small id={`safety-${key}-error`} className="field-error">
          {fields[key]}
        </small>
      )}
    </label>
  );
  return (
    <Dialog
      title={record ? "Munkavédelmi bejegyzés" : `Új bejegyzés – ${safetyTypes[values.type]}`}
      onClose={onClose}
      wide
    >
      <form onSubmit={submit} noValidate>
        <fieldset disabled={!!busy || !canEdit}>
          <div className="editor-grid">
            {input("title", "Megnevezés", "text", { wide: true, maxLength: 200 })}
            {select("type", "Típus", Object.entries(safetyTypes))}
            {select("projectId", "Projekt / helyszín", [
              ["", "Minden helyszín"],
              ...projects.map((project) => [project.id, project.name]),
            ])}
            {input("date", "Esemény napja", "date", { min: "2000-01-01", max: "2100-12-31" })}
            {select("severity", "Súlyosság", Object.entries(safetySeverities))}
            {select("status", "Állapot", Object.entries(safetyStatuses))}
            {input("dueDate", "Intézkedési határidő", "date", { min: "2000-01-01", max: "2100-12-31" })}
            {input("responsible", "Felelős", "text", { maxLength: 150 })}
            {values.type === "training" &&
              input("participants", "Résztvevők (fő)", "number", { min: 0, max: 10000 })}
            <label className="editor-field field-span">
              <span>
                {values.type === "inspection"
                  ? "Megállapítások"
                  : values.type === "training"
                    ? "Oktatás témája"
                    : "Leírás és intézkedés"}
              </span>
              <textarea
                rows={4}
                maxLength={5000}
                value={values.description}
                onChange={(event) => set({ description: event.target.value })}
              />
              {fields.description && <small className="field-error">{fields.description}</small>}
            </label>
          </div>
        </fieldset>
        {error && (
          <p className="form-error" role="alert">
            {error}
          </p>
        )}
        <div className="dialog-actions">
          {record && canEdit && (
            <button type="button" className="secondary-action danger-text download-note" onClick={remove}>
              <Trash2 size={15} />
              {busy === "delete" ? "Törlés…" : "Törlés"}
            </button>
          )}
          <button type="button" className="secondary-action" onClick={onClose}>
            {canEdit ? "Mégse" : "Bezárás"}
          </button>
          {canEdit && (
            <button className="accent-button" disabled={!!busy}>
              <Save size={16} />
              {busy === "save" ? "Mentés…" : "Mentés"}
            </button>
          )}
        </div>
      </form>
    </Dialog>
  );
}

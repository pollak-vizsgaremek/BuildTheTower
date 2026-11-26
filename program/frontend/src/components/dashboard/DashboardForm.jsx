import { useState } from "react";
import { Save } from "lucide-react";
import Dialog from "../Dialog";
import { dashboardApi } from "../../lib/api";
export const entryTypes = {
  delivery: "Szállítás és átvétel",
  inspection: "Helyszíni ellenőrzés",
  safety: "Munkavédelem",
  note: "Általános bejegyzés",
};
const titles = {
  entry: "Új e-napló bejegyzés",
  inspection: "Helyszíni ellenőrzés indítása",
  task: "Teendő és jóváhagyás",
  attendance: "Napi létszám rögzítése",
  monthly: "Havi költségkeret és géppark",
};
const paths = {
  entry: "/entries",
  inspection: "/entries",
  task: "/tasks",
  attendance: "/attendance",
  monthly: "/monthly",
};

export default function DashboardForm({
  kind,
  record,
  date,
  projects,
  onClose,
  onSaved,
}) {
  const [values, setValues] = useState(() => ({
    title: "",
    description: "",
    projectId: "",
    date,
    dueDate: date,
    dueTime: "",
    cost: 0,
    priority: "normal",
    time: new Intl.DateTimeFormat("hu-HU", {
      timeZone: "Europe/Budapest",
      hour: "2-digit",
      minute: "2-digit",
    }).format(new Date()),
    type: kind === "inspection" ? "inspection" : "note",
    ownWorkers: 0,
    subcontractors: 0,
    month: date.slice(0, 7),
    budget: 0,
    spent: 0,
    equipmentTotal: 0,
    equipmentActive: 0,
    ...record,
    ...(record && kind === "monthly"
      ? { budget: record.budget / 1e6, spent: record.spent / 1e6 }
      : {}),
  }));
  const [error, setError] = useState("");
  const [fields, setFields] = useState({});
  const [busy, setBusy] = useState(false);
  const entry = kind === "entry" || kind === "inspection";
  function field(key, label, type = "text", props = {}) {
    return (
      <label className="editor-field" key={key}>
        <span>{label}</span>
        <input
          type={type}
          value={values[key]}
          onChange={(event) =>
            setValues({
              ...values,
              [key]:
                type === "number"
                  ? event.target.value === ""
                    ? ""
                    : Number(event.target.value)
                  : event.target.value,
            })
          }
          required
          aria-invalid={!!fields[key]}
          aria-describedby={fields[key] ? `error-${key}` : undefined}
          {...props}
        />
        {fields[key] && (
          <small id={`error-${key}`} className="field-error">
            {fields[key]}
          </small>
        )}
      </label>
    );
  }
  async function submit(event) {
    event.preventDefault();
    if (busy) return;
    setBusy(true);
    setError("");
    setFields({});
    const payload = {
      ...values,
      ...(kind === "monthly"
        ? { budget: values.budget * 1e6, spent: values.spent * 1e6 }
        : {}),
    };
    try {
      await dashboardApi(
        paths[kind] + (kind === "task" && record ? `/${record.id}` : ""),
        {
          method:
            ["attendance", "monthly"].includes(kind) ||
            (kind === "task" && record)
              ? "PUT"
              : "POST",
          body: JSON.stringify(payload),
        },
      );
      onSaved();
    } catch (err) {
      setError(err.message);
      setFields(err.fields || {});
    } finally {
      setBusy(false);
    }
  }
  return (
    <Dialog title={titles[kind]} onClose={onClose}>
      <form onSubmit={submit}>
        <fieldset className="dashboard-form-fields" disabled={busy}>
          {entry && (
            <p className="editor-help">
              Rögzítsd a helyszíni eseményt és a megállapításokat. A mentett
              naplóbejegyzés a kiválasztott nap összesítőjébe kerül.
            </p>
          )}
          <div className="editor-grid">
            {(entry || kind === "task") && (
              <>
                <label className="editor-field full-width">
                  <span>Projekt</span>
                  <select
                    value={values.projectId || ""}
                    onChange={(event) =>
                      setValues({ ...values, projectId: event.target.value })
                    }
                  >
                    <option value="">Minden helyszín</option>
                    {projects.map((project) => (
                      <option key={project.id} value={project.id}>
                        {project.name}
                      </option>
                    ))}
                  </select>
                  {fields.projectId && (
                    <small className="field-error">{fields.projectId}</small>
                  )}
                </label>
                {field("title", "Megnevezés", "text", { maxLength: 200 })}
                {entry ? (
                  <label className="editor-field">
                    <span>Bejegyzés típusa</span>
                    <select
                      value={values.type}
                      onChange={(event) =>
                        setValues({ ...values, type: event.target.value })
                      }
                    >
                      {Object.entries(entryTypes).map(([value, label]) => (
                        <option key={value} value={value}>
                          {label}
                        </option>
                      ))}
                    </select>
                  </label>
                ) : (
                  <label className="editor-field">
                    <span>Prioritás</span>
                    <select
                      value={values.priority}
                      onChange={(event) =>
                        setValues({ ...values, priority: event.target.value })
                      }
                    >
                      <option value="normal">Normál</option>
                      <option value="high">Fontos</option>
                      <option value="critical">Sürgős</option>
                    </select>
                  </label>
                )}
                {field(
                  entry ? "date" : "dueDate",
                  entry ? "Esemény dátuma" : "Határidő",
                  "date",
                  { min: "2000-01-01", max: "2100-12-31" },
                )}
                {field(
                  entry ? "time" : "dueTime",
                  entry ? "Időpont" : "Határidő időpontja (opcionális)",
                  "time",
                  { required: entry },
                )}
                {kind === "task" &&
                  field("cost", "Kapcsolódó összeg (Ft)", "number", {
                    min: 0,
                    max: 999999999999,
                    step: "0.01",
                  })}
                <label className="editor-field full-width">
                  <span>
                    {kind === "inspection"
                      ? "Ellenőrzés megállapításai"
                      : "Leírás"}
                  </span>
                  <textarea
                    rows={5}
                    maxLength={5000}
                    required={entry}
                    value={values.description}
                    onChange={(event) =>
                      setValues({ ...values, description: event.target.value })
                    }
                    aria-invalid={!!fields.description}
                  />
                  {fields.description && (
                    <small className="field-error">{fields.description}</small>
                  )}
                </label>
              </>
            )}
            {kind === "attendance" && (
              <>
                {field("date", "Létszám dátuma", "date", { readOnly: true })}
                <p className="editor-help">
                  A kiválasztott nap összes helyszínének jelentett létszáma.
                </p>
                {field("ownWorkers", "Saját állomány (fő)", "number", {
                  min: 0,
                  max: 100000,
                })}
                {field("subcontractors", "Alvállalkozók (fő)", "number", {
                  min: 0,
                  max: 100000,
                })}
              </>
            )}
            {kind === "monthly" && (
              <>
                {field("month", "Elszámolási hónap", "month", {
                  readOnly: true,
                })}
                <p className="editor-help">
                  A kiválasztott hónap munkaterületi összesítése, millió Ft-ban.
                </p>
                {field("budget", "Havi keret (M Ft)", "number", {
                  min: 0,
                  max: 999999.999999,
                  step: "0.000001",
                })}
                {field("spent", "Felhasznált összeg (M Ft)", "number", {
                  min: 0,
                  max: 999999.999999,
                  step: "0.000001",
                })}
                {field("equipmentTotal", "Összes munkagép (db)", "number", {
                  min: 0,
                  max: 100000,
                })}
                {field("equipmentActive", "Aktív munkagépek (db)", "number", {
                  min: 0,
                  max: 100000,
                })}
              </>
            )}
          </div>
        </fieldset>
        {error && (
          <p className="form-error" role="alert">
            {error}
          </p>
        )}
        <div className="dialog-actions">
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

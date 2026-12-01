import { useRef, useState } from "react";
import { FileUp, Save, UploadCloud } from "lucide-react";
import Dialog from "../Dialog";
import { documentsApi } from "../../lib/api";

export const MAX_UPLOAD_BYTES = 15 * 1024 * 1024;
export const ACCEPTED = ".pdf,.png,.jpg,.jpeg,.webp,.dwg,.dxf,.docx,.xlsx,.txt,.zip";
export const documentCategories = {
  architecture: "Építészet & Tartószerkezet",
  mechanical: "Gépészet & Villamosság",
  permit: "Hatósági engedélyek",
  report: "Jegyzőkönyvek",
  photo: "Helyszíni fotók",
  other: "Egyéb dokumentumok",
};
export const documentStatuses = {
  approved: "Jóváhagyva",
  revision: "Módosítás alatt",
  pending: "Jóváhagyásra vár",
  official: "Hivatalos okirat",
  signed: "Digitálisan aláírva",
};
export const fileSize = (bytes) =>
  bytes >= 1024 * 1024
    ? `${(bytes / 1024 / 1024).toLocaleString("hu-HU", { maximumFractionDigits: 1 })} MB`
    : `${Math.max(1, Math.round(bytes / 1024)).toLocaleString("hu-HU")} kB`;
const guessCategory = (name) =>
  /\.(png|jpe?g|webp)$/i.test(name)
    ? "photo"
    : /\.(dwg|dxf)$/i.test(name)
      ? "architecture"
      : "other";

export default function DocumentForm({ record, projects, folders = [], defaults = {}, onClose, onSaved }) {
  const [values, setValues] = useState(() => ({
    title: "",
    category: "other",
    status: "pending",
    version: "",
    author: "",
    notes: "",
    ...defaults,
    ...record,
    projectId: record?.projectId || defaults.projectId || "",
    folderId: record?.folderId || defaults.folderId || "",
  }));
  const [file, setFile] = useState(null);
  const [dragging, setDragging] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [fields, setFields] = useState({});
  const inputRef = useRef(null);
  const set = (patch) => {
    setValues((current) => ({ ...current, ...patch }));
    setFields((current) => {
      const next = { ...current };
      for (const key of Object.keys(patch)) delete next[key];
      return next;
    });
  };

  function pick(selected) {
    if (!selected) return;
    setFields((current) => ({ ...current, file: "" }));
    if (selected.size > MAX_UPLOAD_BYTES) {
      setFile(null);
      setFields((current) => ({ ...current, file: "A fájl legfeljebb 15 MB lehet." }));
      return;
    }
    setFile(selected);
    set({
      title: values.title || selected.name.replace(/\.[^.]+$/, ""),
      ...(values.category === "other" && !record
        ? { category: guessCategory(selected.name) }
        : {}),
    });
  }

  async function submit(event) {
    event.preventDefault();
    if (busy) return;
    if (!record && !file) {
      setFields({ file: "Válassz feltöltendő fájlt." });
      return;
    }
    setBusy(true);
    setError("");
    setFields({});
    try {
      if (record) {
        await documentsApi(`/${record.id}`, {
          method: "PUT",
          body: JSON.stringify(values),
        });
      } else {
        // Notes may be long, so they travel in a follow-up JSON request
        // instead of the size-limited metadata header.
        const { notes, ...meta } = values;
        const { record: created } = await documentsApi("", {
          method: "POST",
          headers: {
            "Content-Type": "application/octet-stream",
            "X-Document-Meta": encodeURIComponent(
              JSON.stringify({ ...meta, notes: "", fileName: file.name }),
            ),
          },
          body: file,
          signal: AbortSignal.timeout(180000),
        });
        if (notes.trim())
          await documentsApi(`/${created.id}`, {
            method: "PUT",
            body: JSON.stringify({ ...values, notes }),
          });
      }
      onSaved(record ? "A dokumentum adatai frissítve." : "A fájl feltöltve.");
    } catch (err) {
      setError(
        err.name === "TimeoutError"
          ? "A feltöltés túl sokáig tartott. Ellenőrizd a kapcsolatot, majd próbáld újra."
          : err.message,
      );
      setFields(err.fields || {});
    } finally {
      setBusy(false);
    }
  }

  const selectField = (key, label, options) => (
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
  const textField = (key, label, max, props = {}) => (
    <label className={`editor-field ${props.wide ? "field-span" : ""}`}>
      <span>{label}</span>
      <input
        value={values[key]}
        maxLength={max}
        onChange={(event) => set({ [key]: event.target.value })}
        aria-invalid={!!fields[key]}
        aria-describedby={fields[key] ? `doc-${key}-error` : undefined}
        required={props.required}
      />
      {fields[key] && (
        <small id={`doc-${key}-error`} className="field-error">
          {fields[key]}
        </small>
      )}
    </label>
  );

  return (
    <Dialog
      title={record ? "Dokumentum adatai" : "Fájl feltöltése"}
      onClose={onClose}
      wide
    >
      <form onSubmit={submit} noValidate>
        <fieldset disabled={busy}>
          {!record && (
            <div
              className={`drop-zone ${dragging ? "dragging" : ""} ${fields.file ? "has-error" : ""}`}
              onDragOver={(event) => {
                event.preventDefault();
                setDragging(true);
              }}
              onDragLeave={() => setDragging(false)}
              onDrop={(event) => {
                event.preventDefault();
                setDragging(false);
                pick(event.dataTransfer.files[0]);
              }}
            >
              <UploadCloud size={34} />
              {file ? (
                <p>
                  <strong>{file.name}</strong>
                  <small>{fileSize(file.size)}</small>
                </p>
              ) : (
                <p>
                  <strong>Húzd ide a fájlt, vagy tallózd be</strong>
                  <small>PDF, kép, DWG/DXF, DOCX, XLSX, TXT, ZIP · max. 15 MB</small>
                </p>
              )}
              <button
                type="button"
                className="secondary-action"
                onClick={() => inputRef.current.click()}
              >
                <FileUp size={15} />
                {file ? "Másik fájl" : "Tallózás"}
              </button>
              <input
                ref={inputRef}
                type="file"
                accept={ACCEPTED}
                className="sr-only"
                aria-label="Feltöltendő fájl"
                aria-invalid={!!fields.file}
                aria-describedby={fields.file ? "doc-file-error" : undefined}
                onChange={(event) => pick(event.target.files[0])}
              />
            </div>
          )}
          {fields.file && (
            <p id="doc-file-error" className="field-error" role="alert">
              {fields.file}
            </p>
          )}
          <div className="editor-grid">
            {textField("title", "Megnevezés", 200, { wide: true, required: true })}
            {selectField("category", "Kategória / mappa", Object.entries(documentCategories))}
            {selectField("status", "Státusz", Object.entries(documentStatuses))}
            {selectField("projectId", "Projekt", [
              ["", "Általános (nincs projekthez kötve)"],
              ...projects.map((project) => [project.id, project.name]),
            ])}
            {selectField("folderId", "Saját mappa", [
              ["", "Nincs mappában"],
              ...folders.map((folder) => [folder.id, folder.name]),
            ])}
            {textField("version", "Verzió / revízió", 20)}
            {textField("author", "Készítette / kiállító", 150)}
            <label className="editor-field field-span">
              <span>Megjegyzés</span>
              <textarea
                rows={3}
                maxLength={5000}
                value={values.notes}
                onChange={(event) => set({ notes: event.target.value })}
              />
              {fields.notes && <small className="field-error">{fields.notes}</small>}
            </label>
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
            {record ? <Save size={16} /> : <UploadCloud size={16} />}
            {busy ? (record ? "Mentés…" : "Feltöltés…") : record ? "Mentés" : "Feltöltés"}
          </button>
        </div>
      </form>
    </Dialog>
  );
}

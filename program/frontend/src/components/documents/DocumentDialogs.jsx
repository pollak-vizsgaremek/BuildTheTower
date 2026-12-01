import { useEffect, useRef, useState } from "react";
import { Download, FileUp, FolderPlus, Save, Trash2, UploadCloud } from "lucide-react";
import Dialog from "../Dialog";
import { documentsApi, saveBlob } from "../../lib/api";
import { fullDate } from "../../lib/projects";
import { ACCEPTED, MAX_UPLOAD_BYTES, fileSize } from "./DocumentForm";

export function VersionUpload({ record, onClose, onSaved }) {
  const [file, setFile] = useState(null);
  const [version, setVersion] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const inputRef = useRef(null);
  async function submit(event) {
    event.preventDefault();
    if (busy) return;
    if (!file) return setError("Válassz feltöltendő fájlt.");
    if (file.size > MAX_UPLOAD_BYTES) return setError("A fájl legfeljebb 15 MB lehet.");
    setBusy(true);
    setError("");
    try {
      await documentsApi(`/${record.id}/file`, {
        method: "PUT",
        headers: {
          "Content-Type": "application/octet-stream",
          "X-Document-Meta": encodeURIComponent(JSON.stringify({ fileName: file.name, version })),
        },
        body: file,
        signal: AbortSignal.timeout(180000),
      });
      onSaved(`Új verzió feltöltve (${record.revision + 1}. revízió).`);
    } catch (err) {
      setError(err.fields?.file || err.message);
    } finally {
      setBusy(false);
    }
  }
  return (
    <Dialog title={`Új verzió – ${record.title}`} onClose={onClose}>
      <form onSubmit={submit} noValidate>
        <fieldset disabled={busy}>
          <p className="dialog-intro">
            A jelenlegi fájl ({record.fileName}, {record.revision}. revízió) a verziótörténetbe
            kerül, és onnan később is letölthető.
            {(record.status === "approved" || record.status === "signed") &&
              " A dokumentum státusza „Jóváhagyásra vár” lesz."}
          </p>
          <div className="drop-zone">
            <UploadCloud size={30} />
            <p>
              <strong>{file ? file.name : "Válaszd ki az új fájlt"}</strong>
              <small>{file ? fileSize(file.size) : "max. 15 MB"}</small>
            </p>
            <button type="button" className="secondary-action" onClick={() => inputRef.current.click()}>
              <FileUp size={15} />
              Tallózás
            </button>
            <input
              ref={inputRef}
              type="file"
              accept={ACCEPTED}
              className="sr-only"
              aria-label="Új verzió fájlja"
              onChange={(event) => {
                setFile(event.target.files[0] || null);
                setError("");
              }}
            />
          </div>
          <div className="editor-grid">
            <label className="editor-field">
              <span>Új verziójelölés (opcionális)</span>
              <input
                value={version}
                maxLength={20}
                placeholder={record.version ? `pl. a „${record.version}” utáni` : "pl. Rev05"}
                onChange={(event) => setVersion(event.target.value)}
              />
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
            <UploadCloud size={16} />
            {busy ? "Feltöltés…" : "Új verzió feltöltése"}
          </button>
        </div>
      </form>
    </Dialog>
  );
}

export function RevisionHistory({ record, onClose }) {
  const [revisions, setRevisions] = useState(null);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(null);
  useEffect(() => {
    const controller = new AbortController();
    documentsApi(`/${record.id}/revisions`, { signal: controller.signal })
      .then((data) => setRevisions(data.revisions))
      .catch((err) => err.name !== "AbortError" && setError(err.message));
    return () => controller.abort();
  }, [record.id]);
  async function download(revision, fileName) {
    setBusy(revision);
    setError("");
    try {
      const query = revision === record.revision ? "" : `?revision=${revision}`;
      saveBlob(await documentsApi(`/${record.id}/file${query}`, { responseType: "blob" }), fileName);
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(null);
    }
  }
  const rows = [
    {
      revision: record.revision,
      fileName: record.fileName,
      size: record.size,
      version: record.version,
      createdAt: record.updatedAt,
      current: true,
    },
    ...(revisions || []),
  ];
  return (
    <Dialog title={`Verziótörténet – ${record.title}`} onClose={onClose} wide>
      {error && (
        <p className="form-error" role="alert">
          {error}
        </p>
      )}
      {!revisions && !error ? (
        <p className="inline-empty">Betöltés…</p>
      ) : (
        <ul className="revision-list">
          {rows.map((row) => (
            <li key={row.revision}>
              <span className={`revision-badge ${row.current ? "current" : ""}`}>
                {row.revision}.
              </span>
              <span className="revision-main">
                <b>
                  {row.fileName}
                  {row.current && <em className="mini-tag">AKTUÁLIS</em>}
                </b>
                <small>
                  {[row.version, fileSize(row.size), fullDate(row.createdAt.slice(0, 10))]
                    .filter(Boolean)
                    .join(" • ")}
                </small>
              </span>
              <button
                className="secondary-action"
                disabled={busy !== null}
                onClick={() => download(row.revision, row.fileName)}
              >
                <Download size={15} />
                {busy === row.revision ? "Letöltés…" : "Letöltés"}
              </button>
            </li>
          ))}
        </ul>
      )}
      {revisions?.length === 0 && (
        <p className="dialog-intro">
          Még nincs korábbi verzió. Az „Új verzió” gombbal cserélheted a fájlt; a régi itt marad.
        </p>
      )}
    </Dialog>
  );
}

export function FolderDialog({ folder, onClose, onSaved }) {
  const [name, setName] = useState(folder?.name || "");
  const [busy, setBusy] = useState("");
  const [error, setError] = useState("");
  async function submit(event) {
    event.preventDefault();
    if (busy) return;
    setBusy("save");
    setError("");
    try {
      await documentsApi(folder ? `/folders/${folder.id}` : "/folders", {
        method: folder ? "PUT" : "POST",
        body: JSON.stringify({ name }),
      });
      onSaved(folder ? "A mappa átnevezve." : "A mappa létrehozva.");
    } catch (err) {
      setError(err.fields?.name || err.message);
    } finally {
      setBusy("");
    }
  }
  async function remove() {
    if (!window.confirm(`Törlöd a(z) „${folder.name}” mappát? A benne lévő dokumentumok megmaradnak.`))
      return;
    setBusy("delete");
    setError("");
    try {
      await documentsApi(`/folders/${folder.id}`, { method: "DELETE" });
      onSaved("A mappa törölve, a dokumentumok megmaradtak.", true);
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy("");
    }
  }
  return (
    <Dialog title={folder ? "Mappa szerkesztése" : "Új mappa"} onClose={onClose}>
      <form onSubmit={submit} noValidate>
        <div className="editor-grid">
          <label className="editor-field field-span">
            <span>Mappa neve</span>
            <input
              autoFocus
              value={name}
              maxLength={80}
              placeholder="pl. 05_Kivitelezői_Nyilatkozatok"
              onChange={(event) => setName(event.target.value)}
              aria-invalid={!!error}
            />
          </label>
        </div>
        {error && (
          <p className="form-error" role="alert">
            {error}
          </p>
        )}
        <div className="dialog-actions">
          {folder && (
            <button
              type="button"
              className="secondary-action danger-text download-note"
              disabled={!!busy}
              onClick={remove}
            >
              <Trash2 size={15} />
              Mappa törlése
            </button>
          )}
          <button type="button" className="secondary-action" onClick={onClose}>
            Mégse
          </button>
          <button className="accent-button" disabled={!!busy}>
            {folder ? <Save size={16} /> : <FolderPlus size={16} />}
            {busy === "save" ? "Mentés…" : folder ? "Mentés" : "Létrehozás"}
          </button>
        </div>
      </form>
    </Dialog>
  );
}

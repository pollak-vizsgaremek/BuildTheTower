import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useNavigate } from "react-router";
import {
  FolderOpen,
  Folder,
  FolderInput,
  FolderPlus,
  Images,
  FileText,
  FileImage,
  FileArchive,
  FileSpreadsheet,
  DraftingCompass,
  Fan,
  BadgeCheck,
  ClipboardCheck,
  Eye,
  Download,
  Pencil,
  Trash2,
  UploadCloud,
  RefreshCw,
  Search,
  X,
  History,
  FileUp,
  Database,
  Settings2,
} from "lucide-react";
import { useAuth } from "../auth/AuthContext";
import { useWorkspace } from "../workspace/WorkspaceContext";
import WorkspaceShell from "../components/WorkspaceShell";
import Dialog from "../components/Dialog";
import ProjectForm from "../components/projects/ProjectForm";
import MilestoneForm from "../components/projects/MilestoneForm";
import DocumentForm, {
  documentCategories,
  documentStatuses,
  fileSize,
} from "../components/documents/DocumentForm";
import {
  FolderDialog,
  RevisionHistory,
  VersionUpload,
} from "../components/documents/DocumentDialogs";
import { documentsApi, saveBlob } from "../lib/api";
import { flattenMilestones, fullDate, normalized } from "../lib/projects";
import "./projects.css";
import "./dashboard.css";
import "./modules.css";

const previewable = { pdf: "pdf", png: "image", jpg: "image", jpeg: "image", webp: "image", txt: "text" };
const previewTypes = {
  pdf: "application/pdf",
  png: "image/png",
  jpg: "image/jpeg",
  jpeg: "image/jpeg",
  webp: "image/webp",
  txt: "text/plain",
};
const categoryIcons = {
  architecture: DraftingCompass,
  mechanical: Fan,
  permit: BadgeCheck,
  report: ClipboardCheck,
  photo: Images,
  other: FileText,
};
function FileIcon({ document }) {
  const Icon =
    document.category !== "other"
      ? categoryIcons[document.category]
      : ["png", "jpg", "jpeg", "webp"].includes(document.extension)
        ? FileImage
        : document.extension === "zip"
          ? FileArchive
          : document.extension === "xlsx"
            ? FileSpreadsheet
            : FileText;
  return (
    <span className={`file-icon ${document.status}`} aria-hidden="true">
      <Icon size={20} />
    </span>
  );
}

export default function Dokumentumok() {
  const { reload } = useAuth();
  const { canEdit } = useWorkspace();
  const navigate = useNavigate();
  const [data, setData] = useState({ documents: [], folders: [], projects: [] });
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [query, setQuery] = useState("");
  // Exactly one of category / folder narrows the list at a time.
  const [category, setCategory] = useState("all");
  const [folder, setFolder] = useState("all");
  const [project, setProject] = useState("all");
  const [dialog, setDialog] = useState(null);
  const [preview, setPreview] = useState(null);
  const [notice, setNotice] = useState("");
  const [busy, setBusy] = useState("");
  const sequenceRef = useRef(0);

  const load = useCallback(
    async (signal, quiet = false) => {
      const sequence = ++sequenceRef.current;
      if (!quiet) setLoading(true);
      try {
        const result = await documentsApi("", { signal });
        if (sequence !== sequenceRef.current) return;
        setData(result);
        setError("");
      } catch (err) {
        if (err.name === "AbortError" || sequence !== sequenceRef.current) return;
        if (err.status === 401) {
          await reload();
          navigate("/login", { replace: true });
        } else setError(err.message);
      } finally {
        if (!signal?.aborted && sequence === sequenceRef.current) setLoading(false);
      }
    },
    [reload, navigate],
  );
  useEffect(() => {
    const controller = new AbortController();
    load(controller.signal);
    return () => controller.abort();
  }, [load]);
  useEffect(() => {
    if (!notice) return;
    const timer = setTimeout(() => setNotice(""), 6000);
    return () => clearTimeout(timer);
  }, [notice]);
  useEffect(() => () => preview && URL.revokeObjectURL(preview.url), [preview]);

  const { documents, folders, projects } = data;
  const projectName = (id) => projects.find((item) => item.id === id)?.name;
  const folderName = (id) => folders.find((item) => item.id === id)?.name;
  const inProject = useMemo(
    () =>
      documents.filter(
        (item) =>
          project === "all" || (project === "none" ? !item.projectId : item.projectId === project),
      ),
    [documents, project],
  );
  const visible = useMemo(() => {
    const words = normalized(query.trim()).split(/\s+/).filter(Boolean);
    return inProject.filter((item) => {
      if (category !== "all" && item.category !== category) return false;
      if (folder !== "all" && item.folderId !== folder) return false;
      const haystack = normalized(
        [
          item.title,
          item.fileName,
          item.author,
          item.version,
          item.notes,
          documentCategories[item.category],
          projects.find((p) => p.id === item.projectId)?.name,
          folders.find((f) => f.id === item.folderId)?.name,
        ].join(" "),
      );
      return words.every((word) => haystack.includes(word));
    });
  }, [inProject, projects, folders, query, category, folder]);
  const stats = (items) => ({
    count: items.length,
    size: items.reduce((sum, item) => sum + item.size, 0),
  });
  const categoryCards = Object.keys(documentCategories).map((key) => ({
    key,
    ...stats(inProject.filter((item) => item.category === key)),
  }));
  const folderCards = folders.map((item) => ({
    ...item,
    ...stats(inProject.filter((doc) => doc.folderId === item.id)),
  }));
  const pending = flattenMilestones(projects).filter((item) => item.status !== "completed");
  const selectedProject = project !== "all" && project !== "none" ? projectName(project) : null;
  const heading =
    folder !== "all"
      ? folderName(folder)
      : category !== "all"
        ? documentCategories[category]
        : "Legfrissebb tervek és dokumentumok";
  const pickCategory = (key) => {
    setFolder("all");
    setCategory(category === key ? "all" : key);
  };
  const pickFolder = (id) => {
    setCategory("all");
    setFolder(folder === id ? "all" : id);
  };

  function saved(message = "A változtatások sikeresen mentve.", folderRemoved = false) {
    setDialog(null);
    setNotice(message);
    if (folderRemoved) setFolder("all");
    load(undefined, true);
  }
  async function run(key, action) {
    if (busy) return;
    setBusy(key);
    setError("");
    try {
      await action();
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy("");
    }
  }
  const download = (item) =>
    run(`download-${item.id}`, async () => {
      saveBlob(await documentsApi(`/${item.id}/file`, { responseType: "blob" }), item.fileName);
    });
  const open = (item) =>
    run(`preview-${item.id}`, async () => {
      const blob = await documentsApi(`/${item.id}/file?inline=1`, { responseType: "blob" });
      const kind = previewable[item.extension];
      setPreview({
        item,
        kind,
        text: kind === "text" ? await blob.text() : "",
        url: URL.createObjectURL(new Blob([blob], { type: previewTypes[item.extension] })),
      });
    });
  const remove = (item) =>
    run(`delete-${item.id}`, async () => {
      await documentsApi(`/${item.id}`, { method: "DELETE" });
      setDialog(null);
      setNotice("A dokumentum törölve.");
      await load(undefined, true);
    });
  const importSamples = () =>
    run("samples", async () => {
      setData(await documentsApi("/samples", { method: "POST", body: "{}" }));
      setNotice("A jelölt bemutatódokumentumok betöltve.");
    });

  return (
    <WorkspaceShell
      searchPlaceholder="Keresés tervrajzokban, engedélyekben, jegyzőkönyvekben…"
      search={query}
      onSearch={setQuery}
      onNewProject={() => setDialog({ type: "project" })}
      onNewMilestone={() => setDialog({ type: "milestone" })}
      onMilestone={(milestone) => setDialog({ type: "milestone", milestone })}
      notifications={pending}
      activeCount={projects.filter((item) => item.status === "active").length}
      hasProjects={projects.length > 0}
      extraActions={[
        { label: "Fájl feltöltése", onClick: () => setDialog({ type: "upload" }) },
        { label: "Új mappa", onClick: () => setDialog({ type: "folder" }) },
      ]}
    >
      <main className="module-page">
        <header className="module-heading">
          <div>
            <p className="page-eyebrow">
              <FolderInput size={14} /> KÖZPONTI TERV- ÉS DOKUMENTUMTÁR
            </p>
            <h1>Tervrajzok & Dokumentumok</h1>
            <p className="page-subtitle">
              {selectedProject ? <strong>{selectedProject} · </strong> : null}
              Kiviteli tervek, hatósági engedélyek, jegyzőkönyvek és helyszíni fotók
            </p>
          </div>
          <div className="module-heading-actions">
            <label className="project-picker">
              <span>Projekt</span>
              <select value={project} onChange={(event) => setProject(event.target.value)}>
                <option value="all">Minden projekt</option>
                <option value="none">Általános dokumentumok</option>
                {projects.map((item) => (
                  <option key={item.id} value={item.id}>
                    {item.name}
                  </option>
                ))}
              </select>
            </label>
            {canEdit && (
              <>
                <button className="secondary-action" onClick={() => setDialog({ type: "folder" })}>
                  <FolderPlus size={17} />
                  Új mappa
                </button>
                <button className="accent-button" onClick={() => setDialog({ type: "upload" })}>
                  <UploadCloud size={17} />
                  Fájl feltöltése
                </button>
              </>
            )}
          </div>
        </header>

        {notice && (
          <div className="project-toast" role="status">
            {notice}
            <button className="icon-button" aria-label="Értesítés bezárása" onClick={() => setNotice("")}>
              <X size={16} />
            </button>
          </div>
        )}
        {error && (
          <div className="dashboard-error" role="alert">
            {error}
            <button className="secondary-action" onClick={() => load()}>
              Újrapróbálás
            </button>
          </div>
        )}

        {loading ? (
          <div className="projects-empty panel" role="status">
            <RefreshCw size={28} className="loading-icon" />
            <h2>Dokumentumtár betöltése…</h2>
          </div>
        ) : (
          <>
            {(documents.some((item) => item.isDemo) || data.canImportSamples) && (
              <div className="dashboard-demo">
                <span>
                  <Database size={15} />
                  {data.canImportSamples
                    ? "Még üres a dokumentumtár. Tölts fel fájlt, vagy próbáld ki a bemutatót."
                    : "A dokumentumtár jelölt bemutatódokumentumokat tartalmaz."}
                </span>
                {data.canImportSamples && canEdit && (
                  <button disabled={!!busy} onClick={importSamples}>
                    {busy === "samples" ? "Betöltés…" : "Mintaadatok betöltése"}
                  </button>
                )}
              </div>
            )}
            <div className="panel module-filters">
              <label className="local-search">
                <Search size={16} />
                <input
                  aria-label="Gyorskeresés a dokumentumokban"
                  value={query}
                  onChange={(event) => setQuery(event.target.value)}
                  placeholder="Gyorskeresés a dokumentumokban…"
                />
              </label>
            </div>

            <p className="module-caption">KATEGÓRIÁK · {inProject.length} fájl összesen</p>
            <div className="folder-grid">
              {categoryCards.map((card) => {
                const Icon = card.key === "photo" ? Images : Folder;
                return (
                  <button
                    key={card.key}
                    className={`panel folder-card ${category === card.key ? "selected" : ""}`}
                    aria-pressed={category === card.key}
                    onClick={() => pickCategory(card.key)}
                  >
                    <span className="folder-icon">
                      <Icon size={20} />
                    </span>
                    <span>
                      <strong>{documentCategories[card.key]}</strong>
                      <small>
                        {card.count} fájl{card.count ? ` · ${fileSize(card.size)}` : ""}
                      </small>
                    </span>
                  </button>
                );
              })}
            </div>

            <p className="module-caption">SAJÁT MAPPÁK · {folders.length} db</p>
            <div className="folder-grid">
              {folderCards.map((card) => (
                <div
                  key={card.id}
                  className={`panel folder-card custom ${folder === card.id ? "selected" : ""}`}
                >
                  <button
                    className="folder-pick"
                    aria-pressed={folder === card.id}
                    onClick={() => pickFolder(card.id)}
                  >
                    <span className="folder-icon blue">
                      <FolderOpen size={20} />
                    </span>
                    <span>
                      <strong>{card.name}</strong>
                      <small>
                        {card.count} fájl{card.count ? ` · ${fileSize(card.size)}` : ""}
                      </small>
                    </span>
                  </button>
                  {canEdit && (
                    <button
                      className="icon-button"
                      aria-label={`${card.name} mappa szerkesztése`}
                      onClick={() => setDialog({ type: "folder", record: card })}
                    >
                      <Settings2 size={16} />
                    </button>
                  )}
                </div>
              ))}
              {canEdit && (
                <button className="folder-card new-folder" onClick={() => setDialog({ type: "folder" })}>
                  <FolderPlus size={20} />
                  Új mappa létrehozása
                </button>
              )}
              {!canEdit && !folders.length && <p className="inline-empty">Nincs saját mappa.</p>}
            </div>

            <section className="panel document-panel">
              <header className="module-panel-heading">
                <div className="section-title">
                  <FileText size={18} />
                  <h2>{heading}</h2>
                </div>
                <div className="row-actions">
                  {(category !== "all" || folder !== "all") && (
                    <button
                      className="table-action"
                      onClick={() => {
                        setCategory("all");
                        setFolder("all");
                      }}
                    >
                      <X size={13} />
                      Összes fájl
                    </button>
                  )}
                  <span className="module-count">Összesen: {visible.length} fájl</span>
                </div>
              </header>
              {visible.length ? (
                <ul className="document-list">
                  {visible.map((item) => (
                    <li key={item.id}>
                      <FileIcon document={item} />
                      <div className="document-main">
                        <div className="document-title">
                          <strong title={item.fileName}>{item.title}</strong>
                          <span className={`doc-status ${item.status}`}>
                            {documentStatuses[item.status]}
                          </span>
                          {item.version && <span className="project-code">{item.version}</span>}
                          {item.revision > 1 && (
                            <span className="project-code">{item.revision}. revízió</span>
                          )}
                          {item.isDemo && <em className="mini-tag demo">MINTA</em>}
                        </div>
                        <p>
                          {[
                            documentCategories[item.category],
                            folderName(item.folderId) && `Mappa: ${folderName(item.folderId)}`,
                            projectName(item.projectId),
                            item.author,
                            `Módosítva: ${fullDate(item.updatedAt.slice(0, 10))}`,
                            fileSize(item.size),
                            item.extension.toUpperCase(),
                          ]
                            .filter(Boolean)
                            .join(" • ")}
                        </p>
                      </div>
                      <div className="document-actions">
                        {previewable[item.extension] && (
                          <button className="secondary-action" disabled={!!busy} onClick={() => open(item)}>
                            <Eye size={15} />
                            {busy === `preview-${item.id}` ? "Megnyitás…" : "Megtekintés"}
                          </button>
                        )}
                        <button className="accent-button" disabled={!!busy} onClick={() => download(item)}>
                          <Download size={15} />
                          {busy === `download-${item.id}` ? "Letöltés…" : "Letöltés"}
                        </button>
                        <button
                          className="icon-button"
                          aria-label={`${item.title} verziótörténete`}
                          title="Verziótörténet"
                          onClick={() => setDialog({ type: "history", record: item })}
                        >
                          <History size={16} />
                        </button>
                        {canEdit && (
                          <>
                            <button
                              className="icon-button"
                              aria-label={`${item.title} új verziója`}
                              title="Új verzió feltöltése"
                              onClick={() => setDialog({ type: "version", record: item })}
                            >
                              <FileUp size={16} />
                            </button>
                            <button
                              className="icon-button"
                              aria-label={`${item.title} adatainak szerkesztése`}
                              title="Adatok szerkesztése"
                              onClick={() => setDialog({ type: "edit", record: item })}
                            >
                              <Pencil size={16} />
                            </button>
                            <button
                              className="icon-button danger"
                              aria-label={`${item.title} törlése`}
                              title="Törlés"
                              onClick={() => setDialog({ type: "delete", record: item })}
                            >
                              <Trash2 size={16} />
                            </button>
                          </>
                        )}
                      </div>
                    </li>
                  ))}
                </ul>
              ) : (
                <div className="dashboard-empty">
                  <FolderOpen size={30} />
                  <p>
                    {documents.length
                      ? "Nincs a szűrésnek megfelelő dokumentum."
                      : "Még üres a dokumentumtár. Töltsd fel az első tervrajzot vagy engedélyt."}
                  </p>
                  {canEdit && (
                    <button className="secondary-action" onClick={() => setDialog({ type: "upload" })}>
                      <UploadCloud size={15} />
                      Fájl feltöltése
                    </button>
                  )}
                </div>
              )}
            </section>
          </>
        )}
      </main>

      {(dialog?.type === "upload" || dialog?.type === "edit") && (
        <DocumentForm
          record={dialog.record}
          projects={projects}
          folders={folders}
          defaults={{
            ...(category !== "all" ? { category } : {}),
            ...(folder !== "all" ? { folderId: folder } : {}),
            ...(selectedProject ? { projectId: project } : {}),
          }}
          onClose={() => setDialog(null)}
          onSaved={saved}
        />
      )}
      {dialog?.type === "version" && (
        <VersionUpload record={dialog.record} onClose={() => setDialog(null)} onSaved={saved} />
      )}
      {dialog?.type === "history" && (
        <RevisionHistory record={dialog.record} onClose={() => setDialog(null)} />
      )}
      {dialog?.type === "folder" && (
        <FolderDialog folder={dialog.record} onClose={() => setDialog(null)} onSaved={saved} />
      )}
      {dialog?.type === "delete" && (
        <Dialog title="Dokumentum törlése" onClose={() => setDialog(null)}>
          <div className="info-copy">
            <p>
              Biztosan törlöd a(z) <strong>{dialog.record.title}</strong> dokumentumot és minden
              korábbi verzióját? A művelet nem vonható vissza.
            </p>
          </div>
          <div className="dialog-actions">
            <button className="secondary-action" onClick={() => setDialog(null)}>
              Mégse
            </button>
            <button
              className="accent-button danger"
              disabled={!!busy}
              onClick={() => remove(dialog.record)}
            >
              <Trash2 size={16} />
              {busy ? "Törlés…" : "Végleges törlés"}
            </button>
          </div>
        </Dialog>
      )}
      {preview && (
        <Dialog title={preview.item.title} onClose={() => setPreview(null)} wide>
          <div className={`document-preview ${preview.kind}`}>
            {preview.kind === "image" && <img src={preview.url} alt={preview.item.title} />}
            {preview.kind === "pdf" && <iframe src={preview.url} title={preview.item.title} />}
            {preview.kind === "text" && <pre>{preview.text}</pre>}
          </div>
          <div className="dialog-actions">
            <span className="download-note">{preview.item.fileName}</span>
            <button className="accent-button" onClick={() => download(preview.item)}>
              <Download size={15} />
              Letöltés
            </button>
          </div>
        </Dialog>
      )}
      {dialog?.type === "project" && (
        <ProjectForm onClose={() => setDialog(null)} onSaved={() => saved()} />
      )}
      {dialog?.type === "milestone" && (
        <MilestoneForm
          projects={projects}
          milestone={dialog.milestone}
          onClose={() => setDialog(null)}
          onSaved={() => saved()}
        />
      )}
    </WorkspaceShell>
  );
}

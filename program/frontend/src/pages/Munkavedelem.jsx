import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useNavigate } from "react-router";
import {
  ShieldCheck,
  ShieldAlert,
  AlertTriangle,
  CalendarCheck,
  GraduationCap,
  Siren,
  ClipboardCheck,
  TriangleAlert,
  Plus,
  RefreshCw,
  Database,
  X,
  Search,
  BadgeCheck,
  UserRound,
  Building2,
} from "lucide-react";
import { useAuth } from "../auth/AuthContext";
import { useWorkspace } from "../workspace/WorkspaceContext";
import WorkspaceShell from "../components/WorkspaceShell";
import SafetyForm, {
  safetySeverities,
  safetyStatuses,
  safetyTypes,
} from "../components/safety/SafetyForm";
import { safetyApi } from "../lib/api";
import { flattenMilestones, fullDate, normalized } from "../lib/projects";
import "./projects.css";
import "./dashboard.css";
import "./modules.css";

const typeIcons = {
  incident: Siren,
  near_miss: TriangleAlert,
  hazard: AlertTriangle,
  inspection: ClipboardCheck,
  training: GraduationCap,
};
const daysBetween = (from, to) =>
  Math.round((new Date(`${to}T12:00:00Z`) - new Date(`${from}T12:00:00Z`)) / 86400000);

export default function Munkavedelem() {
  const { reload } = useAuth();
  const { canEdit } = useWorkspace();
  const navigate = useNavigate();
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [query, setQuery] = useState("");
  const [type, setType] = useState("all");
  const [status, setStatus] = useState("active");
  const [dialog, setDialog] = useState(null);
  const [notice, setNotice] = useState("");
  const [busy, setBusy] = useState(false);
  const sequenceRef = useRef(0);

  const load = useCallback(
    async (signal, quiet = false) => {
      const sequence = ++sequenceRef.current;
      if (!quiet) setLoading(true);
      try {
        const result = await safetyApi("", { signal });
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

  const records = useMemo(() => data?.records || [], [data]);
  const projects = data?.projects || [];
  const today = data?.today;
  const projectName = (id) => projects.find((item) => item.id === id)?.name;
  const lastIncident = records.find((item) => item.type === "incident");
  const openHazards = records.filter((item) => item.type === "hazard" && item.status !== "closed");
  const overdue = records.filter(
    (item) => item.status !== "closed" && item.dueDate && item.dueDate < today,
  );
  const recentTraining = records.filter(
    (item) => item.type === "training" && today && daysBetween(item.date, today) <= 30,
  );
  const trained = recentTraining.reduce((sum, item) => sum + item.participants, 0);
  const visible = useMemo(() => {
    const words = normalized(query.trim()).split(/\s+/).filter(Boolean);
    return records.filter((item) => {
      if (type !== "all" && item.type !== type) return false;
      if (status === "active" && item.status === "closed") return false;
      if (status === "closed" && item.status !== "closed") return false;
      const haystack = normalized(`${item.title} ${item.description} ${item.responsible}`);
      return words.every((word) => haystack.includes(word));
    });
  }, [records, query, type, status]);
  const pending = flattenMilestones(projects).filter((item) => item.status !== "completed");

  function saved(message) {
    setDialog(null);
    setNotice(message);
    load(undefined, true);
  }
  async function importSamples() {
    setBusy(true);
    setError("");
    try {
      setData(await safetyApi("/samples", { method: "POST", body: "{}" }));
      setNotice("A jelölt bemutatóadatok betöltve.");
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  }
  const create = (kind) => setDialog({ type: kind });

  return (
    <WorkspaceShell
      searchPlaceholder="Keresés veszélyforrásokban, bejárásokban, oktatásokban…"
      search={query}
      onSearch={setQuery}
      notifications={pending}
      activeCount={projects.filter((item) => item.status === "active").length}
      extraActions={Object.entries(safetyTypes).map(([key, label]) => ({
        label,
        onClick: () => create(key),
      }))}
    >
      <main className="module-page">
        <header className="module-heading">
          <div>
            <p className="page-eyebrow">
              IRÁNYÍTÁS <span>•</span> MUNKAVÉDELEM & EGÉSZSÉGVÉDELEM
            </p>
            <h1>Munkavédelem (HSE)</h1>
            <p className="page-subtitle">
              Balesetek, majdnem balesetek, veszélyforrások, bejárások és oktatások egy helyen
            </p>
          </div>
          {canEdit && (
            <div className="module-heading-actions">
              <button className="secondary-action" onClick={() => create("near_miss")}>
                <TriangleAlert size={16} />
                Majdnem baleset
              </button>
              <button className="secondary-action" onClick={() => create("inspection")}>
                <ClipboardCheck size={16} />
                Bejárás rögzítése
              </button>
              <button className="accent-button" onClick={() => create("hazard")}>
                <Plus size={17} />
                Veszélyforrás bejelentése
              </button>
            </div>
          )}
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

        {loading || !data ? (
          <div className="projects-empty panel" role="status">
            <RefreshCw size={28} className="loading-icon" />
            <h2>Munkavédelmi napló betöltése…</h2>
          </div>
        ) : (
          <>
            {(records.some((item) => item.isDemo) || data.canImportSamples) && (
              <div className="dashboard-demo">
                <span>
                  <Database size={15} />
                  {data.canImportSamples
                    ? "Még üres a munkavédelmi napló. Rögzítsd az első bejegyzést, vagy próbáld ki a bemutatót."
                    : "A napló jelölt bemutatóadatokat tartalmaz."}
                </span>
                {data.canImportSamples && canEdit && (
                  <button disabled={busy} onClick={importSamples}>
                    {busy ? "Betöltés…" : "Mintaadatok betöltése"}
                  </button>
                )}
              </div>
            )}

            <div className="kpi-grid four">
              <section className="panel kpi-card accent-green">
                <div>
                  <p className="metric-caption">BALESETMENTES NAPOK</p>
                  <p className="kpi-value">
                    {lastIncident ? daysBetween(lastIncident.date, today) : "–"}
                    <small>nap</small>
                  </p>
                  <p className="kpi-note">
                    {lastIncident
                      ? `Utolsó baleset: ${fullDate(lastIncident.date)}`
                      : "Nincs rögzített baleset"}
                  </p>
                </div>
                <span className="kpi-icon">
                  <ShieldCheck size={22} />
                </span>
              </section>
              <section className="panel kpi-card accent-red">
                <div>
                  <p className="metric-caption">NYITOTT VESZÉLYFORRÁS</p>
                  <p className="kpi-value">
                    {openHazards.length}
                    <small>
                      {openHazards.filter((item) => item.severity === "critical").length} kritikus
                    </small>
                  </p>
                  <p className="kpi-note">Intézkedésre váró bejelentések</p>
                </div>
                <span className="kpi-icon">
                  <ShieldAlert size={22} />
                </span>
              </section>
              <section className="panel kpi-card accent-orange">
                <div>
                  <p className="metric-caption">LEJÁRT INTÉZKEDÉS</p>
                  <p className="kpi-value">
                    {overdue.length}
                    <small>tétel</small>
                  </p>
                  <p className="kpi-note">Határidőn túli, nem lezárt tételek</p>
                </div>
                <span className="kpi-icon">
                  <CalendarCheck size={22} />
                </span>
              </section>
              <section className="panel kpi-card accent-blue">
                <div>
                  <p className="metric-caption">OKTATÁS · 30 NAP</p>
                  <p className="kpi-value">
                    {trained}
                    <small>fő</small>
                  </p>
                  <p className="kpi-note">{recentTraining.length} oktatás / eligazítás</p>
                </div>
                <span className="kpi-icon">
                  <GraduationCap size={22} />
                </span>
              </section>
            </div>

            <div className="panel module-filters">
              <label className="local-search">
                <Search size={16} />
                <input
                  aria-label="Keresés a munkavédelmi naplóban"
                  value={query}
                  onChange={(event) => setQuery(event.target.value)}
                  placeholder="Keresés megnevezés, leírás vagy felelős szerint…"
                />
              </label>
              <div className="segmented" role="group" aria-label="Állapot szűrő">
                {[
                  ["active", "Nyitott"],
                  ["closed", "Lezárt"],
                  ["all", "Mind"],
                ].map(([value, label]) => (
                  <button key={value} aria-pressed={status === value} onClick={() => setStatus(value)}>
                    {label}
                  </button>
                ))}
              </div>
              <label className="project-picker">
                <span>Típus</span>
                <select value={type} onChange={(event) => setType(event.target.value)}>
                  <option value="all">Minden típus</option>
                  {Object.entries(safetyTypes).map(([key, label]) => (
                    <option key={key} value={key}>
                      {label}
                    </option>
                  ))}
                </select>
              </label>
            </div>

            <div className="safety-layout">
              <section className="panel document-panel">
                <header className="module-panel-heading">
                  <div className="section-title">
                    <span className="title-marker" />
                    <h2>Munkavédelmi napló</h2>
                  </div>
                  <span className="module-count">{visible.length} bejegyzés</span>
                </header>
                {visible.length ? (
                  <ul className="document-list safety-list">
                    {visible.map((item) => {
                      const Icon = typeIcons[item.type];
                      const late = item.status !== "closed" && item.dueDate && item.dueDate < today;
                      return (
                        <li key={item.id}>
                          <span className={`file-icon severity-${item.severity}`} aria-hidden="true">
                            <Icon size={20} />
                          </span>
                          <button className="document-main row-button" onClick={() => setDialog({ record: item })}>
                            <span className="document-title">
                              <strong>{item.title}</strong>
                              <span className={`doc-status sev-${item.severity}`}>
                                {safetySeverities[item.severity]}
                              </span>
                              <span className={`doc-status st-${item.status}`}>
                                {safetyStatuses[item.status]}
                              </span>
                              {item.isDemo && <em className="mini-tag demo">MINTA</em>}
                            </span>
                            <span className="document-meta">
                              {[
                                safetyTypes[item.type],
                                fullDate(item.date),
                                projectName(item.projectId) || "Minden helyszín",
                                item.responsible && `Felelős: ${item.responsible}`,
                                item.type === "training" && `${item.participants} fő`,
                              ]
                                .filter(Boolean)
                                .join(" • ")}
                            </span>
                            {item.dueDate && item.status !== "closed" && (
                              <span className={`due-line ${late ? "overdue-text" : ""}`}>
                                Határidő: {fullDate(item.dueDate)}
                                {late && " – lejárt"}
                              </span>
                            )}
                          </button>
                        </li>
                      );
                    })}
                  </ul>
                ) : (
                  <div className="dashboard-empty">
                    <ShieldCheck size={30} />
                    <p>
                      {records.length
                        ? "Nincs a szűrésnek megfelelő bejegyzés."
                        : "Még nincs munkavédelmi bejegyzés."}
                    </p>
                    {canEdit && (
                      <button className="secondary-action" onClick={() => create("hazard")}>
                        <Plus size={15} />
                        Új bejegyzés
                      </button>
                    )}
                  </div>
                )}
              </section>

              <aside className="safety-side">
                <section className="panel side-card">
                  <h2>
                    <BadgeCheck size={18} /> Lejáró képesítések
                  </h2>
                  <p className="side-note">A Munkatársak nyilvántartásából, 30 napon belül</p>
                  {data.qualifications.length ? (
                    <ul>
                      {data.qualifications.map((item) => (
                        <li key={item.id}>
                          <UserRound size={15} />
                          <span>
                            <b>{item.name}</b>
                            <small>{item.qualification || item.job}</small>
                          </span>
                          <time className={item.until < today ? "overdue-text" : "warn-text"}>
                            {fullDate(item.until)}
                          </time>
                        </li>
                      ))}
                    </ul>
                  ) : (
                    <p className="inline-empty">Nincs lejáró képesítés.</p>
                  )}
                </section>
                <section className="panel side-card">
                  <h2>
                    <Building2 size={18} /> Partnerek biztosítása
                  </h2>
                  <p className="side-note">Aktív partnerek lejáró vagy hiányzó kötvénnyel</p>
                  {data.insurances.length ? (
                    <ul>
                      {data.insurances.map((item) => (
                        <li key={item.id}>
                          <Building2 size={15} />
                          <span>
                            <b>{item.name}</b>
                            <small>{item.provider || "Biztosító nincs megadva"}</small>
                          </span>
                          <time className={!item.until || item.until < today ? "overdue-text" : "warn-text"}>
                            {item.until ? fullDate(item.until) : "Hiányzik"}
                          </time>
                        </li>
                      ))}
                    </ul>
                  ) : (
                    <p className="inline-empty">Minden partner biztosítása érvényes.</p>
                  )}
                </section>
              </aside>
            </div>
          </>
        )}
      </main>
      {dialog && (
        <SafetyForm
          record={dialog.record}
          type={dialog.type}
          projects={projects}
          canEdit={canEdit}
          onClose={() => setDialog(null)}
          onSaved={saved}
        />
      )}
    </WorkspaceShell>
  );
}

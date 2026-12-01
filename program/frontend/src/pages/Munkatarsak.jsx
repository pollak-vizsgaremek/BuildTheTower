import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useNavigate } from "react-router";
import {
  UsersRound,
  HardHat,
  Handshake,
  Download,
  UserPlus,
  Building,
  Phone,
  Mail,
  CalendarClock,
  Pencil,
  Archive,
  ArchiveRestore,
  RefreshCw,
  Database,
  X,
  Send,
  ShieldCheck,
  AlertTriangle,
  ChevronLeft,
  ChevronRight,
  Search,
  ListChecks,
  CircleCheck,
} from "lucide-react";
import { useAuth } from "../auth/AuthContext";
import WorkspaceShell from "../components/WorkspaceShell";
import Dialog from "../components/Dialog";
import { useWorkspace } from "../workspace/WorkspaceContext";
import ProjectForm from "../components/projects/ProjectForm";
import MilestoneForm from "../components/projects/MilestoneForm";
import WorkforceForm, {
  partnerStatuses,
  staffKinds,
} from "../components/workforce/WorkforceForm";
import { saveBlob, workforceApi } from "../lib/api";
import {
  day,
  flattenMilestones,
  fullDate,
  normalized,
  today,
} from "../lib/projects";
import "./projects.css";
import "./dashboard.css";
import "./modules.css";

const PAGE_SIZE = 8;
const empty = { staff: [], partners: [], presence: [], projects: [] };
const initials = (name) =>
  name
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((part) => part[0])
    .join("")
    .toUpperCase();
const addDays = (value, days) => {
  const date = new Date(`${value}T12:00:00Z`);
  date.setUTCDate(date.getUTCDate() + days);
  return date.toISOString().slice(0, 10);
};

// Partner compliance checks for the audit overview.
function auditPartner(partner, today, soon) {
  const issues = [];
  const add = (level, text) => issues.push({ level, text });
  if (!partner.insuranceUntil) add("danger", "Nincs megadva felelősségbiztosítás");
  else if (partner.insuranceUntil < today) add("danger", `Biztosítás lejárt: ${fullDate(partner.insuranceUntil)}`);
  else if (partner.insuranceUntil <= soon) add("warning", `Biztosítás hamarosan lejár: ${fullDate(partner.insuranceUntil)}`);
  if (partner.contractEnd && partner.contractEnd < today) add("danger", `Szerződés lejárt: ${fullDate(partner.contractEnd)}`);
  else if (partner.contractEnd && partner.contractEnd <= soon) add("warning", `Szerződés hamarosan lejár: ${fullDate(partner.contractEnd)}`);
  if (!partner.contractNumber) add("warning", "Hiányzó szerződésszám");
  if (["B", "C"].includes(partner.rating)) add("warning", `Gyenge minősítés: ${partner.rating}`);
  if (!partner.rating) add("info", "Nincs minősítve");
  if (partner.deadlineRate != null && partner.deadlineRate < 90) add("warning", `Alacsony határidő-tartás: ${partner.deadlineRate}%`);
  if (partner.safetyIndex != null && partner.safetyIndex < 8) add("warning", `Alacsony munkabiztonsági index: ${partner.safetyIndex}`);
  if (!partner.phone && !partner.email) add("info", "Nincs elérhetőség");
  return issues;
}

function PresenceBadge({ presence }) {
  if (!presence)
    return <span className="presence-badge none">Nincs jelentés</span>;
  if (presence.status === "onsite")
    return (
      <span className="presence-badge onsite">
        <i /> Terepen · {presence.arrival}
      </span>
    );
  if (presence.status === "leave")
    return <span className="presence-badge leave">Szabadságon</span>;
  return (
    <span className="presence-badge offsite">
      Távol{presence.departure ? ` · ${presence.departure}-ig` : ""}
    </span>
  );
}

export default function Munkatarsak() {
  const { reload } = useAuth();
  const { canEdit } = useWorkspace();
  const navigate = useNavigate();
  const [data, setData] = useState(empty);
  const [date, setDate] = useState(today);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [query, setQuery] = useState("");
  const [filter, setFilter] = useState("all");
  const [showArchived, setShowArchived] = useState(false);
  const [page, setPage] = useState(1);
  const [dialog, setDialog] = useState(null);
  const [notice, setNotice] = useState("");
  const [busy, setBusy] = useState("");
  const sequenceRef = useRef(0);

  const load = useCallback(
    async (signal, quiet = false) => {
      const sequence = ++sequenceRef.current;
      if (!quiet) setLoading(true);
      try {
        const result = await workforceApi(`?date=${date}`, { signal });
        if (sequence !== sequenceRef.current) return;
        setData(result);
        setError("");
      } catch (err) {
        if (err.name === "AbortError" || sequence !== sequenceRef.current)
          return;
        if (err.status === 401) {
          await reload();
          navigate("/login", { replace: true });
        } else setError(err.message);
      } finally {
        if (!signal?.aborted && sequence === sequenceRef.current)
          setLoading(false);
      }
    },
    [date, reload, navigate],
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
  useEffect(() => setPage(1), [query, filter, showArchived]);

  const { staff, partners, presence, projects } = data;
  const partnerName = (id) => partners.find((item) => item.id === id)?.name;
  const projectName = (id) => projects.find((item) => item.id === id)?.name;
  const presenceOf = (id) => presence.find((item) => item.staffId === id);
  const activeStaff = staff.filter((item) => !item.archived);
  const totalHeadcount = activeStaff.reduce((sum, item) => sum + item.teamSize, 0);
  const onsite = presence
    .filter((item) => item.status === "onsite")
    .reduce((sum, item) => sum + item.headcount, 0);
  const ownCount = activeStaff.filter((item) => item.kind === "own").length;
  const subCount = activeStaff.length - ownCount;
  const activePartners = partners.filter((item) => item.status === "active");
  const soon = addDays(today(), 30);

  const rows = useMemo(() => {
    const words = normalized(query.trim()).split(/\s+/).filter(Boolean);
    return staff.filter((item) => {
      if (item.archived !== showArchived) return false;
      if (filter !== "all" && item.kind !== filter) return false;
      const haystack = normalized(
        [
          item.name,
          item.job,
          item.zone,
          item.qualification,
          partners.find((p) => p.id === item.partnerId)?.name,
          projects.find((p) => p.id === item.projectId)?.name,
        ].join(" "),
      );
      return words.every((word) => haystack.includes(word));
    });
  }, [staff, partners, projects, query, filter, showArchived]);
  const pages = Math.max(1, Math.ceil(rows.length / PAGE_SIZE));
  const visible = rows.slice((page - 1) * PAGE_SIZE, page * PAGE_SIZE);
  const visiblePartners = partners.filter((item) =>
    normalized(`${item.name} ${item.trade} ${item.contactPerson}`).includes(
      normalized(query.trim()),
    ),
  );
  const pending = flattenMilestones(projects).filter(
    (item) => item.status !== "completed",
  );
  const demo =
    staff.some((item) => item.isDemo) || partners.some((item) => item.isDemo);

  function saved(message = "A változtatások sikeresen mentve.") {
    setDialog(null);
    setNotice(message);
    load(undefined, true);
  }
  async function run(key, action, message) {
    if (busy) return;
    setBusy(key);
    setError("");
    try {
      await action();
      if (message) setNotice(message);
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy("");
    }
  }
  const archive = (item) =>
    run(
      item.id,
      async () => {
        await workforceApi(`/staff/${item.id}`, {
          method: "PATCH",
          body: JSON.stringify({ archived: !item.archived }),
        });
        await load(undefined, true);
      },
      item.archived ? "Az adatlap visszaállítva." : "Az adatlap archiválva.",
    );
  const exportFile = (format) =>
    run(format, async () => {
      const blob = await workforceApi(`/export/${format}?date=${date}`, {
        responseType: "blob",
      });
      saveBlob(blob, `jelenleti-iv-${date}.${format}`);
    });
  const publish = () =>
    run(
      "publish",
      () =>
        workforceApi("/publish-attendance", {
          method: "POST",
          body: JSON.stringify({ date }),
        }),
      "A napi létszám átkerült a vezérlőpult összesítőjébe.",
    );
  const importSamples = () =>
    run(
      "samples",
      async () => {
        setDate(today());
        setData(await workforceApi("/samples", { method: "POST", body: "{}" }));
      },
      "A jelölt bemutatóadatok betöltve.",
    );

  return (
    <WorkspaceShell
      searchPlaceholder="Keresés név, szakma, alvállalkozó cég vagy helyszín szerint…"
      search={query}
      onSearch={setQuery}
      onNewProject={() => setDialog({ type: "project" })}
      onNewMilestone={() => setDialog({ type: "milestone" })}
      onMilestone={(milestone) => setDialog({ type: "milestone", milestone })}
      notifications={pending}
      activeCount={projects.filter((item) => item.status === "active").length}
      workers={onsite}
      hasProjects={projects.length > 0}
      extraActions={[
        { label: "Új munkatárs / csapat", onClick: () => setDialog({ type: "staff" }) },
        { label: "Új alvállalkozó partner", onClick: () => setDialog({ type: "partner" }) },
      ]}
    >
      <main className="module-page">
        <header className="module-heading">
          <div>
            <p className="page-eyebrow">
              ERŐFORRÁS-GAZDÁLKODÁS <span>•</span> MUNKAERŐ & BIZTONSÁG
            </p>
            <h1>Munkatársak & Alvállalkozók</h1>
            <p className="page-subtitle">
              Saját állomány, szakipari partnerek, napi helyszíni jelenlét és
              jogosultságok
            </p>
          </div>
          <div className="module-heading-actions">
            <div className="split-actions">
              <button
                className="secondary-action"
                disabled={!!busy || !staff.length}
                onClick={() => exportFile("pdf")}
              >
                <Download size={16} />
                {busy === "pdf" ? "Exportálás…" : "Jelenléti ív (PDF)"}
              </button>
              <button
                className="secondary-action"
                disabled={!!busy || !staff.length}
                onClick={() => exportFile("xlsx")}
              >
                <Download size={16} />
                {busy === "xlsx" ? "Exportálás…" : "Excel"}
              </button>
            </div>
            {canEdit && (
              <button
                className="accent-button"
                onClick={() => setDialog({ type: "staff" })}
              >
                <UserPlus size={17} />
                Új munkatárs felvétele
              </button>
            )}
          </div>
        </header>

        <div className="module-toolbar">
          <label>
            Jelenléti nap
            <input
              type="date"
              min="2000-01-01"
              max="2100-12-31"
              value={date}
              onChange={(event) => {
                const value = event.target.value;
                if (value >= "2000-01-01" && value <= "2100-12-31") setDate(value);
              }}
            />
          </label>
          <button
            className="secondary-action"
            disabled={!!busy || !presence.length || !canEdit}
            onClick={publish}
            title="A terepen lévő létszámot a vezérlőpult napi összesítőjébe írja"
          >
            <Send size={15} />
            {busy === "publish" ? "Küldés…" : "Létszám a vezérlőpultra"}
          </button>
          <button
            className="icon-button"
            aria-label="Adatok frissítése"
            disabled={loading}
            onClick={() => load(undefined, true)}
          >
            <RefreshCw size={16} />
          </button>
        </div>

        {notice && (
          <div className="project-toast" role="status">
            {notice}
            <button
              className="icon-button"
              aria-label="Értesítés bezárása"
              onClick={() => setNotice("")}
            >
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
            <h2>Nyilvántartás betöltése…</h2>
          </div>
        ) : (
          <>
            {(demo || data.canImportSamples) && (
              <div className="dashboard-demo">
                <span>
                  <Database size={15} />
                  {demo
                    ? "A nyilvántartás jelölt bemutatóadatokat tartalmaz."
                    : "Még üres a nyilvántartás. Vegyél fel munkatársat, vagy próbáld ki a bemutatót."}
                </span>
                {data.canImportSamples && canEdit && (
                  <button disabled={!!busy} onClick={importSamples}>
                    {busy === "samples" ? "Betöltés…" : "Mintaadatok betöltése"}
                  </button>
                )}
              </div>
            )}

            <div className="kpi-grid">
              <section className="panel kpi-card accent-orange">
                <div>
                  <p className="metric-caption">ÖSSZES DOLGOZÓ</p>
                  <p className="kpi-value">
                    {totalHeadcount}
                    <small>fő</small>
                  </p>
                  <p className="kpi-note">
                    {ownCount} saját · {subCount} alvállalkozói bejegyzés
                  </p>
                </div>
                <span className="kpi-icon">
                  <UsersRound size={22} />
                </span>
              </section>
              <section className="panel kpi-card accent-green">
                <div>
                  <p className="metric-caption">TEREPEN · {day(date).toUpperCase()}</p>
                  <p className="kpi-value">
                    {onsite}
                    <small>
                      {totalHeadcount
                        ? `${Math.round((onsite / totalHeadcount) * 100)}% jelenlét`
                        : "fő"}
                    </small>
                  </p>
                  <p className="kpi-note">Kézzel rögzített napi jelenlét alapján</p>
                </div>
                <span className="kpi-icon">
                  <HardHat size={22} />
                </span>
              </section>
              <section className="panel kpi-card accent-blue">
                <div>
                  <p className="metric-caption">SZAKIPARI ALVÁLLALKOZÓK</p>
                  <p className="kpi-value">
                    {activePartners.length}
                    <small>aktív cég</small>
                  </p>
                  <p className="kpi-note">{partners.length} nyilvántartott partner</p>
                </div>
                <span className="kpi-icon">
                  <Handshake size={22} />
                </span>
              </section>
            </div>

            <div className="panel module-filters">
              <label className="local-search">
                <Search size={16} />
                <input
                  aria-label="Keresés a nyilvántartásban"
                  value={query}
                  onChange={(event) => setQuery(event.target.value)}
                  placeholder="Keresés név, szakma, cég vagy helyszín szerint…"
                />
              </label>
              <div className="segmented" role="group" aria-label="Típus szűrő">
                {[
                  ["all", `Mindenki (${activeStaff.length})`],
                  ["own", `Saját állomány (${ownCount})`],
                  ["subcontractor", `Alvállalkozók (${subCount})`],
                ].map(([value, label]) => (
                  <button
                    key={value}
                    aria-pressed={filter === value}
                    onClick={() => setFilter(value)}
                  >
                    {label}
                  </button>
                ))}
              </div>
              <label className="editor-check">
                <input
                  type="checkbox"
                  checked={showArchived}
                  onChange={(event) => setShowArchived(event.target.checked)}
                />
                Archiváltak
              </label>
            </div>

            <section className="panel module-table-panel">
              <header className="module-panel-heading">
                <div className="section-title">
                  <span className="title-marker" />
                  <h2>Nyilvántartott személyzet & csapatok</h2>
                </div>
                <span className="module-count">{rows.length} bejegyzés</span>
              </header>
              {visible.length ? (
                <div className="table-scroll">
                  <table className="data-table staff-table">
                    <thead>
                      <tr>
                        <th>Munkatárs / csapat</th>
                        <th>Típus & cég</th>
                        <th>Projekt / helyszín</th>
                        <th>Napi státusz</th>
                        <th>Elérhetőség</th>
                        <th>
                          <span className="sr-only">Műveletek</span>
                        </th>
                      </tr>
                    </thead>
                    <tbody>
                      {visible.map((item) => {
                        const expiring =
                          item.qualificationUntil && item.qualificationUntil <= soon;
                        return (
                          <tr key={item.id}>
                            <td>
                              <div className="person-cell">
                                <span
                                  className={`person-avatar ${item.entity === "team" ? "team" : item.kind}`}
                                  aria-hidden="true"
                                >
                                  {item.entity === "team" ? (
                                    <Building size={17} />
                                  ) : (
                                    initials(item.name)
                                  )}
                                </span>
                                <div>
                                  <strong>
                                    {item.name}
                                    {item.entity === "team" && (
                                      <em className="mini-tag">CSAPAT</em>
                                    )}
                                    {item.isDemo && <em className="mini-tag demo">MINTA</em>}
                                  </strong>
                                  <small>
                                    {item.entity === "team"
                                      ? `${item.teamSize} fős ${item.job.toLocaleLowerCase("hu")}`
                                      : item.job}
                                  </small>
                                </div>
                              </div>
                            </td>
                            <td>
                              <span className={`kind-badge ${item.kind}`}>
                                {staffKinds[item.kind]}
                              </span>
                              {item.partnerId && <small>{partnerName(item.partnerId)}</small>}
                            </td>
                            <td>
                              <strong>{projectName(item.projectId) || "–"}</strong>
                              <small>{item.zone}</small>
                            </td>
                            <td>
                              <button
                                className="presence-button"
                                disabled={item.archived || !canEdit}
                                onClick={() =>
                                  setDialog({
                                    type: "presence",
                                    record: { staff: item, presence: presenceOf(item.id) },
                                  })
                                }
                                aria-label={`Napi jelenlét: ${item.name}`}
                              >
                                <PresenceBadge presence={presenceOf(item.id)} />
                              </button>
                            </td>
                            <td>
                              {item.phone && (
                                <a className="contact-line" href={`tel:${item.phone}`}>
                                  <Phone size={14} />
                                  {item.phone}
                                </a>
                              )}
                              {item.email && (
                                <a className="contact-line" href={`mailto:${item.email}`}>
                                  <Mail size={14} />
                                  <span>{item.email}</span>
                                </a>
                              )}
                              {!item.phone && !item.email && <small>–</small>}
                            </td>
                            <td>
                              <div className="row-actions">
                                {expiring && (
                                  <span
                                    className={`renew-chip ${item.qualificationUntil < today() ? "expired" : ""}`}
                                    title={`${item.qualification}: ${fullDate(item.qualificationUntil)}`}
                                  >
                                    <AlertTriangle size={13} />
                                    {item.qualificationUntil < today() ? "Lejárt" : "Megújítás"}
                                  </span>
                                )}
                                {canEdit && (<>
                                <button
                                  className="icon-button"
                                  aria-label={`${item.name} szerkesztése`}
                                  title="Adatlap szerkesztése"
                                  onClick={() => setDialog({ type: "staff", record: item })}
                                >
                                  <Pencil size={16} />
                                </button>
                                <button
                                  className="icon-button"
                                  aria-label={`${item.name} ${item.archived ? "visszaállítása" : "archiválása"}`}
                                  title={item.archived ? "Visszaállítás" : "Archiválás"}
                                  disabled={!!busy}
                                  onClick={() => archive(item)}
                                >
                                  {item.archived ? <ArchiveRestore size={16} /> : <Archive size={16} />}
                                </button>
                                </>)}
                              </div>
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              ) : (
                <div className="dashboard-empty">
                  <UsersRound size={28} />
                  <p>
                    {query || filter !== "all"
                      ? "Nincs a szűrésnek megfelelő munkatárs."
                      : showArchived
                        ? "Nincs archivált adatlap."
                        : "Még nincs felvett munkatárs."}
                  </p>
                  {!showArchived && (
                    <button
                      className="secondary-action"
                      onClick={() => setDialog({ type: "staff" })}
                    >
                      <UserPlus size={15} />
                      Munkatárs felvétele
                    </button>
                  )}
                </div>
              )}
              {rows.length > PAGE_SIZE && (
                <footer className="pagination">
                  <span>
                    Mutatva: {(page - 1) * PAGE_SIZE + 1}–
                    {Math.min(page * PAGE_SIZE, rows.length)} / {rows.length}
                  </span>
                  <div>
                    <button
                      className="secondary-action"
                      disabled={page === 1}
                      onClick={() => setPage(page - 1)}
                      aria-label="Előző oldal"
                    >
                      <ChevronLeft size={15} />
                    </button>
                    {Array.from({ length: pages }, (_, index) => index + 1).map((number) => (
                      <button
                        key={number}
                        className={number === page ? "accent-button" : "secondary-action"}
                        aria-current={number === page ? "page" : undefined}
                        onClick={() => setPage(number)}
                      >
                        {number}
                      </button>
                    ))}
                    <button
                      className="secondary-action"
                      disabled={page === pages}
                      onClick={() => setPage(page + 1)}
                      aria-label="Következő oldal"
                    >
                      <ChevronRight size={15} />
                    </button>
                  </div>
                </footer>
              )}
            </section>

            <section className="partner-section">
              <header className="module-section-heading">
                <span className="kpi-icon">
                  <ShieldCheck size={20} />
                </span>
                <div>
                  <h2>Alvállalkozói szerződések & minősítések</h2>
                  <p>
                    Határidő-tartás, munkabiztonsági index és
                    felelősségbiztosítás állapota
                  </p>
                </div>
                <div className="split-actions">
                  <button
                    className="secondary-action"
                    disabled={!partners.length}
                    onClick={() => setDialog({ type: "audit" })}
                  >
                    <ListChecks size={15} />
                    Összes partner auditálása
                  </button>
                  {canEdit && (
                    <button
                      className="secondary-action"
                      onClick={() => setDialog({ type: "partner" })}
                    >
                      <Handshake size={15} />
                      Új partner
                    </button>
                  )}
                </div>
              </header>
              {visiblePartners.length ? (
                <div className="partner-grid">
                  {visiblePartners.map((partner) => {
                    const insured =
                      partner.insuranceUntil && partner.insuranceUntil >= today();
                    return (
                      <article className="panel partner-card" key={partner.id}>
                        <header>
                          <div>
                            <h3>{partner.name}</h3>
                            <p>{partner.trade}</p>
                          </div>
                          {partner.rating && (
                            <span className="rating-chip">{partner.rating} minősítés</span>
                          )}
                        </header>
                        <div className="partner-metric">
                          <span>Határidő-tartási ráta</span>
                          <b>
                            {partner.deadlineRate != null ? `${partner.deadlineRate}%` : "–"}
                          </b>
                        </div>
                        <div
                          className={`dashboard-bar ${partner.deadlineRate < 90 ? "warn" : ""}`}
                        >
                          <span style={{ width: `${partner.deadlineRate || 0}%` }} />
                        </div>
                        <dl>
                          <div>
                            <dt>Munkabiztonsági index</dt>
                            <dd>
                              {partner.safetyIndex != null ? `${partner.safetyIndex} / 10` : "–"}
                            </dd>
                          </div>
                          <div>
                            <dt>Felelősségbiztosítás</dt>
                            <dd className={insured ? "ok-text" : "overdue-text"}>
                              {partner.insuranceUntil
                                ? `${insured ? "Érvényes" : "Lejárt"}${partner.insuranceProvider ? ` (${partner.insuranceProvider})` : ""}`
                                : "Nincs megadva"}
                            </dd>
                          </div>
                          <div>
                            <dt>Státusz</dt>
                            <dd>{partnerStatuses[partner.status]}</dd>
                          </div>
                        </dl>
                        <footer>
                          <span>
                            <CalendarClock size={14} />
                            {partner.contractEnd
                              ? `Szerződés: ${fullDate(partner.contractEnd)}-ig`
                              : "Nincs szerződésdátum"}
                          </span>
                          <button
                            className="table-action"
                            disabled={!canEdit}
                            onClick={() => setDialog({ type: "partner", record: partner })}
                          >
                            <Pencil size={13} />
                            Részletek
                          </button>
                        </footer>
                      </article>
                    );
                  })}
                </div>
              ) : (
                <div className="panel dashboard-empty">
                  <Handshake size={28} />
                  <p>
                    {query ? "Nincs megfelelő partner." : "Még nincs nyilvántartott alvállalkozó partner."}
                  </p>
                </div>
              )}
            </section>
          </>
        )}
      </main>

      {["staff", "partner", "presence"].includes(dialog?.type) && (
        <WorkforceForm
          kind={dialog.type}
          record={dialog.record}
          date={date}
          partners={partners}
          projects={projects}
          onClose={() => setDialog(null)}
          onSaved={saved}
        />
      )}
      {dialog?.type === "audit" && (
        <Dialog title="Partnerauditálás" onClose={() => setDialog(null)} wide>
          {(() => {
            const audited = partners
              .map((partner) => ({ partner, issues: auditPartner(partner, today(), soon) }))
              .sort(
                (a, b) =>
                  b.issues.filter((i) => i.level === "danger").length -
                    a.issues.filter((i) => i.level === "danger").length ||
                  b.issues.length - a.issues.length,
              );
            const problems = audited.filter((item) => item.issues.some((i) => i.level !== "info"));
            return (
              <div className="audit-list">
                <p className="dialog-intro">
                  {partners.length} partner ellenőrizve · {problems.length} esetben van teendő. A
                  biztosítás és a szerződés 30 napon belüli lejárata már figyelmeztetést ad.
                </p>
                {audited.map(({ partner, issues }) => (
                  <article key={partner.id} className="audit-item">
                    <header>
                      <div>
                        <strong>{partner.name}</strong>
                        <small>
                          {partner.trade} · {partnerStatuses[partner.status]}
                        </small>
                      </div>
                      {canEdit && (
                        <button
                          className="table-action"
                          onClick={() => setDialog({ type: "partner", record: partner })}
                        >
                          <Pencil size={13} />
                          Javítás
                        </button>
                      )}
                    </header>
                    {issues.length ? (
                      <ul>
                        {issues.map((issue) => (
                          <li key={issue.text} className={issue.level}>
                            {issue.level === "info" ? <CircleCheck size={14} /> : <AlertTriangle size={14} />}
                            {issue.text}
                          </li>
                        ))}
                      </ul>
                    ) : (
                      <p className="ok-text audit-ok">
                        <CircleCheck size={14} /> Minden adat rendben
                      </p>
                    )}
                  </article>
                ))}
              </div>
            );
          })()}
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

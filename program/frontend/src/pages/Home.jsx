import { useCallback, useEffect, useRef, useState } from "react";
import { Link, useNavigate } from "react-router";
import {
  Building2,
  ClipboardCheck,
  NotebookPen,
  BadgeCheck,
  HardHat,
  Plus,
  Download,
  RefreshCw,
  Pencil,
  PieChart,
  Construction,
  ArrowUpRight,
  Database,
  X,
} from "lucide-react";
import { useAuth } from "../auth/AuthContext";
import WorkspaceShell from "../components/WorkspaceShell";
import Dialog from "../components/Dialog";
import DashboardForm, {
  entryTypes,
} from "../components/dashboard/DashboardForm";
import ProjectForm from "../components/projects/ProjectForm";
import MilestoneForm from "../components/projects/MilestoneForm";
import { ProjectDetails } from "../components/projects/ProjectViews";
import { dashboardApi } from "../lib/api";
import {
  today,
  day,
  normalized,
  money,
  flattenMilestones,
} from "../lib/projects";
import "./projects.css";
import "./dashboard.css";

const empty = {
  projects: [],
  entries: [],
  tasks: [],
  attendance: null,
  monthly: null,
};
const longDate = (date) =>
  new Intl.DateTimeFormat("hu-HU", { dateStyle: "full" }).format(
    new Date(`${date}T12:00:00`),
  );
function Bar({ value }) {
  return (
    <div className="dashboard-bar">
      <span style={{ width: `${Math.max(0, Math.min(100, value || 0))}%` }} />
    </div>
  );
}
export default function Home() {
  const { user, reload } = useAuth();
  const navigate = useNavigate();
  const [data, setData] = useState(empty);
  const [date, setDate] = useState(today);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [query, setQuery] = useState("");
  const [dialog, setDialog] = useState(null);
  const [notice, setNotice] = useState("");
  const [busy, setBusy] = useState("");
  const [pendingTask, setPendingTask] = useState(null);
  const [showCompleted, setShowCompleted] = useState(false);
  const [updated, setUpdated] = useState("");
  const loadSequence = useRef(0);
  const load = useCallback(
    async (signal, quiet = false) => {
      const sequence = ++loadSequence.current;
      if (!quiet) setLoading(true);
      try {
        const result = await dashboardApi(`?date=${date}`, { signal });
        if (sequence !== loadSequence.current) return;
        setData(result);
        setError("");
        setUpdated(
          new Date().toLocaleTimeString("hu-HU", {
            timeZone: "Europe/Budapest",
            hour: "2-digit",
            minute: "2-digit",
          }),
        );
      } catch (err) {
        if (err.name === "AbortError" || sequence !== loadSequence.current)
          return;
        if (err.status === 401) {
          await reload();
          navigate("/login", { replace: true });
        } else setError(err.message);
      } finally {
        if (!signal?.aborted && sequence === loadSequence.current)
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
    const timer = setInterval(() => {
      if (!document.hidden && !dialog && !busy) load(undefined, true);
    }, 60000);
    return () => clearInterval(timer);
  }, [load, dialog, busy]);
  useEffect(() => {
    if (notice) {
      const timer = setTimeout(() => setNotice(""), 6000);
      return () => clearTimeout(timer);
    }
  }, [notice]);
  const { projects, entries, tasks, attendance, monthly } = data;
  const active = projects.filter((project) => project.status === "active");
  const workforce = attendance
    ? attendance.ownWorkers + attendance.subcontractors
    : null;
  const search = (value) =>
    normalized(value).includes(normalized(query.trim()));
  const projectName = (id) =>
    projects.find((project) => project.id === id)?.name || "Minden helyszín";
  const featured = projects
    .filter((project) => project.status === "active" || project.featured)
    .sort(
      (a, b) =>
        Number(b.featured) - Number(a.featured) ||
        ["normal", "critical", "handover"].indexOf(a.health) -
          ["normal", "critical", "handover"].indexOf(b.health),
    )
    .filter((project) =>
      search(
        `${project.name} ${project.code} ${project.location} ${project.currentPhase}`,
      ),
    )
    .slice(0, 4);
  const visibleTasks = tasks
    .filter(
      (task) =>
        (showCompleted || !task.completed) &&
        search(
          `${task.title} ${task.description} ${projectName(task.projectId)}`,
        ),
    )
    .sort(
      (a, b) =>
        Number(a.completed) - Number(b.completed) ||
        a.dueDate.localeCompare(b.dueDate) ||
        ["critical", "high", "normal"].indexOf(a.priority) -
          ["critical", "high", "normal"].indexOf(b.priority),
    );
  const visibleEntries = entries.filter((entry) =>
    search(
      `${entry.title} ${entry.description} ${projectName(entry.projectId)}`,
    ),
  );
  const openTasks = tasks.filter((task) => !task.completed);
  const pending = flattenMilestones(projects).filter(
    (item) => item.status !== "completed",
  );
  const demo =
    projects.some((project) => project.isDemo) ||
    [...entries, ...tasks, attendance, monthly].some((item) => item?.isDemo);
  const spentPercent = monthly?.budget
    ? (monthly.spent / monthly.budget) * 100
    : null;
  const equipmentPercent = monthly?.equipmentTotal
    ? Math.round((monthly.equipmentActive / monthly.equipmentTotal) * 100)
    : null;
  const open = (type, record) => setDialog({ type, record });
  const newMilestone = (projectId) =>
    setDialog({ type: "milestone", projectId });
  const openMilestone = (milestone) =>
    setDialog({ type: "milestone", milestone });
  function saved() {
    setDialog(null);
    setNotice("A változtatások sikeresen mentve.");
    load(undefined, true);
  }
  async function toggleTask(task) {
    if (busy) return;
    setBusy(task.id);
    setPendingTask({ id: task.id, completed: !task.completed });
    setError("");
    try {
      await dashboardApi(`/tasks/${task.id}`, {
        method: "PATCH",
        body: JSON.stringify({ completed: !task.completed }),
      });
      await load(undefined, true);
      setNotice(
        task.completed ? "A teendő újra megnyitva." : "A teendő teljesítve.",
      );
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy("");
      setPendingTask(null);
    }
  }
  async function importSamples() {
    setBusy("samples");
    setError("");
    try {
      await dashboardApi("/samples", { method: "POST", body: "{}" });
      setDate(today());
      await load(undefined, true);
      setNotice("A jelölt bemutatóadatok betöltve.");
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy("");
    }
  }
  async function exportPdf() {
    setBusy("pdf");
    setError("");
    try {
      const blob = await dashboardApi(`/export.pdf?date=${date}`, {
        responseType: "blob",
      });
      const url = URL.createObjectURL(blob),
        anchor = document.createElement("a");
      anchor.href = url;
      anchor.download = `epitesi-naplo-${date}.pdf`;
      anchor.click();
      setTimeout(() => URL.revokeObjectURL(url), 10000);
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy("");
    }
  }
  return (
    <WorkspaceShell
      searchPlaceholder="Keresés projektekben, teendőkben, naplóbejegyzésekben…"
      search={query}
      onSearch={setQuery}
      onNewProject={() => open("project")}
      onNewMilestone={() => newMilestone()}
      onMilestone={openMilestone}
      notifications={pending}
      activeCount={active.length}
      workers={workforce ?? "–"}
      hasProjects={projects.length > 0}
      extraActions={[
        { label: "E-napló bejegyzés", onClick: () => open("entry") },
        { label: "Új teendő", onClick: () => open("task") },
      ]}
    >
      <main className="dashboard-page">
        <header className="dashboard-heading">
          <div>
            <p className="page-eyebrow">
              OPERATÍV IRÁNYÍTÓKÖZPONT <span>•</span> ÉLŐ MONITOR
            </p>
            <h1>Vezérlőpult</h1>
            <p className="page-subtitle">
              Üdvözlünk, <strong>{user.fullName || user.username}!</strong>{" "}
              Helyszíni összesítő: <strong>{longDate(date)}</strong>
            </p>
          </div>
          <div className="dashboard-heading-actions">
            <button
              className="secondary-action"
              onClick={() => open("inspection")}
            >
              <ClipboardCheck size={16} />
              Helyszíni ellenőrzés indítása
            </button>
            <button className="accent-button" onClick={() => open("entry")}>
              <NotebookPen size={16} />
              Új e-napló bejegyzés
            </button>
          </div>
        </header>
        <div className="dashboard-toolbar">
          <label>
            Összesítő napja{" "}
            <input
              aria-label="Összesítő napja"
              type="date"
              min="2000-01-01"
              max="2100-12-31"
              value={date}
              onChange={(event) => {
                if (
                  event.target.value >= "2000-01-01" &&
                  event.target.value <= "2100-12-31"
                )
                  setDate(event.target.value);
              }}
            />
          </label>
          <span>Frissítve: {updated || "–"} · percenként</span>
          <button
            className="icon-button"
            aria-label="Vezérlőpult frissítése"
            disabled={loading}
            onClick={() => load(undefined, true)}
          >
            <RefreshCw size={14} />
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
            <h2>Vezérlőpult betöltése…</h2>
          </div>
        ) : (
          <>
            {(demo || data.canImportSamples) && (
              <div className="dashboard-demo">
                <span>
                  <Database size={13} />
                  {demo
                    ? "A munkaterület jelölt bemutatóadatokat tartalmaz."
                    : "Még üres a munkaterületed. Hozz létre projektet, vagy próbáld ki a bemutatót."}
                </span>
                {data.canImportSamples && (
                  <button disabled={!!busy} onClick={importSamples}>
                    {busy === "samples" ? "Betöltés…" : "Mintaadatok betöltése"}
                  </button>
                )}
              </div>
            )}
            <div className="dashboard-stats">
              <section className="panel dashboard-stat">
                <div className="stat-top">
                  <div>
                    <p className="metric-caption">PROJEKTEK</p>
                    <h2>Aktív építkezések</h2>
                  </div>
                  <span className="dashboard-icon">
                    <Building2 size={22} />
                  </span>
                </div>
                <p className="metric-value">
                  {active.length}
                  <small>helyszín</small>
                </p>
                <div className="stat-bottom">
                  <span>
                    {
                      projects.filter(
                        (project) => project.status === "preparation",
                      ).length
                    }{" "}
                    előkészítés alatt
                  </span>
                  <Link to="/Projektek">
                    Projektek áttekintése <ArrowUpRight size={12} />
                  </Link>
                </div>
                <p className="stat-note">
                  A projektek aktuális státusza alapján
                </p>
              </section>
              <section className="panel dashboard-stat">
                <div className="stat-top">
                  <div>
                    <p className="metric-caption">MUNKAERŐ JELENLÉT</p>
                    <h2>Terepen lévő erők</h2>
                  </div>
                  <button
                    className="dashboard-icon"
                    aria-label="Napi létszám szerkesztése"
                    onClick={() => open("attendance", attendance)}
                  >
                    <HardHat size={22} />
                  </button>
                </div>
                <p className="metric-value">
                  {workforce ?? "–"}
                  <small>
                    {attendance ? "fő bejelentve" : "nincs napi jelentés"}
                  </small>
                </p>
                <div className="workforce-bar">
                  <span
                    style={{
                      width: `${workforce ? (attendance.ownWorkers / workforce) * 100 : 0}%`,
                    }}
                  />
                </div>
                <div className="stat-bottom">
                  <span>
                    <i className="legend-dot orange" />
                    {attendance?.ownWorkers ?? "–"} saját állomány
                  </span>
                  <span>
                    <i className="legend-dot" />
                    {attendance?.subcontractors ?? "–"} alvállalkozó
                  </span>
                </div>
              </section>
            </div>
            <div className="dashboard-columns">
              <div className="dashboard-main-column">
                <section className="panel dashboard-projects">
                  <header className="dashboard-panel-heading">
                    <div>
                      <h2>Kiemelt Projektek Aktuális Készültsége</h2>
                      <p>Aktuális készültség és helyszíni feladatok</p>
                    </div>
                    <span className="dashboard-chip">
                      Aktív helyszínek: {active.length} db
                    </span>
                  </header>
                  {featured.length ? (
                    <div className="dashboard-project-list">
                      {featured.map((project) => (
                        <button
                          className="dashboard-project-row"
                          key={project.id}
                          onClick={() => open("details", project)}
                        >
                          <span className="dashboard-icon">
                            <Building2 size={23} />
                          </span>
                          <span className="dashboard-project-name">
                            <strong>{project.name}</strong>
                            <small>{project.currentPhase}</small>
                            <span>
                              {project.workers} fő · Átadás:{" "}
                              {day(project.endDate)}
                            </span>
                          </span>
                          <span className="dashboard-project-progress">
                            <span className="project-progress-caption">
                              <span
                                className={`dashboard-health ${project.health}`}
                              >
                                <BadgeCheck size={11} />
                                {
                                  {
                                    normal: "Ütemterv szerint",
                                    critical: "Kritikus fázis",
                                    handover: "Befejezés előtt",
                                  }[project.health]
                                }
                              </span>
                              <b>{project.progress}%</b>
                            </span>
                            <Bar value={project.progress} />
                          </span>
                        </button>
                      ))}
                    </div>
                  ) : (
                    <div className="dashboard-empty">
                      <Building2 size={26} />
                      <p>
                        {query
                          ? "Nincs megfelelő projekt."
                          : "Még nincs aktív vagy kiemelt projekt."}
                      </p>
                      <button
                        className="secondary-action"
                        onClick={() => open("project")}
                      >
                        <Plus size={14} />
                        Új projekt
                      </button>
                    </div>
                  )}
                </section>
                <section className="panel dashboard-journal">
                  <header className="dashboard-panel-heading">
                    <div>
                      <h2>Építési Napló &amp; Helyszíni Események</h2>
                      <p>A kiválasztott nap belső helyszíni bejegyzései</p>
                    </div>
                    <button
                      className="dashboard-chip"
                      disabled={!!busy}
                      onClick={exportPdf}
                    >
                      <Download size={12} />
                      {busy === "pdf"
                        ? "Exportálás…"
                        : "Összes exportálása (PDF)"}
                    </button>
                  </header>
                  {visibleEntries.length ? (
                    <ol className="journal-timeline">
                      {visibleEntries.map((entry) => (
                        <li
                          className={`journal-event ${entry.type}`}
                          key={entry.id}
                        >
                          <span className="timeline-dot" />
                          <button onClick={() => open("entryDetails", entry)}>
                            <span className="journal-event-heading">
                              <time>{entry.time}</time>
                              <strong>{entry.title}</strong>
                              <span>· {projectName(entry.projectId)}</span>
                            </span>
                            <p>{entry.description}</p>
                            <small>
                              {entryTypes[entry.type]}
                              {entry.isDemo && " · Mintaadat"}
                            </small>
                          </button>
                        </li>
                      ))}
                    </ol>
                  ) : (
                    <div className="dashboard-empty">
                      <NotebookPen size={26} />
                      <p>
                        {query
                          ? "Nincs megfelelő naplóbejegyzés."
                          : "Ezen a napon még nincs naplóbejegyzés."}
                      </p>
                      <button
                        className="secondary-action"
                        onClick={() => open("entry")}
                      >
                        Bejegyzés rögzítése
                      </button>
                    </div>
                  )}
                </section>
              </div>
              <div className="dashboard-side-column">
                <section className="panel dashboard-tasks">
                  <header className="dashboard-panel-heading">
                    <h2>Sürgős teendők &amp; Jóváhagyások</h2>
                    <span className="task-count">{openTasks.length}</span>
                    <button
                      className="icon-button"
                      aria-label="Új teendő"
                      onClick={() => open("task")}
                    >
                      <Plus size={16} />
                    </button>
                  </header>
                  <div className="task-filter">
                    <label>
                      <input
                        type="checkbox"
                        checked={showCompleted}
                        onChange={(event) =>
                          setShowCompleted(event.target.checked)
                        }
                      />
                      Teljesítettek is
                    </label>
                  </div>
                  <div className="dashboard-task-list">
                    {visibleTasks.length ? (
                      visibleTasks.map((task) => (
                        <article
                          className={`dashboard-task ${task.priority} ${task.completed ? "completed" : ""}`}
                          key={task.id}
                        >
                          <input
                            type="checkbox"
                            aria-label={`Teljesítve: ${task.title}`}
                            checked={
                              pendingTask?.id === task.id
                                ? pendingTask.completed
                                : task.completed
                            }
                            disabled={!!busy}
                            onChange={() => toggleTask(task)}
                          />
                          <button onClick={() => open("task", task)}>
                            <strong>{task.title}</strong>
                            <p>{task.description}</p>
                            <small
                              className={
                                task.dueDate < today() && !task.completed
                                  ? "overdue-text"
                                  : ""
                              }
                            >
                              {task.cost > 0 && (
                                <b>{task.cost.toLocaleString("hu-HU")} Ft · </b>
                              )}
                              {day(task.dueDate)} {task.dueTime} ·{" "}
                              {projectName(task.projectId)}
                              {task.isDemo && " · Mintaadat"}
                            </small>
                          </button>
                        </article>
                      ))
                    ) : (
                      <p className="inline-empty">
                        {query
                          ? "Nincs megfelelő teendő."
                          : "Minden rendben, nincs nyitott teendő."}
                      </p>
                    )}
                  </div>
                </section>
                <section className="panel dashboard-finance">
                  <header className="dashboard-panel-heading">
                    <div>
                      <p className="metric-caption">
                        PÉNZÜGYI MONITORING ·{" "}
                        {date.slice(0, 7).replace("-", ". ")}
                      </p>
                      <h2>Havi Költségkeret</h2>
                    </div>
                    <button
                      className="icon-button"
                      aria-label="Havi költségkeret szerkesztése"
                      onClick={() => open("monthly", monthly)}
                    >
                      <PieChart size={20} />
                    </button>
                  </header>
                  {monthly ? (
                    <>
                      <div className="budget-amount">
                        <strong>{money(monthly.spent)}</strong>
                        <span>/ {money(monthly.budget)}</span>
                      </div>
                      <div className="stat-bottom">
                        <span>felhasznált</span>
                        <span>keret</span>
                      </div>
                      <Bar value={spentPercent ?? (monthly.spent ? 100 : 0)} />
                      <div className="budget-details">
                        <span>
                          {spentPercent !== null
                            ? `${spentPercent.toLocaleString("hu-HU", { maximumFractionDigits: 1 })}% keretfelhasználás`
                            : "Nincs megadott keret"}
                        </span>
                        <span
                          className={
                            monthly.spent > monthly.budget ? "overdue-text" : ""
                          }
                        >
                          {money(Math.abs(monthly.budget - monthly.spent))}{" "}
                          {monthly.spent > monthly.budget
                            ? "túllépés"
                            : "szabad keret"}
                        </span>
                      </div>
                      <div className="equipment-summary">
                        <span className="dashboard-icon">
                          <Construction size={20} />
                        </span>
                        <div>
                          <strong>Géppark kihasználtság</strong>
                          <small>
                            {monthly.equipmentTotal} munkagépből{" "}
                            {monthly.equipmentActive} aktív
                          </small>
                        </div>
                        <b>
                          {equipmentPercent !== null
                            ? `${equipmentPercent}%`
                            : "–"}
                        </b>
                      </div>
                    </>
                  ) : (
                    <div className="dashboard-empty">
                      <PieChart size={26} />
                      <p>Erre a hónapra még nincs költségjelentés.</p>
                      <button
                        className="secondary-action"
                        onClick={() => open("monthly")}
                      >
                        <Pencil size={14} />
                        Keret rögzítése
                      </button>
                    </div>
                  )}
                </section>
              </div>
            </div>
          </>
        )}
      </main>
      {["entry", "inspection", "task", "attendance", "monthly"].includes(
        dialog?.type,
      ) && (
        <DashboardForm
          kind={dialog.type}
          record={dialog.record}
          date={date}
          projects={projects}
          onClose={() => setDialog(null)}
          onSaved={saved}
        />
      )}
      {dialog?.type === "project" && (
        <ProjectForm
          project={dialog.record}
          onClose={() => setDialog(null)}
          onSaved={saved}
        />
      )}
      {dialog?.type === "details" && (
        <ProjectDetails
          project={dialog.record}
          onClose={() => setDialog(null)}
          onEdit={(project) => open("project", project)}
          onNewMilestone={newMilestone}
          onMilestone={openMilestone}
        />
      )}
      {dialog?.type === "milestone" && (
        <MilestoneForm
          projects={projects}
          milestone={dialog.milestone}
          projectId={dialog.projectId}
          onClose={() => setDialog(null)}
          onSaved={saved}
        />
      )}
      {dialog?.type === "entryDetails" && (
        <Dialog title={dialog.record.title} onClose={() => setDialog(null)}>
          <div className="info-copy">
            <p>
              {day(dialog.record.date)} · {dialog.record.time} ·{" "}
              {entryTypes[dialog.record.type]}
            </p>
            <strong>{projectName(dialog.record.projectId)}</strong>
            <p className="journal-full-text">{dialog.record.description}</p>
            {dialog.record.isDemo && <small>Mintaadat</small>}
          </div>
        </Dialog>
      )}
    </WorkspaceShell>
  );
}

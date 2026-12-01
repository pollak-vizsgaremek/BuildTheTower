import { useCallback, useEffect, useId, useRef, useState } from "react";
import { NavLink, useNavigate, useSearchParams } from "react-router";
import {
  Search,
  PanelLeftClose,
  Menu,
  ChevronDown,
  Plus,
  Bell,
  LayoutDashboard,
  Pickaxe,
  UsersRound,
  FolderClosed,
  ShieldCheck,
  Settings,
  CircleHelp,
  LogOut,
  ChevronsUpDown,
  X,
  Building2,
  Eye,
  Flag,
  FileText,
  Handshake,
  ClipboardList,
  NotebookPen,
  AlertTriangle,
  CornerDownLeft,
} from "lucide-react";
import { useAuth } from "../auth/AuthContext";
import { useWorkspace, roleLabels } from "../workspace/WorkspaceContext";
import BuildingMark from "./BuildingMark";
import Dialog from "./Dialog";
import { day } from "../lib/projects";
import { request } from "../lib/api";
import "../pages/modules.css";

const searchTypes = {
  project: ["Projekt", Building2],
  milestone: ["Mérföldkő", Flag],
  staff: ["Munkatárs", UsersRound],
  partner: ["Partner", Handshake],
  document: ["Dokumentum", FileText],
  safety: ["Munkavédelem", ShieldCheck],
  task: ["Teendő", ClipboardList],
  entry: ["Napló", NotebookPen],
};
const COMPACT_KEY = "btt.compactSidebar";
const HIDDEN_ALERTS_KEY = "btt.hiddenAlertKinds";
export const alertKinds = {
  qualification: "Lejáró képesítések",
  insurance: "Partnerek felelősségbiztosítása",
  contract: "Lejáró alvállalkozói szerződések",
  task: "Lejárt és mai teendők",
  safety: "Kritikus és lejárt munkavédelmi tételek",
};
export const hiddenAlertKinds = () => {
  try {
    return JSON.parse(localStorage.getItem(HIDDEN_ALERTS_KEY) || "[]");
  } catch {
    return [];
  }
};
export const setHiddenAlertKinds = (kinds) =>
  localStorage.setItem(HIDDEN_ALERTS_KEY, JSON.stringify(kinds));
export const readCompact = () => localStorage.getItem(COMPACT_KEY) === "1";
export const writeCompact = (value) =>
  localStorage.setItem(COMPACT_KEY, value ? "1" : "0");

export default function WorkspaceShell({
  children,
  search,
  onSearch,
  onNewProject,
  onNewMilestone,
  notifications = [],
  onMilestone,
  activeCount,
  workers,
  hasProjects = false,
  extraActions = [],
  searchPlaceholder = "Keresés projektekben, munkatársakban, dokumentumokban…",
}) {
  const { user, logout } = useAuth();
  const { workspace, role, canEdit } = useWorkspace();
  const navigate = useNavigate();
  const [params, setParams] = useSearchParams();
  const [collapsed, setCollapsed] = useState(readCompact);
  const [localSearch, setLocalSearch] = useState("");
  const [showNotifications, setShowNotifications] = useState(false);
  const [insights, setInsights] = useState({ alerts: [], summary: null });
  const [results, setResults] = useState([]);
  const [searching, setSearching] = useState(false);
  const [searchOpen, setSearchOpen] = useState(false);
  const [active, setActive] = useState(-1);
  const [logoutError, setLogoutError] = useState("");
  const [loggingOut, setLoggingOut] = useState(false);
  const searchRef = useRef(null);
  const searchBox = useRef(null);
  const drawer = useRef(null);
  const menuRef = useRef(null);
  const profileRef = useRef(null);
  const listId = useId();
  const value = search ?? localSearch;
  const setValue = onSearch ?? setLocalSearch;
  const workspaceName = workspace?.name || "Saját munkaterület";

  const loadInsights = useCallback(async () => {
    try {
      setInsights(await request("/notifications"));
    } catch {
      // The bell simply shows page-level milestones if this fails.
    }
  }, []);
  useEffect(() => {
    loadInsights();
    const timer = setInterval(() => !document.hidden && loadInsights(), 120000);
    return () => clearInterval(timer);
  }, [loadInsights]);

  // ?q=… (from global search or a notification) pre-fills the page filter.
  const urlQuery = params.get("q");
  useEffect(() => {
    if (urlQuery === null) return;
    setValue(urlQuery);
    const next = new URLSearchParams(params);
    next.delete("q");
    setParams(next, { replace: true });
  }, [urlQuery, params, setParams, setValue]);

  useEffect(() => {
    const term = value.trim();
    if (term.length < 2) {
      setResults([]);
      return;
    }
    const controller = new AbortController();
    const timer = setTimeout(async () => {
      setSearching(true);
      try {
        const data = await request(`/search?q=${encodeURIComponent(term)}`, {
          signal: controller.signal,
        });
        setResults(data.results);
        setActive(-1);
      } catch (error) {
        if (error.name !== "AbortError") setResults([]);
      } finally {
        if (!controller.signal.aborted) setSearching(false);
      }
    }, 250);
    return () => {
      clearTimeout(timer);
      controller.abort();
    };
  }, [value]);

  useEffect(() => {
    function shortcut(event) {
      if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === "k") {
        event.preventDefault();
        searchRef.current?.focus();
        setSearchOpen(true);
      }
    }
    function closeMenus(event) {
      for (const ref of [menuRef, profileRef])
        if (
          ref.current &&
          (event.key === "Escape" ||
            (event.type === "pointerdown" && !ref.current.contains(event.target)))
        )
          ref.current.open = false;
      if (
        event.type === "pointerdown" &&
        searchBox.current &&
        !searchBox.current.contains(event.target)
      )
        setSearchOpen(false);
    }
    document.addEventListener("keydown", shortcut);
    document.addEventListener("keydown", closeMenus);
    document.addEventListener("pointerdown", closeMenus);
    return () => {
      document.removeEventListener("keydown", shortcut);
      document.removeEventListener("keydown", closeMenus);
      document.removeEventListener("pointerdown", closeMenus);
    };
  }, []);

  function toggleSidebar() {
    if (window.matchMedia("(max-width: 1000px)").matches) drawer.current.showModal();
    else {
      writeCompact(!collapsed);
      setCollapsed(!collapsed);
    }
  }
  function go(link, query) {
    setSearchOpen(false);
    setShowNotifications(false);
    drawer.current?.close();
    navigate(query ? `${link}?q=${encodeURIComponent(query)}` : link);
  }
  function searchKeys(event) {
    if (!searchOpen || !results.length) return;
    if (event.key === "ArrowDown") {
      event.preventDefault();
      setActive((index) => (index + 1) % results.length);
    } else if (event.key === "ArrowUp") {
      event.preventDefault();
      setActive((index) => (index <= 0 ? results.length - 1 : index - 1));
    } else if (event.key === "Enter" && active >= 0) {
      event.preventDefault();
      go(results[active].link, results[active].query);
    } else if (event.key === "Escape") setSearchOpen(false);
  }
  async function signOut() {
    setLoggingOut(true);
    setLogoutError("");
    try {
      await logout();
      navigate("/login", { replace: true });
    } catch (error) {
      setLogoutError(error.message);
    } finally {
      setLoggingOut(false);
    }
  }

  const hidden = hiddenAlertKinds();
  const alerts = insights.alerts.filter((item) => !hidden.includes(item.kind));
  const badge = alerts.length + notifications.length;
  const shownActive = activeCount ?? insights.summary?.activeProjects ?? "–";
  const shownWorkers = workers ?? insights.summary?.onsiteToday ?? "–";
  const closeDrawer = () => drawer.current?.close();

  const nav = (
    <>
      <button
        className="workspace-picker"
        title="Munkaterület beállításai"
        onClick={() => go("/Beallitasok?tab=munkaterulet")}
      >
        <BuildingMark />
        <span>
          AKTÍV MUNKATERÜLET<strong>{workspaceName}</strong>
        </span>
        <ChevronsUpDown size={14} />
      </button>
      <nav aria-label="Fő navigáció">
        <p className="nav-caption">OPERATÍV MODULOK</p>
        {[
          ["/Vezerlopult", LayoutDashboard, "Vezérlőpult"],
          ["/Projektek", Pickaxe, "Projektek & Ütemterv"],
          ["/Munkatarsak", UsersRound, "Munkatársak & Alvállalkozók"],
          ["/Dokumentumok", FolderClosed, "Tervrajzok & Dokumentumok"],
        ].map(([to, Icon, label]) => (
          <NavLink key={to} to={to} title={label} onClick={closeDrawer}>
            <Icon size={18} />
            <span>{label}</span>
          </NavLink>
        ))}
        <p className="nav-caption support-caption">IRÁNYÍTÁS & TÁMOGATÁS</p>
        {[
          ["/Munkavedelem", ShieldCheck, "Munkavédelem (HSE)"],
          ["/Beallitasok", Settings, "Beállítások"],
          ["/Sugo", CircleHelp, "Súgó & Támogatás"],
        ].map(([to, Icon, label]) => (
          <NavLink key={to} to={to} title={label} onClick={closeDrawer}>
            <Icon size={18} />
            <span>{label}</span>
          </NavLink>
        ))}
      </nav>
      <div className="site-status">
        <div>
          HELYSZÍNI STÁTUSZ <i />
        </div>
        <p>
          Aktív projektek:<strong>{shownActive} db</strong>
        </p>
        <p>
          Helyszíni létszám:<strong>{shownWorkers} fő</strong>
        </p>
      </div>
    </>
  );

  const createItems = [
    ...extraActions,
    ...(onNewProject ? [{ label: "Új projekt", icon: Building2, onClick: onNewProject }] : []),
    ...(onNewMilestone
      ? [{ label: "Új mérföldkő", onClick: onNewMilestone, disabled: !hasProjects }]
      : []),
  ];

  return (
    <div className={`workspace-shell ${collapsed ? "sidebar-collapsed" : ""}`}>
      <aside className="app-sidebar">
        <div className="sidebar-logo">
          <img src="/images/brand-logo.png" alt="BuildTheTower" />
          <button
            className="icon-button"
            onClick={toggleSidebar}
            aria-label={collapsed ? "Oldalsáv kinyitása" : "Oldalsáv összecsukása"}
          >
            <PanelLeftClose size={18} />
          </button>
        </div>
        {nav}
      </aside>
      <dialog className="mobile-navigation" ref={drawer}>
        <div className="drawer-heading">
          <img src="/images/brand-logo.png" alt="BuildTheTower" />
          <button className="icon-button" aria-label="Navigáció bezárása" onClick={closeDrawer}>
            <X size={22} />
          </button>
        </div>
        {nav}
      </dialog>
      <div className="workspace-body">
        <header className="app-topbar">
          <button
            className="icon-button mobile-menu-button"
            onClick={toggleSidebar}
            aria-label="Navigáció megnyitása"
          >
            <Menu size={22} />
          </button>
          <div className="global-search-wrap" ref={searchBox}>
            <label className="global-search">
              <Search size={18} />
              <span className="sr-only">Keresés a munkaterületen</span>
              <input
                aria-label="Keresés a munkaterületen"
                role="combobox"
                aria-expanded={searchOpen && value.trim().length >= 2}
                aria-controls={listId}
                aria-activedescendant={active >= 0 ? `${listId}-${active}` : undefined}
                autoComplete="off"
                ref={searchRef}
                value={value}
                onChange={(event) => {
                  setValue(event.target.value);
                  setSearchOpen(true);
                }}
                onFocus={() => setSearchOpen(true)}
                onKeyDown={searchKeys}
                placeholder={searchPlaceholder}
              />
              {value ? (
                <button
                  type="button"
                  className="search-clear"
                  aria-label="Keresés törlése"
                  onClick={() => {
                    setValue("");
                    searchRef.current?.focus();
                  }}
                >
                  <X size={15} />
                </button>
              ) : (
                <kbd>Ctrl+K</kbd>
              )}
            </label>
            {searchOpen && value.trim().length >= 2 && (
              <div className="search-results" id={listId} role="listbox" aria-label="Találatok">
                <p className="search-hint">
                  Az aktuális oldal szűrve. Más modulok találatai:
                </p>
                {results.length ? (
                  results.map((item, index) => {
                    const [label, Icon] = searchTypes[item.type];
                    return (
                      <button
                        key={`${item.type}-${item.id}`}
                        id={`${listId}-${index}`}
                        role="option"
                        aria-selected={index === active}
                        className={index === active ? "active" : ""}
                        onMouseEnter={() => setActive(index)}
                        onClick={() => go(item.link, item.query)}
                      >
                        <span className="search-icon">
                          <Icon size={16} />
                        </span>
                        <span className="search-text">
                          <strong>{item.title}</strong>
                          <small>{item.subtitle}</small>
                        </span>
                        <span className="search-type">{label}</span>
                        {index === active && <CornerDownLeft size={14} />}
                      </button>
                    );
                  })
                ) : (
                  <p className="search-empty">
                    {searching ? "Keresés…" : "Nincs találat a munkaterületen."}
                  </p>
                )}
              </div>
            )}
          </div>
          {createItems.length > 0 && canEdit && (
            <details className="topbar-dropdown" ref={menuRef}>
              <summary className="accent-button">
                <Plus size={16} />
                <span>Új bejegyzés</span>
                <ChevronDown size={14} />
              </summary>
              <div className="dropdown-panel">
                {createItems.map((action) => {
                  const Icon = action.icon || Plus;
                  return (
                    <button
                      key={action.label}
                      disabled={action.disabled}
                      onClick={() => {
                        menuRef.current.open = false;
                        action.onClick();
                      }}
                    >
                      <Icon size={16} />
                      {action.label}
                    </button>
                  );
                })}
              </div>
            </details>
          )}
          <button
            className="notification-button icon-button"
            aria-label={`Értesítések: ${badge}`}
            onClick={() => {
              loadInsights();
              setShowNotifications(true);
            }}
          >
            <Bell size={20} />
            {badge > 0 && <span>{badge > 99 ? "99+" : badge}</span>}
          </button>
          <details className="profile-dropdown topbar-dropdown" ref={profileRef}>
            <summary>
              <span className="user-avatar">
                {(user.fullName || user.username).slice(0, 2).toUpperCase()}
                <i />
              </span>
              <span className="user-info">
                <strong>{user.fullName || user.username}</strong>
                <small>{roleLabels[role]}</small>
              </span>
              <ChevronDown size={14} />
            </summary>
            <div className="dropdown-panel">
              <span className="profile-email">{user.email}</span>
              <button
                onClick={() => {
                  profileRef.current.open = false;
                  navigate("/Beallitasok");
                }}
              >
                <Settings size={16} />
                Fiók és beállítások
              </button>
              <button disabled={loggingOut} onClick={signOut}>
                <LogOut size={16} />
                {loggingOut ? "Kilépés…" : "Kijelentkezés"}
              </button>
              {logoutError && (
                <p role="alert" className="field-error">
                  {logoutError}
                </p>
              )}
            </div>
          </details>
        </header>
        {!canEdit && (
          <div className="viewer-banner" role="note">
            <Eye size={16} />
            Megtekintő jogosultságod van a(z) <strong>{workspaceName}</strong> munkaterületen:
            az adatokat látod, de nem módosíthatod.
          </div>
        )}
        {children}
      </div>
      {showNotifications && (
        <Dialog title="Értesítések" onClose={() => setShowNotifications(false)} wide>
          <div className="notification-center">
            <section>
              <h3>
                <AlertTriangle size={16} /> Figyelmeztetések <span>{alerts.length}</span>
              </h3>
              {alerts.length ? (
                alerts.map((item) => (
                  <button
                    key={item.id}
                    className={`alert-row ${item.level}`}
                    onClick={() => go(item.link, item.query)}
                  >
                    <i />
                    <span>
                      <b>{item.title}</b>
                      {item.detail && <small>{item.detail}</small>}
                    </span>
                    <time>{day(item.date)}</time>
                  </button>
                ))
              ) : (
                <p className="inline-empty">Nincs figyelmeztetés. Minden határidő rendben.</p>
              )}
            </section>
            <section>
              <h3>
                <Flag size={16} /> Nyitott mérföldkövek <span>{notifications.length}</span>
              </h3>
              {notifications.length ? (
                notifications.slice(0, 30).map((item) => (
                  <button
                    key={item.id}
                    className="alert-row neutral"
                    onClick={() => {
                      setShowNotifications(false);
                      if (onMilestone) onMilestone(item);
                      else go("/Projektek", item.title);
                    }}
                  >
                    <i />
                    <span>
                      <b>{item.title}</b>
                      <small>{item.project.name}</small>
                    </span>
                    <time>{day(item.dueDate)}</time>
                  </button>
                ))
              ) : (
                <p className="inline-empty">
                  {onMilestone || notifications.length
                    ? "Nincs nyitott mérföldkő."
                    : "A mérföldkövek a Projektek és a Vezérlőpult oldalon jelennek meg."}
                </p>
              )}
            </section>
            <p className="notification-footnote">
              Az értesítési típusokat a{" "}
              <button className="text-link" onClick={() => go("/Beallitasok?tab=megjelenes")}>
                Beállítások
              </button>{" "}
              oldalon kapcsolhatod ki.
            </p>
          </div>
        </Dialog>
      )}
    </div>
  );
}

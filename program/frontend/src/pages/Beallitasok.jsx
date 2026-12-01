import { useState } from "react";
import { useSearchParams } from "react-router";
import {
  UserRound,
  Building2,
  SlidersHorizontal,
  Save,
  KeyRound,
  Copy,
  Trash2,
  LogIn,
  LogOut,
  UserPlus,
  Check,
} from "lucide-react";
import { useAuth } from "../auth/AuthContext";
import { useWorkspace, roleLabels } from "../workspace/WorkspaceContext";
import WorkspaceShell, {
  alertKinds,
  hiddenAlertKinds,
  readCompact,
  setHiddenAlertKinds,
  writeCompact,
} from "../components/WorkspaceShell";
import { accountApi } from "../lib/api";
import { fullDate } from "../lib/projects";
import "./projects.css";
import "./dashboard.css";
import "./modules.css";

const tabs = [
  ["fiok", "Fiók", UserRound],
  ["munkaterulet", "Munkaterület", Building2],
  ["megjelenes", "Megjelenés & értesítések", SlidersHorizontal],
];
const roleHelp = {
  admin: "Mindent szerkeszthet, tagokat hívhat meg és kezelhet.",
  member: "Minden modul adatait megtekintheti és szerkesztheti.",
  viewer: "Csak megtekintheti az adatokat, nem módosíthat.",
};

function useAction() {
  const [busy, setBusy] = useState("");
  const [message, setMessage] = useState(null);
  const [fields, setFields] = useState({});
  async function run(key, action, success) {
    if (busy) return;
    setBusy(key);
    setMessage(null);
    setFields({});
    try {
      const result = await action();
      if (success) setMessage({ ok: true, text: success, key });
      return result;
    } catch (err) {
      setMessage({ ok: false, text: err.message, key });
      setFields(err.fields || {});
    } finally {
      setBusy("");
    }
  }
  return { busy, message, fields, run };
}
function Status({ message, at }) {
  if (!message || message.key !== at) return null;
  return (
    <p className={message.ok ? "form-success" : "form-error"} role={message.ok ? "status" : "alert"}>
      {message.text}
    </p>
  );
}

function AccountTab() {
  const { user, updateUser } = useAuth();
  const { busy, message, fields, run } = useAction();
  const [fullName, setFullName] = useState(user.fullName || "");
  const [password, setPassword] = useState({
    currentPassword: "",
    newPassword: "",
    passwordConfirmation: "",
  });
  const passwordField = (key, label) => (
    <label className="editor-field">
      <span>{label}</span>
      <input
        type="password"
        autoComplete={key === "currentPassword" ? "current-password" : "new-password"}
        value={password[key]}
        onChange={(event) => setPassword({ ...password, [key]: event.target.value })}
        aria-invalid={!!fields[key]}
      />
      {fields[key] && <small className="field-error">{fields[key]}</small>}
    </label>
  );
  return (
    <div className="settings-stack">
      <section className="panel settings-card">
        <h2>Profil</h2>
        <form
          onSubmit={async (event) => {
            event.preventDefault();
            const data = await run(
              "profile",
              () => accountApi("/profile", { method: "PUT", body: JSON.stringify({ fullName }) }),
              "A profil mentve.",
            );
            if (data) updateUser(data.user);
          }}
        >
          <div className="editor-grid">
            <label className="editor-field">
              <span>Teljes név (a fejlécben jelenik meg)</span>
              <input
                value={fullName}
                maxLength={255}
                onChange={(event) => setFullName(event.target.value)}
                aria-invalid={!!fields.fullName}
              />
              {fields.fullName && <small className="field-error">{fields.fullName}</small>}
            </label>
            <div className="editor-field">
              <span>Felhasználónév · E-mail</span>
              <p className="readonly-value">
                {user.username} · {user.email}
              </p>
            </div>
          </div>
          <Status message={message} at="profile" />
          <div className="card-actions">
            <button className="accent-button" disabled={!!busy}>
              <Save size={16} />
              {busy === "profile" ? "Mentés…" : "Profil mentése"}
            </button>
          </div>
        </form>
      </section>
      <section className="panel settings-card">
        <h2>Jelszó módosítása</h2>
        <p className="settings-note">
          Google-fiókkal regisztrált felhasználó itt állíthat be jelszót is; ekkor a jelenlegi
          jelszó mezőt hagyd üresen.
        </p>
        <form
          onSubmit={async (event) => {
            event.preventDefault();
            const done = await run(
              "password",
              async () => {
                await accountApi("/password", { method: "PUT", body: JSON.stringify(password) });
                return true;
              },
              "A jelszó megváltozott.",
            );
            if (done) setPassword({ currentPassword: "", newPassword: "", passwordConfirmation: "" });
          }}
        >
          <div className="editor-grid three">
            {passwordField("currentPassword", "Jelenlegi jelszó")}
            {passwordField("newPassword", "Új jelszó (min. 8 karakter)")}
            {passwordField("passwordConfirmation", "Új jelszó még egyszer")}
          </div>
          <Status message={message} at="password" />
          <div className="card-actions">
            <button className="accent-button" disabled={!!busy}>
              <KeyRound size={16} />
              {busy === "password" ? "Mentés…" : "Jelszó módosítása"}
            </button>
          </div>
        </form>
      </section>
    </div>
  );
}

function WorkspaceTab() {
  const { user } = useAuth();
  const ws = useWorkspace();
  const { busy, message, fields, run } = useAction();
  const [name, setName] = useState(ws.workspace?.name || "");
  const [inviteRole, setInviteRole] = useState("member");
  const [created, setCreated] = useState(null);
  const [copied, setCopied] = useState(false);
  const [code, setCode] = useState("");
  if (!ws.workspace) return <p className="inline-empty">Munkaterület betöltése…</p>;
  const members = ws.members || [];
  const refresh = () => ws.reload();
  return (
    <div className="settings-stack">
      <section className="panel settings-card">
        <h2>Munkaterület</h2>
        <p className="settings-note">
          {ws.isGuest
            ? `Vendégként dolgozol ebben a munkaterületben (${roleLabels[ws.role]} szerepkör). A saját adataidat kilépés után újra látod.`
            : "A munkaterület adatai a te fiókodhoz tartoznak. Meghívott tagjaid ugyanazokat a projekteket, munkatársakat és dokumentumokat látják."}
        </p>
        <form
          onSubmit={async (event) => {
            event.preventDefault();
            const ok = await run(
              "name",
              () => accountApi("/workspace", { method: "PUT", body: JSON.stringify({ name }) }),
              "A munkaterület neve mentve.",
            );
            if (ok) refresh();
          }}
        >
          <div className="editor-grid">
            <label className="editor-field field-span">
              <span>Munkaterület neve</span>
              <input
                value={name}
                maxLength={120}
                disabled={!ws.canManage}
                onChange={(event) => setName(event.target.value)}
                aria-invalid={!!fields.name}
              />
              {fields.name && <small className="field-error">{fields.name}</small>}
            </label>
          </div>
          <Status message={message} at="name" />
          {ws.canManage && (
            <div className="card-actions">
              <button className="accent-button" disabled={!!busy}>
                <Save size={16} />
                {busy === "name" ? "Mentés…" : "Név mentése"}
              </button>
            </div>
          )}
        </form>
      </section>

      <section className="panel settings-card">
        <h2>Tagok ({members.length})</h2>
        <ul className="member-list">
          {members.map((member) => (
            <li key={member.userId}>
              <span className="person-avatar" aria-hidden="true">
                {(member.fullName || member.username).slice(0, 2).toUpperCase()}
              </span>
              <span className="member-name">
                <b>
                  {member.fullName || member.username}
                  {member.userId === user.id && " (te)"}
                </b>
                <small>{member.email}</small>
              </span>
              {member.role !== "owner" && ws.canManage && member.userId !== user.id ? (
                <>
                  <select
                    aria-label={`${member.username} szerepköre`}
                    value={member.role}
                    disabled={!!busy || (ws.role !== "owner" && member.role === "admin")}
                    onChange={(event) =>
                      run(
                        "members",
                        async () => {
                          await accountApi(`/workspace/members/${member.userId}`, {
                            method: "PATCH",
                            body: JSON.stringify({ role: event.target.value }),
                          });
                          await refresh();
                          return true;
                        },
                        "A szerepkör módosítva.",
                      )
                    }
                  >
                    {Object.keys(roleHelp)
                      .filter((role) => role !== "admin" || ws.role === "owner" || member.role === "admin")
                      .map((role) => (
                        <option key={role} value={role}>
                          {roleLabels[role]}
                        </option>
                      ))}
                  </select>
                  <button
                    className="icon-button danger"
                    aria-label={`${member.username} eltávolítása`}
                    disabled={!!busy}
                    onClick={() =>
                      window.confirm(`Eltávolítod ${member.fullName || member.username} tagot?`) &&
                      run(
                        "members",
                        async () => {
                          await accountApi(`/workspace/members/${member.userId}`, { method: "DELETE" });
                          await refresh();
                          return true;
                        },
                        "A tag eltávolítva.",
                      )
                    }
                  >
                    <Trash2 size={16} />
                  </button>
                </>
              ) : (
                <span className={`role-chip ${member.role}`}>{roleLabels[member.role]}</span>
              )}
            </li>
          ))}
        </ul>
        <Status message={message} at="members" />
      </section>

      {ws.canManage && (
        <section className="panel settings-card">
          <h2>Tag meghívása</h2>
          <p className="settings-note">
            Hozz létre egy egyszer használható, 7 napig érvényes meghívókódot, és küldd el a
            kollégádnak. Ő a saját fiókjában, ezen az oldalon a „Csatlakozás” résznél adja meg.
          </p>
          <div className="invite-row">
            <label className="editor-field">
              <span>Szerepkör</span>
              <select value={inviteRole} onChange={(event) => setInviteRole(event.target.value)}>
                {Object.keys(roleHelp)
                  .filter((role) => role !== "admin" || ws.role === "owner")
                  .map((role) => (
                    <option key={role} value={role}>
                      {roleLabels[role]}
                    </option>
                  ))}
              </select>
              <small>{roleHelp[inviteRole]}</small>
            </label>
            <button
              className="accent-button"
              disabled={!!busy}
              onClick={async () => {
                setCopied(false);
                const data = await run("invite", () =>
                  accountApi("/workspace/invites", {
                    method: "POST",
                    body: JSON.stringify({ role: inviteRole }),
                  }),
                );
                if (data) {
                  setCreated(data.invite);
                  refresh();
                }
              }}
            >
              <UserPlus size={16} />
              {busy === "invite" ? "Létrehozás…" : "Meghívókód létrehozása"}
            </button>
          </div>
          {created && (
            <div className="invite-code" role="status">
              <span>
                Meghívókód ({roleLabels[created.role]}, {fullDate(created.expiresAt.slice(0, 10))}-ig):
              </span>
              <code>{created.code}</code>
              <button
                className="secondary-action"
                onClick={async () => {
                  await navigator.clipboard?.writeText(created.code);
                  setCopied(true);
                }}
              >
                {copied ? <Check size={15} /> : <Copy size={15} />}
                {copied ? "Másolva" : "Másolás"}
              </button>
              <small>A kódot biztonsági okból csak most látod; később csak visszavonni lehet.</small>
            </div>
          )}
          <Status message={message} at="invite" />
          {(ws.invites || []).length > 0 && (
            <ul className="invite-list">
              {ws.invites.map((invite) => (
                <li key={invite.id}>
                  <span>
                    Aktív meghívó · {roleLabels[invite.role]} · lejár:{" "}
                    {fullDate(invite.expiresAt.slice(0, 10))}
                  </span>
                  <button
                    className="table-action"
                    disabled={!!busy}
                    onClick={() =>
                      run(
                        "invite",
                        async () => {
                          await accountApi(`/workspace/invites/${invite.id}`, { method: "DELETE" });
                          await refresh();
                          return true;
                        },
                        "A meghívó visszavonva.",
                      )
                    }
                  >
                    Visszavonás
                  </button>
                </li>
              ))}
            </ul>
          )}
        </section>
      )}

      <section className="panel settings-card">
        {ws.isGuest ? (
          <>
            <h2>Kilépés a munkaterületből</h2>
            <p className="settings-note">
              Kilépés után újra a saját munkaterületed adatait látod. Ide csak új meghívóval
              térhetsz vissza.
            </p>
            <Status message={message} at="leave" />
            <div className="card-actions">
              <button
                className="secondary-action danger-text"
                disabled={!!busy}
                onClick={async () => {
                  if (!window.confirm("Biztosan kilépsz ebből a munkaterületből?")) return;
                  const ok = await run("leave", async () => {
                    await accountApi("/workspace/leave", { method: "POST" });
                    return true;
                  });
                  if (ok) window.location.assign("/Vezerlopult");
                }}
              >
                <LogOut size={16} />
                Kilépés
              </button>
            </div>
          </>
        ) : (
          <>
            <h2>Csatlakozás másik munkaterülethez</h2>
            <p className="settings-note">
              Ha egy kollégád meghívott, add meg a kapott kódot. Csatlakozás után az ő
              munkaterületének adatait látod; a saját adataid megmaradnak, kilépéskor újra
              elérhetők.
            </p>
            <form
              className="invite-row"
              onSubmit={async (event) => {
                event.preventDefault();
                const data = await run("join", () =>
                  accountApi("/workspace/join", { method: "POST", body: JSON.stringify({ code }) }),
                );
                if (data) window.location.assign("/Vezerlopult");
              }}
            >
              <label className="editor-field">
                <span>Meghívókód</span>
                <input
                  value={code}
                  placeholder="XXXX-XXXX-XXXX"
                  maxLength={20}
                  autoComplete="off"
                  onChange={(event) => setCode(event.target.value.toUpperCase())}
                  aria-invalid={!!fields.code}
                />
                {fields.code && <small className="field-error">{fields.code}</small>}
              </label>
              <button className="accent-button" disabled={!!busy || !code.trim()}>
                <LogIn size={16} />
                {busy === "join" ? "Csatlakozás…" : "Csatlakozás"}
              </button>
            </form>
            <Status message={message} at="join" />
          </>
        )}
      </section>
    </div>
  );
}

function AppearanceTab() {
  const [compact, setCompact] = useState(readCompact);
  const [hidden, setHidden] = useState(hiddenAlertKinds);
  const [saved, setSaved] = useState(false);
  return (
    <div className="settings-stack">
      <section className="panel settings-card">
        <h2>Megjelenés</h2>
        <label className="editor-check">
          <input
            type="checkbox"
            checked={compact}
            onChange={(event) => {
              setCompact(event.target.checked);
              writeCompact(event.target.checked);
              setSaved(true);
            }}
          />
          Kompakt (ikonos) oldalsáv asztali nézetben
        </label>
        <p className="settings-note">
          Az oldalsávot a logó melletti gombbal is bármikor összecsukhatod; a beállítást a
          böngésző megjegyzi.
        </p>
      </section>
      <section className="panel settings-card">
        <h2>Értesítések</h2>
        <p className="settings-note">Mely figyelmeztetések jelenjenek meg a csengő ikonnál?</p>
        {Object.entries(alertKinds).map(([key, label]) => (
          <label className="editor-check" key={key}>
            <input
              type="checkbox"
              checked={!hidden.includes(key)}
              onChange={(event) => {
                const next = event.target.checked
                  ? hidden.filter((item) => item !== key)
                  : [...hidden, key];
                setHidden(next);
                setHiddenAlertKinds(next);
                setSaved(true);
              }}
            />
            {label}
          </label>
        ))}
        <p className="settings-note">A nyitott mérföldkövek mindig megjelennek.</p>
      </section>
      {saved && (
        <p className="form-success" role="status">
          Mentve ebben a böngészőben. Az oldalsáv a következő oldalváltáskor frissül.
        </p>
      )}
    </div>
  );
}

export default function Beallitasok() {
  const ws = useWorkspace();
  const [params, setParams] = useSearchParams();
  const tab = tabs.some(([key]) => key === params.get("tab")) ? params.get("tab") : "fiok";
  return (
    <WorkspaceShell>
      <main className="module-page settings-page">
        <header className="module-heading">
          <div>
            <p className="page-eyebrow">IRÁNYÍTÁS <span>•</span> BEÁLLÍTÁSOK</p>
            <h1>Beállítások</h1>
            <p className="page-subtitle">Fiók, munkaterület és tagok, megjelenés és értesítések</p>
          </div>
        </header>
        <div className="settings-tabs" role="tablist" aria-label="Beállítások">
          {tabs.map(([key, label, Icon]) => (
            <button
              key={key}
              role="tab"
              aria-selected={tab === key}
              onClick={() => setParams({ tab: key }, { replace: true })}
            >
              <Icon size={16} />
              {label}
            </button>
          ))}
        </div>
        {tab === "fiok" && <AccountTab />}
        {tab === "munkaterulet" && <WorkspaceTab key={ws.workspace?.id || "loading"} />}
        {tab === "megjelenes" && <AppearanceTab />}
      </main>
    </WorkspaceShell>
  );
}

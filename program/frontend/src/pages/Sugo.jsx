import { useState } from "react";
import { Link } from "react-router";
import {
  LayoutDashboard,
  Pickaxe,
  UsersRound,
  FolderClosed,
  ShieldCheck,
  Settings,
  Keyboard,
  Search,
  LifeBuoy,
} from "lucide-react";
import WorkspaceShell from "../components/WorkspaceShell";
import { normalized } from "../lib/projects";
import "./projects.css";
import "./dashboard.css";
import "./modules.css";

const modules = [
  {
    to: "/Vezerlopult",
    icon: LayoutDashboard,
    title: "Vezérlőpult",
    items: [
      ["Mit mutat a vezérlőpult?", "A kiválasztott nap összesítőjét: aktív projektek, napi létszám, építési napló, sürgős teendők és a havi költségkeret. A dátumválasztóval korábbi napokat is megnézhetsz."],
      ["Hogyan rögzítek naplóbejegyzést?", "Az „Új e-napló bejegyzés” vagy a „Helyszíni ellenőrzés indítása” gombbal. A bejegyzés a kiválasztott nap naplójába kerül, és PDF-be exportálható."],
      ["Honnan jön a napi létszám?", "Kézzel rögzítheted a munkás ikonnal, vagy a Munkatársak oldalon a „Létszám a vezérlőpultra” gombbal átküldheted a napi jelenléti adatokból."],
    ],
  },
  {
    to: "/Projektek",
    icon: Pickaxe,
    title: "Projektek & Ütemterv",
    items: [
      ["Új projekt indítása", "Az „Új projekt indítása” gombbal. A költségkeretet millió forintban add meg, a mentés után a szerver adatai töltődnek vissza."],
      ["Nézetek és szűrés", "Gantt-diagram, kártya és táblázat nézet közül választhatsz. A státusz-, év-, haladás- és keresőszűrők minden nézetben együtt működnek."],
      ["Mérföldkövek", "A projekt adatlapjáról vagy az „Új bejegyzés” menüből vehetsz fel mérföldkövet. A táblázat műveletgombjával módosíthatod a státuszt és a feljegyzést."],
    ],
  },
  {
    to: "/Munkatarsak",
    icon: UsersRound,
    title: "Munkatársak & Alvállalkozók",
    items: [
      ["Munkatárs vagy csapat felvétele", "Saját állományt személyenként, alvállalkozót személyként vagy összevont létszámú csapatként rögzíthetsz. Alvállalkozónál előbb vedd fel a partnercéget."],
      ["Napi jelenlét", "A táblázat „Napi státusz” jelvényére kattintva rögzítheted, ki van terepen, ki távozott és ki szabadságon. Az adatokból jelenléti ív (PDF/Excel) készíthető."],
      ["Partnerauditálás", "Az „Összes partner auditálása” gomb listázza a lejárt vagy hamarosan lejáró biztosításokat és szerződéseket, a gyenge minősítéseket és a hiányzó adatokat."],
      ["Archiválás vagy törlés?", "A kilépett munkatársat archiváld: a korábbi jelenléti adatai megmaradnak. Törölni csak a véletlenül felvett adatlapot érdemes. Partner csak akkor törölhető, ha nincs hozzá rendelt munkatárs."],
    ],
  },
  {
    to: "/Dokumentumok",
    icon: FolderClosed,
    title: "Tervrajzok & Dokumentumok",
    items: [
      ["Milyen fájlokat tölthetek fel?", "PDF, PNG, JPG, WEBP, DWG, DXF, DOCX, XLSX, TXT és ZIP fájlt, legfeljebb 15 MB méretben. PDF, kép és szöveg a böngészőben is megtekinthető."],
      ["Saját mappák", "Az „Új mappa” gombbal tetszőleges mappát hozhatsz létre; a dokumentum adatlapján választhatod ki. Mappa törlésekor a dokumentumok megmaradnak."],
      ["Új verzió feltöltése", "A dokumentum „Új verzió” gombjával cserélheted a fájlt. A korábbi változatok a „Verziók” listában megmaradnak és letölthetők. Jóváhagyott terv új verziója automatikusan „Jóváhagyásra vár” státuszba kerül."],
    ],
  },
  {
    to: "/Munkavedelem",
    icon: ShieldCheck,
    title: "Munkavédelem (HSE)",
    items: [
      ["Mit rögzíthetek?", "Balesetet, majdnem balesetet, veszélyforrást, munkavédelmi bejárást és oktatást, súlyossággal, felelőssel és intézkedési határidővel."],
      ["Balesetmentes napok", "A legutóbbi „Baleset” típusú bejegyzés óta eltelt napok száma. A majdnem balesetek nem nullázzák."],
      ["Lejáró képesítések és biztosítások", "Az oldal jobb oldalán a Munkatársak nyilvántartásból automatikusan megjelennek a 30 napon belül lejáró jogosultságok és biztosítások."],
    ],
  },
  {
    to: "/Beallitasok",
    icon: Settings,
    title: "Beállítások & munkaterület",
    items: [
      ["Kollégák meghívása", "A Beállítások → Munkaterület fülön hozz létre meghívókódot. A kolléga a saját fiókjában a „Csatlakozás” résznél adja meg. Szerepkörök: Adminisztrátor, Munkatárs, Megtekintő."],
      ["Mit lát a meghívott tag?", "Ugyanazokat a projekteket, munkatársakat, dokumentumokat és munkavédelmi adatokat, mint te. A Megtekintő csak olvashat."],
      ["Értesítések testreszabása", "A Megjelenés & értesítések fülön kikapcsolhatod azokat a figyelmeztetéstípusokat, amelyekre nincs szükséged."],
    ],
  },
];
const shortcuts = [
  ["Ctrl + K", "Ugrás a globális keresőre"],
  ["↑ / ↓", "Lépkedés a keresési találatok között"],
  ["Enter", "A kijelölt találat megnyitása"],
  ["Esc", "Ablak, menü vagy találati lista bezárása"],
];

export default function Sugo() {
  const [query, setQuery] = useState("");
  const words = normalized(query.trim()).split(/\s+/).filter(Boolean);
  const filtered = modules
    .map((module) => ({
      ...module,
      items: module.items.filter(([q, a]) =>
        words.every((word) => normalized(`${module.title} ${q} ${a}`).includes(word)),
      ),
    }))
    .filter((module) => module.items.length);
  return (
    <WorkspaceShell search={query} onSearch={setQuery} searchPlaceholder="Keresés a súgóban…">
      <main className="module-page help-page">
        <header className="module-heading">
          <div>
            <p className="page-eyebrow">TÁMOGATÁS <span>•</span> SÚGÓ</p>
            <h1>Súgó & Támogatás</h1>
            <p className="page-subtitle">
              Rövid útmutató a modulokhoz, gyakori kérdések és billentyűparancsok
            </p>
          </div>
        </header>
        <div className="panel module-filters">
          <label className="local-search">
            <Search size={16} />
            <input
              aria-label="Keresés a súgóban"
              value={query}
              onChange={(event) => setQuery(event.target.value)}
              placeholder="Pl. jelenléti ív, meghívó, új verzió…"
            />
          </label>
        </div>
        <div className="help-layout">
          <div className="help-sections">
            {filtered.length ? (
              filtered.map(({ to, icon: Icon, title, items }) => (
                <section className="panel help-card" key={to}>
                  <header>
                    <span className="kpi-icon">
                      <Icon size={20} />
                    </span>
                    <h2>{title}</h2>
                    <Link className="table-action" to={to}>
                      Megnyitás
                    </Link>
                  </header>
                  {items.map(([question, answer]) => (
                    <details key={question} open={words.length > 0}>
                      <summary>{question}</summary>
                      <p>{answer}</p>
                    </details>
                  ))}
                </section>
              ))
            ) : (
              <div className="panel dashboard-empty">
                <LifeBuoy size={28} />
                <p>Nincs találat a súgóban. Próbálj más kifejezést.</p>
              </div>
            )}
          </div>
          <aside className="safety-side">
            <section className="panel side-card">
              <h2>
                <Keyboard size={18} /> Billentyűparancsok
              </h2>
              <ul className="shortcut-list">
                {shortcuts.map(([keys, label]) => (
                  <li key={keys}>
                    <kbd>{keys}</kbd>
                    <span>{label}</span>
                  </li>
                ))}
              </ul>
            </section>
            <section className="panel side-card">
              <h2>
                <LifeBuoy size={18} /> Segítség kérése
              </h2>
              <p className="side-note">
                Hibát találtál, vagy kérdésed van? Írd le, melyik oldalon és milyen lépések után
                jelentkezett, és küldd el a projekt fejlesztőinek. Képernyőkép sokat segít.
              </p>
              <p className="side-note">
                Mintaadatokkal bármelyik üres modul kipróbálható; ezeket a „MINTA” címke jelöli.
              </p>
            </section>
          </aside>
        </div>
      </main>
    </WorkspaceShell>
  );
}

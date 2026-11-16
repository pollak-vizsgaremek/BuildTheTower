# BuildTheTower frontend

React 19 + Vite + React Router. A login/regisztráció a mellékelt asztali látványtervek színeit, elrendezését, építkezési hátterét és magyar feliratait követi, mobilhoz igazított nézettel. A Windows-belépés helyén Google-belépés található.

## Indítás

```powershell
npm install
npm run dev
```

Nyisd meg: **http://localhost:5173**. A [backend](../backend/README.md) is fusson a 3300-as porton, működő MySQL-lel. A Vite `/api` proxyja összeköti a két projektet; a kliensbe nem kell API-kulcsot tenni.

## Elkészült működés

- `/login` és `/register`, továbbá magyar `/bejelentkezes`, `/regisztracio` átirányítások.
- E-mailes regisztráció, jelszómegerősítés, adatkezelési elfogadás, siker után automatikus belépés.
- Belépés, jelszó láthatóságkapcsoló, „Emlékezzen rám”, magyar mező- és hálózati hibák, küldés alatti állapot.
- HttpOnly sütis munkamenet, újratöltés utáni `/me` ellenőrzés, védett útvonalak és kijelentkezés.
- Google Identity Services bejelentkezés szerveroldali tokenellenőrzéssel. Beállítás: a backend `GOOGLE_CLIENT_ID` változója; kliensazonosító nélkül a gomb jelzi a hiányzó konfigurációt.
- `/adatvedelem`: új lapon megnyitható fejlesztői tájékoztató. Az éles üzemeltető adatai még kitöltendők.
- Jelszó-visszaállítási segítség párbeszédablak; e-mailküldő/jelszóreset szolgáltatás még nincs.
- `/Vezerlopult`: a referencia alapján elkészült, adatbázishoz kapcsolt operatív kezdőlap. A dokumentumok és munkatársak üzleti moduljai továbbra is fejlesztés alatt állnak.
- `/Projektek`: projekt- és kivitelezési munkaterület, oldalsávval, keresővel, állapotösszesítőkkel, fázisdiagrammal, kártya- és táblázatnézettel.

## Vezérlőpult

- Aktív és előkészítés alatt álló projektek száma, legfeljebb négy kiemelt/aktív projekt készültsége; kattintásra a meglévő projektadatlap és szerkesztés nyílik meg.
- Napi helyszíni létszám saját és alvállalkozói bontásban. A sisak ikonnal rögzíthető/szerkeszthető; hiányzó jelentésnél nem jelenik meg kitalált létszám.
- Teendő létrehozása/szerkesztése prioritással, határidővel, projekttel és kapcsolódó összeggel. Kipipálás után a szerver tárolja a teljesítést; a „Teljesítettek is” kapcsolóval visszanyitható.
- Helyszíni ellenőrzés és e-napló bejegyzés felvétele. Az idővonal a kiválasztott nap eseményeit mutatja, kattintásra a teljes szöveggel. Az „Összes exportálása (PDF)” a nap összes bejegyzését tölti le, kereséstől függetlenül.
- Havi keret, felhasznált összeg, szabad keret/túllépés és géppark szerkesztése a pénzügyi kártya ikonjával. Az űrlap millió Ft-ot használ.
- A dátumválasztó a naplót, napi létszámot és a hozzá tartozó havi összesítést váltja; a projektállapotok és teendők az aktuális állapotot mutatják. A fejléc keresője a projekteket, teendőket és eseményeket szűri, az összesítő számokat nem.
- Percenkénti frissítés látható böngészőlapon, nyitott szerkesztőablak és folyamatban lévő művelet nélkül; kézi frissítés és hibaállapot is rendelkezésre áll.
- Üres munkaterületen explicit mintaadat-betöltés. Már betöltött bemutatóprojektek mellé is felvehetők a jelölt helyszíni minták, saját projektekhez nem. Az adatok újratöltés után is megmaradnak.

A belső napló és a teendők nem kapcsolódnak hivatalos e-építési naplóhoz vagy külső jóváhagyási szolgáltatáshoz. A havi pénzügyi és napi létszámjelentés a felhasználó által megadott adatokat mutatja. Az új táblák létrehozásához indítsd újra a backendet.

A `tests/dashboard.spec.js` asztali és mobilnézetben ellenőrzi a mintaadatokat, létszám- és pénzügyi mentést, ellenőrzési naplót, teendő teljesítését/visszanyitását, keresést, dátumváltást, újratöltést és a valódi PDF-letöltést.

## Projekt- és ütemtervoldal

Bejelentkezés után a **Projektek** hivatkozás vagy a `/Projektek` cím nyitja meg. Új fióknál üres lista jelenik meg: az **Első projekt létrehozása** saját építkezést rögzít, a **Mintaadatok betöltése** a referencia 7 fiktív projektjét és 12 mérföldkövét importálja a saját fiókba. A bemutatóadatok külön jelölést kapnak; a 2025-ös dátumok a látványtervet követik.

- Keresés név, kód, cím, aktuális fázis, mérföldkő és felelős szerint, ékezet nélkül is. Ctrl+K a fejléc keresőjére ugrik.
- Státusz- és évszűrés; a további szűrőkben haladás, rendezés és lejárt mérföldkő feltétel választható. Az év az építkezés teljes dátumintervallumára vonatkozik.
- A Gantt-diagram nézet a referencia szegmentált fázisáttekintését és legfeljebb 3 kiemelt helyszínét mutatja. Kártya-/táblázatnézetben az összes találat elérhető.
- Projekt létrehozása és szerkesztése: költségkeret, felhasználás, dátumok, előrehaladás, lezárt fázisarány, létszám és kiemelés. Az űrlap millió Ft-ban, az adatbázis Ft-ban kezeli az összegeket.
- Mérföldkő felvétele, határidő/felelős/státusz módosítása, mentett feljegyzés szerkesztése és `.txt` letöltése. Ez egy frissíthető feljegyzés, nem változtathatatlan eseménynapló.
- A fejléc értesítései a nyitott mérföldköveket mutatják. A számok az adatokból származnak; a helyszíni létszám a projektek rögzített létszámainak összege.
- Asztali összecsukható oldalsáv, mobilon modal navigáció és billentyűzettel kezelhető párbeszédablakok. Profilmenüből kijelentkezés, fiókadatok és megjelenési beállítás érhető el.

A projektadatok jelenleg felhasználónként elkülönülnek; vállalati megosztás és tagmeghívás még nincs. A munkavédelmi menü a modul fejlesztés alatti állapotát jelzi. A súgó a működő projektműveleteket ismerteti. Az új táblákat a backend következő indításkor létrehozza; meglévő üzleti táblát nem alakít át.

## Ellenőrzés

```powershell
npm run build
npm run test:e2e
```

A Playwright-tesztek telepített Chrome-ot használnak, asztali (1548×1016) és mobilnézetben. A frontend dev szerverét a teszt automatikusan elindítja; a backend előzetesen fusson **külön tesztadatbázison**. A tesztek egyedi `@example.test` című fiókokat hoznak létre. A képernyőképek és hibás futások trace-ei az ignorált `test-results/` könyvtárba kerülnek. A Google konfiguráció nélküli állapotát ellenőrző teszt üres `GOOGLE_CLIENT_ID` értéket feltételez.

A teljes valódi Google-belépéshez saját Google OAuth kliens és interaktív Google-fiók szükséges; ezt a helyi teszt nem automatizálja. A backend integrációs tesztje külön ellenőrzi a Google-fiók létrehozásának és ütközéskezelésének logikáját helyettesített Google-válasszal.

Az elkülönített böngészőtesztekhez használható változók: `E2E_PORT=5180`, `API_PROXY_TARGET=http://127.0.0.1:3330`. A tesztbackend ehhez `PORT=3330`, `FRONTEND_URL=http://localhost:5180`, valamint külön `DB_NAME` és `DB_PORT` beállítással induljon. A projektoldal asztali tesztje 1280×720, a mobilteszt iPhone 13 méretet használ.

## Felépítés

`src/pages/` az oldalakat, `src/components/` a megosztott megjelenést, `src/auth/` a munkamenetkezelést, `src/lib/api.js` az API-kéréseket tartalmazza. A projekt további munkaszabályai: [AGENTS.md](AGENTS.md).

A háttér helye és generálási promptja: [ASSETS.md](ASSETS.md). A Google Fonts Inter betűje hálózat nélkül rendszerbetűre vált; a háttérkép helyi fájl.

Éles kiszolgálásnál a `dist/` könyvtárhoz SPA history fallback és `/api` reverse proxy kell. Az `npm run preview` önmagában nem konfigurál éles API-proxyt.

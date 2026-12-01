# Frontend – BuildTheTower

## Felépítés
- React 19, JavaScript JSX, Vite, React Router, Lucide ikonok.
- `src/main.jsx`: útvonalak, lazy oldalak, Suspense, AuthProvider.
- `src/pages/`: Login, Register, Home, Privacy, Projektek, Munkatarsak, Dokumentumok, Munkavedelem, Beallitasok, Sugo.
- `src/workspace/`: munkaterület-kontextus (`useWorkspace`: név, szerepkör, `canEdit`, `canManage`); a ProtectedRoute tölti be. Megtekintőnél rejtsd el a szerkesztő gombokat; a backend úgyis 403-at ad.
- `WorkspaceShell`: globális kereső (`/api/v1/search`, a találat `?q=` paraméterrel nyitja a céloldalt), értesítésközpont (`/api/v1/notifications` + az oldal mérföldkövei), a kompakt oldalsáv és a kikapcsolt értesítéstípusok localStorage-ban. A Shell propjai opcionálisak.
- `src/pages/modules.css`: a Munkatársak és Dokumentumok oldal közös stílusa; `components/workforce/WorkforceForm.jsx`: munkatárs, partner és napi jelenlét űrlap; `components/documents/DocumentForm.jsx`: feltöltés és metaadat-szerkesztés.
- Tipográfia: a munkaterület alapmérete 14px, a legkisebb felirat 11–12px; új elemnél ne menj 11px alá.
- `src/components/`: közös auth-elrendezés, mező, logó és Google-belépés.
- `src/auth/`: munkamenetállapot és védett útvonalak; `src/lib/api.js`: közös fetch-kezelés.
- `src/styles.css`: reszponzív felület. `public/images/`: helyi képek.
- `src/pages/projects.css`: a projektmunkaterület asztali és mobilnézete.
- `components/WorkspaceShell.jsx`: oldalsáv, fejléc, profil és értesítések; `components/projects/`: űrlapok és nézetek; `components/Dialog.jsx`: natív modal. A dialog bezárását a React állapot kezeli; az effect cleanup ne váltsa ki újra a szülő onClose callbackjét.
- `src/lib/projects.js`: formázás, státuszok, keresés; a mai nap Europe/Budapest szerint számítandó.
- `Home.jsx` és `dashboard.css`: operatív vezérlőpult; `components/dashboard/DashboardForm.jsx`: napló, ellenőrzés, teendő, napi létszám és havi keret űrlapjai. API: `/api/v1/dashboard`.

## Munkaszabályok
- Magyar felhasználói szöveg, UTF-8; kövesd a referenciák narancs–sötétkék–világos színvilágát.
- Mobilon az űrlap legyen elsődleges, vízszintes görgetés nélkül.
- Közös elemekhez meglévő komponenst használj. Tartsd meg a címkéket, billentyűzetes fókuszt, aria hibajelzéseket és a jelszó láthatóságának kapcsolóját.
- Relatív API-címek: `/api/v1/auth`, `/api/v1/projects`, `/api/v1/workforce`, `/api/v1/documents`; Vite-proxy a backend 3300 portjára. `API_PROXY_TARGET` változóval külön tesztbackend használható.
- Tokent ne tárolj localStorage-ban. A HttpOnly sütit a backend kezeli; minden kérés `credentials: include` beállítású.
- A Google kliensazonosítót a backend `/config` végpontja adja, a hitelesítést a szerver ellenőrzi. Titkos kulcs nem kerülhet a kliensbe.
- Kezeld a betöltést, hálózati hibát, hibás mezőket és többszörös elküldést. Nem konfigurált integrációt ne tüntess fel működőként.
- A frontend útvonalvédelme csak felületi védelem; jövőbeli üzleti API-knál a backend jogosultságvizsgálata is szükséges.
- Az összesítések API-adatokból készülnek. A referencia adatai jelölt, felhasználó által betöltött mintaadatok.
- A státusz/év/keresés/haladás szűrők együtt működjenek minden nézetben. Az év az építkezés teljes kezdés–befejezés intervallumára vonatkozik.
- A projektűrlapon millió Ft, az API-n Ft szerepel; tartsd meg a konverziót. Mentés után töltsd vissza a szerver adatait.
- A vezérlőpult dátuma a napi létszámot, naplót és az adott havi keretet szűri; a projektek/teendők aktuális állapotúak. Üres jelentésnél hiányzó adatot jelezz. A PDF a nap teljes saját naplóját exportálja. Nyitott űrlapot ne zavarjon a percenkénti frissítés.

## Parancsok
- `npm install`, `npm run dev`, `npm run build`.
- `npm run test:e2e`: működő backend/MySQL szükséges; a teszt külön fiókokat hoz létre. Tesztadatbázist használj.
- Felületi változást asztali és mobilméretben ellenőrizz; auth-változásnál sikeres/hibás regisztráció, belépés, újratöltés és kijelentkezés szükséges.
- `E2E_PORT` változóval külön frontend tesztport használható. A `tests/projects.spec.js` valódi API-val ellenőrzi a nézeteket, szűrést, mentést, újratöltést, mérföldkőstátuszt és a feljegyzés letöltését.

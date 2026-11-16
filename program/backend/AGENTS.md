# Backend – BuildTheTower

## Felépítés
- Node.js ESM JavaScript, Express 5, Sequelize 6 és MySQL. Ne használj TypeScript-importokat a JavaScript-fájlokban.
- `src/index.js`: konfigurációellenőrzés, adatbáziskapcsolat, HTTP-kiszolgáló.
- `src/app.js`: middleware-ek, CORS, útválasztók és központi hibakezelés.
- `src/controller/`: HTTP-kérések, válaszok, sütik, kérésszámkorlát.
- `src/service/`: hitelesítési üzleti logika; `src/model/`: Sequelize-modellek; `src/utils/`: validáció, jelszó és JWT.
- API-prefixek: `/api/v1/auth`, `/api/v1/projects`; a frontend Vite-proxyn keresztül hívja.
- `src/middleware/requireAuth.js`: az üzleti API-k közös sütis hitelesítése.
- `Project.model.js`: `projects` és `project_milestones` táblák, User → Project → Milestone kapcsolattal. `src/data/sampleProjects.js`: külön kérésre importálható fiktív adatok.
- `Dashboard.model.js`, `dashboard.service.js`, `dashboard.controller.js`: `/api/v1/dashboard`, saját napló, teendők, napi létszám és havi pénzügy; PDF-export a backend pdfmake csomagjával, beágyazott Roboto betűkészlettel.

## Munkaszabályok
- A publikus hibák és felhasználói szövegek magyar nyelvűek, UTF-8 kódolással.
- Titkok csak környezeti változóban/ignorált `.env` fájlban; példák a `.env.example` fájlba kerüljenek.
- A jelszavakat aszinkron bcrypt hasheli. Soha ne küldj jelszóhash-t, Google-tokent vagy adatbázishibát a kliensnek.
- A munkamenet aláírt JWT HttpOnly sütiben; az engedélyezett origin, a SameSite és az éles Secure beállítás maradjon meg.
- A Google ID-token hitelességét és audience mezőjét a szerveren ellenőrizd. E-mail-egyezés alapján ne kapcsolj össze automatikusan fiókokat.
- A kliens nem adhat meg szerepkört. Új felhasználó `role: 2` jogosultságot kap.
- Indításkor tilos `sync({ alter: true })`, `force`, illetve adatot törlő migráció. Meglévő táblaváltozás külön, felülvizsgálható migráció legyen.
- A repó `adatbazis/btt.sql` fájlja üzleti táblákat tartalmaz; az auth külön `users` táblát használ.
- A projektműveleteket mindig a hitelesített `ownerId` szerint korlátozd. Kliensből érkező ownerId/isDemo mezőt ne fogadj el. Mérföldkőművelet előtt a szülőprojekt tulajdonosát is ellenőrizd.
- Az összegek Ft-ban tárolt DECIMAL értékek; az API számként adja vissza őket. A frontend millió Ft-ban szerkeszti őket.
- DATEONLY dátumok: YYYY-MM-DD. A lezárt fázisok aránya nem haladhatja meg a teljes előrehaladást.
- Mintaadatimport csak üres saját listába, tranzakcióval és tulajdonos-zárolással történhet. Induláskor nincs automatikus seed.
- A napi létszám és havi pénzügy külön jelentés: ne számold a projektek teljes létszámát napi jelenlétnek, teljes költségét havi költésnek. Dátum/idő Europe/Budapest szerint. A napi/havi mentés fiókonként és időszakonként egyedi, tulajdonos-zárolt tranzakcióval.
- Napló/teendő projekthivatkozásánál ellenőrizd a tulajdonost. A completedAt és isDemo mező szerveroldali. A belső napló nem hivatalos e-építési napló-integráció.

## Parancsok
- `npm install`, `npm run dev`, `npm start`, `npm test`.
- Indítás előtt szükséges a `.env` és a benne megadott létező MySQL-adatbázis.
- A hitelesítési változásokat sikeres és hibás belépéssel, duplikált regisztrációval, `/me` és kijelentkezés ellenőrzésével vizsgáld.
- `npm run test:integration`: `TEST_DB_NAME` változóval megadott, `_test` végű külön adatbázison ellenőrzi az authot és a projektadatfolyamot, beleértve a fiókok közötti hozzáférés tiltását.

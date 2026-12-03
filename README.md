# JobPilot

Nederlandstalig vacatureplatform. De eerste versie gebruikt een Node.js-server, SQLite voor de lokale vacaturecatalogus en een browserinterface zonder externe JavaScript-pakketten.

## Lokaal

Gebruik Node.js 24 of hoger. Voer in de projectmap deze opdrachten uit.

```sh
npm test
npm start
```

Open [JobPilot](http://127.0.0.1:3000) en kies **Vind mijn beste baan**. De knop vraagt de vacaturebronnen op. De eerste zoekopdracht kan enkele seconden duren. De server bewaart de geïndexeerde vacatures in `.jobpilot/catalog.sqlite`.

Profielen, favorieten, vergelijkingen, sollicitaties en Job DNA staan in de browser. Exporteren en wissen kan via Instellingen. De standaardinstellingen gebruiken IJsselstein, een zoekradius van 20 kilometer, 8–16 uur per week en €15 bruto per uur.

## Bronnen en score

De **Cv-maker** staat in het menu onder **Mijn carrière** en op mobiel onder **Meer**. Stel je cv samen met eigen gegevens en gebruik **Opslaan als PDF** om het afdrukvenster van je apparaat te openen. Het concept blijft in je browser en valt onder de bestaande opties voor exporteren en wissen.

- [Greenhouse Job Board API](https://docs.greenhouse.io/job-board.html) levert openbare werkgeversborden. De connector vraagt alleen vacaturegegevens op en toont de door de bron aangeleverde link. Zie de bronnendirectory in `src/vacancies.js`.
- De openbare SmartRecruiters-API levert vacatures van JYSK in de regio Utrecht. Een praktijkcontrole leverde actuele records van Adyen, Databricks en JYSK op.
- [Indeed Job Sync](https://docs.indeed.com/job-sync-api) documenteert het publiceren en beheren van vacatures via ATS-partners. Voor inname is een afzonderlijke overeenkomst of toegestane feed nodig.
- [Adzuna Search API](https://developer.adzuna.com/overview) is kandidaat voor een vervolgconnector. Daarvoor zijn een API-account en onderzoek naar de toepasselijke voorwaarden en de koppeling naar de originele vacature nodig.
- LinkedIn, YoungCapital, StudentJob, Randstad, Tempo-Team, Nationale Vacaturebank, Werkzoeken.nl en gemeentelijke feeds zijn niet aangesloten. Per bron moet een geschikte API of geautoriseerde feed worden geselecteerd.

Loon en uren komen alleen uit herkenbare tekst in de bron. Gegevens kunnen ontbreken. Hemelsbrede afstanden zijn berekend tussen bekende plaatscentra. Reistijden zijn onbekend. Mogelijke matches krijgen een afzonderlijk label. Scores delen het gewogen totaal door 100, waarbij onbekende factoren geen punten toevoegen. Een gesloten vacature kan nog voorkomen in favorieten en geschiedenis.

## Hosting en geplande zoekopdrachten

Draai vóór de hostingbuild desgewenst `node src/snapshot.js` met toegang tot de openbare vacaturebronnen. De build bundelt dan gedateerde vacaturegegevens en bronlinks in de app zelf. De nieuwste succesvol opgehaalde catalogus krijgt voorrang zodra die beschikbaar is. Via **Ververs vacatures** kun je live ophalen.

`npm run build` maakt `dist/server/index.js`, een Cloudflare Worker in ESM-formaat met de webapp en API. De Worker gebruikt standaard zijn edge-cache. Voor duurzame opslag configureer je een D1-binding `JOBPILOT_DB` en voer je de volgende SQL uit op die database.

```sql
CREATE TABLE IF NOT EXISTS snapshots (
  id INTEGER PRIMARY KEY CHECK(id=1),
  body TEXT NOT NULL
);
```

Dezelfde app kan op een permanente Node.js-host draaien met een persistente schijf en een HTTPS-proxy naar de lokale luisterpoort (standaard 3000). Stel de servervariabele `JOBPILOT_CRON_SECRET` in en plan een HTTPS POST naar `/api/cron` met de header `Authorization: Bearer <secret>`. Een 200-resultaat betekent dat ten minste één bron succesvol is opgehaald en de catalogus is bijgewerkt. Dit eindpunt stuurt geen persoonlijke e-mail- of pushmeldingen. Controleer het eindpunt na hosting met een geldige en een ongeldige sleutel. De bron moet vanuit de host bereikbaar zijn.

## Stand van zaken

Deze versie bevat zoeken, regelscore, dashboard en Daily, favorieten, vierwegvergelijking, kaart via OpenStreetMap, swipe, een lokaal Kanban-bord, salariscalculator, werkgevers volgen, Job DNA en Pilot met ondersteunde zoekfilters. De sollicitatieassistent gebruikt lokale sjablonen met profiel- en vacaturegegevens. De PWA bewaart de app-shell voor offline gebruik wanneer de browser installatie ondersteunt.

Accounts met veilige cloudopslag, cv-import en -analyse, gebruikersspecifieke planning, e-mail en push, beheerderstoegang, een uitgebreid carrièrepad en routeplanning zijn nog niet geïmplementeerd. Het vacaturebestand gebruikt één snapshot en is nog niet ingericht als een geïndexeerde vacaturetabel voor grootschalig gebruik.


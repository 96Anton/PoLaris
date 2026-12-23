# PoLaris

Lokalt projektkontor för projektledare inom digitalisering och ITSM i offentlig sektor. Fånga det du har i huvudet,
låt PoLaris prioritera och lägga dags- och veckoplanen, styr projekten och få rapporterna skrivna av din data.

**Öppna appen:** https://96anton.github.io/PoLaris/

## Installera

Öppna länken i Edge, Chrome eller Safari. Det räcker, men appen går också att lägga som en egen ikon:

- **Dator (Edge, Chrome):** ikonen för installation i adressfältet, eller menyn → Installera PoLaris.
- **iPhone, iPad (Safari):** Dela → Lägg till på hemskärmen.
- **Android (Chrome):** menyn → Installera app. Därefter går det att dela text till PoLaris från andra appar.

Kontrollera en ny webbläsare under Inställningar → Diagnostik → Kör självtest.

Efter första besöket fungerar appen utan nät. När en ny version finns visas en knapp för att uppdatera.
Appen går också att köra helt utan webbplats: ladda ner mappen och öppna `index.html`.

## Din data

- Allt sparas i webbläsaren på din enhet. Det finns ingen server, inget konto och ingen spårning.
- Med en lösenfras krypteras allt med AES-256-GCM. Glömd lösenfras går inte att återställa.
- Webbplatsen innehåller bara appens kod. Den som öppnar länken ser en tom app, aldrig din data.
- Datan följer inte med mellan enheter eller adresser. Flytta den med en säkerhetskopia:
  Inställningar → Data → Spara säkerhetskopia, och på nya stället ”Jag har en säkerhetskopia”.
- Automatisk säkerhetskopia: välj en fil en gång under Inställningar → Data, så hålls den uppdaterad (Edge och Chrome på dator).
- Vissa arbetsplatser ställer in Edge så att webbdata rensas när webbläsaren stängs. Då försvinner även PoLaris data.
  Använd automatisk säkerhetskopia, eller fråga IT om adressen kan undantas.
- Sidor som delar adress (`96anton.github.io`) delar också webbläsarens lagring. Använd därför en lösenfras.

Kontrollera med din arbetsgivare vilka uppgifter som får hanteras i ett eget verktyg innan du använder det i jobbet.

## Utveckla

Vanlig HTML, CSS och JavaScript utan ramverk och utan byggsteg, så att appen fungerar direkt från en mapp.

| Fil | Innehåll |
|---|---|
| `js/core.js` | Verktyg, moduler, lagring, kryptering, ångra, sammanslagning mellan flikar |
| `js/model.js` | Datamodell, prioritering, schemaläggning, hälsa, regler |
| `js/parse.js` | Tolken för snabbinmatning på svenska |
| `js/privacy.js` | Personnummer, avidentifiering, klassning, radering |
| `js/ui.js` | Skal, meny, dialoger, formulär, sök, kortkommandon |
| `js/v-cards.js` | Flera rader: ett kort eller flera, dela upp kort |
| `js/v-tips.js` | Tips första gången, dolda funktioner, uträkning av sparad tid |
| `js/guard.js` | Vanliga misstag: kontroller, dubbletter, felstavning, filformat, automatisk säkerhetskopia |
| `js/look.js` | Sätter rätt utseende innan sidan ritas |
| `js/v-*.js` | En modul per område. Varje modul registrerar sina vyer med `PL.module` |
| `js/tests.js`, `js/sample.js` | Självtester och deras påhittade testdata. Laddas bara när testerna körs under Diagnostik |

```
npm install
npm test                 # helhetstester i Chrome
BROWSER=edge npm test    # samma tester i Microsoft Edge
npm run release          # formatera, stämpla ny version i sw.js, kontrollera och testa
```

Ändra versionsnumret i `js/core.js` och lägg till en rad i `CHANGELOG.md` inför en ny version.

## Licens

© Anton Ahlm. Ikonerna kommer från Lucide, se [LICENSES.txt](LICENSES.txt).

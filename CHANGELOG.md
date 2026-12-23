# Versioner

## 2.3.1 – 2026-12-23

- Rättat: namn på projektmodeller kunde klämmas ihop till en bokstav per rad på mobilen. Samma fel är åtgärdat i veckoplanen, möten, intressenter och portföljen.

## 2.3.0 – 2026-12-23

**Första gången**
- Appen börjar med en enda uppgift, "Example task". Exempelprojekten är borttagna. Självtesternas testdata laddas bara när testerna körs.
- Korta tips när du går runt i appen: snabbkommandona i fältet högst upp, vad varje sida är till för och dolda funktioner när de blir användbara.
- Ett tips i taget, aldrig mitt i skrivandet. Går att stänga av, och allt finns samlat under Fler → Tips.

**Tidsvinst**
- Uträkning av hur mycket tid funktionerna kan spara per år. Startvärdena är antaganden som du ändrar till dina egna.

## 2.2.0 – 2026-12-23

**Ett kort eller flera**
- Klistra in en text med radbrytningar och välj: ett kort per rad, eller ett enda kort med all text. PoLaris föreslår, du bestämmer.
- Går att byta fram och tillbaka innan du skapar. Allt skapas i ett steg och går att ångra i ett steg, upp till 500 kort.
- Välj var korten ska hamna: inkorgen eller direkt i ett projekt. Dubbletter, möten, datum och felstavade namn visas i förväg.
- Ny knapp i fältet Fånga för flera rader. Fungerar också när du delar text från andra appar.
- Lång text syns på kortet i inkorgen och har en symbol i listor och på tavlan. Textrutor växer med innehållet.
- Ett kort med flera rader går att dela upp i flera kort i efterhand.

## 2.1.0 – 2026-12-23

**Lugnare**
- Hem visar nästa sak, resten av dagen och de tre viktigaste som behöver dig. Resten ligger ett klick bort.
- Menyn har åtta val och ”Fler”. Välj själv vad som visas under Inställningar → Allmänt → Utseende.
- Första starten är tre korta steg. Inkorgen visar val för en sak i taget.

**Mörkt som standard**
- Mörkt från första bildrutan, även på låsskärmen. Den som hade ljust byts till mörkt en gång och kan byta tillbaka.

**Vanliga misstag tas om hand**
- Mötesanteckningar sparas medan du skriver. Stängs fliken direkt efter en ändring finns den kvar nästa gång.
- Tal får skrivas som ”1,5”, ”30 min”, ”2 400 000” eller ”2,4 mkr”. Enter sparar formulär.
- Orimliga datum, slut före start och aktiviteter som väntar på varandra stoppas. Tveksamma värden ska bekräftas.
- Inklistrade listor blir flera saker. Dubbletter och felstavade namn upptäcks.
- Projekt som tas bort eller avslutas frågar vad som ska hända med innehållet. Pausade projekt planeras inte.
- Filer från svenska Excel läses rätt. Fel filtyp får ett tydligt besked. Samma fil kan importeras två gånger utan dubbletter.
- ”Börja på riktigt” tar bara bort exemplen. Rensa kräver att man skriver RENSA.
- Automatisk säkerhetskopia till en fil du väljer. Glömd lösenfras: börja om från en säkerhetskopia på låsskärmen.

## 2.0.0 – 2026-12-23

**Säkrare data**
- Flera flikar kan vara öppna samtidigt. Ändringar slås ihop i stället för att skriva över varandra.
- Kryptering slås på och av i ett enda steg. Går datan inte att läsa visas vägar vidare, och inget skrivs över.
- Återställningspunkter för de senaste sju dagarna. Säkerhetskopior kräver lösenfras två gånger, med dold inmatning.
- Starkare nyckel (600 000 varv PBKDF2). Äldre data uppgraderas vid nästa upplåsning.
- Bara appens egna skript får köras. Importerade filer tvättas.

**Integritet**
- Känsligt och sekretessmarkerat utelämnas ur allt AI-underlag och ur exporten till Power Automate.
- Avidentifieringen klarar namn på Å, Ä och Ö, genitiv, efternamn, telefonnummer och namn utanför registret.
- Radering av en person rensar även historik och återställningspunkter. Låset döljer allt, även öppna sökningar.

**Enklare att använda**
- Meny till vänster med ett klick till alla vyer. På mobilen en rad högst upp i stället för tre.
- Snabbinmatningen förstår torsdag, ”på fredag”, i övermorgon, nästa tisdag, ”kl 9–11” och flera deltagare.
- Hem, Idag och fokusläget är överens om vad som är nästa sak. Lediga dagar visas som lediga.
- Ett ångra-steg tar tillbaka allt som en ändring utlöste. Osparade formulär stängs inte av misstag.
- En gemensam prognos för slutdatum. Beslutsloggen visar hur mycket av grinden som var klar.
- Återkommande möten från Outlook importeras tillfälle för tillfälle.

**Tillgänglighet och fart**
- Inga kända fel i den automatiska kontrollen mot WCAG 2.2 AA. Fokus står kvar när sidan ritas om.
- Med 2 000 aktiviteter tar en ändring på Hem under 0,1 sekunder (tidigare 1,3).

**Installera från en länk**
- Går att installera från webbadressen, fungerar offline och säger till när det finns en ny version.
- Dela text till PoLaris på Android, bokmärke för snabbfångst på datorn, och länken `#fanga=text`.

## 1.2 – 2026-12-21
Nytt namn, bayesiansk kalibrering, ensembleprognos, beslutsfönster, magasin och nästa steg vid paus.

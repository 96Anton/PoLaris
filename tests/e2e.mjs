/* Helhetstester i en riktig webbläsare. Startar en egen server, eftersom offlineläget bara fungerar från https eller localhost.
     npm test                 Chrome
     BROWSER=edge npm test    Microsoft Edge, som är den viktigaste
     ARGS=--js-flags=--jitless npm test    som Edge med förhöjd säkerhet */
import {createServer} from 'node:http';
import {readFile, cp, mkdtemp, writeFile} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {extname, join, dirname} from 'node:path';
import {fileURLToPath} from 'node:url';
import {chromium} from 'playwright-core';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..'),
  PASS = 'en lång lösenfras';
const TYPES = {
  '.html': 'text/html',
  '.js': 'text/javascript',
  '.css': 'text/css',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.webmanifest': 'application/manifest+json'
};
const serve = root =>
  new Promise(res => {
    const s = createServer(async (req, out) => {
      const p = decodeURIComponent(new URL(req.url, 'http://x').pathname);
      try {
        const b = await readFile(join(root, p.endsWith('/') ? p + 'index.html' : p));
        out.writeHead(200, {'content-type': TYPES[extname(p)] || 'text/html'});
        out.end(b);
      } catch {
        out.writeHead(404);
        out.end();
      }
    });
    s.listen(0, () =>
      res({
        url: 'http://localhost:' + s.address().port + '/',
        close: () => {
          s.closeAllConnections();
          s.close();
        }
      })
    );
  });
const site = await serve(ROOT),
  URL_ = site.url;
const args = ['--no-sandbox', ...(process.env.ARGS || '').split(' ').filter(Boolean)];
const browser = await chromium.launch(
  process.env.BROWSER === 'edge' ? {channel: 'msedge', args} : {executablePath: process.env.CHROME || '/usr/bin/google-chrome', args}
);
console.log(process.env.BROWSER === 'edge' ? 'Microsoft Edge' : 'Chrome', browser.version(), args.slice(1).join(' '));
const problems = [];
const open = async (opt = {}) => {
  const ctx = await browser.newContext({
    locale: 'sv-SE',
    timezoneId: 'Europe/Stockholm',
    viewport: {width: 1280, height: 860},
    serviceWorkers: 'block',
    acceptDownloads: true,
    ...Object.fromEntries(Object.entries(opt).filter(([k]) => k !== 'tips'))
  });
  /* Tipsen testas för sig. I övriga tester skulle de lägga sig över det som klickas på. */
  if (!opt.tips) await ctx.addInitScript(() => addEventListener('DOMContentLoaded', () => window.PL && PL.tips && (PL.tips.paused = true)));
  return {ctx, page: await tab(ctx)};
};
const tab = async (ctx, url = URL_) => {
  const p = await ctx.newPage();
  p.on('pageerror', e => problems.push((e.stack || e.message).split('\n').slice(0, 3).join(' ')));
  p.on('console', m => m.type() === 'error' && problems.push(m.text()));
  await p.goto(url);
  await p.waitForFunction(() => window.PL && (PL.bootMs || !document.querySelector('#lock').hidden || document.querySelector('#fRetry')));
  return p;
};
const sample = async p => {
  await p.evaluate(() => PL.loadTests().then(() => PL.useSample()));
  await p.waitForSelector('.hero');
};
const until = (p, f) => p.waitForFunction(f, null, {polling: 100}); // även i flikar som ligger i bakgrunden
const saved = p => until(p, () => !PL.st.dirty);
const assert = (c, m) => {
  if (!c) throw new Error(m);
};
const tests = [],
  test = (n, f) => tests.push([n, f]);

test('Appens egna självtester går igenom', async () => {
  const {page} = await open();
  await sample(page);
  const r = await page.evaluate(() => PL.act.selftest());
  const bad = r.filter(x => !x[1]);
  assert(!bad.length, bad.map(x => x[0] + ': ' + x[2]).join('\n'));
  await saved(page);
  assert((await page.evaluate(() => PL.all('tasks').length)) === 17, 'självtesterna rörde användarens data');
});

test('Första starten: introduktion med kryptering, låsa och låsa upp', async () => {
  const {page} = await open();
  await page.fill('#oName', 'Anton');
  await page.keyboard.press('Enter');
  await page.fill('#oPass', 'kort');
  await page.click('#onb .pri');
  assert(await page.isVisible('#oPass'), 'en för kort lösenfras gick igenom');
  await page.fill('#oPass', PASS);
  await page.fill('#oPass2', PASS);
  await page.keyboard.press('Enter');
  await page.fill('#oHead', '- Ringa leverantören om nytt passersystem\n\n• Boka styrgrupp');
  await page.click('#onb .pri');
  await page.waitForSelector('.hero');
  await saved(page);
  const raw = await page.evaluate(() => PL.db.get('state'));
  assert(raw.sealed && !raw.plain, 'inte krypterat');
  assert(!JSON.stringify(raw).includes('passersystem'), 'klartext i databasen');
  await page.reload();
  await page.waitForSelector('#unP');
  await page.fill('#unP', 'fel fras här');
  await page.click('#unl .pri');
  await page.waitForSelector('#unl .warnbox');
  await page.fill('#unP', PASS);
  await page.click('#unl .pri');
  await page.waitForSelector('.hero');
  assert((await page.evaluate(() => PL.all('tasks').length)) === 3, 'data saknas efter upplåsning');
});

test('Låset täcker allt, även en öppen sökning', async () => {
  const {page} = await open();
  await sample(page);
  await page.evaluate(p => PL.st.setPass(p), PASS);
  await page.keyboard.press('Control+k');
  await page.fill('#palIn', 'passer');
  await page.waitForSelector('#palL [role=option]');
  await page.evaluate(() => PL.st.lock());
  await page.waitForSelector('#unP');
  const text = await page.evaluate(() => document.body.innerText);
  assert(!/passer|Maria/i.test(text), 'innehåll syns: ' + text.slice(0, 200));
  assert(
    await page.evaluate(() => document.querySelector('#app').inert && !document.querySelector('dialog[open]')),
    'appen går att nå bakom låset'
  );
});

test('Två flikar skriver inte över varandra', async () => {
  const {ctx, page: a} = await open();
  await sample(a);
  await saved(a);
  const b = await tab(ctx);
  await b.waitForSelector('.hero');
  await a.evaluate(() => PL.act.captureText('Från flik A'));
  await saved(a);
  await until(b, () => PL.all('tasks').some(t => t.title === 'Från flik A'));
  await b.evaluate(() => PL.act.captureText('Från flik B'));
  await saved(b);
  await until(a, () => PL.all('tasks').some(t => t.title === 'Från flik B'));
  const c = await tab(ctx);
  assert((await c.evaluate(() => PL.all('tasks').filter(t => t.title.startsWith('Från flik')).length)) === 2, 'en ändring försvann');
  await Promise.all(
    [a, b, c].map((p, i) =>
      p.evaluate(n => {
        for (let j = 0; j < 5; j++) PL.act.captureText('Samtidigt ' + n + j);
      }, 'abc'[i])
    )
  );
  await c.waitForTimeout(2500);
  const d = await tab(ctx);
  const n = await d.evaluate(() => PL.all('tasks').filter(t => t.title.startsWith('Samtidigt')).length);
  assert(n === 15, 'bara ' + n + ' av 15 samtidiga ändringar finns kvar');
});

test('Avbruten eller trasig lagring skriver aldrig över data', async () => {
  const {ctx, page} = await open();
  await sample(page);
  await page.evaluate(p => PL.st.setPass(p), PASS);
  await saved(page);
  await page.evaluate(() => PL.db.put('meta', {enc: false}));
  const b = await tab(ctx);
  await b.waitForSelector('#unP');
  await b.fill('#unP', PASS);
  await b.click('#unl .pri');
  await b.waitForSelector('.hero');
  assert((await b.evaluate(() => PL.all('tasks').length)) === 17, 'data borta');
  await saved(b);
  await b.evaluate(() => PL.db.put('state', {ts: 'trasig'}));
  await page.close();
  await b.close();
  const c = await tab(ctx);
  await c.waitForSelector('#fRetry');
  await c.waitForTimeout(600);
  assert((await c.evaluate(() => PL.db.get('state'))).ts === 'trasig', 'skrevs över');
  problems.length = 0;
});

test('Säkerhetskopia flyttar allt till en ny enhet', async () => {
  const {page} = await open();
  await sample(page);
  await page.evaluate(p => PL.st.setPass(p), PASS);
  await page.evaluate(() => PL.ui.go('data'));
  await page.waitForSelector('[data-a=backup]');
  const dl = page.waitForEvent('download');
  await page.click('[data-a=backup]');
  for (const i of [0, 1]) await page.locator('#askB input').nth(i).fill(PASS);
  await page.click('#askF .pri');
  const file = await (await dl).path();
  assert(!(await readFile(file, 'utf8')).includes('passersystem'), 'kopian är inte krypterad');
  const {page: n} = await open();
  const ch = n.waitForEvent('filechooser');
  await n.click('[data-a=restoreFresh]');
  await (await ch).setFiles(file);
  await n.fill('#askB input', PASS);
  await n.click('#askF .pri');
  await n.waitForSelector('.hero');
  await saved(n);
  assert(await n.evaluate(() => PL.all('tasks').length === 17 && PL.st.encrypted()), 'återställningen blev inte komplett');
});

test('Känsligt når inte en molntjänst, inte ens om det skrivs in för hand', async () => {
  const {page} = await open();
  await sample(page);
  await page.evaluate(() => {
    const p = PL.all('projects')[0];
    PL.update(PL.all('tasks').find(t => t.pid === p.id && t.status === 'todo').id, {cls: 'Känslig', title: 'HEMLIG LARMKOD'});
    PL.st.S.settings.ai.provider = 'azure';
    PL.ui.go('rapporter');
  });
  await page.waitForSelector('[data-ch=repA]');
  await page.selectOption('[data-ch=repA]', 'Beställare');
  await page.click('[data-a=repAi]');
  await page.waitForSelector('#aiP');
  assert(!(await page.inputValue('#aiP')).includes('LARMKOD'), 'läckte i underlaget');
  assert(!/Maria|Johan/.test(await page.inputValue('#aiP')), 'namn läckte');
  let sent = 0;
  await page.route('**/*openai*/**', r => {
    sent++;
    r.abort();
  });
  await page.fill('#aiP', 'Berätta om hemlig larmkod');
  await page.click('#dlgF .pri');
  await page.waitForTimeout(300);
  assert(!sent && (await page.isVisible('#aiP')), 'skickades');
});

test('En preparerad fil kan inte köra kod', async () => {
  const {page} = await open();
  await sample(page);
  const ran = await page.evaluate(async () => {
    window.__x = 0;
    const S = PL.u.clone(PL.st.S);
    S.tasks.push({
      id: 'x"><img src=x onerror="window.__x=1">',
      title: '<img src=x onerror="window.__x=1">',
      status: 'todo',
      due: PL.u.iso(PL.u.today()),
      deps: [],
      value: 5,
      effort: 0.5,
      type: 'Aktivitet'
    });
    await PL.st.adopt(S);
    PL.ui.go('aktiviteter');
    await new Promise(r => setTimeout(r, 400));
    return window.__x;
  });
  assert(!ran, 'koden kördes');
  problems.length = 0;
});

test('Tangentbord: fokus stannar i listan när något klarmarkeras', async () => {
  const {page} = await open();
  await sample(page);
  await page.evaluate(() => PL.ui.go('aktiviteter'));
  await page.waitForSelector('#aktList .ck');
  await page.locator('#aktList .ck').nth(1).focus();
  await page.keyboard.press('Space');
  await page.waitForTimeout(150);
  assert(await page.evaluate(() => document.activeElement.matches('#aktList .ck')), 'fokus tappades');
  await page.fill('[data-in=filtQ]', 'pass');
  await page.waitForTimeout(350);
  await page.keyboard.type('er');
  await page.waitForTimeout(350);
  assert((await page.inputValue('[data-in=filtQ]')) === 'passer', 'markören flyttades');
});

test('Formulär: osparat skyddas, och Avbryt i en fråga behåller formuläret', async () => {
  const {page} = await open();
  await sample(page);
  await page.click('.home .item .t');
  await page.waitForSelector('#f_title');
  await page.fill('#f_title', 'Ny rubrik');
  await page.keyboard.press('Escape');
  await page.waitForSelector('#ask[open]');
  await page.click('#askF button >> nth=0');
  assert((await page.inputValue('#f_title')) === 'Ny rubrik', 'texten försvann');
  await page.click('#dlgF .danger');
  await page.waitForSelector('#ask[open]');
  await page.click('#askF button >> nth=0');
  assert(await page.isVisible('#f_title'), 'formuläret stängdes');
  await page.click('#dlgF .pri');
  await page.waitForFunction(() => PL.all('tasks').some(t => t.title === 'Ny rubrik'));
});

test('Fånga: från tangentbordet, från en länk och från delning', async () => {
  const {ctx, page} = await open();
  await sample(page);
  await saved(page);
  await page.keyboard.press('n');
  await page.keyboard.type('Avstämning @Maria på torsdag 10:00');
  await page.waitForSelector('#capPrev .chip');
  await page.keyboard.press('Enter');
  assert(
    await page.evaluate(() => PL.all('meetings').some(m => m.title === 'Avstämning' && m.time === '10:00' && m.people.length === 1)),
    'mötet saknas'
  );
  await saved(page);
  const p = await tab(ctx, URL_ + '#fanga=Ring%20leverant%C3%B6ren%20fredag');
  assert((await p.inputValue('#capIn')) === 'Ring leverantören fredag', 'texten fylldes inte i');
  assert(
    await p.evaluate(() => !location.hash.includes('fanga') && !PL.all('tasks').some(t => t.title === 'Ring leverantören')),
    'sparades utan bekräftelse'
  );
});

test('Offline, uppdatering och andra appars cache', async () => {
  const dir = await mkdtemp(join(tmpdir(), 'polaris-'));
  await cp(ROOT, dir, {recursive: true, filter: s => !/node_modules|\.git($|\/)/.test(s)});
  const s = await serve(dir);
  const {ctx, page} = await open({serviceWorkers: 'allow'});
  await page.goto(s.url);
  await page.evaluate(() => caches.open('hoptics-files-v1'));
  await page.evaluate(() => navigator.serviceWorker.ready);
  await page.waitForFunction(() => navigator.serviceWorker.controller);
  await sample(page);
  await saved(page);
  await ctx.setOffline(true);
  await page.reload();
  await page.waitForSelector('.hero');
  await ctx.setOffline(false);
  const from = await ctx.newPage();
  await from.setContent(
    '<form method="post" enctype="multipart/form-data" action="' + s.url + 'dela"><input name="text" value="Delad å text"></form>'
  );
  await from.evaluate(() => document.forms[0].submit());
  await from.waitForSelector('#capIn');
  await until(from, () => document.querySelector('#capIn').value === 'Delad å text');
  await from.close();
  await writeFile(
    join(dir, 'sw.js'),
    (await readFile(join(dir, 'sw.js'), 'utf8')).replace(/const VERSION = '[^']*'/, "const VERSION = 'nasta'")
  );
  await page.evaluate(async () => (await navigator.serviceWorker.getRegistration()).update());
  await page.waitForSelector('[data-a=updateApp]');
  await Promise.all([page.waitForEvent('load'), page.click('[data-a=updateApp]')]);
  await page.waitForSelector('.hero');
  const keys = await page.evaluate(() => caches.keys());
  assert(keys.includes('hoptics-files-v1') && keys.includes('polaris-nasta') && keys.length === 2, 'cachar: ' + keys);
  await ctx.close();
  s.close();
});

test('Mobil: inget sticker ut och alla knappar går att träffa', async () => {
  const {page} = await open({viewport: {width: 360, height: 740}, isMobile: true, hasTouch: true});
  await sample(page);
  await page.evaluate(() => (PL.st.S.settings.level = 'avancerad'));
  const bad = [];
  for (const v of await page.evaluate(() => [
    ...PL.ui.NAV.flatMap(g => g[1]),
    ...PL.ui.SYSTEM,
    'meny',
    'projekt-' + PL.all('projects')[0].id,
    'mote-' + PL.all('meetings')[0].id,
    'person-' + PL.all('people')[0].id
  ])) {
    await page.evaluate(h => (location.hash = h), v);
    await page.waitForTimeout(80);
    const r = await page.evaluate(() => ({
      over: document.documentElement.scrollWidth - innerWidth,
      small: [...document.querySelectorAll('#main button, #main a, #main input')]
        .filter(e => {
          const b = e.getBoundingClientRect();
          return b.width && !e.matches('.lnk, p a, .small a, td a, h3 a, .item a, details a, h4 *') && (b.height < 24 || b.width < 24);
        })
        .map(e => e.outerHTML.slice(0, 80))
    }));
    if (r.over > 0 || r.small.length) bad.push(v + ' ' + JSON.stringify(r));
  }
  assert(!bad.length, bad.join('\n'));
});

test('Snabb även med 2 000 aktiviteter', async () => {
  const {page} = await open();
  await sample(page);
  const ms = await page.evaluate(async () => {
    const S = PL.model.testData(2000);
    S.settings.level = 'avancerad';
    PL.st.load(S);
    const out = {};
    for (const v of ['hem', 'idag', 'vecka', 'aktiviteter', 'portfolj', 'rapporter', 'analys', 'inkorg']) {
      PL.ui.go(v);
      await new Promise(r => setTimeout(r, 60));
      const a = [1, 2, 3].map(i => {
        const t = performance.now();
        PL.update(PL.st.S.tasks[i].id, {title: 'Ändrad ' + i});
        return performance.now() - t;
      });
      out[v] = Math.round(a.sort((x, y) => x - y)[1]);
    }
    return out;
  });
  console.log('   ms per ändring:', JSON.stringify(ms));
  const slow = Object.entries(ms).filter(([, x]) => x > 250);
  assert(!slow.length, 'långsamma vyer: ' + JSON.stringify(slow));
});

/* ---------- Vanliga misstag ---------- */
const titles = p => p.evaluate(() => PL.all('tasks').map(t => t.title));
const has = (p, f, arg, msg) => p.waitForFunction(f, arg, {timeout: 3000, polling: 50}).catch(() => assert(false, msg));
const answer = async (p, text) => {
  await p.waitForSelector('#ask[open]');
  await p.click(`#askF button:text-is("${text}")`);
  await p.waitForSelector('#ask', {state: 'hidden'});
};
const save = p => p.click('#dlgF .pri');
const chooseFile = async (p, act, name, buffer) => {
  const [c] = await Promise.all([p.waitForEvent('filechooser'), p.evaluate(a => void PL.act[a]({dataset: {}}), act)]);
  await c.setFiles({name, mimeType: 'text/plain', buffer: Buffer.from(buffer)});
};
const toast = (p, re) =>
  p.waitForFunction(r => new RegExp(r).test(document.querySelector('#toast.on')?.innerText || ''), re.source, {timeout: 5000});

test('Misstag: klistrar in en lista, fångar samma sak två gånger och stavar fel', async () => {
  const {ctx, page} = await open({permissions: ['clipboard-read', 'clipboard-write']});
  await sample(page);
  await page.evaluate(() => navigator.clipboard.writeText('- Hyr lokal\r\n- Tryck broschyr\r\n'));
  await page.click('#capIn');
  await page.keyboard.press('Control+v');
  await page.waitForSelector('.seg');
  await page.keyboard.press('Enter');
  await has(
    page,
    () => PL.all('tasks').filter(t => /^(Hyr lokal|Tryck broschyr)$/.test(t.title)).length === 2,
    null,
    'raderna blev inte två saker'
  );
  await page.fill('#capIn', 'hyr lokal!');
  await page.keyboard.press('Enter');
  await toast(page, /Finns redan/);
  assert((await titles(page)).filter(t => /^hyr lokal/i.test(t)).length === 1, 'dubblett');
  await page.click('#toast >> text=Lägg till ändå');
  assert((await titles(page)).filter(t => /^hyr lokal/i.test(t)).length === 2, 'gick inte att lägga till ändå');
  await page.fill('#capIn', 'Skicka karta @Mraia #Pasersystem');
  await page.click('#capPrev >> text=Menade du Maria Lind?');
  assert((await page.inputValue('#capIn')).includes('@Maria'), 'namnet rättades inte');
  await page.fill('#capIn', 'Beställ blommor @Mraia');
  await page.keyboard.press('Enter');
  await page.click('#toast >> text=Ja, Maria Lind');
  assert(
    await page.evaluate(() => PL.all('tasks').some(t => t.title === 'Beställ blommor' && t.owner === 'Maria Lind')),
    'personen byttes inte'
  );
  await page.fill('#capIn', 'Lång text. ' + 'ord '.repeat(80));
  await page.keyboard.press('Enter');
  const long = await page.evaluate(() => PL.all('tasks').find(t => t.title.startsWith('Lång text')));
  assert(long.title.length <= 90 && long.note.length > 300, 'lång text blev en lång rubrik');
  await ctx.close();
});

const paste = async (p, text, sel = '#capIn') => {
  await p.evaluate(x => navigator.clipboard.writeText(x), text);
  await p.click(sel);
  await p.keyboard.press('Control+v');
};
const clip = {permissions: ['clipboard-read', 'clipboard-write']};
const find = (p, title) => p.evaluate(x => PL.all('tasks').find(t => t.title === x), title);
const closed = p => p.waitForSelector('#dlg', {state: 'hidden'});

test('Kort: en inklistrad text blir flera kort eller ett, och valet går att ändra', async () => {
  const {page} = await open(clip);
  await sample(page);
  const text = '1. Riv vägg\r\n2) Måla dörr @Maria fredag\r\n\r\n☐ Städa förråd\r\n\t• Köp hyllor';
  const n = (await titles(page)).length;
  await paste(page, text);
  assert(await page.isChecked('[name=cdM][value=many]'), 'en lista föreslog inte flera kort');
  assert((await page.innerText('#cdN')) === '4 kort', 'fel antal: ' + (await page.innerText('#cdN')));
  await page.check('[name=cdM][value=one]', {force: true});
  assert((await page.inputValue('#cdT')) === 'Riv vägg', 'rubriken är inte första raden');
  assert((await page.inputValue('#cdX')).split('\n').length === 4, 'raderna försvann i ett kort');
  await page.check('[name=cdM][value=many]', {force: true});
  assert((await page.innerText('#cdN')) === '4 kort', 'byte fram och tillbaka tappade rader');
  await page.click('#dlgF .pri');
  await closed(page);
  const all = await titles(page);
  assert(all.length === n + 4, 'fel antal kort');
  for (const x of ['Riv vägg', 'Måla dörr', 'Städa förråd', 'Köp hyllor']) assert(all.includes(x), 'saknar ' + x + ': ' + all);
  assert((await find(page, 'Måla dörr')).due, 'datum på raden lästes inte');
  await page.click('#toast >> text=Ångra');
  assert((await titles(page)).length === n, 'ett ångra tog inte bort alla kort');

  const mail =
    'Hej Anton,\n\nVi behöver flytta leveransen till mars. Orsaken är att panelerna är försenade.\n\n- Ny tid: 14 mars\n- Kontakt: Maria\n\nMvh';
  await paste(page, mail);
  assert(await page.isChecked('[name=cdM][value=one]'), 'ett mejl föreslog inte ett kort');
  assert(
    (await page.inputValue('#cdT')) === 'Vi behöver flytta leveransen till mars.',
    'hälsningen blev rubrik: ' + (await page.inputValue('#cdT'))
  );
  await page.fill('#cdT', 'Flytta leveransen');
  await page.check('[name=cdM][value=many]', {force: true});
  assert(!(await page.inputValue('#cdX')).includes('Flytta leveransen'), 'rubriken blev en extra rad');
  await page.check('[name=cdM][value=one]', {force: true});
  assert((await page.inputValue('#cdT')) === 'Flytta leveransen', 'den egna rubriken försvann');
  await page.focus('#cdT');
  await page.keyboard.press('Enter');
  await closed(page);
  const card = await find(page, 'Flytta leveransen');
  assert((await titles(page)).length === n + 1, 'ett kort blev flera');
  assert(card.note === mail, 'texten ändrades: ' + JSON.stringify(card.note));
  assert((await page.inputValue('#capIn')) === '', 'fältet tömdes inte');
});

test('Kort: lång text syns på kortet och går att dela upp senare', async () => {
  const {page} = await open(clip);
  await sample(page);
  const long =
    'Panelerna är försenade och därför måste hela leveransen flyttas till mars, vilket påverkar både hus 4 och hus 7. Ring Elin.';
  await paste(page, long + '\n' + Array.from({length: 12}, (_, i) => 'Stycke ' + (i + 1)).join('\n'));
  await page.check('[name=cdM][value=one]', {force: true});
  await page.click('#dlgF .pri');
  await closed(page);
  const t = await page.evaluate(() => PL.all('tasks').find(x => (x.note || '').includes('Stycke 12')));
  assert(t.title.length <= 90 && t.note.startsWith(long), 'början av texten försvann ur kortet');
  await page.evaluate(id => ((PL.ui.state.triFirst = id), PL.ui.go('inkorg')), t.id);
  await page.waitForSelector('.cardtext');
  const h = () => page.evaluate(() => document.querySelector('.cardtext').offsetHeight);
  const short = await h();
  await page.click('[data-a=textMore]');
  assert((await h()) > short * 1.5, 'Visa allt visar inte allt');
  await page.click('.more >> text=Fler val');
  await page.click('[data-a=cardSplit]');
  assert(await page.isHidden('.seg'), 'valet ska inte visas när man delar upp');
  assert((await page.innerText('#dlgF .pri')) === 'Skapa 13 kort', await page.innerText('#dlgF .pri'));
  await page.click('#dlgF .pri');
  await closed(page);
  assert(!(await page.evaluate(id => !!PL.get(id), t.id)), 'originalet ligger kvar');
  assert((await titles(page)).filter(x => /^Stycke/.test(x)).length === 12, 'raderna blev inte kort');
  await page.click('#bUndo');
  assert(
    await page.evaluate(id => !!PL.get(id) && !PL.all('tasks').some(x => x.title === 'Stycke 1'), t.id),
    'gick inte att ångra i ett steg'
  );
});

test('Kort: rätt projekt, dubbletter, knappen, delning och formulär', async () => {
  const {ctx, page} = await open(clip);
  await sample(page);
  const pid = await page.evaluate(() => PL.all('projects')[1].id);
  await page.evaluate(id => PL.ui.go('projekt', id), pid);
  await page.click('#capMany');
  assert(await page.evaluate(() => document.activeElement.id === 'cdX'), 'textrutan har inte fokus');
  assert((await page.inputValue('#cdP')) === pid, 'projektet man står i är inte förvalt');
  await page.fill('#cdX', 'Rensa kanal\nrensa kanal!\nByt filter\nMöte @Elin imorgon 14:30\nRing @Mraia');
  await page.click('#cdF >> text=Menade du Maria Lind?');
  await page.waitForFunction(() => document.querySelector('#dlgF .pri').textContent === 'Skapa 4 kort');
  assert((await page.innerText('#cdS')).includes('1 blir ett möte'), 'mötet syns inte i förväg');
  await page.keyboard.press('Control+Enter');
  await closed(page);
  const made = await page.evaluate(
    id => PL.all('tasks').filter(t => t.pid === id && /^(Rensa kanal|Byt filter|Ring)$/i.test(t.title)),
    pid
  );
  assert(made.length === 3 && made.every(t => t.status === 'todo' && !t.due), 'fel kort i projektet: ' + JSON.stringify(made));
  assert(
    made.some(t => t.owner === 'Maria Lind'),
    'namnet rättades inte'
  );
  assert(await page.evaluate(id => PL.all('meetings').some(m => m.time === '14:30' && m.pids.includes(id)), pid), 'mötet saknas');
  /* I formuläret är det redan ett kort */
  await page.evaluate(() => PL.ui.newObj('task'));
  await paste(page, 'Beställ skyltar\nHus 4\nHus 7', '#f_title');
  assert(
    (await page.inputValue('#f_title')) === 'Beställ skyltar' && (await page.inputValue('#f_note')) === 'Hus 4\nHus 7',
    'texten hamnade fel i formuläret'
  );
  await page.evaluate(() => PL.ui.close());
  await saved(page);
  const p = await tab(ctx, URL_ + '#fanga=' + encodeURIComponent('Från telefonen\nMät rum\nMät tak'));
  await p.waitForSelector('.seg');
  assert((await p.innerText('#cdN')) === '3 kort', 'delade rader slogs ihop');
  await p.click('#dlgF button >> text=Avbryt');
  await p.evaluate(() => PL.act.cardsOpen({text: Array.from({length: 501}, (_, i) => 'Rad ' + i).join('\n')}));
  await p.click('#dlgF .pri');
  await toast(p, /Högst 500/);
  await p.fill('#cdX', Array.from({length: 500}, (_, i) => 'Rad ' + i).join('\n'));
  const ms = await p.evaluate(async () => {
    const a = performance.now();
    document.querySelector('#dlgF .pri').click();
    while (document.querySelector('#dlg').open) await new Promise(r => setTimeout(r, 5));
    return Math.round(performance.now() - a);
  });
  console.log('   500 kort på', ms, 'ms');
  assert(ms < 3000, 'för långsamt: ' + ms);
});

test('Misstag: tal med komma, orimliga datum och omöjliga beroenden', async () => {
  const {page} = await open();
  await sample(page);
  const id = await page.evaluate(() => PL.all('tasks').find(t => t.status === 'todo' && !t.deps.length).id);
  const edit = x => page.evaluate(i => PL.ui.edit(i), x);
  const get = (x, k) => page.evaluate(([i, f]) => PL.get(i)[f], [x, k]);
  await edit(id);
  await page.fill('#f_effort', '1,5');
  await page.focus('#f_title');
  await page.keyboard.press('Enter');
  await page.waitForSelector('#dlg', {state: 'hidden'});
  assert((await get(id, 'effort')) === 1.5, 'insats blev ' + (await get(id, 'effort')));
  await edit(id);
  await page.fill('#f_effort', 'två');
  await save(page);
  assert(await page.isVisible('.issue.stop'), 'text i ett talfält gick igenom');
  await page.fill('#f_effort', '30 min');
  await page.fill('#f_due', '0202-01-05');
  await save(page);
  assert(await page.isVisible('.issue.stop'), 'år 202 gick igenom');
  await page.fill('#f_due', '2020-01-07');
  await save(page);
  assert(await page.isVisible('.issue.ask'), 'passerat datum gav ingen fråga');
  await save(page);
  await page.waitForSelector('#dlg', {state: 'hidden'});
  assert((await get(id, 'due')) === '2020-01-07' && (await get(id, 'effort')) === 0.5, 'gick inte att spara ändå');
  const p = await page.evaluate(() => PL.all('projects')[0].id);
  await edit(p);
  await page.fill('#f_start', '2027-05-01');
  await page.fill('#f_end', '2027-01-01');
  await save(page);
  assert(await page.isVisible('.issue.stop'), 'slut före start gick igenom');
  await page.evaluate(() => PL.ui.close());
  const loop = await page.evaluate(() => {
    const [a, b] = PL.all('tasks').filter(t => t.status === 'todo');
    PL.update(a.id, {deps: [b.id]});
    return PL.model.check('task', {...b, deps: [a.id]}, b).some(x => x.lvl === 'stop' && x.f === 'deps');
  });
  assert(loop, 'två aktiviteter kan vänta på varandra');
  await page.evaluate(i => PL.act.budget({dataset: {id: i}}), p);
  await page.fill('#bT', '2,4 mkr');
  await page.fill('#bS', '250 000 kr');
  await save(page);
  const b = await get(p, 'budget');
  assert(b.total === 2400000 && b.spent === 250000, 'budget blev ' + JSON.stringify(b));
});

test('Misstag: glömmer spara anteckningar, dubbelklickar och stänger fliken', async () => {
  const {page} = await open();
  await sample(page);
  await page.evaluate(() => PL.ui.go('mote', PL.all('meetings')[0].id));
  await page.waitForSelector('#mtNotes');
  await page.click('#mtNotes');
  await page.keyboard.type('Viktigt att komma ihåg');
  await page.evaluate(() => PL.ui.render()); // något annat på sidan ändras
  assert((await page.inputValue('#mtNotes')) === 'Viktigt att komma ihåg', 'texten försvann vid omritning');
  await page.reload();
  await page.waitForSelector('#mtNotes');
  assert((await page.inputValue('#mtNotes')) === 'Viktigt att komma ihåg', 'texten försvann vid omladdning');
  await page.evaluate(() => PL.ui.newObj('task'));
  await page.fill('#f_title', 'Bara en gång');
  assert(await page.evaluate(() => PL.ui.unsaved()), 'osparat formulär upptäcktes inte');
  await page.dblclick('#dlgF .pri');
  await page.waitForSelector('#dlg', {state: 'hidden'});
  assert((await titles(page)).filter(t => t === 'Bara en gång').length === 1, 'dubbelklick skapade två');
  const done = await page.evaluate(() => {
    const t = PL.all('tasks').find(x => x.status === 'todo');
    PL.update(t.id, {status: 'done'});
    const a = PL.get(t.id).doneAt;
    PL.update(t.id, {status: 'todo'});
    return [a, PL.get(t.id).doneAt];
  });
  assert(done[0] && !done[1], 'klardatum följer inte statusen');
});

test('Misstag: stänger fliken direkt efter en ändring', async () => {
  for (let i = 0; i < 6; i++) {
    const {ctx, page} = await open();
    await sample(page);
    if (i % 2) await saved(page);
    await page.fill('#capIn', 'Sista ändringen');
    await page.keyboard.press('Enter');
    if (i < 3) await page.reload();
    else {
      await page.close({runBeforeUnload: true});
      await new Promise(r => setTimeout(r, 200));
    }
    const p = i < 3 ? page : await tab(ctx);
    await has(
      p,
      () => window.PL && PL.st.S && PL.all('tasks').some(t => t.title === 'Sista ändringen'),
      null,
      `ändringen försvann, försök ${i + 1}`
    );
    await saved(p);
    assert(await p.evaluate(() => !localStorage.getItem('plapp.rescue')), 'nödkopian ligger kvar');
    await ctx.close();
  }
});

test('Misstag: tar bort, avslutar eller pausar ett projekt med öppna aktiviteter', async () => {
  const {page} = await open();
  await sample(page);
  const [p, n] = await page.evaluate(() => {
    const o = PL.all('projects')[0];
    return [o.id, PL.all('tasks').filter(t => t.pid === o.id).length];
  });
  const count = () => page.evaluate(i => PL.all('tasks').filter(t => t.pid === i).length, p);
  await page.evaluate(i => PL.ui.edit(i), p);
  await page.click('#dlgF .danger');
  await answer(page, 'Avbryt');
  assert((await count()) === n, 'Avbryt tog bort');
  await page.click('#dlgF .danger');
  await answer(page, 'Ta bort allt');
  await has(page, i => !PL.get(i) && !PL.all('tasks').some(t => t.pid === i), p, 'allt togs inte bort');
  await page.click('#bUndo');
  assert((await count()) === n, 'gick inte att ångra');
  await page.evaluate(i => PL.ui.edit(i), p);
  await page.selectOption('#f_status', 'Avslutat');
  await save(page);
  await answer(page, 'Släpp dem');
  await page.waitForSelector('#dlg', {state: 'hidden'});
  assert(
    await page.evaluate(
      i =>
        PL.all('tasks')
          .filter(t => t.pid === i && !t.auto)
          .every(t => ['done', 'dropped'].includes(t.status)),
      p
    ),
    'öppna aktiviteter blev kvar'
  );
  const planned = await page.evaluate(() => {
    const o = PL.all('projects')[1];
    PL.update(o.id, {status: 'Pausat'});
    return PL.model
      .schedule()
      .days.flatMap(d => d.items)
      .filter(i => i.t.pid === o.id).length;
  });
  assert(planned === 0, 'pausat projekt planeras');
});

test('Misstag: väljer fel fil eller en fil från svenska Excel', async () => {
  const {page} = await open();
  await sample(page);
  await chooseFile(page, 'plannerImport', 'plan.xlsx', [0x50, 0x4b, 3, 4]);
  await toast(page, /Excel/);
  await chooseFile(page, 'plannerImport', 'tom.csv', []);
  await toast(page, /tom/);
  await chooseFile(page, 'plannerImport', 'annat.csv', 'Kolumn A;Kolumn B\n1;2');
  await toast(page, /Kolumn A/);
  const csv = Buffer.from('Rubrik;Förfallodatum\r\nÅtgärda dörr;24/12/2027\r\nMät ljus;12/30/2027\r\n', 'latin1');
  await chooseFile(page, 'plannerImport', 'plan.csv', csv);
  await page.waitForSelector('#dlg[open]');
  await save(page);
  assert(
    await page.evaluate(() => PL.all('tasks').some(t => t.title === 'Åtgärda dörr' && t.due === '2027-12-24')),
    'å, ä, ö eller datum blev fel'
  );
  assert(
    await page.evaluate(() => PL.all('tasks').some(t => t.title === 'Mät ljus' && t.due === '2027-12-30')),
    'amerikanskt datum blev fel'
  );
  await page.waitForSelector('#dlg', {state: 'hidden'});
  await chooseFile(page, 'plannerImport', 'plan.csv', csv);
  await page.waitForSelector('#dlg[open]');
  await save(page);
  await toast(page, /finns redan/);
  await chooseFile(page, 'restore', 'konfig.json', '{"plappConfig":1,"config":{}}');
  await toast(page, /konfigurationsfil/);
  await chooseFile(page, 'cfgImport', 'kopia.json', '{"plappBackup":2}');
  await toast(page, /säkerhetskopia/);
  await chooseFile(page, 'restore', 'trasig.json', 'null');
  await toast(page, /ingen PoLaris-data/);
});

test('Misstag: börjar jobba i exempeldatan och rensar av misstag', async () => {
  const {page} = await open();
  await sample(page);
  await page.fill('#capIn', 'Min egen sak');
  await page.keyboard.press('Enter');
  await page.click('[data-a=startReal]');
  await answer(page, 'Börja');
  await has(
    page,
    () =>
      PL.all('tasks')
        .map(t => t.title)
        .join() === 'Min egen sak',
    null,
    'fel saker blev kvar'
  );
  await page.fill('#oName', 'Anton');
  await page.keyboard.press('Enter');
  await page.click('text=Hoppa över');
  await page.click('#onb .pri');
  assert((await titles(page)).length === 1, 'egen data försvann i introduktionen');
  await page.evaluate(() => void PL.act.clearAll());
  await page.waitForSelector('#ask[open]');
  await page.click('#askF .danger');
  assert(await page.isVisible('#ask'), 'rensade utan ordet');
  await page.click('#askF button >> nth=0');
  assert((await titles(page)).length === 1, 'rensade trots Avbryt');
  const other = await page.evaluate(() => PL.loadTests().then(() => JSON.stringify({plappBackup: 2, enc: false, data: PL.model.sample()})));
  await chooseFile(page, 'restore', 'kopia.json', other);
  await answer(page, 'Återställ');
  await has(page, () => PL.all('tasks').length > 5, null, 'exemplen laddades inte');
  await saved(page);
  await page.reload(); // ångra finns inte längre, men en återställningspunkt gör det
  await has(page, () => window.PL && PL.bootMs, null, 'startade inte');
  const points = await page.evaluate(() => PL.st.snapshots());
  assert(
    points.some(k => k.length > 10),
    'ingen punkt före bytet: ' + points
  );
  await page.evaluate(
    k => void PL.act.snapRestore({dataset: {id: k}}),
    points.find(k => k.length > 10)
  );
  await answer(page, 'Gå tillbaka');
  await has(page, () => PL.all('tasks').length === 1, null, 'återställningspunkten gav fel innehåll');
});

test('Misstag: glömd lösenfras, mellanslag på slutet och Caps Lock', async () => {
  const {page} = await open();
  await sample(page);
  await page.evaluate(p => PL.st.setPass(p), PASS);
  const copy = await page.evaluate(() => JSON.stringify({plappBackup: 2, enc: false, data: PL.st.S}));
  await page.evaluate(() => PL.st.lock());
  await page.fill('#unP', PASS + ' ');
  await page.click('#unl .pri');
  await page.waitForSelector('.hero');
  await page.evaluate(() => PL.st.lock());
  await page.waitForSelector('#unP');
  await page.evaluate(() => {
    const e = new KeyboardEvent('keyup', {key: 'A', bubbles: true, modifierCapsLock: true});
    document.querySelector('#unP').dispatchEvent(e);
  });
  assert(await page.isVisible('.caps'), 'ingen varning för Caps Lock');
  await chooseFile(page, 'restoreFresh', 'kopia.json', copy);
  await page.waitForSelector('#ask[open]');
  await page.fill('#askB input', 'ersätt');
  await page.click('#askF .danger');
  await page.waitForSelector('.hero');
  assert(await page.isHidden('#lock'), 'låset ligger kvar');
  assert((await titles(page)).length > 5, 'kopian lästes inte');
});

test('Automatisk säkerhetskopia: skrivs krypterad, överlever omstart och skrivs aldrig över av en tom app', async () => {
  const {page} = await open();
  await sample(page);
  const fake = () =>
    (window.showSaveFilePicker = async () => (await navigator.storage.getDirectory()).getFileHandle('kopia.json', {create: true}));
  const read = () =>
    page.evaluate(async () => (await (await (await navigator.storage.getDirectory()).getFileHandle('kopia.json')).getFile()).text());
  await page.evaluate(fake);
  await page.evaluate(p => PL.st.setPass(p), PASS);
  await page.evaluate(() => {
    PL.st.S.sample = false;
    PL.act.captureText('Hemlig uppgift');
  });
  await page.evaluate(() => PL.act.autoPick());
  const file = await read();
  assert(JSON.parse(file).sealed && !file.includes('Hemlig'), 'kopian är inte krypterad');
  await page.reload();
  await page.fill('#unP', PASS);
  await page.click('#unl .pri');
  await page.waitForSelector('#main h1');
  assert((await page.evaluate(() => PL.autoBackup.state)) === 'on', 'återupptogs inte efter omstart');
  await page.evaluate(async () => {
    PL.act.captureText('Senare uppgift');
    await PL.st.saveNow();
    await PL.autoBackup.write();
  });
  const later = await read();
  assert(later !== file, 'uppdaterades inte');
  await page.evaluate(async () => {
    PL.COLLS.forEach(c => (PL.st.S[c] = []));
    PL.st.touch();
    await PL.st.saveNow();
    await PL.autoBackup.write();
  });
  assert((await read()) === later, 'en tom app skrev över kopian');
  const {page: other} = await open();
  await chooseFile(other, 'restoreFresh', 'kopia.json', later);
  await other.waitForSelector('#ask[open]');
  await other.fill('#askB input', PASS);
  await other.keyboard.press('Enter');
  await has(
    other,
    () => PL.st.S.settings.onboarded && PL.all('tasks').some(x => x.title === 'Senare uppgift'),
    null,
    'kopian gick inte att återställa'
  );
});

const begin = async page => {
  await page.fill('#oName', 'Anton');
  await page.keyboard.press('Enter');
  await page.click('text=Hoppa över');
  await page.click('#onb .pri');
  await page.waitForSelector('.hero');
};
test('Ny användare: en enda uppgift som heter Example task, inget annat', async () => {
  const {page} = await open();
  assert(!(await page.evaluate(() => !!PL.model.sample || PL.tests.length)), 'testdata laddas vid start');
  await begin(page);
  const all = await page.evaluate(() => PL.COLLS.flatMap(c => PL.all(c).map(o => c + ':' + (o.title || o.name))));
  assert(String(all) === 'tasks:Example task', 'fel innehåll: ' + all);
  assert(!(await page.innerText('#banners')).trim(), 'banderoll hos ny användare');
  assert(await page.isDisabled('#bUndo'), 'Ångra leder tillbaka till välkomstsidan');
  assert((await page.innerText('.next h2')) === 'Sortera ”Example task”', 'Hem visar inte uppgiften');
  await page.click('.next .pri');
  await page.click('.tri >> text=Idag');
  await page.evaluate(() => PL.ui.go('hem'));
  await has(page, () => document.querySelector('.next h2').textContent === 'Example task', null, 'uppgiften hamnade inte i planen');
  await page.click('.next .pri');
  await saved(page);
  await page.reload();
  await page.waitForSelector('.hero');
  assert((await titles(page)).length === 1, 'uppgiften kom tillbaka');
  const text = await page.evaluate(async () => {
    const out = [];
    for (const x of ['data', 'diagnostik', 'installningar', 'start']) {
      PL.ui.go(x);
      await new Promise(r => setTimeout(r, 60));
      out.push(document.querySelector('#main').innerText);
    }
    return out.join(' ');
  });
  assert(!/exempeldata|testdata/i.test(text), 'exempeldata går att ladda i appen');
});

test('Tips: kommer första gången på varje sida, ett i taget, och går att stänga av', async () => {
  const {page} = await open({tips: true});
  await begin(page);
  const title = () => page.innerText('#tip h2');
  await page.waitForSelector('#tip:not([hidden])');
  assert((await title()) === 'Skriv som du pratar', 'fel första tips: ' + (await title()));
  await page.click('#tip .chip:text-is("på torsdag")');
  await page.click('#tip .chip:text-is("2h")');
  assert((await page.inputValue('#capIn')) === 'Ring leverantören på torsdag 2h', 'prova fyllde inte i fältet');
  assert((await page.innerText('#capPrev')).includes('Insats 2 h'), 'tolkningen syns inte');
  const [top, bar] = await page.evaluate(() => [
    document.querySelector('#tip').getBoundingClientRect().top,
    document.querySelector('#capPrev').getBoundingClientRect().bottom
  ]);
  assert(top >= bar, 'tipset täcker tolkningen');
  await page.fill('#capIn', '');
  await page.click('#tip .pri');
  assert((await title()).startsWith('Hem'), await title());
  await page.click('#tip .pri');
  assert((await title()) === 'Hitta allt härifrån', await title());
  await page.click('#tip .pri');
  assert(await page.isHidden('#tip'), 'fler tips än tre i följd');
  await page.click('.next .pri');
  await page.waitForSelector('#tip:not([hidden])');
  assert((await title()).startsWith('Inkorg'), await title());
  await page.keyboard.press('Escape');
  assert(await page.isHidden('#tip'), 'Escape stänger inte');
  await page.evaluate(() => PL.ui.go('hem'));
  await page.waitForTimeout(1200);
  assert(await page.isHidden('#tip'), 'ett sett tips kom tillbaka');
  /* Aldrig mitt i skrivandet */
  await page.evaluate(() => PL.ui.go('vecka'));
  await page.fill('#capIn', 'Jag skriver');
  await page.waitForTimeout(1300);
  assert(await page.isHidden('#tip'), 'tips medan man skriver');
  await page.fill('#capIn', '');
  await page.waitForSelector('#tip:not([hidden])');
  await saved(page);
  await page.click('#tip >> text=Visa inga tips');
  await saved(page);
  await page.reload();
  await page.evaluate(() => PL.ui.go('rapporter'));
  await page.waitForTimeout(1300);
  assert(await page.isHidden('#tip'), 'tips trots att de är avstängda');
  /* Alla sidor i menyn har ett tips, och allt går att läsa i efterhand */
  const missing = await page.evaluate(() =>
    [...PL.ui.NAV.flatMap(g => g[1]), ...PL.ui.SYSTEM, 'projekt', 'mote'].filter(
      x => !['tips', 'diagnostik'].includes(x) && !PL.tips.list.some(t => t.view === x && !t.more)
    )
  );
  assert(!missing.length, 'sidor utan tips: ' + missing);
  const long = await page.evaluate(() =>
    PL.tips.list.map(t => (typeof t.text === 'function' ? t.text() : t.text)).filter(x => x.split(' ').length > 22)
  );
  assert(!long.length, 'för långa tips: ' + long.join(' | '));
  await page.evaluate(() => PL.act.tipsAll());
  assert((await page.locator('.tiprow').count()) > 25, 'alla tips syns inte');
  await page.click('[data-a=tipReset]');
  await page.waitForSelector('#tip:not([hidden])');
});

test('Tidsvinst: uträkningen stämmer och går att ändra', async () => {
  const {page} = await open();
  await sample(page);
  await page.evaluate(() => PL.act.tipTime());
  const sum = () => page.evaluate(() => PL.time.total());
  const before = await sum();
  const own = await page.evaluate(() => PL.time.jobs().reduce((s, j) => s + ((j.hand - j.app) * j.n * 44) / 60, 0));
  assert(Math.abs(before - own) < 0.001, 'summan stämmer inte');
  await page.fill('[data-id=rapport][data-k=n]', '2');
  await page.keyboard.press('Tab');
  assert(Math.abs((await sum()) - before - 22) < 0.001, 'en rapport till i veckan ska ge 22 timmar till');
  await page.fill('[data-id=rapport][data-k=hand]', 'mycket');
  await page.keyboard.press('Tab');
  await toast(page, /rimligt/);
  assert((await page.inputValue('[data-id=rapport][data-k=hand]')) === '35', 'fel värde låg kvar');
  await page.click('[data-a=timeReset]');
  assert((await sum()) === before, 'återställning');
});

/* Letar efter text som klämts ihop, bryts mitt i ett ord eller ligger ovanpå annan text */
const broken = () => {
  const out = [],
    vis = e => e.checkVisibility({visibilityProperty: true, opacityProperty: true}),
    root = [...document.querySelectorAll('dialog[open]')].pop() || document.querySelector('#main');
  const w = document.createTreeWalker(root, 4);
  let n;
  const boxes = [];
  while ((n = w.nextNode())) {
    const s = n.textContent.trim(),
      p = n.parentElement;
    if (!s || !vis(p) || p.closest('.sr,option,textarea,svg,script,style')) continue;
    const r = document.createRange();
    r.selectNodeContents(n);
    const rs = [...r.getClientRects()]
      .map(b => {
        let q = {left: b.left, right: b.right, top: b.top, bottom: b.bottom};
        for (let e = p; e && e !== document.body; e = e.parentElement) {
          const c = getComputedStyle(e);
          if (c.overflowX !== 'visible' || c.overflowY !== 'visible') {
            const k = e.getBoundingClientRect();
            q = {
              left: Math.max(q.left, k.left),
              right: Math.min(q.right, k.right),
              top: Math.max(q.top, k.top),
              bottom: Math.min(q.bottom, k.bottom)
            };
          }
        }
        return {...q, width: q.right - q.left, height: q.bottom - q.top};
      })
      .filter(b => b.width > 1 && b.height > 4);
    if (!rs.length) continue;
    const lines = new Set(rs.map(b => Math.round(b.top))).size,
      longest = Math.max(...s.split(/\s+/).map(x => x.length));
    if (lines >= 3 && s.length / lines < 5) out.push(['klämd', s.slice(0, 50), lines]);
    else if (lines > s.split(/[\s/-]+/).length && longest < 16) out.push(['bryts mitt i ord', s.slice(0, 50), lines]);
    rs.forEach(b => boxes.push([b, n, s]));
  }
  for (let i = 0; i < boxes.length; i++)
    for (let j = i + 1; j < boxes.length; j++) {
      const [a, x, s] = boxes[i],
        [b, y, t] = boxes[j];
      if (x === y || x.parentElement.closest('.sticky') || y.parentElement.closest('.sticky')) continue;
      const ox = Math.min(a.right, b.right) - Math.max(a.left, b.left),
        oy = Math.min(a.bottom, b.bottom) - Math.max(a.top, b.top);
      if (ox > 3 && oy > Math.min(a.height, b.height) * 0.45)
        out.push(['ligger över', s.slice(0, 30) + ' / ' + t.slice(0, 30), Math.round(ox)]);
    }
  return out;
};
test('Text: inget kläms ihop eller ligger på varandra, inte ens med långa namn', async () => {
  const {page} = await open({viewport: {width: 360, height: 780}, isMobile: true, hasTouch: true});
  await sample(page);
  const bad = [];
  const look = async where => {
    for (const x of await page.evaluate(broken)) bad.push(`${where}: ${x.join(' · ')}`);
  };
  for (const long of [false, true]) {
    await page.evaluate(more => {
      PL.st.S.settings.level = 'avancerad';
      if (!more) return;
      const tail = ' med fastighetsautomationsövervakning och tillträdesbehörigheter';
      PL.COLLS.forEach(c => PL.all(c).forEach(o => ['title', 'name', 'text'].forEach(k => o[k] && (o[k] += tail))));
      PL.st.S.config.models.forEach(m => (m.name += tail));
    }, long);
    for (const v of await page.evaluate(() => Object.keys(PL.views).filter(x => x !== 'start'))) {
      await page.evaluate(x => {
        const coll = {projekt: 'projects', person: 'people', mote: 'meetings', andring: 'changes', tjanst: 'services'}[x];
        PL.ui.go(x, coll && PL.all(coll)[0].id);
      }, v);
      await page.waitForTimeout(30);
      const n = await page.locator('#main .tabs button').count();
      for (let i = 0; i < Math.max(n, 1); i++) {
        await page.evaluate(k => {
          const b = document.querySelectorAll('#main .tabs button')[k];
          if (b) b.click();
        }, i);
        await page.waitForTimeout(30);
        await page.evaluate(() => document.querySelectorAll('#main details').forEach(d => (d.open = true)));
        await look(`${v}${n ? ` flik ${i + 1}` : ''}${long ? ' (långa namn)' : ''}`);
      }
    }
  }
  assert(!bad.length, `${bad.length} fel\n    ${bad.slice(0, 12).join('\n    ')}`);
});

test('Mörkt är standard, även före upplåsning, och valet följer med', async () => {
  const {page} = await open();
  assert((await page.getAttribute('html', 'class')).includes('t-dark'), 'inte mörkt vid första starten');
  await sample(page);
  await page.evaluate(p => PL.st.setPass(p), PASS);
  await page.evaluate(() => {
    PL.st.commit('Tema', S => (S.settings.theme = 'light'));
    PL.ui.applyLook();
  });
  await saved(page);
  await page.reload();
  await page.waitForSelector('#unP');
  assert((await page.getAttribute('html', 'class')).includes('t-light'), 'låsskärmen följer inte valt tema');
});

test('Hem är kort: högst 100 ord med exempeldata', async () => {
  const {page} = await open({viewport: {width: 1360, height: 860}});
  await sample(page);
  const words = await page.evaluate(() => document.body.innerText.split(/\s+/).filter(w => /\p{L}|\d/u.test(w)).length);
  console.log('   ord på Hem:', words);
  assert(words <= 100, words + ' ord');
});

test('Slumpklick: 400 klick förstör ingen data och ger inga fel', async () => {
  const {page} = await open();
  await sample(page);
  const r = await page.evaluate(async () => {
    let seed = 7;
    const rnd = n => ((seed = (seed * 1103515245 + 12345) % 2147483648), seed % n);
    window.open = () => null;
    HTMLAnchorElement.prototype.click = () => {};
    HTMLInputElement.prototype.showPicker = () => {};
    const never =
      /^(bLock|bUndo)$|^(lockNow|passOff|passSet|restore|restoreFresh|import|cfgImport|plannerImport|importTickets|importIcs|autoPick|clearAll|updateApp|testData|persist|graph)/;
    const views = Object.keys(PL.views).filter(v => v !== 'start');
    let clicks = 0;
    for (let i = 0; i < 400; i++) {
      if (i % 12 === 0) {
        document.querySelectorAll('dialog[open]').forEach(d => d.close());
        PL.ui.go(views[rnd(views.length)]);
        await new Promise(x => setTimeout(x, 20));
      }
      const root = [...document.querySelectorAll('dialog[open]')].pop() || document.querySelector('#app');
      const all = [...root.querySelectorAll('button,summary,input[type=checkbox],select')].filter(
        b => !b.disabled && b.offsetParent && !never.test(b.dataset.a || b.id || '')
      );
      const el = all[rnd(all.length)];
      if (!el || el.id === 'fileIn') continue;
      if (el.tagName === 'SELECT') {
        el.selectedIndex = rnd(el.options.length);
        el.dispatchEvent(new Event('change', {bubbles: true}));
      } else el.click();
      clicks++;
      await new Promise(x => setTimeout(x, 4));
    }
    document.querySelectorAll('dialog[open]').forEach(d => d.close());
    return {
      clicks,
      bad: PL.act.integrity(),
      tasks: PL.all('tasks').length,
      warn: document.querySelector('#main .warnbox')?.innerText || ''
    };
  });
  console.log('   ', JSON.stringify(r));
  assert(r.clicks > 300, 'för få klick');
  assert(!r.warn, r.warn);
  assert(!r.bad || !r.bad.length, 'trasig data: ' + JSON.stringify(r.bad));
});

let failed = 0;
const only = process.argv[2];
for (const [name, f] of tests) {
  if (only && !name.toLowerCase().includes(only.toLowerCase())) continue;
  problems.length = 0;
  const t = Date.now();
  try {
    await f();
    const p = problems.filter(x => !/ERR_INTERNET_DISCONNECTED|favicon/.test(x));
    assert(!p.length, 'fel i konsolen: ' + p.join(' | '));
    console.log('✓', name, Date.now() - t + ' ms');
  } catch (e) {
    failed++;
    console.log('✗', name, '\n   ', e.message.slice(0, 900));
  }
  for (const c of browser.contexts()) await c.close();
}
await browser.close();
site.close();
console.log(failed ? failed + ' misslyckades' : 'Allt godkänt');
process.exit(failed ? 1 : 0);

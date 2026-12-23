/* PoLaris core: verktyg, händelsebuss, modulregister, lagring, kryptering, schema och tillstånd.
   Klassiska skript (inte ES-moduler) så att appen även kan köras direkt från en mapp via file://. */
(function () {
  'use strict';
  const PL = (window.PL = window.PL || {});
  PL.VERSION = '2.3.1';

  /* ---------- Verktyg ---------- */
  const u = (PL.u = {});
  u.$ = (s, r = document) => r.querySelector(s);
  u.$$ = (s, r = document) => [...r.querySelectorAll(s)];
  u.esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({'&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'})[c]);
  u.uid = () => Date.now().toString(36).slice(-4) + Math.random().toString(36).slice(2, 8);
  u.clone = o => JSON.parse(JSON.stringify(o));
  u.debounce = (f, ms) => {
    let t;
    return (...a) => {
      clearTimeout(t);
      t = setTimeout(() => f(...a), ms);
    };
  };

  /* Tal och listor */
  u.sum = (a, f = x => x) => a.reduce((s, x) => s + (+f(x) || 0), 0);
  u.clamp = (v, a, b) => Math.max(a, Math.min(b, v));
  u.groupBy = (a, f) =>
    a.reduce((m, x) => {
      const k = f(x);
      (m[k] = m[k] || []).push(x);
      return m;
    }, {});
  u.median = a => {
    if (!a.length) return 0;
    const s = [...a].sort((x, y) => x - y);
    const m = s.length >> 1;
    return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2;
  };
  u.num = (n, dec = 0) => (Math.round((+n || 0) * 10 ** dec) / 10 ** dec).toLocaleString('sv-SE');
  u.hrs = x => {
    x = +x || 0;
    if (x < 0.95) return Math.max(5, Math.round((x * 60) / 5) * 5) + ' min';
    return u.num(Math.round(x * 2) / 2, 1) + ' h';
  };
  u.kr = n => u.num(n) + ' kr';
  /* "1 aktivitet" men "2 aktiviteter" */
  u.n = (n, one, many) => n + ' ' + (n === 1 ? one : many);

  /* Ordgränser som fungerar med å, ä och ö (JavaScripts \b gör inte det) */
  u.word = (src, flags = 'iu') => new RegExp('(?<![\\p{L}\\p{N}_])(?:' + src + ')(?![\\p{L}\\p{N}_])', flags);
  u.wordStart = (src, flags = 'iu') => new RegExp('(?<![\\p{L}\\p{N}_])(?:' + src + ')', flags);
  u.reEsc = s => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

  /* Tal som folk skriver dem: "1,5", "2 400 000", "2,4 mkr", "250 tkr". Tomt ger '', obegripligt ger NaN. */
  u.parseNum = s => {
    let t = String(s ?? '')
      .trim()
      .toLowerCase();
    if (!t) return '';
    const unit = /(mkr|milj\w*|mnkr)\.?$/.test(t) ? 1e6 : /(tkr|tusen)\.?$/.test(t) ? 1e3 : 1;
    t = t.replace(/(mkr|milj\w*|mnkr|tkr|tusen|kr|kronor|%|h|tim\w*)\.?$/, '').replace(/[\s\u00a0\u202f]/g, '');
    if ((t.match(/\./g) || []).length > 1) t = t.replace(/\./g, '');
    t = t.replace(',', '.');
    return /^-?\d*\.?\d+$|^-?\d+\.?$/.test(t) ? +t * unit : NaN;
  };
  u.numText = v => (v === '' || v === null || v === undefined ? '' : String(v).replace('.', ','));
  /* Timmar: även "30 min" och "1 h 30 min" */
  u.parseHours = s => {
    const m = String(s ?? '')
      .trim()
      .toLowerCase()
      .match(/^(?:(\d+(?:[.,]\d+)?)\s*(?:h|tim\w*)\s*)?(\d+)\s*min\w*$/);
    return m ? Math.round(((m[1] ? u.parseNum(m[1]) : 0) + m[2] / 60) * 100) / 100 : u.parseNum(s);
  };

  /* Datum från andra system: 2026-12-24, 24/12/2026, 12/24/2026, 24.12.2026. Annat ger ''. */
  u.anyDate = s => {
    const iso = String(s || '').match(/(\d{4})-(\d{2})-(\d{2})/),
      m = String(s || '').match(/(\d{1,2})[/.](\d{1,2})[/.](\d{4})/);
    if (iso) return iso[0];
    if (!m) return '';
    const us = +m[2] > 12; // månaden kan inte vara större än 12
    return `${m[3]}-${u.pad(us ? m[1] : m[2])}-${u.pad(us ? m[2] : m[1])}`;
  };

  /* Datum. Alla datum är lokala strängar, ÅÅÅÅ-MM-DD. */
  u.pad = n => String(n).padStart(2, '0');
  u.iso = d => d.getFullYear() + '-' + u.pad(d.getMonth() + 1) + '-' + u.pad(d.getDate());
  u.today = () => {
    const d = new Date();
    d.setHours(0, 0, 0, 0);
    return d;
  };
  u.now = () => new Date().toISOString();
  u.pd = s => {
    if (!s) return null;
    const [y, m, d] = String(s).slice(0, 10).split('-').map(Number);
    return new Date(y, m - 1, d);
  };
  u.plus = (n, from) => {
    const d = from ? u.pd(from) : u.today();
    d.setDate(d.getDate() + n);
    return u.iso(d);
  };
  u.plusMonths = (n, from) => {
    const d = u.pd(from),
      day = d.getDate();
    d.setDate(1);
    d.setMonth(d.getMonth() + n);
    d.setDate(Math.min(day, new Date(d.getFullYear(), d.getMonth() + 1, 0).getDate()));
    return u.iso(d);
  };
  u.dTo = s => (s ? Math.round((u.pd(s) - u.today()) / 864e5) : null);
  u.daysBetween = (a, b) => Math.round((u.pd(b) - u.pd(a)) / 864e5);
  u.wk = d => {
    d = d instanceof Date ? d : u.pd(d);
    const t = new Date(Date.UTC(d.getFullYear(), d.getMonth(), d.getDate()));
    const n = t.getUTCDay() || 7;
    t.setUTCDate(t.getUTCDate() + 4 - n);
    const y = new Date(Date.UTC(t.getUTCFullYear(), 0, 1));
    return Math.ceil(((t - y) / 864e5 + 1) / 7);
  };
  u.wkYear = d => {
    d = d instanceof Date ? d : u.pd(d);
    const t = new Date(d);
    t.setDate(t.getDate() + 4 - (t.getDay() || 7));
    return t.getFullYear();
  };
  u.weekKey = s => {
    const d = s ? u.pd(s) : u.today();
    return u.wkYear(d) + '-v' + u.pad(u.wk(d));
  };
  u.monday = s => {
    const d = s ? u.pd(s) : u.today();
    d.setDate(d.getDate() - ((d.getDay() + 6) % 7));
    return u.iso(d);
  };
  u.fmt = s => (s ? u.pd(s).toLocaleDateString('sv-SE', {day: 'numeric', month: 'short'}).replace(/\.$/, '') : '–');
  u.fmtL = s => (s ? u.pd(s).toLocaleDateString('sv-SE', {weekday: 'short', day: 'numeric', month: 'short'}).replace(/\.$/, '') : '–');
  u.fmtTs = s => (s ? new Date(s).toLocaleString('sv-SE', {dateStyle: 'short', timeStyle: 'short'}) : '–');
  u.rel = s => {
    const d = u.dTo(s);
    if (d === null) return '';
    if (d === 0) return 'idag';
    if (d === 1) return 'imorgon';
    if (d === -1) return 'igår';
    return d < 0 ? u.n(-d, 'dag', 'dagar') + ' sedan' : 'om ' + u.n(d, 'dag', 'dagar');
  };

  /* Svenska helgdagar (och jul-, midsommar- och nyårsafton) räknas som lediga i planeringen */
  const holidayCache = {};
  u.easter = y => {
    const a = y % 19,
      b = Math.floor(y / 100),
      c = y % 100,
      d = Math.floor(b / 4),
      e = b % 4,
      f = Math.floor((b + 8) / 25),
      g = Math.floor((b - f + 1) / 3),
      h = (19 * a + b - d - g + 15) % 30,
      i = Math.floor(c / 4),
      k = c % 4,
      l = (32 + 2 * e + 2 * i - h - k) % 7,
      m = Math.floor((a + 11 * h + 22 * l) / 451),
      mo = Math.floor((h + l - 7 * m + 114) / 31),
      da = ((h + l - 7 * m + 114) % 31) + 1;
    return u.iso(new Date(y, mo - 1, da));
  };
  u.holidays = y => {
    if (holidayCache[y]) return holidayCache[y];
    const e = u.easter(y);
    const midsummerEve = [19, 20, 21, 22, 23, 24, 25].map(d => y + '-06-' + d).find(d => u.pd(d).getDay() === 5);
    return (holidayCache[y] = new Set([
      y + '-01-01',
      y + '-01-06',
      u.plus(-2, e),
      e,
      u.plus(1, e),
      y + '-05-01',
      u.plus(39, e),
      y + '-06-06',
      midsummerEve,
      u.plus(1, midsummerEve),
      y + '-12-24',
      y + '-12-25',
      y + '-12-26',
      y + '-12-31'
    ]));
  };
  u.useHolidays = true;
  u.isWorkday = s => {
    const d = u.pd(s),
      g = d.getDay();
    if (g === 0 || g === 6) return false;
    return !(u.useHolidays && u.holidays(d.getFullYear()).has(u.iso(d)));
  };
  u.nextWorkday = s => {
    let d = s;
    while (!u.isWorkday(d)) d = u.plus(1, d);
    return d;
  };
  u.prevWorkday = s => {
    let d = s;
    while (!u.isWorkday(d)) d = u.plus(-1, d);
    return d;
  };
  u.addWorkdays = (s, n) => {
    let d = s;
    while (n > 0) {
      d = u.plus(1, d);
      if (u.isWorkday(d)) n--;
    }
    return d;
  };

  /* CSV: klarar ; , och tab samt citattecken */
  u.csvParse = txt => {
    txt = txt.replace(/^\uFEFF/, '').replace(/^\s*sep=.\r?\n/i, '');
    const first = txt.split(/\r?\n/)[0] || '',
      count = re => (first.match(re) || []).length;
    const sep = count(/;/g) > count(/,/g) ? ';' : first.includes('\t') ? '\t' : ',';
    const rows = [];
    let row = [],
      f = '',
      q = false;
    for (let i = 0; i < txt.length; i++) {
      const c = txt[i];
      if (q) {
        if (c === '"' && txt[i + 1] === '"') {
          f += '"';
          i++;
        } else if (c === '"') q = false;
        else f += c;
      } else if (c === '"') q = true;
      else if (c === sep) {
        row.push(f);
        f = '';
      } else if (c === '\n' || c === '\r') {
        if (c === '\r' && txt[i + 1] === '\n') i++;
        row.push(f);
        rows.push(row);
        row = [];
        f = '';
      } else f += c;
    }
    if (f || row.length) {
      row.push(f);
      rows.push(row);
    }
    const head = (rows.shift() || []).map(h => h.trim());
    return rows.filter(r => r.some(x => x.trim())).map(r => Object.fromEntries(head.map((h, i) => [h, (r[i] || '').trim()])));
  };
  /* Text som börjar med = + - @ skulle köras som formel i Excel. En apostrof gör den till vanlig text. */
  const csvCell = v => {
    let s = String(v ?? '');
    if (/^[=+\-@\t\r]/.test(s) && !/^-?\d+([.,]\d+)?$/.test(s)) s = "'" + s;
    return /[;"\n\r]/.test(s) ? '"' + s.replace(/"/g, '""') + '"' : s;
  };
  u.csvMake = (rows, cols) =>
    '\uFEFF' +
    [
      cols.map(c => c[1]).join(';'),
      ...rows.map(r => cols.map(c => csvCell(typeof c[0] === 'function' ? c[0](r) : r[c[0]])).join(';'))
    ].join('\r\n');

  /* ---------- Händelsebuss ---------- */
  const handlers = {};
  PL.bus = {
    on(e, f) {
      (handlers[e] = handlers[e] || []).push(f);
    },
    emit(e, d) {
      (handlers[e] || []).forEach(f => {
        try {
          f(d);
        } catch (err) {
          console.error('bus', e, err);
        }
      });
    }
  };

  /* ---------- Modulregister (gränssnitt för tillägg) ---------- */
  PL.mods = {};
  PL.views = {};
  PL.widgets = {};
  PL.cmds = [];
  PL.act = {};
  PL.tests = [];
  PL.module = def => {
    // {id, name, level, desc, views: {}, widgets: {}, cmds: [], acts: {}}
    PL.mods[def.id] = def;
    Object.entries(def.views || {}).forEach(([k, v]) => (PL.views[k] = {mod: def.id, ...v}));
    Object.entries(def.widgets || {}).forEach(([k, v]) => (PL.widgets[k] = {mod: def.id, ...v}));
    (def.cmds || []).forEach(c => PL.cmds.push({mod: def.id, ...c}));
    Object.assign(PL.act, def.acts || {});
  };
  PL.test = (name, fn) => PL.tests.push({name, fn});
  /* Självtesterna och deras påhittade testdata laddas först när de ska köras. Appen själv har inga exempelprojekt. */
  let testing = null;
  PL.loadTests = () =>
    (testing =
      testing ||
      ['js/sample.js', 'js/tests.js'].reduce(
        (before, src) =>
          before.then(
            () =>
              new Promise((ok, no) => {
                const s = document.createElement('script');
                s.src = src;
                s.onload = ok;
                s.onerror = () => no(new Error('Självtesterna kunde inte laddas'));
                document.head.append(s);
              })
          ),
        Promise.resolve()
      ));

  /* ---------- Minne under en uträkning ----------
   Samma sak (hälsa, veckoplan, beroenden) efterfrågas många gånger när en vy ritas. Inom withMemo räknas den
   ut en gång. Minnet lever bara så länge funktionen körs, så det kan aldrig bli inaktuellt. */
  let memo = null;
  PL.withMemo = fn => {
    if (memo) return fn();
    memo = new Map();
    try {
      return fn();
    } finally {
      memo = null;
    }
  };
  PL.memo = (key, fn) => {
    if (!memo) return fn();
    if (memo.has(key)) return memo.get(key);
    const v = fn();
    memo.set(key, v);
    return v;
  };

  /* ---------- Lagring: IndexedDB, med localStorage som reserv ---------- */
  const DB_NAME = 'plapp',
    STORE = 'kv',
    LS = 'plapp.'; // namnen är kvar från PLapp så att befintlig data följer med
  let idb = null,
    mode = 'idb';
  const mem = {};
  const req = r =>
    new Promise((res, rej) => {
      r.onsuccess = () => res(r.result);
      r.onerror = () => rej(r.error);
    });
  PL.db = {
    mode: () => mode,
    async open() {
      if (!window.indexedDB) return PL.db.fallback();
      try {
        idb = await new Promise((res, rej) => {
          const r = indexedDB.open(DB_NAME, 1);
          r.onupgradeneeded = () => r.result.createObjectStore(STORE);
          r.onsuccess = () => res(r.result);
          r.onerror = () => rej(r.error);
          setTimeout(() => rej(new Error('Databasen svarade inte. Stäng andra flikar med PoLaris och ladda om.')), 8000);
        });
        idb.onversionchange = () => idb.close();
        mode = 'idb';
      } catch (e) {
        if (e && (e.name === 'SecurityError' || e.name === 'InvalidStateError')) return PL.db.fallback(); // t.ex. privat läge
        throw e; // starta aldrig tomt när det kan finnas data vi inte når
      }
      return mode;
    },
    fallback() {
      idb = null;
      try {
        localStorage.setItem(LS + '_t', '1');
        localStorage.removeItem(LS + '_t');
        mode = 'ls';
      } catch (e) {
        mode = 'mem';
      }
      return mode;
    },
    async get(k) {
      if (mode === 'idb') return req(idb.transaction(STORE).objectStore(STORE).get(k));
      if (mode === 'ls') {
        const v = localStorage.getItem(LS + k);
        return v ? JSON.parse(v) : undefined;
      }
      return mem[k];
    },
    async keys() {
      if (mode === 'idb') return req(idb.transaction(STORE).objectStore(STORE).getAllKeys());
      if (mode === 'ls')
        return Object.keys(localStorage)
          .filter(k => k.startsWith(LS))
          .map(k => k.slice(LS.length));
      return Object.keys(mem);
    },
    /* Skriver allt eller inget. guard(nuvarande state) kan stoppa skrivningen, i samma transaktion. */
    async write(entries, guard) {
      if (mode === 'idb')
        return new Promise((res, rej) => {
          const tx = idb.transaction(STORE, 'readwrite'),
            s = tx.objectStore(STORE);
          let ok = true;
          const putAll = () => Object.entries(entries).forEach(([k, v]) => (v === undefined ? s.delete(k) : s.put(v, k)));
          if (guard) {
            const g = s.get('state');
            g.onsuccess = () => {
              ok = guard(g.result);
              if (ok) putAll();
            };
          } else putAll();
          tx.oncomplete = () => res(ok);
          tx.onerror = () => rej(tx.error);
          tx.onabort = () => rej(tx.error || new Error('Avbröts'));
        });
      if (guard && !guard(await PL.db.get('state'))) return false;
      Object.entries(entries).forEach(([k, v]) => {
        if (mode === 'ls') v === undefined ? localStorage.removeItem(LS + k) : localStorage.setItem(LS + k, JSON.stringify(v));
        else if (v === undefined) delete mem[k];
        else mem[k] = v;
      });
      return true;
    },
    put: (k, v) => PL.db.write({[k]: v}),
    del: k => PL.db.write({[k]: undefined})
  };

  /* ---------- Kryptering (WebCrypto: PBKDF2 + AES-256-GCM) ---------- */
  const enc = new TextEncoder(),
    dec = new TextDecoder();
  const b64 = buf => {
    let s = '';
    const b = new Uint8Array(buf);
    for (let i = 0; i < b.length; i += 0x8000) s += String.fromCharCode.apply(null, b.subarray(i, i + 0x8000));
    return btoa(s);
  };
  const unb64 = s => Uint8Array.from(atob(s), c => c.charCodeAt(0));
  PL.crypto = {
    ITER: 600000,
    OLD_ITER: 310000, // OWASP:s rekommendation, och värdet i version 1
    ok: () => !!(window.crypto && crypto.subtle),
    salt: () => b64(crypto.getRandomValues(new Uint8Array(16))),
    async key(pass, salt, iter = PL.crypto.ITER) {
      const base = await crypto.subtle.importKey('raw', enc.encode(pass), 'PBKDF2', false, ['deriveKey']);
      return crypto.subtle.deriveKey(
        {name: 'PBKDF2', salt: unb64(salt), iterations: iter, hash: 'SHA-256'},
        base,
        {name: 'AES-GCM', length: 256},
        false,
        ['encrypt', 'decrypt']
      );
    },
    async seal(key, str) {
      const iv = crypto.getRandomValues(new Uint8Array(12));
      return {iv: b64(iv), data: b64(await crypto.subtle.encrypt({name: 'AES-GCM', iv}, key, enc.encode(str)))};
    },
    async open(key, o) {
      return dec.decode(await crypto.subtle.decrypt({name: 'AES-GCM', iv: unb64(o.iv)}, key, unb64(o.data)));
    }
  };

  /* ---------- Schema, migrering och tvätt av importerad data ---------- */
  PL.SCHEMA = 3;
  PL.COLLS = [
    'tasks',
    'deliverables',
    'projects',
    'people',
    'decisions',
    'risks',
    'changes',
    'services',
    'incidents',
    'meetings',
    'comms',
    'consultants',
    'intents',
    'notes',
    'notices'
  ];
  PL.blank = () => {
    const s = {
      schema: PL.SCHEMA,
      created: u.now(),
      history: [],
      ailog: [],
      feedback: [],
      snaps: {},
      metrics: {clicks: 0, goals: [], used: {}, saved: {}, perf: {}},
      local: {recent: [], rep: {}},
      settings: {},
      config: {}
    };
    PL.COLLS.forEach(c => (s[c] = []));
    return s;
  };
  PL.migrations = {
    // v1 = första utkastet (plapp.v1 i localStorage): projects, tasks, people, log, settings
    1: s => {
      const n = PL.blank();
      (s.projects || []).forEach(p =>
        n.projects.push({
          id: p.id,
          name: p.name,
          kind: 'Projekt',
          model: 'pps',
          phase: p.phase,
          healthOverride: p.health ? {value: p.health, reason: 'Importerad från första versionen', date: u.iso(u.today())} : null,
          owner: p.owner,
          start: p.start,
          end: p.end,
          goal: p.goal,
          checks: p.checks || {},
          cls: 'Intern',
          budget: {},
          status: 'Aktivt'
        })
      );
      (s.tasks || []).forEach(t => n.tasks.push({...t, deps: [], cls: 'Intern'}));
      (s.people || []).forEach(p => n.people.push({...p, legal: 'Allmänt intresse', mood: []}));
      (s.log || []).forEach(l =>
        l.kind === 'Risk'
          ? n.risks.push({id: l.id, pid: l.pid, text: l.text, prob: 3, cons: 3, status: 'Öppen', created: l.date})
          : n.decisions.push({id: l.id, pid: l.pid, date: l.date, text: l.text, by: '', basis: '', doc: 'Arbetsmaterial', cls: 'Intern'})
      );
      n.schema = 2;
      return n;
    },
    2: s => {
      // v2 → v3: nya samlingar och fält
      PL.COLLS.forEach(c => (s[c] = s[c] || []));
      s.tasks.forEach(t => {
        t.deps = t.deps || [];
        t.cls = t.cls || 'Intern';
        if (t.status === 'inbox' && !t.triage) t.triage = '';
      });
      s.schema = 3;
      return s;
    }
  };
  PL.migrate = raw => {
    let s = raw;
    if (!s.schema) s.schema = 1;
    if (s.schema > PL.SCHEMA) throw new Error('Datan kommer från en nyare version av PoLaris. Uppdatera appen först.');
    const from = s.schema;
    while (s.schema < PL.SCHEMA) {
      const m = PL.migrations[s.schema];
      if (!m) throw new Error('Saknar migrering från v' + s.schema);
      s = m(s);
    }
    const blank = PL.blank();
    Object.keys(blank).forEach(k => {
      if (s[k] === undefined || s[k] === null) s[k] = blank[k];
    });
    Object.entries(blank.metrics).forEach(([k, v]) => {
      if (s.metrics[k] === undefined) s.metrics[k] = v;
    });
    return {s, migrated: from !== PL.SCHEMA, from};
  };
  /* Id:n hamnar i sidans kod. Filer från andra får därför bara innehålla ofarliga id:n; övriga byts konsekvent. */
  PL.cleanIds = root => {
    const swap = {},
      okId = /^[\w:.\-åäöÅÄÖ]{0,80}$/;
    const idKey = /^(id|k|ws|uid|ref|pid|did|person|task|service|sponsor|requester)$/,
      listKey = /^(pids|deps|people|services|widgets)$/;
    const fix = v => (typeof v !== 'string' || okId.test(v) ? v : swap[v] || (swap[v] = u.uid()));
    const walk = o => {
      if (!o || typeof o !== 'object') return;
      Object.keys(o).forEach(k => {
        const v = o[k];
        if (idKey.test(k)) o[k] = k === 'uid' ? String(v ?? '').replace(/[<>"'&]/g, '') : fix(v);
        else if (listKey.test(k) && Array.isArray(v) && v.every(x => typeof x === 'string')) o[k] = v.map(fix);
        else walk(v);
      });
    };
    walk(root);
    return root;
  };

  /* ---------- Slå ihop ändringar från två flikar ----------
   Trevägssammanslagning: before är läget som båda utgick från. Ett objekt som bara ändrats i en flik tas därifrån,
   har båda ändrat samma objekt vinner den här fliken. Nya objekt från båda behålls. */
  const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);
  const mergeList = (before = [], mine = [], theirs = []) => {
    const byId = a => new Map(a.map(o => [o.id, o])),
      b = byId(before),
      m = byId(mine),
      t = byId(theirs);
    const kept = theirs
      .filter(o => m.has(o.id) || !b.has(o.id))
      .map(o => (m.has(o.id) && !same(m.get(o.id), b.get(o.id)) ? m.get(o.id) : o));
    return [...kept, ...mine.filter(o => !t.has(o.id) && (!b.has(o.id) || !same(o, b.get(o.id))))];
  };
  const merge = (before, mine, theirs) => {
    const out = {...theirs};
    Object.keys(mine).forEach(k => {
      if (same(mine[k], before[k])) return;
      if (PL.COLLS.includes(k)) out[k] = mergeList(before[k], mine[k], theirs[k]);
      else if (k === 'history') {
        const have = new Set(theirs[k].map(h => h.ts + h.text));
        out[k] = [...mine[k].filter(h => !have.has(h.ts + h.text)), ...theirs[k]].sort((a, b) => b.ts.localeCompare(a.ts)).slice(0, 2000);
      } else if (mine[k] && typeof mine[k] === 'object' && !Array.isArray(mine[k]) && theirs[k]) {
        out[k] = {...theirs[k]};
        Object.keys(mine[k]).forEach(x => {
          if (!same(mine[k][x], (before[k] || {})[x])) out[k][x] = mine[k][x];
        });
      } else out[k] = mine[k];
    });
    return out;
  };
  PL.merge = merge;

  /* ---------- Tillstånd: läsa, spara, ångra och historik ----------
   Posten "state" i databasen: {v: 2, rev, by, ts, plain} eller {v: 2, rev, by, ts, enc: {salt, iter}, sealed}.
   rev ökar för varje sparning. Den gör att två flikar aldrig skriver över varandra. */
  const ME = u.uid(),
    SNAP = 'snap:',
    SNAPS = 9;
  const UNDO_KEYS = [...PL.COLLS, 'settings', 'config', 'sample']; // historik och mätvärden ångras inte
  const undo = [];
  let key = null,
    cryptoInfo = null,
    rev = 0,
    synced = '',
    base = {},
    depth = 0,
    changeNo = 0,
    saving = Promise.resolve(),
    sandboxed = false;
  const channel = window.BroadcastChannel ? new BroadcastChannel('polaris') : null;

  const st = (PL.st = {
    S: null,
    idx: new Map(),
    locked: false,
    dirty: false,
    lastSave: null,
    coll: id => (st.idx.get(id) || {}).c,
    get: id => {
      const x = st.idx.get(id);
      return x ? x.o : null;
    },
    reindex() {
      st.idx.clear();
      PL.COLLS.forEach(c => st.S[c].forEach(o => st.idx.set(o.id, {c, o})));
    },
    encrypted: () => !!cryptoInfo,
    sandbox: () => sandboxed,

    /* ----- Start ----- */
    async boot() {
      await PL.db.open();
      let raw = await PL.db.get('state');
      const rescue = rescued(),
        stored = raw && raw.plain;
      if (rescue && !(raw && raw.sealed) && ((raw && raw.rev) || 0) === rescue.rev) {
        raw = {...raw, rev: rescue.rev, plain: rescue.plain}; // fliken stängdes innan den sista ändringen hann sparas
        setTimeout(() => st.touch());
      }
      if (!raw) {
        let old = null;
        try {
          old = localStorage.getItem('plapp.v1');
        } catch (e) {
          /* localStorage kan vara avstängt */
        }
        return old ? st.load(JSON.parse(old)) : 'new';
      }
      if (raw.sealed) {
        const meta = (await PL.db.get('meta')) || {};
        cryptoInfo = raw.enc || (meta.salt ? {salt: meta.salt, iter: PL.crypto.OLD_ITER} : null);
        if (!cryptoInfo)
          throw new Error('Datan är krypterad men uppgifterna för att låsa upp den saknas. Återställ från en säkerhetskopia.');
        rev = raw.rev || 0;
        st.locked = true;
        return 'locked';
      }
      if (!raw.plain) throw new Error('Den sparade datan gick inte att läsa. Återställ från en säkerhetskopia.');
      rev = raw.rev || 0;
      synced = stored || raw.plain;
      const r = st.load(JSON.parse(raw.plain));
      await st.keepSnapshot(raw);
      return r;
    },
    /* Tar emot ett komplett tillstånd: från databasen, exempeldata eller en ny start */
    load(obj) {
      const {s, migrated, from} = PL.migrate(obj);
      st.S = PL.model.ensure(s);
      st.reindex();
      undo.length = 0;
      st.rebase();
      if (migrated) {
        st.log('system', 'Data uppgraderad från schema v' + from + ' till v' + PL.SCHEMA);
        st.touch();
      }
      return 'ok';
    },
    async unlock(pass) {
      await st.locking;
      const raw = await PL.db.get('state'),
        info = cryptoInfo;
      let k, txt;
      for (const p of new Set([pass, pass.trim()])) {
        // ett mellanslag följer lätt med när man klistrar in
        k = await PL.crypto.key(p, info.salt, info.iter);
        txt = await PL.crypto.open(k, raw.sealed).catch(() => null);
        if (txt !== null) {
          pass = p;
          break;
        }
      }
      if (txt === null) throw new Error('Fel lösenfras');
      key = k;
      rev = raw.rev || 0;
      synced = txt;
      st.locked = false;
      st.load(JSON.parse(txt));
      await st.keepSnapshot(raw);
      if ((info.iter || 0) < PL.crypto.ITER) await st.setPass(pass, 'Krypteringen förstärkt till ' + u.num(PL.crypto.ITER) + ' varv');
    },
    lock() {
      if (!st.encrypted() || st.locked) return false;
      st.locked = true;
      PL.bus.emit('locked'); // dölj först, spara sedan
      st.locking = st.saveNow().then(() => {
        key = null;
        st.S = null;
        st.idx.clear();
        undo.length = 0;
        base = {};
      });
      return true;
    },
    locking: null,
    async setPass(pass, note) {
      const salt = PL.crypto.salt(),
        iter = PL.crypto.ITER;
      const k = await PL.crypto.key(pass, salt, iter);
      key = k;
      cryptoInfo = {salt, iter};
      await st.dropSnapshots();
      st.log('säkerhet', note || 'Kryptering aktiverad');
      st.dirty = true;
      await st.saveNow();
      await st.keepSnapshot(await PL.db.get('state'));
    },
    async removePass() {
      key = null;
      cryptoInfo = null;
      await st.dropSnapshots();
      st.log('säkerhet', 'Kryptering avstängd');
      st.dirty = true;
      await st.saveNow();
    },

    /* Tar över med data från en fil, även när den sparade datan inte går att läsa */
    async adopt(data) {
      const cur = await PL.db.get('state').catch(() => null);
      key = null;
      cryptoInfo = null;
      st.locked = false;
      st.load(data);
      rev = (cur && cur.rev) || 0;
      st.log('system', 'Återställd från säkerhetskopia');
      st.dirty = true;
      await st.saveNow();
    },

    /* ----- Spara ----- */
    touch() {
      st.dirty = true;
      changeNo++;
      st.save();
    },
    save: null, // debounce, sätts nedan
    saveNow() {
      return (saving = saving.then(st._write, st._write));
    },
    async _write() {
      if (!st.S || sandboxed) return;
      try {
        for (let i = 0; i < 5; i++) {
          const at = changeNo,
            mine = rev,
            info = cryptoInfo,
            txt = JSON.stringify(st.S),
            rec = {v: 2, rev: mine + 1, by: ME, ts: u.now()};
          if (info) {
            if (!key) return;
            rec.enc = info;
            rec.sealed = await PL.crypto.seal(key, txt);
          } else rec.plain = txt;
          if (await PL.db.write({state: rec, meta: info ? {enc: true, ...info} : {enc: false}}, cur => !cur || (cur.rev || 0) <= mine)) {
            rev = mine + 1;
            synced = txt;
            if (at === changeNo) st.dirty = false;
            st.lastSave = new Date();
            dropRescue();
            if (channel) channel.postMessage({rev, by: ME});
            PL.bus.emit('saved');
            return;
          }
          if (!(await st._fetch())) return; // en annan flik hann före: slå ihop och försök igen
        }
        throw new Error('Kunde inte spara, en annan flik sparar hela tiden');
      } catch (e) {
        console.error(e);
        PL.bus.emit('saveError', e);
      }
    },
    /* Hämtar det som en annan flik har sparat och slår ihop det med det som är osparat här */
    async _fetch() {
      const raw = await PL.db.get('state');
      if (!raw || (raw.rev || 0) <= rev || !st.S) return false;
      if (!!raw.sealed !== !!cryptoInfo || (raw.sealed && (raw.enc || {}).salt !== cryptoInfo.salt)) {
        st.dirty = false;
        location.reload();
        return false;
      } // lösenfrasen ändrades i den andra fliken
      const txt = raw.sealed ? await PL.crypto.open(key, raw.sealed) : raw.plain,
        theirs = JSON.parse(txt),
        mine = st.dirty && synced ? st.S : null;
      st.S = PL.model.ensure(PL.migrate(mine ? merge(JSON.parse(synced), mine, theirs) : theirs).s);
      st.reindex();
      st.rebase();
      undo.length = 0;
      rev = raw.rev;
      synced = txt;
      PL.bus.emit('render');
      return true;
    },
    sync() {
      if (!st.S || st.locked || sandboxed) return Promise.resolve(false);
      return st.dirty ? st.saveNow() : (saving = saving.then(st._fetch, st._fetch));
    },

    /* ----- Återställningspunkter: en per dag, de senaste sju ----- */
    async keepSnapshot(raw, extra = '') {
      const k = SNAP + u.iso(u.today()) + extra,
        have = (await PL.db.keys()).filter(x => x.startsWith(SNAP)).sort();
      if (have.includes(k)) return;
      const w = {[k]: raw};
      [...have, k]
        .sort()
        .slice(0, -SNAPS)
        .forEach(x => (w[x] = undefined));
      try {
        await PL.db.write(w);
      } catch (e) {
        console.warn('Återställningspunkten kunde inte sparas', e);
      }
    },
    /* Extra punkt precis innan något stort byts ut */
    async keepPoint() {
      await st.saveNow();
      const n = new Date();
      await st.keepSnapshot(await PL.db.get('state'), ` ${u.pad(n.getHours())}:${u.pad(n.getMinutes())}:${u.pad(n.getSeconds())}`);
    },
    snapshots: async () =>
      (await PL.db.keys())
        .filter(k => k.startsWith(SNAP))
        .map(k => k.slice(SNAP.length))
        .sort()
        .reverse(),
    async readSnapshot(day) {
      const r = await PL.db.get(SNAP + day);
      if (!r) return null;
      return JSON.parse(r.sealed ? await PL.crypto.open(key, r.sealed) : r.plain);
    },
    async dropSnapshots() {
      const w = {};
      (await PL.db.keys()).filter(k => k.startsWith(SNAP)).forEach(k => (w[k] = undefined));
      if (Object.keys(w).length) await PL.db.write(w);
    },

    /* ----- Ändra ----- */
    log(kind, text, id) {
      if (!st.S) return;
      st.S.history.unshift({ts: u.now(), kind, text, id: id || ''});
      if (st.S.history.length > 2000) st.S.history.length = 2000;
    },
    rebase() {
      base = {};
      UNDO_KEYS.forEach(k => (base[k] = JSON.stringify(st.S[k])));
    },
    /* Alla ändringar går genom commit. Regler och automatik som en ändring utlöser hör till samma steg, så ett
     tryck på Ångra tar tillbaka alltihop. opts: silent (logga inte), norender, kind, id, full (ångra allt) */
    commit(label, fn, opts = {}) {
      const outer = depth === 0,
        keepMemo = memo,
        ctx = {changed: [], created: [], removed: []};
      let res;
      const full = outer && opts.full ? JSON.stringify(st.S) : null;
      memo = null;
      depth++;
      try {
        res = fn(st.S, ctx);
        st.reindex();
        if (!opts.silent) st.log(opts.kind || 'ändring', label, opts.id || ctx.changed[0] || ctx.created[0]);
        PL.bus.emit('commit', {label, ctx, opts});
      } catch (e) {
        if (outer) {
          UNDO_KEYS.forEach(k => {
            if (JSON.stringify(st.S[k]) !== base[k]) st.S[k] = base[k] === undefined ? undefined : JSON.parse(base[k]);
          });
          st.reindex();
        }
        throw e;
      } finally {
        depth--;
        memo = keepMemo;
      }
      if (!outer) return res;
      const before = {};
      UNDO_KEYS.forEach(k => {
        const now = JSON.stringify(st.S[k]);
        if (now !== base[k]) {
          before[k] = base[k];
          base[k] = now;
        }
      });
      if (full || Object.keys(before).length) {
        if (opts.join && undo.length && undo[undo.length - 1].join === opts.join)
          Object.keys(before).forEach(k => {
            const last = undo[undo.length - 1].before;
            if (!(k in last)) last[k] = before[k];
          });
        else undo.push({label, before, full, join: opts.join});
        if (undo.length > 40) undo.shift();
      }
      st.touch();
      if (!opts.norender && !sandboxed) PL.bus.emit('render');
      return res;
    },
    /* Efter introduktionen: Ångra ska inte ta en tillbaka till välkomstsidan */
    forgetUndo: () => (undo.length = 0),
    canUndo: () => undo.length > 0,
    undoLabel: () => (undo.length ? undo[undo.length - 1].label : ''),
    undo() {
      const x = undo.pop();
      if (!x) return null;
      if (x.full) {
        const s = JSON.parse(x.full);
        Object.keys(st.S).forEach(k => delete st.S[k]);
        Object.assign(st.S, s);
        st.rebase();
      } else
        Object.entries(x.before).forEach(([k, v]) => {
          st.S[k] = v === undefined ? undefined : JSON.parse(v);
          base[k] = v;
        });
      st.reindex();
      st.log('ångra', 'Ångrade: ' + x.label);
      st.touch();
      if (!sandboxed) PL.bus.emit('render');
      return x.label;
    },
    add(coll, obj) {
      obj.id = obj.id || u.uid();
      obj.created = obj.created || u.iso(u.today());
      obj.createdTs = obj.createdTs || u.now();
      obj.upd = u.now();
      st.S[coll].push(obj);
      st.idx.set(obj.id, {c: coll, o: obj});
      return obj;
    },

    /* Kör något mot en annan datamängd (självtester). Inget sparas och användarens data rörs inte. */
    async isolated(S, fn) {
      await saving;
      const keep = {S: st.S, base, undo: undo.splice(0), dirty: st.dirty};
      sandboxed = true;
      st.S = S;
      st.reindex();
      st.rebase();
      try {
        return await fn(S);
      } finally {
        st.S = keep.S;
        base = keep.base;
        undo.length = 0;
        undo.push(...keep.undo);
        st.dirty = keep.dirty;
        if (st.S) st.reindex();
        sandboxed = false;
      }
    }
  });
  /* Stängs fliken inom en halv sekund efter en ändring hinner databasen inte alltid med.
     Då läggs en kopia i localStorage, som skrivs direkt, och den läses in vid nästa start. Aldrig när datan är krypterad. */
  const RESCUE = LS + 'rescue';
  const dropRescue = () => {
    try {
      localStorage.removeItem(RESCUE);
    } catch (e) {
      /* avstängd */
    }
  };
  const rescued = () => {
    try {
      const x = JSON.parse(localStorage.getItem(RESCUE));
      dropRescue();
      return x;
    } catch (e) {
      return null;
    }
  };
  const rescueNow = () => {
    if (!st.dirty || cryptoInfo || sandboxed || !st.S || PL.db.mode() !== 'idb') return;
    try {
      localStorage.setItem(RESCUE, JSON.stringify({rev, plain: JSON.stringify(st.S)}));
    } catch (e) {
      /* full eller avstängd: den vanliga sparningen får räcka */
    }
  };
  const saveSoon = u.debounce(() => st.saveNow(), 350);
  st.save = () => {
    if (!sandboxed) saveSoon();
  };
  if (channel)
    channel.onmessage = e => {
      if (e.data && e.data.by !== ME) st.sync();
    };
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'hidden') {
      if (st.dirty) st.saveNow();
    } else st.sync();
  });
  addEventListener('pagehide', () => {
    rescueNow();
    if (st.dirty) st.saveNow();
  });
  addEventListener('beforeunload', e => {
    if (st.dirty && !sandboxed) {
      st.saveNow();
      if (cryptoInfo) e.preventDefault();
    }
  }); // krypterad sparning hinner annars inte klart

  /* Bekväma genvägar */
  PL.create = (coll, obj, label) =>
    st.commit(
      label || 'Skapade ' + (obj.title || obj.name || 'objekt'),
      (S, ctx) => {
        const o = st.add(coll, obj);
        ctx.created.push(o.id);
        return o;
      },
      {id: obj.id}
    );
  PL.update = (id, patch, label) =>
    st.commit(
      label || 'Ändrade',
      (S, ctx) => {
        const o = st.get(id);
        if (!o) throw new Error('Objektet finns inte längre');
        const prev = {...o};
        Object.assign(o, patch, {upd: u.now()});
        ctx.changed.push(id);
        ctx.prev = prev;
        ctx.obj = o;
        return o;
      },
      {id}
    );
  PL.remove = (id, label) =>
    st.commit(
      label || 'Tog bort',
      (S, ctx) => {
        const c = st.coll(id),
          o = st.get(id);
        S[c] = S[c].filter(x => x.id !== id);
        PL.model.unlink(S, id);
        ctx.removed.push({id, coll: c, obj: o});
      },
      {id}
    );
  PL.get = st.get;
  PL.all = c => (st.S ? st.S[c] : []);
})();

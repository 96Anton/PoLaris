/* PoLaris skydd: förutser vanliga misstag. Orimliga värden stoppas, tveksamma ska bekräftas och små saker blir en tyst upplysning. */
(function () {
  'use strict';
  const {u, st, model: M, ui, icon} = PL;
  const {$, $$, esc} = u;
  const today = () => u.iso(u.today());
  const norm = s =>
    String(s || '')
      .toLowerCase()
      .replace(/[^\p{L}\p{N}]+/gu, ' ')
      .trim();

  /* ---------- Kontroll av formulär ----------
     Varje regel ger {f: fält, text, lvl}. stop: går inte att spara. ask: spara en gång till för att bekräfta. hint: bara en upplysning. */
  const year = d => +String(d || '').slice(0, 4);
  const dateRules = (T, d) =>
    T.fields
      .filter(f => f.t === 'date' && d[f.k])
      .flatMap(f => {
        const y = year(d[f.k]),
          now = u.today().getFullYear();
        return y < now - 30 || y > now + 30 ? [{f: f.k, lvl: 'stop', text: `Kontrollera året: ${y}`}] : [];
      });
  const freeDay = d => (d && !u.isWorkday(d) ? `${u.fmtL(d)} är en ledig dag` : '');
  const inCycle = (M.depLoop = (id, deps) => {
    const seen = new Set(),
      walk = x => x === id || (!seen.has(x) && (seen.add(x), ((PL.get(x) || {}).deps || []).some(walk)));
    return (deps || []).find(walk);
  });
  const twin = (coll, key, d, id) => PL.all(coll).find(o => o.id !== id && norm(o[key]) && norm(o[key]) === norm(d[key]));
  const RULES = {
    task: (d, o) => {
      const out = [],
        add = (f, lvl, text) => out.push({f, lvl, text}),
        active = !['done', 'dropped'].includes(d.status),
        project = PL.get(d.pid),
        loop = o.id && inCycle(o.id, d.deps);
      if (loop) add('deps', 'stop', `”${M.titleOf(PL.get(loop))}” väntar redan på den här. Båda skulle bli stående.`);
      if (active && d.due && d.due < today() && d.due !== o.due) add('due', 'ask', 'Datumet har redan passerat');
      else if (active && freeDay(d.due) && d.due !== o.due) add('due', 'hint', freeDay(d.due));
      if (project && project.end && d.due > project.end) add('due', 'hint', `Efter projektets slut ${u.fmt(project.end)}`);
      if (+d.effort > 40 && +d.effort !== +o.effort)
        add('effort', 'ask', `${u.num(d.effort, 1)} timmar är ungefär ${u.num(d.effort / (st.S.settings.cap || 6.5))} arbetsdagar`);
      if (d.eo && d.ep && +d.eo > +d.ep) add('eo', 'stop', 'Lägst är större än högst');
      if (d.status === 'wait' && !String(d.waitOn || '').trim()) add('waitOn', 'ask', 'Vem väntar du på?');
      return out;
    },
    project: (d, o) => {
      const out = [];
      if (d.start && d.end && d.end < d.start) out.push({f: 'end', lvl: 'stop', text: 'Slutet ligger före starten'});
      if (d.end && d.end < today() && d.status === 'Aktivt' && d.end !== o.end)
        out.push({f: 'end', lvl: 'ask', text: 'Slutdatumet har redan passerat'});
      if (twin('projects', 'name', d, o.id)) out.push({f: 'name', lvl: 'ask', text: 'Det finns redan ett projekt med det namnet'});
      return out;
    },
    meeting: (d, o) => {
      const out = [],
        clash = d.status !== 'Inställt' && M.clash(d, o.id);
      if (d.date && d.date < today() && d.status === 'Planerat' && d.date !== o.date)
        out.push({f: 'date', lvl: 'ask', text: 'Datumet har redan passerat'});
      if (+d.dur > 10) out.push({f: 'dur', lvl: 'ask', text: `${u.num(d.dur, 1)} timmar är ett långt möte`});
      if (clash) out.push({f: 'time', lvl: 'hint', text: `Krockar med ${clash.title} ${clash.time}`});
      return out;
    },
    person: (d, o) => {
      const out = [];
      if (d.email && !/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(d.email))
        out.push({f: 'email', lvl: 'ask', text: 'Adressen ser inte ut som en e-postadress'});
      if (twin('people', 'name', d, o.id)) out.push({f: 'name', lvl: 'ask', text: 'Personen finns redan'});
      return out;
    },
    deliverable: (d, o) => {
      const p = PL.get(d.pid);
      return p && p.end && d.due > p.end && d.due !== o.due ? [{f: 'due', lvl: 'ask', text: `Efter projektets slut ${u.fmt(p.end)}`}] : [];
    },
    change: d => (d.cab && d.window && d.cab > d.window ? [{f: 'cab', lvl: 'ask', text: 'CAB ligger efter ändringsfönstret'}] : []),
    consultant: d => [
      ...(d.renewBy && d.end && d.renewBy > d.end
        ? [{f: 'renewBy', lvl: 'ask', text: 'Beslutet ligger efter att avtalet har slutat'}]
        : []),
      ...(+d.cap && +d.used > +d.cap ? [{f: 'used', lvl: 'hint', text: 'Mer än avtalat'}] : [])
    ]
  };
  const numRules = (fields, d) =>
    fields
      .filter(f => f.t === 'num')
      .flatMap(f => {
        const v = f.custom ? (d.cf || {})[f.k] : d[f.k];
        return Number.isNaN(v)
          ? [{f: f.k, lvl: 'stop', text: 'Skriv ett tal'}]
          : v < 0
            ? [{f: f.k, lvl: 'stop', text: 'Kan inte vara mindre än noll'}]
            : [];
      });
  M.check = (tk, d, o = {}) => [...numRules(M.fieldsFor(tk), d), ...dateRules(M.T[tk], d), ...(RULES[tk] ? RULES[tk](d, o) : [])];
  M.clash = (m, id) => {
    const start = x => +String(x.time || '').slice(0, 2) * 60 + +String(x.time || '').slice(3, 5),
      end = x => start(x) + (+x.dur || 1) * 60;
    return (
      m.time &&
      PL.all('meetings').find(
        x => x.id !== id && x.date === m.date && x.time && x.status !== 'Inställt' && start(m) < end(x) && start(x) < end(m)
      )
    );
  };
  /* Visar upplysningarna under fälten. Returnerar true när det går att spara. */
  let accepted = '';
  ui.showIssues = (root, issues, saving) => {
    $$('.issue', root).forEach(x => x.remove());
    $$('[aria-invalid]', root).forEach(x => x.removeAttribute('aria-invalid'));
    issues.forEach((x, i) => {
      const field = $(`#f_${x.f}`, root);
      if (!field) return;
      const label = field.closest('label') || field.parentElement;
      label.removeAttribute('data-adv');
      label.insertAdjacentHTML('beforeend', `<span class="issue ${x.lvl}" id="iss${i}">${esc(x.text)}</span>`);
      field.setAttribute('aria-describedby', `iss${i}`);
      if (x.lvl === 'stop') field.setAttribute('aria-invalid', 'true');
    });
    if (!saving) return true;
    const stop = issues.find(x => x.lvl === 'stop'),
      asks = issues.filter(x => x.lvl === 'ask'),
      key = JSON.stringify(asks);
    if (!stop && (!asks.length || key === accepted)) {
      accepted = '';
      return true;
    }
    accepted = stop ? '' : key;
    const first = stop || asks[0],
      field = $(`#f_${first.f}`, root);
    if (field) field.focus();
    else ui.toast(first.text);
    if (!stop) $('#dlgF .pri').textContent = 'Spara ändå';
    return false;
  };
  ui.resetIssues = () => (accepted = '');

  /* ---------- Avsluta eller ta bort ett projekt: vad händer med det som hör till? ---------- */
  const children = pid =>
    PL.COLLS.filter(c => !['people', 'notices', 'projects', 'meetings'].includes(c)).flatMap(c => PL.all(c).filter(o => o.pid === pid));
  PL.guard = {};
  PL.guard.closing = async (o, data) => {
    if (data.status !== 'Avslutat' || o.status === 'Avslutat' || !o.id) return true;
    const open = M.tasksOf(o.id).filter(t => !['done', 'dropped'].includes(t.status));
    if (!open.length) return true;
    const pick = await ui.choose(
      `${u.n(open.length, 'aktivitet är', 'aktiviteter är')} fortfarande ${open.length === 1 ? 'öppen' : 'öppna'}. Vad ska hända?`,
      [
        {label: 'Behåll', value: 'keep'},
        {label: 'Släpp dem', value: 'drop'}
      ]
    );
    if (pick === 'drop')
      st.commit(`Släppte öppna aktiviteter i ${o.name}`, () =>
        open.forEach(t => Object.assign(PL.get(t.id), {status: 'dropped', doneAt: today()}))
      );
    return !!pick;
  };
  PL.guard.removing = async o => {
    const kids = M.typeOf(o.id) === 'project' ? children(o.id) : [];
    if (!kids.length) return (await ui.confirm(`Ta bort ”${M.titleOf(o)}”?`, 'Ta bort', true)) ? 'one' : null;
    return ui.choose(`”${o.name}” har ${u.n(kids.length, 'sak', 'saker')} kopplade till sig, till exempel aktiviteter och beslut.`, [
      {label: 'Ta bort allt', value: 'all', danger: 1},
      {label: 'Bara projektet', value: 'one'}
    ]);
  };
  PL.guard.remove = (o, how) => {
    if (how !== 'all') return PL.remove(o.id, `Tog bort ${M.titleOf(o)}`);
    const ids = new Set([o.id, ...children(o.id).map(x => x.id)]);
    return st.commit(`Tog bort ${o.name} och ${ids.size - 1} saker`, S => {
      PL.COLLS.forEach(c => (S[c] = S[c].filter(x => !ids.has(x.id))));
      ids.forEach(id => M.unlink(S, id));
    });
  };

  /* ---------- Dubbletter och felstavade namn ---------- */
  PL.guard.norm = norm;
  PL.guard.twinTask = (title, except) =>
    PL.all('tasks').find(t => t.id !== except && !['done', 'dropped'].includes(t.status) && norm(t.title) === norm(title));
  const distance = (a, b) => {
    // antal bokstäver som skiljer, omkastade bokstäver räknas som en
    const d = Array.from({length: a.length + 1}, (_, i) => [i, ...Array(b.length).fill(0)]);
    for (let j = 1; j <= b.length; j++) d[0][j] = j;
    for (let i = 1; i <= a.length; i++)
      for (let j = 1; j <= b.length; j++) {
        d[i][j] = Math.min(d[i - 1][j] + 1, d[i][j - 1] + 1, d[i - 1][j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
        if (i > 1 && j > 1 && a[i - 1] === b[j - 2] && a[i - 2] === b[j - 1]) d[i][j] = Math.min(d[i][j], d[i - 2][j - 2] + 1);
      }
    return d[a.length][b.length];
  };
  M.similar = (word, coll) => {
    const w = word.toLowerCase();
    if (w.length < 4) return null;
    const hits = PL.all(coll).map(o => ({
      o,
      d: Math.min(
        ...o.name
          .toLowerCase()
          .split(/[\s-]+/)
          .filter(x => x.length > 3)
          .map(x => distance(w, x))
      )
    }));
    const best = hits.sort((a, b) => a.d - b.d)[0];
    return best && best.d > 0 && best.d <= (w.length > 6 ? 2 : 1) ? best.o : null;
  };

  /* ---------- Filer: rätt teckenkodning och tydliga besked ----------
     Svenska Excel sparar ofta CSV i Windows-1252. Läst som UTF-8 blir å, ä och ö oläsliga. */
  u.decodeFile = buf => {
    const b = new Uint8Array(buf);
    if (b[0] === 0x50 && b[1] === 0x4b) return {error: 'Det är en Excel- eller zipfil. Öppna den i Excel och välj Spara som → CSV UTF-8.'};
    if (b[0] === 0x25 && b[1] === 0x50) return {error: 'Det är en PDF. Den går inte att importera.'};
    if (!b.length) return {error: 'Filen är tom.'};
    if ((b[0] === 0xff && b[1] === 0xfe) || (b[0] === 0xfe && b[1] === 0xff))
      return {text: new TextDecoder(b[0] === 0xff ? 'utf-16le' : 'utf-16be').decode(b)};
    try {
      return {text: new TextDecoder('utf-8', {fatal: true}).decode(b)};
    } catch (e) {
      return {text: new TextDecoder('windows-1252').decode(b)};
    }
  };

  /* ---------- Exempeldata: börja på riktigt utan att förlora det man själv lagt till ---------- */
  PL.act.startReal = async () => {
    const own = PL.COLLS.flatMap(c => PL.all(c)).filter(o => !o.demo && !o.auto).length;
    const text = own
      ? `Exemplen tas bort. Det du själv lagt till (${u.n(own, 'sak', 'saker')}) blir kvar.`
      : 'Exemplen tas bort och du börjar med en tom app.';
    if (!(await ui.confirm(text, 'Börja'))) return;
    st.commit(
      'Började på riktigt',
      S => {
        const gone = PL.COLLS.flatMap(c => S[c].filter(o => o.demo || o.auto).map(o => o.id));
        PL.COLLS.forEach(c => (S[c] = S[c].filter(o => !o.demo && !o.auto)));
        gone.forEach(id => M.unlink(S, id));
        Object.assign(S, {sample: false, history: [], snaps: {}, metrics: PL.blank().metrics});
        S.settings.onboarded = !!S.settings.me;
      },
      {full: true}
    );
    await st.dropSnapshots();
    ui.go('hem');
    ui.render();
  };

  /* ---------- Lösenfält: visa när Caps Lock är på ---------- */
  document.addEventListener('keyup', e => {
    const f = e.target;
    if (!f.matches || !f.matches('input[type=password]') || !e.getModifierState) return;
    const on = e.getModifierState('CapsLock'),
      hint = f.parentElement.querySelector('.caps');
    if (on && !hint) f.insertAdjacentHTML('afterend', '<span class="caps issue ask">Caps Lock är på</span>');
    if (!on && hint) hint.remove();
  });

  /* ---------- Automatisk säkerhetskopia till en fil ----------
     Man väljer en fil en gång, till exempel i OneDrive. Sedan håller PoLaris den uppdaterad. Är appen krypterad är filen det också. */
  const auto = (PL.autoBackup = {
    handle: null,
    state: 'off',
    name: '',
    last: null,
    can: () => !!window.showSaveFilePicker && window.top === window && !window.claude && PL.db.mode() === 'idb'
  });
  auto.load = async () => {
    if (!auto.can()) return;
    const saved = await PL.db.get('backupFile');
    if (!saved) return;
    Object.assign(auto, {handle: saved.handle, name: saved.handle.name, last: saved.last || null});
    auto.state = (await saved.handle.queryPermission({mode: 'readwrite'})) === 'granted' ? 'on' : 'paused';
  };
  auto.write = async () => {
    if (auto.state !== 'on') return false;
    const raw = await PL.db.get('state');
    if (!raw || st.S?.sample || (st.S && !PL.COLLS.some(c => st.S[c].length))) return false; // skriv aldrig över en bra kopia med en tom app
    const out = raw.sealed
      ? {plappBackup: 2, enc: true, salt: raw.enc.salt, iter: raw.enc.iter, sealed: raw.sealed}
      : {plappBackup: 2, enc: false, data: JSON.parse(raw.plain)};
    try {
      const w = await auto.handle.createWritable();
      await w.write(JSON.stringify(out));
      await w.close();
      auto.last = u.now();
      await PL.db.put('backupFile', {handle: auto.handle, last: auto.last});
      return true;
    } catch (e) {
      console.warn('Säkerhetskopian kunde inte skrivas', e);
      auto.state = 'paused';
      return false;
    }
  };
  const writeSoon = u.debounce(() => auto.write(), 20000);
  PL.bus.on('saved', () => auto.state === 'on' && writeSoon());
  document.addEventListener('visibilitychange', () => document.visibilityState === 'hidden' && auto.write());
  Object.assign(PL.act, {
    autoPick: async () => {
      let handle;
      try {
        handle = await window.showSaveFilePicker({
          suggestedName: 'polaris-backup.json',
          types: [{description: 'PoLaris säkerhetskopia', accept: {'application/json': ['.json']}}]
        });
      } catch (e) {
        if (e.name !== 'AbortError') ui.toast('Webbläsaren tillåter inte det här. Använd Spara säkerhetskopia i stället.', {ms: 7000});
        return;
      }
      Object.assign(auto, {handle, name: handle.name, state: 'on'});
      await st.saveNow();
      const ok = await auto.write();
      ui.toast(ok ? `Klart. ${handle.name} hålls uppdaterad.` : 'Filen är vald. Kopian skrivs när du har lagt till något.');
      if (!ok) await PL.db.put('backupFile', {handle, last: null});
      ui.render();
    },
    autoResume: async () => {
      auto.state = (await auto.handle.requestPermission({mode: 'readwrite'})) === 'granted' ? 'on' : 'paused';
      if (await auto.write()) ui.toast('Säkerhetskopian är uppdaterad');
      ui.render();
    },
    autoOff: async () => {
      Object.assign(auto, {handle: null, state: 'off', name: '', last: null});
      await PL.db.del('backupFile');
      ui.render();
    }
  });
  PL.banners.push(() =>
    auto.state === 'paused'
      ? `<div class="ban">${icon('data', 18)}<span>Säkerhetskopian är pausad</span><button class="sm" data-a="autoResume">Fortsätt</button></div>`
      : ''
  );

  /* ---------- Stänga fliken eller backa mitt i ett formulär ---------- */
  addEventListener('beforeunload', e => {
    if (ui.unsaved()) e.preventDefault();
  });
})();

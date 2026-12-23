/* Prognoser och flöde: kalibrering (matematik), ensembleprognos (meteorologi), beslutsfönster (rymdfart), fördröjningsmagasin (VA), nästa steg vid paus (psykologi). */
(function () {
  'use strict';
  const {u, st, model: M, ui} = PL;
  const {$, esc} = u;
  const today = () => u.iso(u.today());

  /* ---------- Arbetsdagsindex ---------- */
  u.wdIndex = date => {
    const t = today();
    if (date === t) return 0;
    let n = 0,
      d = t;
    if (date > t) {
      while (d < date) {
        d = u.plus(1, d);
        if (u.isWorkday(d)) n++;
      }
      return n;
    }
    while (d > date) {
      if (u.isWorkday(d)) n--;
      d = u.plus(-1, d);
    }
    return n;
  };

  /* ---------- 1. Bayesiansk kalibrering ---------- */
  PL.bus.on('commit', ({ctx, label}) => {
    if (!ctx || !ctx.obj || !ctx.prev || st.coll(ctx.obj.id) !== 'tasks') return;
    const t = ctx.obj;
    if (t.status !== 'done' || ctx.prev.status === 'done') return;
    if (M.held().length && !/^Magasin/.test(label)) M.release(M.plannedEffort(t)); // samma ångra-steg som klarmarkeringen
    if (st.S.settings.calibrate !== false && +t.effort > 0 && !t.calibrated && !st.sandbox())
      setTimeout(
        () =>
          ui.toast(`Klart. Hur lång tid tog det jämfört med ${u.hrs(t.effort)}?`, {
            undo: true,
            ms: 10000,
            actions: [
              ['Mindre', 0.7],
              ['Som tänkt', 1],
              ['1,5 gånger', 1.5],
              ['Dubbelt', 2]
            ].map(([l, r]) => ({label: l, a: 'calib', data: {id: t.id, r}}))
          }),
        60
      );
  });
  PL.act.calib = el => {
    const t = PL.get(el.dataset.id),
      r = +el.dataset.r;
    if (!t) return;
    const before = M.calFactor(t.type);
    st.commit(
      `Kalibrering: ${t.title}`,
      () => {
        M.calUpdate(t.type || 'Aktivitet', r);
        t.actual = Math.round(t.effort * r * 100) / 100;
        t.calibrated = true;
      },
      {silent: true}
    );
    const f = M.calFactor(t.type);
    ui.toast(
      Math.abs(f - 1) < 0.05
        ? `Tack. Dina uppskattningar för ${(t.type || 'aktiviteter').toLowerCase()} stämmer bra.`
        : `Tack. ${t.type || 'Aktivitet'} planeras nu med faktor ${u.num(f, 2)}${Math.abs(f - before) > 0.01 ? ` (var ${u.num(before, 2)})` : ''}.`
    );
  };
  PL.calHtml = () => {
    const c = st.S.settings.calib || {};
    const rows = Object.entries(c).filter(([k, v]) => v.n >= 0.9);
    return `<section class="panel" style="margin-top:14px">
      <h2>Kalibrering av tidsuppskattningar</h2>
      <p class="small mut">När en aktivitet blir klar frågar appen hur lång tid den tog. Felfaktorn per typ uppdateras, och nyare svar väger tyngre. Planeringen använder den justerade insatsen.</p>${
        rows.length
          ? `<table class="stack">
            <thead>
            <tr>
            <th>Typ</th>
            <th>Faktor</th>
            <th>Osäkerhet</th>
            <th>Underlag</th></tr></thead>
            <tbody>${rows
              .map(([k, v]) => {
                const f = M.calFactor(k);
                return `<tr>
                  <td data-l="Typ">${esc(k)}</td>
                  <td data-l="Faktor" class="${f > 1.3 ? 'late' : f < 0.85 ? 'okc' : ''}">${u.num(f, 2)}×</td>
                  <td data-l="Osäkerhet">±${Math.round((Math.exp(M.calSpread(k)) - 1) * 100)} %</td>
                  <td data-l="Underlag">${u.num(v.n, 0)} svar</td></tr>`;
              })
              .join('')}</tbody></table>`
          : ui.empty('Inga svar än. Svara på frågan när du markerar något klart.')
      }</section>`;
  };

  /* ---------- 2. Ensembleprognos med trepunktsestimat ---------- */
  const rng = seed => () => {
    seed |= 0;
    seed = (seed + 0x6d2b79f5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
  const hash = s => {
    let h = 2166136261;
    for (let i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 16777619);
    return h;
  };
  const tri = (r, o, m, p) => {
    if (p - o < 1e-9) return m;
    const c = (m - o) / (p - o);
    return r < c ? o + Math.sqrt(r * (p - o) * (m - o)) : p - Math.sqrt((1 - r) * (p - o) * (p - m));
  };
  const ensCache = {};
  M.ensemble = (pid, n = 300) => {
    const key = `${pid}|${st.S.history.length}|${(st.S.history[0] || {}).ts}|${today()}`;
    if (ensCache[pid] && ensCache[pid].key === key) return ensCache[pid].v;
    const ts = M.tasksOf(pid).filter(M.isActive);
    if (!ts.length) return null;
    const R = rng(hash(pid + today()));
    const waitMean = Math.max(2, (M.leading().now || {}).waitAge || 4);
    const out = [];
    /* Topologisk ordning en gång, sedan bara räkna framåt. Snabbt även med tusentals aktiviteter. */
    const at = new Map(),
      order = [],
      seen = new Set(),
      byId = new Map(ts.map(t => [t.id, t]));
    const visit = t => {
      if (seen.has(t.id)) return;
      seen.add(t.id);
      (t.deps || []).forEach(d => {
        if (byId.has(d)) visit(byId.get(d));
      });
      at.set(t.id, order.length);
      order.push(t);
    };
    ts.forEach(visit);
    const per = Math.max(1, (+st.S.settings.cap || 6.5) * 0.6),
      pre = order.map(t => (t.deps || []).filter(d => at.has(d) && at.get(d) < at.get(t.id)).map(d => at.get(d))),
      est = order.map(t => M.threePoint(t)),
      ends = new Float64Array(order.length);
    for (let i = 0; i < n; i++) {
      let last = 0;
      for (let j = 0; j < order.length; j++) {
        let h = tri(R(), est[j].o, est[j].m, est[j].p);
        if (order[j].status === 'wait') h += -waitMean * Math.log(1 - R() * 0.999) * per;
        let start = 0;
        for (const k of pre[j]) if (ends[k] > start) start = ends[k];
        ends[j] = start + Math.max(0.2, h / per);
        if (ends[j] > last) last = ends[j];
      }
      out.push(last);
    }
    out.sort((a, b) => a - b);
    const q = x => u.addWorkdays(today(), Math.ceil(out[Math.floor(x * (n - 1))]));
    const v = {p50: q(0.5), p80: q(0.8), p95: q(0.95), det: M.cpm(pid).finish, n};
    ensCache[pid] = {key, v};
    return v;
  };
  PL.ensHtml = p => {
    const o = M.outlook(p),
      e = o;
    if (!e) return '';
    const end = p.end;
    const last = [e.p95, end].filter(Boolean).sort().pop();
    const span = Math.max(1, u.daysBetween(today(), last));
    const x = d => Math.round(u.clamp(u.daysBetween(today(), d) / span, 0, 1) * 100);
    return `<section class="panel">
      <h2>Håller slutdatumet?</h2>
      <p class="${o.late ? 'late' : ''}">${esc(o.text)}.</p>
      <div style="position:relative;height:46px;margin:10px 0 4px;border-radius:8px;background:var(--soft);border:1px solid var(--line)" role="img" aria-label="Prognosband: 50 procent ${esc(u.fmt(e.p50))}, 80 procent ${esc(u.fmt(e.p80))}, 95 procent ${esc(u.fmt(e.p95))}">
      <div style="position:absolute;top:12px;height:20px;left:${x(e.p50)}%;width:${Math.max(1, x(e.p95) - x(e.p50))}%;background:linear-gradient(90deg,var(--acc),transparent);opacity:.55;border-radius:4px"></div>${[
        ['50 %', e.p50],
        ['80 %', e.p80],
        ['95 %', e.p95]
      ]
        .map(([l, d]) => `<div style="position:absolute;top:4px;bottom:4px;left:${x(d)}%;width:2px;background:var(--acc)"></div>`)
        .join(
          ''
        )}${end ? `<div style="position:absolute;top:0;bottom:0;left:${x(end)}%;width:2px;background:var(--ink)" title="Planerat slut"></div>` : ''}</div>
      <div class="row small sp"><span>50 %: ${u.fmt(e.p50)}</span><span>80 %: ${u.fmt(e.p80)}</span><span>95 %: ${u.fmt(e.p95)}</span>${end ? `<span>Planerat: ${u.fmt(end)}</span>` : ''}</div>${ui.why(`Bygger bara på arbete som är registrerat i PoLaris. Saknas aktiviteter blir datumet för tidigt. ${e.n} simuleringar av den kritiska linjen. Varje aktivitets insats varieras mellan lägst, mest troligt och högst, justerat med hur dina uppskattningar brukar stämma. Väntan hos andra varieras utifrån hur länge saker brukar ligga.`)}</section>`;
  };

  /* ---------- 3. Beslutsfönster (senast ansvarsfulla ögonblick) ---------- */
  M.windows = () => PL.memo('windows', () => windows());
  const windows = () => {
    const ts = PL.all('tasks').filter(M.isActive);
    const per = Math.max(1, (+st.S.settings.cap || 6.5) * 0.6);
    const dur = t => Math.max(1, Math.ceil(M.plannedEffort(t) / per));
    const deps = {};
    ts.forEach(t => (t.deps || []).forEach(d => (deps[d] = deps[d] || []).push(t)));
    const LS = {},
      vis = new Set();
    const ls = t => {
      if (LS[t.id] !== undefined) return LS[t.id];
      if (vis.has(t.id)) return Infinity;
      vis.add(t.id);
      let lf = Infinity;
      if (t.due) lf = Math.min(lf, u.wdIndex(t.due));
      const dl = t.did && PL.get(t.did);
      if (dl && dl.due && dl.status !== 'Levererad') lf = Math.min(lf, u.wdIndex(dl.due));
      (deps[t.id] || []).forEach(x => {
        lf = Math.min(lf, ls(x));
      });
      LS[t.id] = lf - dur(t);
      return LS[t.id];
    };
    return ts
      .filter(t => t.type === 'Beslut')
      .map(t => {
        const i = ls(t);
        return isFinite(i)
          ? {t, idx: i, date: i >= 0 ? u.addWorkdays(today(), i) : null, closed: i < 0, downstream: (deps[t.id] || []).length}
          : null;
      })
      .filter(Boolean)
      .sort((a, b) => a.idx - b.idx);
  };
  M.window = id => M.windows().find(w => w.t.id === id) || null;
  PL.windowsHtml = pid => {
    const w = M.windows().filter(x => !pid || x.t.pid === pid);
    if (!w.length) return '';
    return `<section class="panel">
      <h2>Beslut som brådskar</h2>
      <p class="small mut">Senaste dag beslutet kan fattas utan att en leverans flyttas.</p>${w.map(x => `<div class="item"><span>${ui.health(x.closed || x.idx <= 3 ? 'r' : x.idx <= 10 ? 'y' : 'g', '')}</span><button class="t" data-a="edit" data-id="${x.t.id}">${esc(x.t.title)}</button><span class="row nw"><span class="small ${x.closed || x.idx <= 3 ? 'late' : 'mut'}">${x.closed ? `${u.n(-x.idx, 'arbetsdag', 'arbetsdagar')} för sent` : x.idx === 0 ? 'senast idag' : `om ${u.n(x.idx, 'arbetsdag', 'arbetsdagar')}`}</span>${x.closed || x.idx <= 3 ? `<button class="sm" data-a="escalate" data-id="${x.t.id}">Eskalera</button>` : ''}</span><span class="meta">${esc(M.pname(x.t.pid))}${x.date ? ` · ${u.fmtL(x.date)}` : ''}${x.downstream ? ` · ${u.n(x.downstream, 'aktivitet', 'aktiviteter')} väntar på beslutet` : ''}</span></div>`).join('')}</section>`;
  };

  /* ---------- 5. Fördröjningsmagasin ---------- */
  M.utilization = () => {
    const s = M.schedule();
    return {s, rho: s.usable ? s.hours / s.usable : 1};
  };
  M.shouldHold = patch => {
    if (st.S.settings.hold === false) return false;
    if (patch.due && patch.due <= u.addWorkdays(today(), 4)) return false;
    const {s, rho} = M.utilization();
    return rho > 0.9 || s.overflow.length > 0;
  };
  M.held = () =>
    PL.all('tasks')
      .filter(t => t.held && t.status === 'todo')
      .sort((a, b) => M.score(b) - M.score(a));
  M.release = (hours, label = 'Magasin: släppte in') => {
    const h = M.held();
    if (!h.length) return 0;
    let freed = 0;
    const pick = [];
    for (const t of h) {
      if (pick.length && freed >= hours) break;
      pick.push(t);
      freed += M.plannedEffort(t);
    }
    st.commit(
      `${label} ${pick.length}`,
      () =>
        pick.forEach(t => {
          t.held = false;
          t.releasedAt = today();
          const d = M.defaults(t).due;
          if (!t.due || t.due < d) t.due = d;
        }),
      {kind: 'automatik'}
    );
    if (!st.sandbox()) ui.toast(`${pick.length} från magasinet är nu inplanerade`);
    return pick.length;
  };
  M.magasinDaily = () => {
    let n = 0;
    for (let i = 0; i < 5 && M.held().length && M.utilization().rho < 0.7; i++) n += M.release(1, 'Magasin: ledig kapacitet,');
    return n;
  };
  const magCap = () => (+st.S.settings.cap || 6.5) * 10 * (1 - (+st.S.settings.buffer || 0) / 100);
  PL.act.heldIn = el => {
    const t = PL.get(el.dataset.id);
    PL.update(
      t.id,
      {held: false, releasedAt: today(), due: t.due && t.due >= M.defaults(t).due ? t.due : M.defaults(t).due},
      `Magasin: släppte in ${t.title}`
    );
  };
  PL.act.heldTop = () => M.release(0.1, 'Magasin: släppte in');

  /* ---------- 7. Nästa steg vid paus (Zeigarnik) ---------- */
  PL.act.pauseTask = el => {
    const t = PL.get(el.dataset.id);
    ui.dialog({
      title: `Pausa: ${t.title}`,
      body: `<p class="small mut">Skriv en rad om var du var och vad du gör först när du kommer tillbaka. Då kan huvudet släppa uppgiften.</p><label>Nästa steg<input id="psN" value="${esc(t.next || '')}" data-pnr="1"></label>`,
      buttons: [
        {label: 'Avbryt'},
        {
          label: 'Pausa',
          pri: 1,
          act: () => {
            PL.update(t.id, {next: $('#psN').value.trim(), pausedAt: u.now()}, `Pausade ${t.title}`);
            if (!$('#focus').hidden) {
              $('#focus').hidden = true;
            }
            ui.toast('Pausad. Nästa steg står överst när du kommer tillbaka.');
          }
        }
      ]
    });
  };
  M.openLoops = () => PL.all('tasks').filter(t => t.status === 'doing').length;

  /* ---------- Varningar och påminnelser ---------- */
  M.warningSources.push(() => {
    const w = [];
    const hh = u.sum(M.held(), t => M.plannedEffort(t));
    if (hh > magCap())
      w.push({
        lvl: 'r',
        text: `Magasinet rymmer ${u.num(hh, 0)} timmar, mer än två veckors kapacitet. Släpp eller delegera något, och ta upp arbetsbelastningen med din chef.`,
        go: 'hem'
      });
    PL.all('projects')
      .filter(p => p.status === 'Aktivt' && p.end)
      .forEach(p => {
        const e = M.ensemble(p.id);
        if (e && e.p80 > p.end)
          w.push({
            lvl: 'y',
            text: `${p.name} blir troligen inte klart till ${u.fmt(p.end)}. Räkna med ${u.fmt(e.p80)}.`,
            go: `projekt-${p.id}`
          });
      });
    return w;
  });
  M.reminderSources.push(() => {
    const r = [];
    M.windows()
      .filter(x => !x.closed && x.idx <= 3)
      .forEach(x =>
        r.push({
          kind: 'window',
          t: x.t,
          text: `Beslut behövs ${x.idx === 0 ? 'idag' : `inom ${u.n(x.idx, 'arbetsdag', 'arbetsdagar')}`}: ${x.t.title}`
        })
      );
    M.held()
      .filter(t => t.due && t.due <= u.addWorkdays(today(), 2))
      .forEach(t => r.push({kind: 'heldLate', t, text: `I magasinet men deadline ${u.fmt(t.due)}: ${t.title}`}));
    return r;
  });

  /* ---------- Widgets och modul ---------- */
  PL.module({
    id: 'prognos',
    name: 'Prognoser och flöde',
    level: 'grund',
    widgets: {
      magasin: {
        title: 'Magasin',
        render: () => {
          const h = M.held();
          if (!h.length) return '';
          const hh = u.sum(h, t => M.plannedEffort(t));
          return `${ui.hbar('Nivå', hh, magCap(), `${u.num(hh, 0)} av ${u.num(magCap(), 0)} h`, 0.5)}
            <p class="small mut">Uppgifter som väntar på plats i planen. De släpps in när du blir klar med annat.</p>${h
              .slice(0, 6)
              .map(t => ui.taskRow(t, {extra: `<button class="sm" data-a="heldIn" data-id="${t.id}">Släpp in</button>`}))
              .join('')}<button class="sm" data-a="heldTop">Släpp in högst prioriterade</button>`;
        }
      },
      windows: {
        title: 'Beslut som brådskar',
        render: () => {
          const h = PL.windowsHtml();
          return h ? h.replace(/^<section class="panel"><h2>[^<]*<\/h2>/, '').replace(/<\/section>$/, '') : '';
        }
      },
      loops: {
        title: 'Öppna loopar',
        render: () => {
          const d = PL.all('tasks').filter(t => t.status === 'doing');
          return d.length
            ? `<p><b class="big">${d.length}</b> pågår (gräns ${st.S.settings.wip})</p>${d.map(t => ui.taskRow(t)).join('')}`
            : '';
        }
      }
    }
  });
})();

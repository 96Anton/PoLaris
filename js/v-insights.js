/* Analys: nyckeltal, trender, ledande indikatorer, flaskhalsar, personberoenden, beroendegraf, kritisk linje, vad-händer-om, portföljsimulering. */
(function () {
  'use strict';
  const {u, st, model: M, ui} = PL;
  const {$, esc} = u;

  const kpiTab = () => {
    const k = M.kpi(),
      lt = M.lateTrend(8),
      le = M.leading();
    return `<div class="kpis sec">
      <div class="panel kpi"><b>${u.num(k.lead, 1)}</b><small>dagars genomloppstid (median, 30 d)</small></div>
      <div class="panel kpi"><b>${k.onTime === null ? '–' : `${Math.round(k.onTime * 100)}%`}</b><small>klara i tid (30 d)</small></div>
      <div class="panel kpi"><b>${k.done}</b><small>klara senaste 30 d</small></div>
      <div class="panel kpi ${le.waitRising ? 'hot' : ''}"><b>${u.num(le.now.waitAge || 0, 1)}</b><small>dagars snittväntan hos andra${le.waitRising ? ', ökar' : ''}</small></div></div>
      <div class="g2">
      <section class="panel">
      <h2>Förseningar per vecka</h2>
      <p class="small mut">Andel aktiviteter med deadline under veckan som blev sena.</p>${lt.map(w => ui.hbar(`v${w.wk}`, w.late, Math.max(w.n, 1), `${w.late} av ${w.n}`)).join('')}</section>
      <section class="panel">
      <h2>Ledande indikatorer</h2>
      <p class="small mut">Varnar innan förseningen syns.</p>
      <div class="item"><span>${ui.health(le.waitRising ? 'y' : 'g', '')}</span><span>Väntetid hos andra: ${u.num(le.then.waitAge || 0, 1)} → ${u.num(le.now.waitAge || 0, 1)} dagar</span><span></span></div>
      <div class="item"><span>${ui.health(le.lateRising ? 'y' : 'g', '')}</span><span>Försenade: ${le.then.late || 0} → ${le.now.late || 0}</span><span></span></div>
      <div class="item"><span>${ui.health((le.now.wip || 0) > st.S.settings.wip ? 'y' : 'g', '')}</span><span>Pågående samtidigt: ${le.now.wip || 0} (gräns ${st.S.settings.wip})</span><span></span></div>
      <div class="item"><span>${ui.health((le.now.inbox || 0) > 10 ? 'y' : 'g', '')}</span><span>I inkorgen: ${le.now.inbox || 0}</span><span></span></div></section></div>
      <section class="panel" style="margin-top:14px">
      <h2>Prognos per projekt</h2>
      <p class="small mut">Kvarvarande insats delat med takten senaste fyra veckorna. Kräver minst fyra avslutade aktiviteter.</p>
      <table class="stack">
      <thead>
      <tr>
      <th>Projekt</th>
      <th>Kvar (h)</th>
      <th>Takt (h/v)</th>
      <th>Prognos klart</th>
      <th>Planerat slut</th></tr></thead>
      <tbody>${PL.all('projects')
        .filter(p => p.status === 'Aktivt')
        .map(p => {
          const f = M.forecast(p);
          return `<tr>
            <td data-l="Projekt"><a href="#projekt-${p.id}">${esc(p.name)}</a></td>
            <td data-l="Kvar (h)">${u.num(f.rem, 1)}</td>
            <td data-l="Takt (h/v)">${u.num(f.v, 1)}</td>
            <td data-l="Prognos klart" class="${f.date && p.end && f.date > p.end ? 'late' : ''}">${f.date ? u.fmt(f.date) : f.rem ? 'för lite underlag' : 'klart'}</td>
            <td data-l="Planerat slut">${u.fmt(p.end)}</td></tr>`;
        })
        .join('')}</tbody></table></section>${PL.calHtml()}`;
  };

  const flowTab = () => {
    const b = M.bottlenecks(),
      bf = M.busFactor();
    return `<div class="g2">
      <section class="panel">
      <h2>Flaskhalsar</h2>
      <p class="small mut">Var flest saker väntar, och hur länge.</p>${b.map(x => `<div class="item"><span class="b">${x.n}</span><span>${esc(x.who)}</span><span class="small ${x.age > 5 ? 'late' : 'mut'}">snitt ${u.num(x.age, 1)} d</span><span class="meta">${x.ts.map(t => esc(t.title)).join(', ')}</span></div>`).join('') || ui.empty('Inget väntar på andra.')}</section>
      <section class="panel">
      <h2>Personberoenden</h2>
      <p class="small mut">Vem bär mest av det öppna arbetet? Över 40 procent hos en person är sårbart.</p>${bf.map(x => ui.hbar(x.who, x.share, 1, `${Math.round(x.share * 100)} %`, 0.4) + (x.crit ? `<p class="small mut" style="margin:-2px 0 6px 118px">${x.crit} aktiviteter som andra väntar på</p>` : '')).join('')}</section></div>${PL.delegHtml()}
      <section class="panel" style="margin-top:14px">
      <h2>Orealistiska planer</h2>${
        M.warnings()
          .filter(w => w.lvl === 'r' || w.kind === 'plan')
          .map(w => `<div class="item"><span>${ui.health(w.lvl, '')}</span><span>${esc(w.text)}</span><span></span></div>`)
          .join('') || '<p class="okc">Planen ser genomförbar ut.</p>'
      }</section>`;
  };

  /* Beroendegraf som SVG, kolumner efter tidigaste start, kritisk linje markerad */
  const graph = (pid, wi) => {
    const c = M.cpm(pid, wi && wi.id ? {[wi.id]: wi.days} : {});
    const ts = c.ts.filter(t => (t.deps || []).length || M.dependents(t.id).length || c.path.includes(t.id));
    if (!ts.length) return ui.empty('Inga beroenden i projektet. Lägg till "Beroende av" på aktiviteterna (visa fler fält).');
    const cols = {};
    ts.forEach(t => {
      const k = c.ES[t.id];
      (cols[k] = cols[k] || []).push(t);
    });
    const keys = Object.keys(cols)
      .map(Number)
      .sort((a, b) => a - b);
    const W = 190,
      H = 54,
      gx = 50,
      gy = 16,
      pos = {};
    keys.forEach((k, ci) => cols[k].forEach((t, ri) => (pos[t.id] = {x: 10 + ci * (W + gx), y: 10 + ri * (H + gy)})));
    const w = 20 + keys.length * (W + gx),
      h = 20 + Math.max(...keys.map(k => cols[k].length)) * (H + gy);
    const crit = new Set(c.path);
    const edges = ts
      .flatMap(t =>
        (t.deps || [])
          .filter(d => pos[d])
          .map(d => {
            const a = pos[d],
              b = pos[t.id];
            const on = crit.has(d) && crit.has(t.id);
            return `<path d="M${a.x + W} ${a.y + H / 2} C ${a.x + W + gx / 2} ${a.y + H / 2}, ${b.x - gx / 2} ${b.y + H / 2}, ${b.x} ${b.y + H / 2}" fill="none" stroke="${on ? 'var(--acc)' : 'var(--mut)'}" stroke-width="${on ? 3 : 1.5}" marker-end="url(#ar${on ? 'c' : ''})"/>`;
          })
      )
      .join('');
    const nodes = ts
      .map(t => {
        const p = pos[t.id];
        const late = t.due && c.date(t.id) > t.due;
        return `<g data-a="edit" data-id="${t.id}" class="node" tabindex="0" role="button" aria-label="${esc(t.title)}"><rect x="${p.x}" y="${p.y}" width="${W}" height="${H}" rx="8" fill="var(--panel)" stroke="${crit.has(t.id) ? 'var(--acc)' : 'var(--line)'}" stroke-width="${crit.has(t.id) ? 2.5 : 1}"/><text x="${p.x + 10}" y="${p.y + 22}" font-size="13" fill="var(--ink)">${esc(t.title.length > 26 ? `${t.title.slice(0, 25)}…` : t.title)}</text><text x="${p.x + 10}" y="${p.y + 41}" font-size="12" fill="${late ? 'var(--bad)' : 'var(--mut)'}">klar ${esc(u.fmt(c.date(t.id)))}${t.due ? ` · deadline ${esc(u.fmt(t.due))}` : ''}</text><title>${esc(t.title)}</title></g>`;
      })
      .join('');
    return `<div class="scroll"><svg width="${w}" height="${h}" viewBox="0 0 ${w} ${h}" role="group" aria-label="Beroendegraf, kritisk linje markerad"><defs><marker id="ar" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="7" markerHeight="7" orient="auto"><path d="M0 0L10 5L0 10z" fill="var(--mut)"/></marker><marker id="arc" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="7" markerHeight="7" orient="auto"><path d="M0 0L10 5L0 10z" fill="var(--acc)"/></marker></defs>${edges}${nodes}</svg></div>
      <p class="small mut">Kritisk linje i blått: ${c.path.map(id => esc(M.titleOf(PL.get(id)))).join(' → ')}. Beräknat slut ${u.fmt(c.finish)}. Välj en ruta för att redigera.</p>`;
  };
  const depTab = () => {
    const ps = PL.all('projects').filter(p => p.status === 'Aktivt');
    const pid = ui.state.tab.gp || (ps[0] || {}).id;
    if (!pid) return ui.empty('Inga projekt.');
    const wi = ui.state.wi || {};
    const open = M.tasksOf(pid).filter(M.isActive);
    const res = wi.id && PL.get(wi.id) && PL.get(wi.id).pid === pid ? M.whatIf(pid, wi.id, wi.days) : null;
    return `<div class="row sec">
      <select data-ch="gp" aria-label="Projekt">${ps.map(p => `<option value="${p.id}"${p.id === pid ? ' selected' : ''}>${esc(p.name)}</option>`).join('')}</select></div>
      <section class="panel">
      <h2>Beroendegraf och kritisk linje</h2>${graph(pid, res ? wi : null)}</section>
      <section class="panel">
      <h2>Vad händer om…</h2>
      <div class="row">
      <select id="wiT" style="flex:2" aria-label="Aktivitet">${open.map(t => `<option value="${t.id}"${wi.id === t.id ? ' selected' : ''}>${esc(t.title)}</option>`).join('')}</select><span>försenas</span><input id="wiD" type="number" value="${wi.days || 10}" style="width:90px" aria-label="Arbetsdagar"><span>arbetsdagar?</span><button data-a="wiRun">Simulera</button></div>${res ? `<div style="margin-top:12px">${res.moved.length ? `<p>${res.moved.length} aktiviteter flyttas. Projektets beräknade slut: ${u.fmt(res.finishFrom)} → <b class="${res.finishTo > res.finishFrom ? 'late' : ''}">${u.fmt(res.finishTo)}</b>.</p>${res.moved.map(m => `<div class="small">${esc(m.t.title)}: ${u.fmt(m.from)} → ${u.fmt(m.to)}${m.lateNow ? ` <span class="late">missar deadline ${u.fmt(m.t.due)}</span>` : ''}</div>`).join('')}${res.dl.map(d => `<div class="small warnc">Leverans ${esc(d.d.title)} (planerad ${u.fmt(d.d.due)}) blir tidigast ${u.fmt(d.to)}</div>`).join('')}` : '<p class="okc">Inget annat påverkas.</p>'}</div>` : ''}</section>`;
  };

  const simTab = () => {
    const x = +(ui.state.tab.simH || 8);
    const s = M.portfolioSim(x);
    return `<section class="panel">
      <h2>Portföljsimulering</h2>
      <p>Vad händer med leveranstiderna om ett projekt till startas?</p><label>Nytt projekt tar <b id="simV">${x}</b> timmar per vecka<input type="range" min="0" max="30" step="1" value="${x}" data-in="simH"></label>
      <div class="kpis" style="margin-top:12px">
      <div class="panel kpi"><b>${Math.round(s.rho * 100)}%</b><small>beläggning idag (${u.num(s.load, 0)} av ${u.num(s.cap, 0)} h/v)</small></div>
      <div class="panel kpi ${s.rho2 > 0.85 ? 'hot' : ''}"><b>${Math.round(s.rho2 * 100)}%</b><small>beläggning med nytt projekt</small></div>
      <div class="panel kpi ${s.factor > 1.5 ? 'hot' : ''}"><b>×${u.num(s.factor, 1)}</b><small>väntetid för allt annat</small></div></div>${s.over ? '<p class="late" style="margin-top:10px">Med det nya projektet planerar du mer än du har tid till.</p>' : ''}${ui.why('Köteori: väntetiden växer som ρ/(1−ρ), där ρ är beläggningen. Därför känns det överbelastat långt innan kalendern är full. Över 85 % beläggning blir allt kraftigt långsammare.')}</section>
      <section class="panel">
      <h2>Kapacitetsbuffert</h2>
      <p>Du planerar med ${st.S.settings.buffer} % buffert per dag (${u.num((st.S.settings.cap * st.S.settings.buffer) / 100, 1)} h). Den syns i dagens plan och skyddar mot det oväntade. Ändra under Inställningar.</p></section>`;
  };

  const TABS = [
    ['kpi', 'Nyckeltal och prognoser'],
    ['flode', 'Flöde och flaskhalsar'],
    ['beroenden', 'Beroenden'],
    ['sim', 'Simulering']
  ];
  PL.module({
    id: 'analys',
    name: 'Analys',
    level: 'avancerad',
    desc: 'Nyckeltal, beroendegraf, kritisk linje och simulering',
    views: {
      analys: {
        title: 'Analys',
        icon: 'chart',
        render: () => {
          const tab = ui.state.tab.an || 'kpi';
          return `<div class="row sp sec">
            <h1>Analys</h1></div>
            <div class="tabs">${TABS.map(([k, l]) => `<button class="${k === tab ? 'on' : ''}" data-a="tab" data-k="an" data-v="${k}">${l}</button>`).join('')}</div>${{kpi: kpiTab, flode: flowTab, beroenden: depTab, sim: simTab}[tab]()}`;
        }
      }
    },
    acts: {
      gp: el => {
        ui.state.tab.gp = el.value;
        ui.state.wi = null;
        ui.render();
      },
      wiRun: () => {
        ui.state.wi = {id: $('#wiT').value, days: +$('#wiD').value || 0};
        ui.render();
      },
      simH: u.debounce(el => {
        ui.state.tab.simH = el.value;
        ui.render();
      }, 120)
    },
    widgets: {
      flow: {
        title: 'Flaskhalsar',
        render: () =>
          M.bottlenecks()
            .slice(0, 4)
            .map(
              x =>
                `<div class="item"><span class="b">${x.n}</span><span>${esc(x.who)}</span><span class="small mut">${u.num(x.age, 1)} d</span></div>`
            )
            .join('')
      }
    },
    cmds: [
      {name: 'Analys', key: 'G N', run: () => ui.go('analys')},
      {
        name: 'Beroendegraf och kritisk linje',
        run: () => {
          ui.state.tab.an = 'beroenden';
          ui.go('analys');
        }
      },
      {
        name: 'Portföljsimulering',
        run: () => {
          ui.state.tab.an = 'sim';
          ui.go('analys');
        }
      }
    ]
  });
})();

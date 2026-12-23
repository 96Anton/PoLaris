/* ITSM och förvaltning: livscykel, ändringar (RFC), go/no-go, tjänster, överlämning, incidenter, import av ärenden. */
(function () {
  'use strict';
  const {u, st, model: M, ui, icon} = PL;
  const {$, esc} = u;
  const ckCount = (o, key) => {
    const items = st.S.config.checklists[key].items;
    const v = (o.cl || {})[key] || {};
    return {ok: items.filter((x, i) => v[i]).length, n: items.length};
  };

  /* Ärendetext för ServiceNow/TopDesk */
  const ticketText = c =>
    [
      `Kort beskrivning: ${c.title}`,
      'Typ: Normal ändring',
      `Berörda tjänster/CI: ${(c.services || []).map(s => M.titleOf(PL.get(s))).join(', ') || '–'}`,
      `Risk: ${c.risk || '–'}`,
      `Planerat fönster: ${c.window || '–'}`,
      `CAB: ${c.cab || '–'}`,
      `Projekt: ${M.pname(c.pid) || '–'}`,
      '',
      'Påverkan:',
      c.impact || '–',
      '',
      'Testplan:',
      c.test || '–',
      '',
      'Återställningsplan:',
      c.rollback || '–'
    ].join('\n');
  Object.assign(PL.act, {
    mkChange: el => {
      const d = PL.get(el.dataset.id);
      const c = PL.create(
        'changes',
        {
          title: `Driftsättning: ${d.title}`,
          pid: d.pid,
          did: d.id,
          services: d.services || [],
          risk: 'Medel',
          status: 'Utkast',
          window: d.due ? u.plus(-2, d.due) : '',
          checks: {}
        },
        `Skapade ändring för ${d.title}`
      );
      M.saved(10, 'Ändringsbegäran från mall');
      ui.go('andring', c.id);
    },
    chStatus: async el => {
      const c = PL.get(el.dataset.id),
        to = el.dataset.s;
      if (to === 'Genomförd') {
        const k = ckCount(c, 'golive');
        if (
          k.ok < k.n &&
          !(await ui.confirm(`Go/no-go-listan är inte klar (${k.ok} av ${k.n}). Markera ändå som genomförd?`, 'Ja, genomförd'))
        )
          return;
      }
      st.commit(`Ändring ${c.title}: ${to}`, (S, ctx) => {
        const prev = {...c};
        c.status = to;
        if (to === 'Genomförd') {
          c.doneAt = u.iso(u.today());
          (c.services || []).forEach(sid => {
            const s = PL.get(sid);
            if (s && s.status === 'Planerad') s.handoverPending = true;
          });
        }
        ctx.changed.push(c.id);
        ctx.prev = prev;
        ctx.obj = c;
      });
    },
    ticketCopy: el => {
      ui.copy(ticketText(PL.get(el.dataset.id)), 'Ärendetext kopierad – klistra in i ServiceNow');
      M.saved(8, 'Ärendetext genererad');
    },
    toMgmt: async el => {
      const s = PL.get(el.dataset.id);
      const k = ckCount(s, 'handover');
      if (k.ok < k.n && !(await ui.confirm(`Överlämningen är inte komplett (${k.ok} av ${k.n}). Sätt ändå i förvaltning?`, 'Ja'))) return;
      PL.update(s.id, {status: 'I förvaltning', handoverPending: false, handedOver: u.iso(u.today())}, `${s.name} i förvaltning`);
    },
    importTickets: async () => {
      const f = await ui.pickFile('.csv,text/csv');
      if (!f) return;
      const rows = u.csvParse(f.text);
      if (!rows.length) {
        ui.toast('Hittade inga rader');
        return;
      }
      const col = (r, names) => {
        const k = Object.keys(r).find(h => names.some(n => h.toLowerCase().includes(n)));
        return k ? r[k] : '';
      };
      const items = rows
        .map(r => ({
          ext: col(r, ['number', 'nummer', 'id']),
          title: col(r, ['short description', 'kort beskrivning', 'beskrivning', 'title', 'rubrik', 'subject']),
          state: col(r, ['state', 'status', 'tillstånd']),
          who: col(r, ['assigned', 'tilldelad', 'ansvarig']),
          due: u.anyDate(col(r, ['due', 'förfall', 'deadline', 'planned end'])),
          prio: col(r, ['priority', 'prioritet'])
        }))
        .filter(x => x.title);
      if (!items.length) {
        ui.toast(`Hittade ingen kolumn med rubrik. Filen har: ${Object.keys(rows[0]).slice(0, 6).join(', ')}`, {ms: 9000});
        return;
      }
      const kind = items.some(x => /^INC/i.test(x.ext)) ? 'incidents' : 'tasks';
      ui.dialog({
        title: `Importera ${items.length} ärenden från ${f.name}`,
        wide: 1,
        body: `<label>Importera som
          <select id="imK"><option value="tasks"${kind === 'tasks' ? ' selected' : ''}>Aktiviteter</option><option value="incidents"${kind === 'incidents' ? ' selected' : ''}>Incidenter</option><option value="changes">Ändringar</option></select></label><label>Koppla till projekt
          <select id="imP">${M.opts
            .proj()
            .map(([v, l]) => `<option value="${v}">${esc(l)}</option>`)
            .join('')}</select></label>
          <div class="scroll" style="margin-top:10px">
          <table>
          <thead>
          <tr>
          <th>Nummer</th>
          <th>Rubrik</th>
          <th>Status</th>
          <th>Ansvarig</th>
          <th>Datum</th></tr></thead>
          <tbody>${items
            .slice(0, 50)
            .map(
              x =>
                `<tr><td>${esc(x.ext)}</td><td>${esc(x.title)}</td><td>${esc(x.state)}</td><td>${esc(x.who)}</td><td>${esc(x.due)}</td></tr>`
            )
            .join('')}</tbody></table></div>
          <p class="small mut">Kolumner hittas automatiskt (Number, Short description, State, Assigned to, Due date eller svenska motsvarigheter). Redan importerade nummer hoppas över.</p>`,
        buttons: [
          {label: 'Avbryt'},
          {
            label: 'Importera',
            pri: 1,
            act: () => {
              const k = $('#imK').value,
                pid = $('#imP').value;
              const have = new Set(
                PL.all(k)
                  .map(o => o.ext)
                  .filter(Boolean)
              );
              const nw = items.filter(x => !x.ext || !have.has(x.ext));
              st.commit(`Importerade ${nw.length} ärenden`, () =>
                nw.forEach(x => {
                  const closed = /closed|resolved|stängd|löst|klar|complete/i.test(x.state);
                  if (k === 'tasks')
                    st.add('tasks', {
                      title: x.title,
                      ext: x.ext,
                      pid,
                      status: closed ? 'done' : 'todo',
                      owner: x.who || 'Du',
                      due: x.due,
                      value: 3,
                      effort: 1,
                      type: 'Begäran',
                      deps: [],
                      cls: 'Intern',
                      doneAt: closed ? u.iso(u.today()) : ''
                    });
                  else if (k === 'incidents')
                    st.add('incidents', {
                      title: x.title,
                      ext: x.ext,
                      pid,
                      status: closed ? 'Löst' : 'Öppen',
                      date: x.due || u.iso(u.today()),
                      sev: (x.prio.match(/\d/) || ['3'])[0]
                    });
                  else
                    st.add('changes', {
                      title: x.title,
                      ext: x.ext,
                      pid,
                      status: closed ? 'Genomförd' : 'Inskickad',
                      window: x.due,
                      services: [],
                      checks: {}
                    });
                })
              );
              M.saved(nw.length, 'Ärenden importerade');
              ui.toast(`${nw.length} importerade, ${items.length - nw.length} fanns redan`, {undo: true});
            }
          }
        ]
      });
    }
  });

  /* Incidenter som kan hänga ihop med en ändring: samma tjänst, inom 14 dagar efter genomförd ändring */
  const suspects = inc =>
    PL.all('changes').filter(
      c =>
        c.status === 'Genomförd' &&
        (c.services || []).includes(inc.service) &&
        (c.doneAt || c.window) &&
        u.daysBetween(c.doneAt || c.window, inc.date) >= 0 &&
        u.daysBetween(c.doneAt || c.window, inc.date) <= 14
    );

  /* Livscykel per leverans: leverans → ändring → driftsatt → förvaltning med SLA */
  const lifecycleHtml = pid => {
    const dl = PL.all('deliverables').filter(d => d.pid === pid);
    const rows = dl
      .map(d => {
        const ch = PL.all('changes').filter(c => c.did === d.id);
        const c = ch[0];
        const sv = (d.services || []).map(PL.get).filter(Boolean);
        const stage = [true, !!c, c && c.status === 'Genomförd', sv.length && sv.every(s => s.status === 'I förvaltning')];
        return `<section class="panel">
          <h3>${esc(d.title)}</h3>
          <div class="steps">${['Leverans', 'Ändring', 'Driftsatt', 'I förvaltning'].map((l, i) => `<span class="${stage[i] ? 'on' : ''}">${l}</span>`).join('')}</div>
          <div class="row small">${c ? `<a href="#andring-${c.id}">${esc(c.title)}</a> <span class="chip">${esc(c.status)}</span>` : d.mgmt || d.services?.length ? `<button class="sm" data-a="mkChange" data-id="${d.id}">Skapa ändringsbegäran</button>` : '<span class="mut">Kräver ingen ändring</span>'}${sv.map(s => ` <a href="#tjanst-${s.id}">${esc(s.name)}</a> <span class="chip">${esc(s.status)}</span>`).join('')}</div></section>`;
      })
      .join('');
    const inc = PL.all('incidents').filter(i => i.pid === pid && i.status === 'Öppen');
    return `<p class="mut sec">Samma objekt genom hela livscykeln, från projektleverans till förvaltningsobjekt med SLA.</p>${rows || ui.empty('Inga leveranser ännu.')}${
      inc.length
        ? `<section class="panel">
          <h3>Öppna incidenter</h3>${inc.map(i => `<div class="small">${esc(i.title)} (${esc(i.ext || '')})</div>`).join('')}</section>`
        : ''
    }`;
  };
  PL.itsm = {lifecycleHtml, ticketText, suspects};

  /* Ändringssida */
  const changePage = id => {
    const c = PL.get(id);
    if (!c) return ui.empty('Ändringen finns inte.');
    const g = ckCount(c, 'golive');
    const idx = M.CHSTAT.indexOf(c.status);
    return `<div class="row sp sec">
      <div>
      <h1>${esc(c.title)}</h1>
      <p class="mut">${esc(c.ext || 'Inget ärendenummer')} · ${esc(M.pname(c.pid) || 'Inget projekt')} · risk ${esc(c.risk || '–')}</p></div>
      <div class="row"><button data-a="edit" data-id="${id}">Redigera</button><button data-a="ticketCopy" data-id="${id}">Kopiera ärendetext</button></div></div>
      <div class="steps">${M.CHSTAT.slice(0, 4)
        .map((s, i) => `<span class="${i <= idx && idx < 4 ? 'on' : ''}">${s}</span>`)
        .join('')}</div>
      <div class="row sec">${M.CHSTAT.filter(s => s !== c.status)
        .map(s => `<button class="sm" data-a="chStatus" data-id="${id}" data-s="${s}">${s}</button>`)
        .join('')}</div>
      <div class="g2">
      <section class="panel">
      <h2>Underlag</h2>
      <dl class="small">${[
        ['Ändringsfönster', u.fmtL(c.window)],
        ['CAB', u.fmtL(c.cab)],
        ['Berörda tjänster', (c.services || []).map(s => M.titleOf(PL.get(s))).join(', ') || '–'],
        ['Påverkan', c.impact || '–'],
        ['Testplan', c.test || '–'],
        ['Återställningsplan', c.rollback || '–']
      ]
        .map(([k, v]) => `<dt class="mut">${k}</dt><dd style="margin:0 0 8px">${esc(v)}</dd>`)
        .join('')}</dl></section>
      <section class="panel">
      <h2>Go/no-go (${g.ok}/${g.n})</h2>${ui.bar(g.ok / g.n, 'ok')}
      <p class="small mut" style="margin-top:6px">Checklista enligt flygets modell: gå igenom punkt för punkt innan driftsättning.</p><button class="pri" data-a="checklist" data-id="${id}" data-c="golive">Öppna checklistan</button>${
        c.status === 'Genomförd'
          ? `<h3 style="margin-top:14px">Efter driftsättning</h3>${
              PL.all('incidents')
                .filter(i => suspects(i).some(x => x.id === id))
                .map(i => `<div class="warnc small">${esc(i.title)} (${u.fmt(i.date)})</div>`)
                .join('') || '<p class="small okc">Inga incidenter på berörda tjänster sedan driftsättningen.</p>'
            }`
          : ''
      }</section></div>`;
  };

  /* Tjänstesida */
  const servicePage = id => {
    const s = PL.get(id);
    if (!s) return ui.empty('Finns inte.');
    const k = ckCount(s, 'handover');
    const owner = PL.get(s.owner);
    const coming = [
      ...PL.all('changes')
        .filter(c => (c.services || []).includes(id) && !['Genomförd', 'Avbruten', 'Återställd'].includes(c.status))
        .map(c => ({d: c.window, t: `Ändring: ${c.title}`, o: c})),
      ...PL.all('deliverables')
        .filter(d => (d.services || []).includes(id) && d.status !== 'Levererad')
        .map(d => ({d: d.due, t: `Leverans: ${d.title}`, o: d}))
    ].sort((a, b) => (a.d || '9').localeCompare(b.d || '9'));
    return `<div class="row sp sec">
      <div>
      <h1>${esc(s.name)}</h1>
      <p class="mut">${esc(s.kind)} · ${esc(s.status)} · förvaltningsledare ${esc(owner ? owner.name : '–')}</p></div><button data-a="edit" data-id="${id}">Redigera</button></div>
      <div class="g2">
      <section class="panel">
      <h2>Kommande förändringar</h2>${coming.map(x => `<div class="item"><span class="small mut">${u.fmt(x.d)}</span>${ui.link(x.o, x.t)}<span></span></div>`).join('') || ui.empty('Inga planerade förändringar.')}</section>
      <section class="panel">
      <h2>Överlämning till förvaltning (${k.ok}/${k.n})</h2>${ui.bar(k.ok / k.n, 'ok')}
      <p class="small mut" style="margin-top:6px">SLA: ${esc(s.sla || 'ej angivet')} · Driftbudget: ${s.opsBudget ? `${u.kr(s.opsBudget)}/år` : 'ej angiven'}</p>
      <div class="row"><button data-a="checklist" data-id="${id}" data-c="handover">Checklista</button>${s.status !== 'I förvaltning' ? `<button class="pri" data-a="toMgmt" data-id="${id}">Sätt i förvaltning</button>` : `<span class="okc">I förvaltning sedan ${u.fmt(s.handedOver)}</span>`}</div></section>
      <section class="panel">
      <h2>Incidenter</h2>${
        PL.all('incidents')
          .filter(i => i.service === id)
          .map(
            i =>
              `<div class="item"><span>${i.status === 'Öppen' ? `<span class="warnc">${icon('alert', 16)}<span class="sr">Öppen</span></span>` : `<span class="okc">${icon('check', 16)}<span class="sr">Löst</span></span>`}</span><button class="t" data-a="edit" data-id="${i.id}">${esc(i.title)}</button><span class="small mut">${u.fmt(i.date)}</span>${
                suspects(i).length
                  ? `<span class="meta warnc">Kan hänga ihop med ändring: ${suspects(i)
                      .map(c => esc(c.title))
                      .join(', ')}</span>`
                  : ''
              }</div>`
          )
          .join('') || ui.empty('Inga incidenter.')
      }</section></div>`;
  };

  const TABS = [
    ['andringar', 'Ändringar'],
    ['tjanster', 'Tjänster och system'],
    ['incidenter', 'Incidenter'],
    ['kommande', 'Kommande förändringar']
  ];
  PL.module({
    id: 'itsm',
    name: 'ITSM och förvaltning',
    level: 'grund',
    views: {
      itsm: {
        title: 'ITSM',
        icon: 'itsm',
        count: () => PL.all('incidents').filter(i => i.status === 'Öppen').length,
        render: () => {
          const tab = ui.state.tab.itsm || 'andringar';
          const head = `<div class="row sp sec">
            <div>
            <h1>ITSM</h1></div>
            <div class="row"><button data-a="importTickets">Importera ärenden (CSV)</button><button class="pri" data-a="new" data-t="${{andringar: 'change', tjanster: 'service', incidenter: 'incident'}[tab] || 'change'}">Ny</button></div></div>
            <div class="tabs">${TABS.map(([k, l]) => `<button class="${k === tab ? 'on' : ''}" data-a="tab" data-k="itsm" data-v="${k}">${l}</button>`).join('')}</div>`;
          const body = {
            andringar: () =>
              `<section class="panel">
                <table class="stack">
                <thead>
                <tr>
                <th>Ändring</th>
                <th>Status</th>
                <th>Fönster</th>
                <th>CAB</th>
                <th>Risk</th>
                <th>Go/no-go</th></tr></thead>
                <tbody>${PL.all('changes')
                  .slice()
                  .sort((a, b) => (b.window || '').localeCompare(a.window || ''))
                  .map(c => {
                    const g = ckCount(c, 'golive');
                    return `<tr>
                      <td data-l="Ändring"><a href="#andring-${c.id}">${esc(c.title)}</a>
                      <div class="small mut">${esc([c.ext, M.pname(c.pid)].filter(Boolean).join(' · '))}</div></td>
                      <td data-l="Status">${esc(c.status)}</td>
                      <td data-l="Fönster">${u.fmt(c.window)}</td>
                      <td data-l="CAB">${u.fmt(c.cab)}</td>
                      <td data-l="Risk">${esc(c.risk)}</td>
                      <td data-l="Go/no-go">${g.ok}/${g.n}</td></tr>`;
                  })
                  .join('')}</tbody></table></section>`,
            tjanster: () =>
              `<div class="g3">${PL.all('services')
                .map(s => {
                  const k = ckCount(s, 'handover');
                  return `<article class="panel">
                    <h3><a href="#tjanst-${s.id}">${esc(s.name)}</a></h3>
                    <p class="small mut">${esc(s.kind)} · ${esc(s.status)}${s.handoverPending ? ' · <span class="warnc">överlämning väntar</span>' : ''}</p>
                    <p class="small">SLA: ${esc(s.sla || '–')}</p>${s.status !== 'I förvaltning' ? `<p class="small">Överlämning ${k.ok}/${k.n}</p>${ui.bar(k.ok / k.n, 'ok')}` : ''}</article>`;
                })
                .join('')}</div>`,
            incidenter: () =>
              `<section class="panel">${
                PL.all('incidents')
                  .slice()
                  .sort((a, b) => (b.date || '').localeCompare(a.date || ''))
                  .map(i => {
                    const sus = suspects(i);
                    return `<div class="item"><span>${i.status === 'Öppen' ? `<span class="warnc">${icon('alert', 16)}<span class="sr">Öppen</span></span>` : `<span class="okc">${icon('check', 16)}<span class="sr">Löst</span></span>`}</span><button class="t" data-a="edit" data-id="${i.id}">${esc(i.title)}</button><span class="small mut">${u.fmt(i.date)} · P${esc(i.sev)}</span><span class="meta">${esc([i.ext, M.titleOf(PL.get(i.service)), M.pname(i.pid)].filter(Boolean).join(' · '))}${sus.length ? ` · <span class="warnc">kan hänga ihop med ${sus.map(c => esc(c.title)).join(', ')}</span>` : ''}</span></div>`;
                  })
                  .join('') || ui.empty('Inga incidenter.')
              }</section>`,
            kommande: () =>
              PL.all('services')
                .map(s => {
                  const list = [
                    ...PL.all('changes')
                      .filter(c => (c.services || []).includes(s.id) && !['Genomförd', 'Avbruten', 'Återställd'].includes(c.status))
                      .map(c => [c.window, `Ändring: ${c.title}`, c]),
                    ...PL.all('deliverables')
                      .filter(d => (d.services || []).includes(s.id) && d.status !== 'Levererad')
                      .map(d => [d.due, `Leverans: ${d.title}`, d])
                  ].sort((a, b) => (a[0] || '9').localeCompare(b[0] || '9'));
                  return list.length
                    ? `<section class="panel">
                      <h3><a href="#tjanst-${s.id}">${esc(s.name)}</a> <span class="small mut">${esc(M.pername(s.owner))}</span></h3>${list.map(([d, t, o]) => `<div class="item"><span class="small mut">${u.fmt(d)}</span>${ui.link(o, t)}<span></span></div>`).join('')}</section>`
                    : '';
                })
                .join('') || ui.empty('Inga kommande förändringar.')
          };
          return head + body[tab]();
        }
      },
      andring: {
        title: 'Ändring',
        parent: 'itsm',
        render: changePage,
        crumbs: id => [
          ['ITSM', 'itsm'],
          [M.titleOf(PL.get(id)), `andring-${id}`]
        ]
      },
      tjanst: {
        title: 'Tjänst',
        parent: 'itsm',
        render: servicePage,
        crumbs: id => [
          ['ITSM', 'itsm'],
          [M.titleOf(PL.get(id)), `tjanst-${id}`]
        ]
      }
    },
    cmds: [
      {name: 'Ny ändring (RFC)', run: () => ui.newObj('change')},
      {name: 'Ny incident', run: () => ui.newObj('incident')},
      {name: 'ITSM', key: 'G T', run: () => ui.go('itsm')},
      {name: 'Importera ärenden från CSV', run: () => PL.act.importTickets()}
    ]
  });
})();

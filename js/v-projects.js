/* Projektstyrning: portfölj, projektsida, modeller, mallar, grindar, budget, konsulter, beslut, risker, pre-mortem, anteckningar. */
(function () {
  'use strict';
  const {u, st, model: M, ui} = PL;
  const {$, $$, esc} = u;

  /* Skapa projekt från mall (kan anropas inne i en commit) */
  PL.act.projectFromTemplate = (name, tplId, inside) => {
    const S = st.S;
    const tpl = S.config.templates.find(t => t.id === tplId);
    const make = () => {
      const model = tpl ? tpl.model : 'pps';
      const phases = (S.config.models.find(m => m.id === model) || S.config.models[0]).phases;
      const p = st.add('projects', {
        name,
        kind: tpl && tpl.id === 'small' ? 'Uppdrag' : 'Projekt',
        model,
        phase: phases[0].name,
        status: 'Aktivt',
        owner: 'Du',
        start: u.iso(u.today()),
        end: u.plus(tpl ? Math.max(30, ...tpl.deliverables.map(d => d.offset + 10), ...tpl.tasks.map(t => t.offset + 10)) : 120),
        cls: 'Intern',
        budget: {},
        checks: {},
        template: tplId || ''
      });
      if (tpl) {
        tpl.deliverables.forEach(d =>
          st.add('deliverables', {title: d.title, pid: p.id, due: u.plus(d.offset), status: 'Planerad', mgmt: !!d.mgmt, services: []})
        );
        tpl.tasks.forEach(t =>
          st.add('tasks', {
            title: t.title,
            pid: p.id,
            type: t.type,
            effort: t.effort,
            value: 3,
            due: u.plus(t.offset),
            status: 'todo',
            owner: 'Du',
            deps: [],
            cls: 'Intern'
          })
        );
        (tpl.comms || []).forEach(c => st.add('comms', {...c, pid: p.id}));
      }
      (phases[0].tasks || []).forEach(t =>
        st.add('tasks', {
          title: t.title,
          pid: p.id,
          type: t.type,
          effort: t.effort,
          value: 3,
          due: u.plus(t.offset),
          status: 'todo',
          owner: 'Du',
          deps: [],
          cls: 'Intern'
        })
      );
      if (tpl) M.saved(15, 'Projekt skapat från mall');
      return p;
    };
    return inside ? make() : st.commit(`Skapade ${name}`, () => make());
  };
  const newProject = () =>
    ui.dialog({
      title: 'Nytt projekt eller uppdrag',
      body: `<div class="form"><label class="full">Namn<input id="npN"></label><label class="full">Mall
        <select id="npT"><option value="">Ingen mall (tomt projekt, PPS)</option>${st.S.config.templates.map(t => `<option value="${t.id}">${esc(t.name)} – ${t.tasks.length} aktiviteter, ${t.deliverables.length} leveranser</option>`).join('')}</select></label></div>
        <p class="small mut">Mallar skapar hela strukturen: faser, leveranser, aktiviteter och kommunikationsplan. Du ändrar mallar under Inställningar.</p>`,
      buttons: [
        {label: 'Avbryt'},
        {
          label: 'Skapa',
          pri: 1,
          act: () => {
            const n = $('#npN').value.trim();
            if (!n) {
              ui.toast('Skriv ett namn');
              return false;
            }
            const p = PL.act.projectFromTemplate(n, $('#npT').value);
            ui.goal('skapa-projekt');
            ui.go('projekt', p.id);
          }
        }
      ]
    });

  /* Grindar och faser */
  Object.assign(PL.act, {
    newProject,
    gate: el => {
      const [pid, k] = el.dataset.k.split('|');
      st.commit(
        'Grindkontroll',
        () => {
          const p = PL.get(pid);
          p.checks = p.checks || {};
          p.checks[k] = el.checked;
        },
        {silent: true}
      );
    },
    nextPhase: async el => {
      const p = PL.get(el.dataset.id);
      const ph = M.phases(p);
      const i = ph.findIndex(x => x.name === p.phase);
      if (i >= ph.length - 1) return;
      const nx = ph[i + 1];
      const checks = ph[i].checks,
        ok = checks.filter((g, j) => (p.checks || {})[p.phase + j]).length,
        open = checks.length - ok;
      if (
        !(await ui.confirm(
          `${open ? `Grindkontrollen är inte klar: ${ok} av ${checks.length} punkter är avbockade. ` : ''}Flytta ${p.name} till ${nx.name}? Ett beslut loggas och fasens standardaktiviteter skapas.`,
          open ? 'Flytta ändå' : 'Flytta'
        ))
      )
        return;
      st.commit(`${p.name} till fas ${nx.name}`, S => {
        p.phase = nx.name;
        st.add('decisions', {
          pid: p.id,
          date: u.iso(u.today()),
          text: `Gick vidare till fas ${nx.name}`,
          by: M.pername(p.sponsor) || '',
          basis: `Grindkontroll ${ph[i].name}: ${ok} av ${checks.length} punkter klara`,
          doc: 'Arbetsmaterial',
          cls: 'Intern'
        });
        (nx.tasks || []).forEach(t =>
          st.add('tasks', {
            title: t.title,
            pid: p.id,
            type: t.type,
            effort: t.effort,
            value: 3,
            due: u.plus(t.offset),
            status: 'todo',
            owner: 'Du',
            deps: [],
            cls: 'Intern'
          })
        );
      });
      ui.toast(`${p.name} är nu i ${nx.name}`, {undo: true});
    },
    healthOv: el => {
      const p = PL.get(el.dataset.id);
      const h = M.health(p);
      ui.dialog({
        title: `Ändra hälsa för ${p.name}`,
        body: `<p>Beräknad hälsa: ${ui.health(h.calc)}</p>
          <p class="small mut">${esc(h.reasons.join(' · '))}</p>
          <div class="form"><label>Din bedömning
          <select id="hoV"><option value="">Använd den beräknade</option>${Object.entries(M.HEALTH)
            .map(([k, l]) => `<option value="${k}"${p.healthOverride && p.healthOverride.value === k ? ' selected' : ''}>${l}</option>`)
            .join('')}</select></label><label class="full">Motivering (visas i rapporter)
          <textarea id="hoR">${esc(p.healthOverride ? p.healthOverride.reason : '')}</textarea></label></div>`,
        buttons: [
          {label: 'Avbryt'},
          {
            label: 'Spara',
            pri: 1,
            act: () => {
              const v = $('#hoV').value,
                r = $('#hoR').value.trim();
              if (v && !r) {
                ui.toast('Skriv en motivering');
                return false;
              }
              PL.update(
                p.id,
                {healthOverride: v ? {value: v, reason: r, date: u.iso(u.today())} : null},
                `Hälsa för ${p.name}${v ? `: ${M.HEALTH[v]}` : ': beräknad'}`
              );
            }
          }
        ]
      });
    },
    budget: el => {
      const p = PL.get(el.dataset.id);
      const b = p.budget || {};
      ui.dialog({
        title: `Budget för ${p.name}`,
        body: `<div class="form"><label>Budget totalt (kr)<input id="bT" inputmode="decimal" autocomplete="off" value="${b.total ? u.num(b.total) : ''}"></label><label>Utfall hittills (kr)<input id="bS" inputmode="decimal" autocomplete="off" value="${b.spent ? u.num(b.spent) : ''}"></label><label>Upparbetat, ej fakturerat (kr)<input id="bE" inputmode="decimal" autocomplete="off" value="${b.earned ? u.num(b.earned) : ''}"></label><label>Prognos vid slut (kr, tomt = beräkna)<input id="bF" inputmode="decimal" autocomplete="off" value="${b.forecast ? u.num(b.forecast) : ''}"></label></div>`,
        buttons: [
          {label: 'Avbryt'},
          {
            label: 'Spara',
            pri: 1,
            act: () => {
              const ids = ['bT', 'bS', 'bE', 'bF'],
                [total, spent, earned, forecast] = ids.map(id => u.parseNum($(`#${id}`).value) || 0),
                wrong = ids.find(id => Number.isNaN(u.parseNum($(`#${id}`).value)));
              if (wrong) {
                ui.toast('Skriv ett belopp, till exempel 2 400 000 eller 2,4 mkr');
                $(`#${wrong}`).focus();
                return false;
              }
              PL.update(p.id, {budget: {total, spent, earned, forecast, upd: u.iso(u.today())}}, `Budget för ${p.name}`);
            }
          }
        ]
      });
    },
    premortem: el => {
      const p = PL.get(el.dataset.id);
      const Q = [
        'Leverantören eller en extern part levererade inte',
        'Förvaltningen var inte redo att ta emot',
        'Användarna tog inte till sig förändringen',
        'Beslut drog ut på tiden',
        'Nyckelpersoner försvann eller var överbelastade',
        'Kraven ändrades under resans gång',
        'Tekniken eller integrationerna fungerade inte',
        'Budgeten tog slut'
      ];
      ui.dialog({
        title: `Pre-mortem: ${p.name}`,
        wide: 1,
        body: `<p>Föreställ dig att det är ett år framåt och att projektet har misslyckats. Varför? Skriv en orsak per rad, eller bocka i de som känns troliga. Varje rad blir en risk.</p>
          <div class="chk">${Q.map((q, i) => `<label><input type="checkbox" class="pmQ" value="${esc(q)}">${esc(q)}</label>`).join('')}</div><label>Egna orsaker
          <textarea id="pmT"></textarea></label>
          <p class="small mut">Du kan också låta AI föreslå risker under Rapporter och AI.</p>`,
        buttons: [
          {label: 'Avbryt'},
          {
            label: 'Skapa risker',
            pri: 1,
            act: () => {
              const rows = [
                ...$$('.pmQ:checked').map(x => x.value),
                ...$('#pmT')
                  .value.split('\n')
                  .map(x => x.trim())
                  .filter(Boolean)
              ];
              if (!rows.length) return;
              st.commit(`Pre-mortem: ${rows.length} risker`, () =>
                rows.forEach(r => st.add('risks', {pid: p.id, text: r, prob: 3, cons: 3, status: 'Öppen', owner: 'Du', src: 'Pre-mortem'}))
              );
              M.saved(10, 'Pre-mortem');
              ui.toast(u.n(rows.length, 'risk skapad', 'risker skapade'), {undo: true});
            }
          }
        ]
      });
    },
    checklist: el => {
      const id = el.dataset.id,
        key = el.dataset.c;
      const o = PL.get(id);
      const cl = st.S.config.checklists[key];
      const ck = (o.cl || {})[key] || {};
      ui.dialog({
        title: cl.name,
        body: `<p class="small mut">Bocka av varje punkt högt, som i en cockpit. Allt måste vara klart innan du går vidare.</p>
          <div class="chk">${cl.items.map((it, i) => `<label><input type="checkbox" class="clI" value="${i}"${ck[i] ? ' checked' : ''}>${esc(it)}</label>`).join('')}</div>`,
        buttons: [
          {label: 'Stäng'},
          {
            label: 'Spara',
            pri: 1,
            act: () => {
              const v = {};
              $$('.clI').forEach(x => (v[x.value] = x.checked));
              PL.update(id, {cl: {...(o.cl || {}), [key]: v}}, `${cl.name}: ${Object.values(v).filter(Boolean).length}/${cl.items.length}`);
            }
          }
        ]
      });
    },
    gallra: async el => {
      const p = PL.get(el.dataset.id);
      const others = new Set(
        PL.all('projects')
          .filter(x => x.status !== 'Avslutat')
          .map(x => x.id)
      );
      const ppl = PL.all('people').filter(x => (x.pids || []).includes(p.id) && !(x.pids || []).some(id => others.has(id)));
      const notes = PL.all('notes').filter(n => n.pid === p.id && n.doc !== 'Upprättad handling');
      if (
        !(await ui.confirm(
          `Gallra ${u.n(ppl.length, 'intressent', 'intressenter')} som bara hör till avslutade projekt och ${u.n(notes.length, 'anteckning', 'anteckningar')} som är arbetsmaterial? Upprättade handlingar och beslut sparas. Exportera först om något ska diarieföras.`,
          'Gallra',
          true
        ))
      )
        return;
      st.commit(`Gallrade ${p.name}`, S => {
        const ids = new Set([...ppl.map(x => x.id), ...notes.map(x => x.id)]);
        S.people = S.people.filter(x => !ids.has(x.id));
        S.notes = S.notes.filter(x => !ids.has(x.id));
        ids.forEach(id => M.unlink(S, id));
        p.gallrat = u.iso(u.today());
      });
      ui.toast('Gallrat', {undo: true});
    }
  });

  /* Banner: gallring efter avslut */
  PL.banners.push(() => {
    const p = PL.all('projects').filter(x => x.status === 'Avslutat' && !x.gallrat);
    return p.length
      ? `<div class="ban info">Avslutade projekt med personuppgifter och anteckningar att gallra: ${p.map(x => ui.link(x)).join(', ')}</div>`
      : '';
  });

  /* ---------- Projektsida ---------- */
  const TABS = [
    ['oversikt', 'Översikt'],
    ['arbete', 'Leveranser och aktiviteter'],
    ['ekonomi', 'Budget och konsulter'],
    ['styrning', 'Beslut och risker'],
    ['komm', 'Kommunikation'],
    ['livscykel', 'Livscykel och ITSM'],
    ['anteckningar', 'Anteckningar']
  ];
  const projectPage = id => {
    const p = PL.get(id);
    if (!p) return ui.empty('Projektet finns inte.');
    const tab = ui.state.tab[`p${id}`] || 'oversikt';
    const h = M.health(p),
      prog = M.progress(p),
      ph = M.phases(p),
      pi = ph.findIndex(x => x.name === p.phase);
    const head = `<div class="row sp sec">
      <div>
      <h1>${esc(p.name)}${ui.cls(p)}</h1>
      <p class="mut">${esc(p.kind || 'Projekt')} · ${esc((st.S.config.models.find(m => m.id === p.model) || {}).name || '')} · ${esc(p.status)}${p.area ? ` · ${esc(p.area)}` : ''}</p></div>
      <div class="row"><button data-a="healthOv" data-id="${p.id}" title="Ändra projektets hälsa">${ui.health(h.value)}${h.override ? ' (manuell)' : ''}</button><button data-a="edit" data-id="${p.id}">Redigera</button><button data-a="escalate" data-id="${p.id}">Eskalera</button><button data-a="report" data-id="${p.id}">Styrgruppspaket</button></div></div>
      <div class="steps" aria-label="Faser">${ph.map((x, i) => `<span class="${i <= pi ? 'on' : ''}${i === pi ? ' cur' : ''}">${esc(x.name)}</span>`).join('')}</div>
      <div class="tabs">${TABS.map(([k, l]) => `<button class="${k === tab ? 'on' : ''}" data-a="tab" data-k="p${id}" data-v="${k}">${l}</button>`).join('')}</div>`;
    const ts = M.tasksOf(id);
    const T = {
      oversikt: () => {
        const gate = ph[pi] || {checks: []};
        const ok = gate.checks.filter((g, i) => p.checks && p.checks[p.phase + i]).length;
        return `<div class="g2">
          <section class="panel">
          <h2>Läge</h2>
          <p>${esc(p.goal || 'Inget effektmål angivet.')}</p>
          <p>${ui.health(h.value)} <span class="small mut">${esc(h.override ? `Manuell: ${h.override.reason} (beräknad: ${M.HEALTH[h.calc]})` : h.reasons.join(' · '))}</span></p>
          <p class="small">${Math.round(prog.pct * 100)} % av insatsen klar (${prog.done} av ${prog.n} aktiviteter)</p>${ui.bar(prog.pct, 'ok')}
          <p class="small mut" style="margin-top:8px">${u.fmt(p.start)} – ${u.fmt(p.end)}</p></section>
          <section class="panel">
          <h2>Grindkontroll: ${esc(p.phase)} (${ok}/${gate.checks.length})</h2>
          <div class="chk">${gate.checks.map((g, i) => `<label><input type="checkbox" data-ch="gate" data-k="${p.id}|${esc(p.phase)}${i}"${p.checks && p.checks[p.phase + i] ? ' checked' : ''}>${esc(g)}</label>`).join('')}</div>${pi < ph.length - 1 ? `<button ${ok < gate.checks.length ? 'title="Alla punkter är inte klara"' : 'class="pri"'} data-a="nextPhase" data-id="${p.id}">Gå vidare till ${esc(ph[pi + 1].name)}</button>` : ''}</section></div>
          <div class="g2" style="margin-top:14px">${PL.ensHtml(p)}${PL.ewsHtml(p)}</div>
          <div style="margin-top:14px">${PL.windowsHtml(p.id)}</div>
          <div class="g2" style="margin-top:14px">
          <section class="panel">
          <h2>Nästa på tur</h2>${
            M.sortByScore(ts.filter(M.isOpen))
              .slice(0, 6)
              .map(t => ui.taskRow(t))
              .join('') || ui.empty('Inget öppet.')
          }
          <div class="row"><button class="sm" data-a="new" data-t="task" data-pre='${esc(JSON.stringify({pid: id}))}'>+ Aktivitet</button><button class="sm" data-a="new" data-t="meeting" data-pre='${esc(JSON.stringify({pids: [id], people: p.sponsor ? [p.sponsor] : []}))}'>+ Möte</button><button class="sm" data-a="new" data-t="decision" data-pre='${esc(JSON.stringify({pid: id}))}'>+ Beslut</button></div></section>
          <section class="panel">
          <h2>Risker och väntan</h2>${
            PL.all('risks')
              .filter(r => r.pid === id && r.status !== 'Stängd')
              .sort((a, b) => b.prob * b.cons - a.prob * a.cons)
              .slice(0, 4)
              .map(
                r =>
                  `<div class="item"><span>${ui.health(r.prob * r.cons >= 15 ? 'r' : r.prob * r.cons >= 8 ? 'y' : 'g', '')}</span><button class="t" data-a="edit" data-id="${r.id}">${esc(r.text)}</button><span class="small mut">${r.prob * r.cons}</span></div>`
              )
              .join('') || ''
          }${ts
            .filter(t => t.status === 'wait')
            .map(t => ui.taskRow(t, {extra: `<button class="sm" data-a="nudge" data-id="${t.id}">Påminn</button>`}))
            .join('')}
          <div class="row"><button class="sm" data-a="premortem" data-id="${id}">Pre-mortem</button><button class="sm" data-a="new" data-t="risk" data-pre='${esc(JSON.stringify({pid: id}))}'>+ Risk</button></div></section></div>`;
      },
      arbete: () => {
        const dl = PL.all('deliverables')
          .filter(d => d.pid === id)
          .sort((a, b) => (a.due || '9').localeCompare(b.due || '9'));
        return `<div class="row sec"><button data-a="new" data-t="deliverable" data-pre='${esc(JSON.stringify({pid: id}))}'>+ Leverans</button><button data-a="new" data-t="task" data-pre='${esc(JSON.stringify({pid: id}))}'>+ Aktivitet</button><a href="#analys" class="chip">Beroendegraf och kritisk linje</a></div>${dl
          .map(d => {
            const dt = ts.filter(t => t.did === d.id);
            const pr = dt.length ? dt.filter(t => t.status === 'done').length / dt.length : 0;
            return `<section class="panel">
              <div class="row sp">
              <h3><button class="lnk" data-a="edit" data-id="${d.id}">${esc(d.title)}</button></h3><span class="row"><span class="chip">${esc(d.status)}</span><span class="${d.due && u.dTo(d.due) < 0 && d.status !== 'Levererad' ? 'late' : 'mut'}">${u.fmt(d.due)}</span></span></div>${ui.bar(pr, 'ok')}${d.mgmt ? `<p class="small mut">Påverkar förvaltningen: ${esc((d.services || []).map(s => M.titleOf(PL.get(s))).join(', ') || 'tjänst ej vald')}</p>` : ''}${dt.map(t => ui.taskRow(t)).join('')}</section>`;
          })
          .join('')}
          <section class="panel">
          <h3>Aktiviteter utan leverans</h3>${
            ts
              .filter(t => !t.did && t.status !== 'dropped')
              .sort((a, b) => (a.status === 'done') - (b.status === 'done') || M.score(b) - M.score(a))
              .map(t => ui.taskRow(t))
              .join('') || ui.empty('Inga.')
          }</section>`;
      },
      ekonomi: () => {
        const b = M.budget(p);
        return `<section class="panel">
          <div class="row sp">
          <h2>Budget</h2><button class="sm" data-a="budget" data-id="${id}">Uppdatera</button></div>${
            b.total
              ? `<div class="kpis">
                <div class="kpi"><b>${u.num(b.total / 1000)}</b><small>tkr budget</small></div>
                <div class="kpi"><b>${u.num(b.spent / 1000)}</b><small>tkr utfall</small></div>
                <div class="kpi"><b>${u.num(b.earned / 1000)}</b><small>tkr upparbetat</small></div>
                <div class="kpi ${b.forecast > b.total ? 'hot' : ''}"><b>${u.num(b.forecast / 1000)}</b><small>tkr prognos (${esc(b.fc)})</small></div></div>${ui.hbar('Förbrukat', b.spent + b.earned, b.total, `${Math.round(((b.spent + b.earned) / b.total) * 100)} %`, prog.pct)}
                <p class="small mut">Strecket visar hur stor del av insatsen som är klar. Ligger förbrukningen långt före strecket går projektet mot överskridande.</p>`
              : '<p class="mut">Ingen budget angiven.</p>'
          }</section>
          <section class="panel">
          <div class="row sp">
          <h2>Konsulter</h2><button class="sm" data-a="new" data-t="consultant" data-pre='${esc(JSON.stringify({pid: id}))}'>+ Konsult</button></div>${
            b.cons
              .map(
                c => `<div class="item"><span></span><button class="t" data-a="edit" data-id="${c.id}">${esc(c.name)}</button><span class="small">${u.num(c.used)}/${u.num(c.cap)} h</span>
                  <div class="meta">${ui.hbar('Timmar', +c.used || 0, +c.cap || 1, `${Math.round(((+c.used || 0) / (+c.cap || 1)) * 100)} %`)}Kostnad hittills ${u.kr((+c.used || 0) * (+c.rate || 0))} · avtal slutar ${u.fmt(c.end)}${c.renewBy ? ` · <span class="${u.dTo(c.renewBy) <= 30 ? 'late' : ''}">beslut om förlängning senast ${u.fmt(c.renewBy)}</span>` : ''}</div></div>`
              )
              .join('') || ui.empty('Inga konsulter.')
          }</section>`;
      },
      styrning: () =>
        `<div class="g2">
          <section class="panel">
          <div class="row sp">
          <h2>Beslutslogg</h2><button class="sm" data-a="new" data-t="decision" data-pre='${esc(JSON.stringify({pid: id}))}'>+ Beslut</button></div>${
            PL.all('decisions')
              .filter(d => d.pid === id)
              .sort((a, b) => (b.date || '').localeCompare(a.date || ''))
              .map(
                d =>
                  `<div class="item"><span class="small mut">${u.fmt(d.date)}</span><button class="t" data-a="edit" data-id="${d.id}">${esc(d.text)}</button><span class="chip">${esc(d.doc === 'Upprättad handling' ? 'Upprättad' : 'Arbetsmaterial')}</span><span class="meta">${esc([d.by, d.basis].filter(Boolean).join(' · '))}${ui.ai(d)}${ui.cls(d)}</span></div>`
              )
              .join('') || ui.empty('Inga beslut loggade.')
          }</section>
          <section class="panel">
          <div class="row sp">
          <h2>Riskregister</h2><span class="row"><button class="sm" data-a="premortem" data-id="${id}">Pre-mortem</button><button class="sm" data-a="new" data-t="risk" data-pre='${esc(JSON.stringify({pid: id}))}'>+ Risk</button></span></div>${riskMatrix(PL.all('risks').filter(r => r.pid === id && r.status !== 'Stängd'))}${PL.all(
            'risks'
          )
            .filter(r => r.pid === id)
            .sort((a, b) => b.prob * b.cons - a.prob * a.cons)
            .map(
              r =>
                `<div class="item"><span>${ui.health(r.status === 'Stängd' ? 'g' : r.prob * r.cons >= 15 ? 'r' : r.prob * r.cons >= 8 ? 'y' : 'g', '')}</span><button class="t" data-a="edit" data-id="${r.id}">${esc(r.text)}</button><span class="small">${r.prob}×${r.cons}</span><span class="meta">${esc([r.status, r.owner, r.action, r.src].filter(Boolean).join(' · '))}${ui.ai(r)}</span></div>`
            )
            .join('')}</section></div>`,
      komm: () => PL.comms.planHtml(id),
      livscykel: () => PL.itsm.lifecycleHtml(id),
      anteckningar: () =>
        `<div class="row sec"><button data-a="new" data-t="note" data-pre='${esc(JSON.stringify({pid: id}))}'>+ Anteckning</button></div>${
          PL.all('notes')
            .filter(n => n.pid === id)
            .map(noteCard)
            .join('') || ui.empty('Inga anteckningar.')
        }${backlinksHtml(id)}`
    };
    return head + (T[tab] || T.oversikt)();
  };
  const riskMatrix = rs => {
    const cell = (pr, co) => rs.filter(r => r.prob >= 3 === pr && r.cons >= 3 === co);
    return `<div class="matrix" style="margin-bottom:10px" role="group" aria-label="Riskmatris">${[
      [true, false, 'Trolig, liten konsekvens'],
      [true, true, 'Trolig, stor konsekvens', 1],
      [false, false, 'Osannolik, liten konsekvens'],
      [false, true, 'Osannolik, stor konsekvens']
    ]
      .map(
        ([a, b, l, k]) =>
          `<div class="${k ? 'key' : ''}"><b>${l}</b>${cell(a, b)
            .map(r => `<button class="chip" data-a="edit" data-id="${r.id}">${esc(r.text.slice(0, 40))}</button>`)
            .join(' ')}</div>`
      )
      .join('')}</div>`;
  };
  const noteCard = n =>
    `<section class="panel">
      <div class="row sp">
      <h3><button class="lnk" data-a="edit" data-id="${n.id}">${esc(n.title)}</button>${ui.cls(n)}${ui.ai(n)}</h3><span class="chip">${esc(n.doc === 'Upprättad handling' ? 'Upprättad handling' : 'Arbetsmaterial')}</span></div>
      <p>${ui.linkify(n.text || '')}</p>
      <p class="small mut">${u.fmt(n.created)}${n.pid ? ` · ${esc(M.pname(n.pid))}` : ''}</p></section>`;
  const backlinksHtml = id => {
    const b = M.backlinks(id);
    return b.length
      ? `<section class="panel">
        <h3>Nämns i</h3>${b.map(o => `<div class="small">${ui.link(o)} <span class="mut">(${esc(M.T[M.typeOf(o.id)].label)})</span></div>`).join('')}</section>`
      : '';
  };
  PL.proj = {riskMatrix, backlinksHtml, noteCard};

  PL.module({
    id: 'projekt',
    name: 'Projektstyrning',
    level: 'grund',
    views: {
      portfolj: {
        title: 'Portfölj',
        icon: 'portfolio',
        render: () => {
          const all = PL.all('projects');
          const f = ui.state.tab.pf || 'Aktivt';
          const ps = all.filter(p => f === 'alla' || p.status === f);
          const HP = {r: 0, y: 1, g: 2},
            list = ps
              .map(p => ({p, h: M.health(p)}))
              .sort((a, b) => HP[a.h.value] - HP[b.h.value] || (a.p.end || '9').localeCompare(b.p.end || '9'));
          return `<div class="row sp sec">
            <div>
            <h1>Portfölj</h1></div>
            <div class="row">
            <select data-ch="pfF" aria-label="Visa"><option value="Aktivt"${f === 'Aktivt' ? ' selected' : ''}>Aktiva</option><option value="Pausat"${f === 'Pausat' ? ' selected' : ''}>Pausade</option><option value="Avslutat"${f === 'Avslutat' ? ' selected' : ''}>Avslutade</option><option value="alla"${f === 'alla' ? ' selected' : ''}>Alla</option></select><button class="pri" data-a="newProject">Nytt projekt</button></div></div>${
              list.length
                ? `<div class="g3 sec">${list
                    .map(({p, h}) => {
                      const pr = M.progress(p),
                        ph = M.phases(p),
                        pi = ph.findIndex(x => x.name === p.phase);
                      const nd = PL.all('deliverables')
                        .filter(d => d.pid === p.id && d.status !== 'Levererad' && d.due)
                        .sort((a, b) => a.due.localeCompare(b.due))[0];
                      return `<article class="panel">
                        <div class="row sp nw">
                        <h3><a href="#projekt-${p.id}">${esc(p.name)}</a></h3>${ui.health(h.value)}</div>
                        <p class="small mut row"><span>${esc([p.area || p.kind, p.phase].join(' · '))}</span> ${PL.ewsHtml(p, true)}</p>
                        <div class="steps">${ph.map((x, i) => `<span class="${i <= pi ? 'on' : ''}" title="${esc(x.name)}"><span class="sr">${esc(x.name)}${i === pi ? ', nuvarande fas' : ''}</span></span>`).join('')}</div>${ui.bar(pr.pct, 'ok')}
                        <p class="small mut" style="margin-top:6px">${Math.round(pr.pct * 100)} % klart${nd ? ` · nästa leverans ${u.fmt(nd.due)}` : ''}</p>
                        <p class="small">${esc(h.override ? h.override.reason : h.reasons[0])}</p></article>`;
                    })
                    .join('')}</div>`
                : ui.empty('Inga projekt här.', '<button class="pri" data-a="newProject">Skapa ditt första</button>')
            }`;
        }
      },
      projekt: {
        title: 'Projekt',
        parent: 'portfolj',
        render: projectPage,
        crumbs: id => [
          ['Portfölj', 'portfolj'],
          [M.pname(id) || 'Projekt', `projekt-${id}`]
        ]
      },
      beslut: {
        title: 'Beslutslogg',
        nav: 'Beslut',
        icon: 'decision',
        render: () => {
          const q = (ui.state.tab.bq || '').toLowerCase();
          const ds = PL.all('decisions')
            .filter(d => !q || `${d.text} ${d.by} ${d.basis} ${M.pname(d.pid)}`.toLowerCase().includes(q))
            .sort((a, b) => (b.date || '').localeCompare(a.date || ''));
          return `<div class="row sp sec">
            <h1>Beslutslogg</h1>
            <div class="row"><button data-a="new" data-t="decision">+ Beslut</button><button data-a="diariumExport">Exportera till diarium</button></div></div><input placeholder="Sök i beslut" value="${esc(ui.state.tab.bq || '')}" data-in="bq" class="sec" aria-label="Sök i beslut">
            <section class="panel">
            <table class="stack">
            <thead>
            <tr>
            <th>Datum</th>
            <th>Beslut</th>
            <th>Projekt</th>
            <th>Beslutsfattare</th>
            <th>Underlag</th>
            <th>Status</th></tr></thead>
            <tbody>${ds
              .map(
                d => `<tr>
                  <td data-l="Datum">${u.fmt(d.date)}</td>
                  <td data-l="Beslut"><button class="lnk" data-a="edit" data-id="${d.id}">${esc(d.text)}</button>${ui.cls(d)}${ui.ai(d)}</td>
                  <td data-l="Projekt">${esc(M.pname(d.pid))}</td>
                  <td data-l="Beslutsfattare">${esc(d.by)}</td>
                  <td data-l="Underlag">${esc(d.basis)}</td>
                  <td data-l="Status">${esc(d.doc)}</td></tr>`
              )
              .join('')}</tbody></table>${ds.length ? '' : ui.empty('Inga beslut.')}</section>`;
        }
      },
      anteckningar: {
        title: 'Anteckningar',
        icon: 'note',
        render: () =>
          `<div class="row sp sec">
            <div>
            <h1>Anteckningar</h1></div><button class="pri" data-a="new" data-t="note">Ny anteckning</button></div>${PL.all('notes').slice().reverse().map(noteCard).join('') || ui.empty('Inga anteckningar ännu.')}`
      }
    },
    widgets: {
      portfolio: {
        title: 'Portfölj',
        render: () =>
          PL.all('projects')
            .filter(p => p.status === 'Aktivt')
            .map(p => {
              const h = M.health(p);
              return `<div class="item"><span>${ui.health(h.value, '')}</span><a href="#projekt-${p.id}">${esc(p.name)}</a><span class="small mut">${esc(p.phase)}</span><span class="meta">${esc(h.override ? h.override.reason : h.reasons.join(' · '))}</span></div>`;
            })
            .join('')
      },
      risks: {
        title: 'Största riskerna',
        render: () =>
          PL.all('risks')
            .filter(r => r.status !== 'Stängd')
            .sort((a, b) => b.prob * b.cons - a.prob * a.cons)
            .slice(0, 5)
            .map(
              r =>
                `<div class="item"><span>${ui.health(r.prob * r.cons >= 15 ? 'r' : 'y', '')}</span><button class="t" data-a="edit" data-id="${r.id}">${esc(r.text)}</button><span class="small">${r.prob * r.cons}</span><span class="meta">${esc(M.pname(r.pid))}</span></div>`
            )
            .join('')
      },
      decisions: {
        title: 'Beslut som behövs',
        render: () =>
          PL.all('tasks')
            .filter(t => t.type === 'Beslut' && M.isActive(t))
            .map(t => ui.taskRow(t))
            .join('')
      }
    },
    acts: {
      pfF: el => {
        ui.state.tab.pf = el.value;
        ui.render();
      },
      bq: u.debounce(el => {
        ui.state.tab.bq = el.value;
        ui.render();
      }, 200)
    },
    cmds: [
      {name: 'Nytt projekt', run: newProject},
      {name: 'Portfölj', key: 'G P', run: () => ui.go('portfolj')},
      {name: 'Beslutslogg', run: () => ui.go('beslut')},
      {name: 'Ny anteckning', run: () => ui.newObj('note')},
      {name: 'Nytt beslut', run: () => ui.newObj('decision')},
      {name: 'Ny risk', run: () => ui.newObj('risk')}
    ]
  });
})();

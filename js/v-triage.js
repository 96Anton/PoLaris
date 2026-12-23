/* Triagens familj: bevakningskö, krisläge, tre frågor, snabbspår (i schemat), varningspoäng, SBAR-eskalering, påminnelsetriage, bekräftad delegering. */
(function () {
  'use strict';
  const {u, st, model: M, ui, icon} = PL;
  const {$, esc} = u;
  const today = () => u.iso(u.today());
  const RVKEY = {akut: 'akut', idag: 'idag', planera: 'planera', delegera: 'delegera', snabbspår: 'snabb'};

  /* ---------- 1. Bevakningskö: omvärdering som i akutens väntrum ---------- */
  M.reviewDue = () =>
    PL.all('tasks')
      .filter(t => (M.isOpen(t) || t.status === 'wait') && t.reviewAt && t.reviewAt <= today())
      .sort((a, b) => a.reviewAt.localeCompare(b.reviewAt));
  const rvDays = t => +(st.S.settings.review || {})[RVKEY[t.triage] || 'planera'] || 5;
  const reviewBtns = t =>
    `<div class="tri stress"><button data-a="revKeep" data-id="${t.id}">Fortfarande rätt</button><button class="pri" data-a="revRaise" data-id="${t.id}">Höj</button><button data-a="revDrop" data-id="${t.id}">Släpp</button></div>`;
  const reviewMeta = t =>
    [
      t.triage ? `triagerad som ${t.triage} ${u.rel(t.triaged ? t.triaged.slice(0, 10) : t.created)}` : '',
      t.pid ? M.pname(t.pid) : '',
      t.due ? `deadline ${u.fmt(t.due)}` : '',
      t.waitOn ? `hos ${t.waitOn}${t.delegated ? (t.confirmed ? ', bekräftad' : ', obekräftad') : ''}` : '',
      t.reviews ? `omvärderad ${u.n(t.reviews, 'gång', 'gånger')}` : ''
    ]
      .filter(Boolean)
      .map(esc)
      .join(' · ');
  Object.assign(PL.act, {
    revKeep: el => {
      const t = PL.get(el.dataset.id);
      PL.update(
        t.id,
        {reviewAt: u.addWorkdays(today(), rvDays(t)), reviews: (t.reviews || 0) + 1},
        `Omvärderad, fortfarande rätt: ${t.title}`
      );
      ui.goal('omvärdering');
    },
    revRaise: el => {
      const t = PL.get(el.dataset.id);
      PL.update(
        t.id,
        {
          status: 'todo',
          due: today(),
          value: Math.max(4, +t.value || 3),
          reviewAt: u.addWorkdays(today(), 1),
          reviews: (t.reviews || 0) + 1,
          fast: false
        },
        `Höjd till idag: ${t.title}`
      );
      ui.toast('Flyttad till idag', {undo: true});
      ui.goal('omvärdering');
    },
    revDrop: el => {
      const t = PL.get(el.dataset.id);
      PL.update(t.id, {status: 'dropped', doneAt: today(), reviewAt: ''}, `Släppt vid omvärdering: ${t.title}`);
      ui.toast('Släppt', {undo: true});
      ui.goal('omvärdering');
    }
  });

  /* ---------- 2. Krisläge: START-triage, ett kort i taget ---------- */
  const CR = [
    ['1', 'Röd', 'Gör idag', '#d9485f', 'akut'],
    ['2', 'Gul', 'Den här veckan', '#d99a1e', 'vecka'],
    ['3', 'Grön', 'Planera senare', '#1f9d6b', 'planera'],
    ['4', 'Grå', 'Släpp', '#7a879e', 'slapp']
  ];
  let crisis = null;
  const friday = () => {
    let d = u.plus((5 - u.today().getDay() + 7) % 7);
    if (!u.isWorkday(d)) d = u.addWorkdays(u.plus(-1, d), 0);
    return d < today() ? today() : d;
  };
  const crisisBox = () => {
    let el = $('#crisis');
    if (!el) {
      el = document.createElement('div');
      el.id = 'crisis';
      el.setAttribute('role', 'dialog');
      el.setAttribute('aria-modal', 'true');
      el.setAttribute('aria-label', 'Krisläge');
      document.body.appendChild(el);
    }
    return el;
  };
  const crisisDraw = () => {
    const el = crisisBox();
    const c = crisis;
    const n = c.ids.length,
      done = c.i;
    if (done >= n) {
      const reds = c.reds.map(PL.get).filter(Boolean);
      el.innerHTML = `<div class="cbox">
        <h1>Klart. ${n} sorterade på ${Math.max(1, Math.round((Date.now() - c.t0) / 60000))} min</h1>
        <p class="mut">${CR.map(x => `${x[1]} ${c.count[x[4]] || 0}`).join(' · ')}</p>
        <h2 style="margin-top:16px">Röda att göra idag</h2>${reds.map((t, i) => `<div class="f3"><b>${i + 1}</b><span>${esc(t.title)}</span></div>`).join('') || '<p class="mut">Inga röda. Gula och gröna är inplanerade.</p>'}
        <div class="row" style="margin-top:16px"><button class="pri" data-a="crisisFocus">Starta fokusläget</button><button data-a="crisisClose">Stäng</button></div></div>`;
      el.querySelector('button').focus();
      return;
    }
    const t = PL.get(c.ids[done]);
    if (!t) {
      c.i++;
      return crisisDraw();
    }
    const per = done ? (Date.now() - c.t0) / done : 2500;
    const left = Math.ceil(((n - done) * per) / 60000);
    el.innerHTML = `<div class="cbox">
      <div class="row sp"><span class="mut">${done} av ${n} sorterade · cirka ${left} min kvar</span><button class="ghost" data-a="crisisClose" aria-label="Avsluta krisläget">Avsluta</button></div>
      <div class="bar" style="margin:8px 0 18px"><i style="width:${Math.round((done / n) * 100)}%"></i></div>
      <div class="ccard">
      <h1>${esc(t.title)}</h1>
      <p class="mut">${esc([M.pname(t.pid), t.due ? `deadline ${u.fmt(t.due)}` : '', t.owner && t.owner !== 'Du' ? `@${t.owner}` : ''].filter(Boolean).join(' · '))}</p></div>
      <div class="cbtns">${CR.map(([k, name, txt, col, how]) => `<button data-a="crisisPick" data-h="${how}" style="--c:${col}"><b>${k} ${name}</b><span>${txt}</span></button>`).join('')}</div>
      <p class="small mut" style="margin-top:12px">Tangenter 1–4. På mobilen: svep höger = röd, upp = gul, ner = grön, vänster = grå.</p></div>`;
  };
  const crisisPick = how => {
    const c = crisis;
    const id = c.ids[c.i];
    c.count[how] = (c.count[how] || 0) + 1;
    if (how === 'akut') {
      PL.triage(id, 'akut', {}, true);
      c.reds.push(id);
    } else if (how === 'vecka') PL.triage(id, 'planera', {due: friday(), value: 4}, true);
    else if (how === 'planera') PL.triage(id, 'planera', {}, true);
    else PL.triage(id, 'slapp', {}, true);
    c.i++;
    crisisDraw();
  };
  Object.assign(PL.act, {
    crisis: () => {
      const ids = PL.all('tasks')
        .filter(t => t.status === 'inbox')
        .map(t => t.id);
      if (!ids.length) {
        ui.toast('Inkorgen är tom');
        return;
      }
      crisis = {ids, i: 0, t0: Date.now(), reds: [], count: {}};
      crisisBox().hidden = false;
      crisisDraw();
    },
    crisisPick: el => crisisPick(el.dataset.h),
    crisisClose: () => {
      const el = $('#crisis');
      if (el) el.hidden = true;
      if (crisis && crisis.i) {
        M.saved(Math.round(crisis.i * 0.5), 'Krisläge');
        st.log('triage', `Krisläge: ${crisis.i} sorterade`);
      }
      crisis = null;
      ui.render();
    },
    crisisFocus: () => {
      PL.act.crisisClose();
      PL.act.focusMode();
    }
  });
  document.addEventListener(
    'keydown',
    e => {
      if (!crisis || ($('#crisis') || {}).hidden) return;
      if (e.key === 'Escape') {
        e.preventDefault();
        PL.act.crisisClose();
        return;
      }
      if (crisis.i >= crisis.ids.length) return;
      const x = CR.find(c => c[0] === e.key);
      if (x) {
        e.preventDefault();
        crisisPick(x[4]);
      }
    },
    true
  );
  let sw = null;
  document.addEventListener('pointerdown', e => {
    if (crisis && e.target.closest('#crisis .ccard')) sw = {x: e.clientX, y: e.clientY};
  });
  document.addEventListener('pointerup', e => {
    if (!sw || !crisis) return;
    const dx = e.clientX - sw.x,
      dy = e.clientY - sw.y;
    sw = null;
    if (Math.max(Math.abs(dx), Math.abs(dy)) < 60 || crisis.i >= crisis.ids.length) return;
    crisisPick(Math.abs(dx) > Math.abs(dy) ? (dx > 0 ? 'akut' : 'slapp') : dy < 0 ? 'vecka' : 'planera');
  });

  /* ---------- 3. Tre frågor: larmcentralens strukturerade intervju ---------- */
  const Q = [
    ['who', 'Vem väntar på det här?', ['Ingen', 'En kollega', 'Chef eller beställare', 'Medborgare eller driften']],
    [
      'cons',
      'Vad händer om det inte görs den här veckan?',
      ['Inget särskilt', 'Någon blir irriterad', 'Något blir försenat', 'Störning, risk eller juridiskt problem']
    ],
    ['time', 'Hur lång tid tar det?', ['Under 15 minuter', 'Ungefär en timme', 'Mer än så']]
  ];
  M.q3 = (who, cons, time) => {
    const s = who + cons;
    const cat = cons >= 3 || s >= 5 ? 'akut' : s >= 3 ? 'idag' : s >= 1 ? (time === 0 ? 'snabb' : 'planera') : 'slapp';
    return {cat, value: [1, 2, 4, 5][cons], effort: [0.25, 1, 3][time], score: s};
  };
  const CATL = {akut: 'Akut', idag: 'Idag', planera: 'Planera', snabb: 'Snabbspår', slapp: 'Släpp'};
  PL.act.q3 = el => {
    const t = PL.get(el.dataset.id);
    ui.dialog({
      title: `Tre frågor: ${t.title}`,
      body: `${Q.map(
        ([k, q, opts]) => `<fieldset class="panel" style="margin:0 0 10px">
          <legend class="b">${q}</legend>
          <div class="chk">${opts.map((o, i) => `<label><input type="radio" name="q_${k}" value="${i}"${i === 0 ? ' checked' : ''}>${o}</label>`).join('')}</div></fieldset>`
      ).join('')}
        <p id="q3R" class="b" aria-live="polite"></p>`,
      onOpen: r => {
        const upd = () => {
          const v = k => +$(`input[name=q_${k}]:checked`, r).value;
          const res = M.q3(v('who'), v('cons'), v('time'));
          $('#q3R', r).textContent = `Förslag: ${CATL[res.cat]} · nytta ${res.value} · insats ${u.num(res.effort, 2)} h`;
        };
        r.addEventListener('change', upd);
        upd();
      },
      buttons: [
        {label: 'Avbryt'},
        {
          label: 'Använd förslaget',
          pri: 1,
          act: () => {
            const v = k => +$(`input[name=q_${k}]:checked`).value;
            const res = M.q3(v('who'), v('cons'), v('time'));
            PL.update(
              t.id,
              {
                value: res.value,
                effort: res.effort,
                q3: {who: Q[0][2][v('who')], cons: Q[1][2][v('cons')], time: Q[2][2][v('time')], cat: CATL[res.cat]}
              },
              `Tre frågor: ${t.title}`
            );
            setTimeout(() => {
              if (res.cat === 'planera') {
                PL.triage(t.id, 'planera');
              } else PL.triage(t.id, res.cat);
            }, 30);
          }
        }
      ]
    });
  };

  /* ---------- 5. Varningspoäng per projekt (NEWS) ---------- */
  const band = (v, a, b, c) => (v <= a ? 0 : v <= b ? 1 : v <= c ? 2 : 3);
  M.ews = p => PL.memo(`ews:${p.id}`, () => ews(p));
  const ews = p => {
    const ts = M.tasksOf(p.id).filter(M.isActive);
    const open = ts.filter(t => t.status !== 'wait');
    const late = ts.filter(t => t.due && t.due < today() && t.status !== 'wait').length;
    const waits = ts.filter(t => t.status === 'wait');
    const wAge = waits.length ? u.sum(waits, t => -u.dTo(t.waitSince || t.created || today())) / waits.length : 0;
    const b = M.budget(p);
    const over = b.total ? b.forecast / b.total - 1 : 0;
    const high = PL.all('risks').filter(r => r.pid === p.id && r.status !== 'Stängd' && r.prob * r.cons >= 15).length;
    const sp = PL.get(p.sponsor);
    const cd = sp && sp.last ? -u.dTo(sp.last) : null;
    const blk = open.length ? open.filter(M.blocked).length / open.length : 0;
    const parts = [
      ['Försenade aktiviteter', late === 0 ? 0 : late === 1 ? 1 : late <= 3 ? 2 : 3, `${late} st`],
      ['Väntetid hos andra', band(wAge, 3, 7, 14), `${u.num(wAge, 1)} d i snitt`],
      [
        'Budgetavvikelse',
        over <= 0 ? 0 : over <= 0.05 ? 1 : over <= 0.15 ? 2 : 3,
        b.total ? `${Math.round(over * 100)} %` : 'ingen budget'
      ],
      ['Höga risker', Math.min(3, high), `${high} st`],
      ['Kontakt med beställaren', cd === null ? 1 : band(cd, 14, 30, 60), cd === null ? 'ingen beställare angiven' : `${cd} d sedan`],
      ['Blockerade aktiviteter', blk === 0 ? 0 : blk < 0.2 ? 1 : blk < 0.4 ? 2 : 3, `${Math.round(blk * 100)} %`]
    ];
    const score = u.sum(parts, x => x[1]);
    const step =
      score >= 10
        ? {lvl: 'r', text: 'Eskalera till styrgruppen', act: 'esc'}
        : score >= 7
          ? {
              lvl: 'r',
              text: 'Boka avstämning med beställaren',
              act: 'task',
              title: `Boka avstämning med beställaren om ${p.name}`,
              type: 'Möte'
            }
          : score >= 5
            ? {
                lvl: 'y',
                text: 'Granska på veckostängningen',
                act: 'task',
                title: `Granska läget i ${p.name} på veckostängningen`,
                type: 'Aktivitet'
              }
            : {lvl: 'g', text: 'Ingen åtgärd behövs', act: ''};
    return {score, parts, step};
  };
  const ewsSpark = pid => {
    const keys = Object.keys(st.S.snaps).sort().slice(-21);
    const v = keys.map(k => (st.S.snaps[k].ews || {})[pid]).filter(x => x !== undefined);
    if (v.length < 2) return '';
    const w = 90,
      h = 22,
      mx = 18;
    return `<svg width="${w}" height="${h}" role="img" aria-label="Trend för varningspoängen"><polyline fill="none" stroke="var(--acc)" stroke-width="1.6" points="${v.map((x, i) => `${2 + (i * (w - 4)) / (v.length - 1)},${h - 2 - (x / mx) * (h - 4)}`).join(' ')}"/></svg>`;
  };
  PL.ewsHtml = (p, compact) => {
    const e = M.ews(p);
    if (compact)
      return `<span class="chip" title="Varningspoäng: ${esc(e.step.text)}">${ui.health(e.step.lvl, '')} ${e.score} p</span>${ewsSpark(p.id)}`;
    return `<section class="panel">
      <div class="row sp">
      <h2>Varningspoäng ${e.score} av 18</h2>${ewsSpark(p.id)}</div>
      <p>${ui.health(e.step.lvl, e.step.text)}${e.step.act ? ` <button class="sm pri" data-a="ewsAct" data-id="${p.id}">${e.step.act === 'esc' ? 'Eskalera med SBAR' : 'Skapa aktivitet'}</button>` : ''}</p>${e.parts.map(([n, pts, why]) => ui.hbar(n, pts, 3, `${pts} p`)).join('')}${ui.why(`${e.parts.map(x => esc(`${x[0]}: ${x[2]}`)).join(' · ')}<br>0–4 poäng: ingen åtgärd. 5–6: granska på veckostängningen. 7–9: avstämning med beställaren. 10 eller mer: eskalera.`)}</section>`;
  };
  PL.act.ewsAct = el => {
    const p = PL.get(el.dataset.id);
    const e = M.ews(p);
    if (e.step.act === 'esc') return escalate(p.id);
    PL.create(
      'tasks',
      {
        title: e.step.title,
        pid: p.id,
        type: e.step.type,
        status: 'todo',
        value: 4,
        effort: 1,
        due: u.addWorkdays(today(), 2),
        owner: 'Du',
        deps: [],
        cls: 'Intern',
        auto: `Varningspoäng ${e.score}`
      },
      'Åtgärd från varningspoäng'
    );
    ui.toast('Aktivitet skapad', {undo: true});
  };

  /* ---------- 6. Eskalering med SBAR ---------- */
  const sbar = id => {
    const o = PL.get(id),
      tk = M.typeOf(id);
    let S, B, A, rec;
    if (tk === 'task') {
      const p = PL.get(o.pid);
      S = `"${o.title}"${p ? ` i ${p.name}` : ''} behöver ett beslut eller en åtgärd.`;
      B = `Registrerad ${u.fmt(o.created)}. Status: ${M.slabel(o.status)}${o.waitOn ? `, ligger hos ${o.waitOn}${o.waitSince ? ` sedan ${u.fmt(o.waitSince)}` : ''}` : ''}${o.due ? `. Deadline ${u.fmt(o.due)}` : ''}.`;
      const dep = M.dependents(o.id);
      if (dep.length && o.pid) {
        const w = M.whatIf(o.pid, o.id, 10);
        A = `Om det dröjer 10 arbetsdagar till flyttas ${w.moved.length} aktiviteter${w.finishTo > w.finishFrom ? ` och projektets beräknade slut från ${u.fmt(w.finishFrom)} till ${u.fmt(w.finishTo)}` : ''}.${w.dl.length ? ` Berörda leveranser: ${w.dl.map(d => d.d.title).join(', ')}.` : ''}`;
      } else
        A =
          o.due && u.dTo(o.due) < 0
            ? `Aktiviteten är ${-u.dTo(o.due)} dagar försenad.`
            : 'Inga andra aktiviteter väntar direkt på den här.';
      rec = [
        `Fatta beslut om ${o.title.toLowerCase()}`,
        'Ge mandat att gå vidare utan svar',
        'Prioritera ned något annat',
        'Tillsätt resurs'
      ];
    } else if (tk === 'risk') {
      S = `Risken "${o.text}" har bedömts som ${o.prob * o.cons >= 15 ? 'hög' : 'betydande'} (${o.prob} × ${o.cons}).`;
      B = `Identifierad ${u.fmt(o.created)}${o.action ? `. Hittills: ${o.action}` : ''}.`;
      const p = PL.get(o.pid);
      A = p ? `Projektet ${p.name} har varningspoäng ${M.ews(p).score} och hälsa ${M.HEALTH[M.health(p).value].toLowerCase()}.` : '';
      rec = ['Godkänn åtgärden', 'Godkänn extra budget', 'Acceptera risken', 'Ändra omfattningen'];
    } else {
      const p = o,
        h = M.health(p),
        e = M.ews(p),
        o2 = M.outlook(p);
      S = `${p.name} har hälsa ${M.HEALTH[h.value].toLowerCase()} och varningspoäng ${e.score} av 18.`;
      B = `Fas ${p.phase}. ${h.reasons.join('. ')}.`;
      A = `${
        (o2 ? `${o2.text}. ` : '') +
        e.parts
          .filter(x => x[1] >= 2)
          .map(x => `${x[0]}: ${x[2]}`)
          .join(', ')
      }.`;
      rec = ['Flytta slutdatum', 'Minska omfattningen', 'Tillför resurser', 'Godkänn extra budget'];
    }
    return {o, tk, S, B, A, rec};
  };
  const escalate = id => {
    const x = sbar(id);
    const pid = x.tk === 'project' ? id : x.o.pid;
    const sp = pid ? PL.get((PL.get(pid) || {}).sponsor) : null;
    const ppl = PL.all('people');
    const due = u.addWorkdays(today(), 3);
    const make = () => {
      const rcp = PL.get($('#sbP').value);
      return `Hej${rcp ? ` ${rcp.name.split(' ')[0]}` : ''},\n\nSITUATION\n${x.S}\n\nBAKGRUND\n${x.B}\n\nAKTUELLT LÄGE\n${x.A}\n\nREKOMMENDATION\n${$('#sbR').value || '–'}\n\nJag behöver besked senast ${u.fmtL($('#sbD').value)}.\n\nVänliga hälsningar\n${st.S.settings.me || ''}`;
    };
    const track = how => {
      const rcp = PL.get($('#sbP').value);
      st.commit(`Eskalerade: ${M.titleOf(x.o)}`, () => {
        st.add('tasks', {
          title: `Svar på eskalering: ${M.titleOf(x.o)}`,
          pid: pid || '',
          type: 'Beslut',
          status: 'wait',
          waitOn: rcp ? rcp.name : 'mottagaren',
          waitSince: today(),
          follow: $('#sbD').value,
          due: $('#sbD').value,
          value: 5,
          effort: 0.25,
          owner: 'Du',
          deps: [],
          cls: 'Intern',
          esc: {ref: id, how, rec: $('#sbR').value}
        });
      });
      M.saved(15, 'SBAR-eskalering');
    };
    ui.dialog({
      title: 'Eskalera med SBAR',
      wide: 1,
      body: `<div class="form"><label>Till
        <select id="sbP">${ppl.map(p => `<option value="${p.id}"${sp && sp.id === p.id ? ' selected' : ''}>${esc(p.name + (p.role ? ` – ${p.role}` : ''))}</option>`).join('')}</select></label><label>Svar senast<input type="date" id="sbD" value="${due}"></label><label class="full">Rekommendation – vad ska mottagaren besluta?
        <textarea id="sbR" style="min-height:70px"></textarea></label></div>
        <div class="row small" style="margin:6px 0">${x.rec.map(r => `<button class="chip" data-sbr="${esc(r)}">${esc(r)}</button>`).join('')}</div><pre class="out" id="sbOut" style="margin-top:10px"></pre>`,
      onOpen: r => {
        const upd = () => ($('#sbOut', r).textContent = make());
        r.addEventListener('input', upd);
        r.addEventListener('change', upd);
        r.addEventListener('click', e => {
          const b = e.target.closest('[data-sbr]');
          if (b) {
            $('#sbR', r).value = b.dataset.sbr;
            upd();
          }
        });
        upd();
      },
      buttons: [
        {label: 'Avbryt'},
        {
          label: 'Spara e-postutkast',
          act: () => {
            const rcp = PL.get($('#sbP').value);
            ui.saveFile(
              'eskalering.eml',
              PL.comms.eml(rcp && rcp.email ? [rcp.email] : [], `Beslut behövs: ${M.titleOf(x.o)}`, make()),
              'message/rfc822'
            );
            track('e-post');
          }
        },
        {
          label: 'Kopiera till Teams',
          pri: 1,
          act: () => {
            ui.copy(make(), `Eskaleringen är kopierad. Ett svar bevakas till ${u.fmt($('#sbD').value)}.`);
            track('Teams');
          }
        }
      ]
    });
  };
  PL.act.escalate = el => escalate(el.dataset.id);
  PL.escalate = escalate;

  /* ---------- 7. Påminnelsetriage (mot larmtrötthet) ---------- */
  const BASE = {window: 6, heldLate: 4, unconf: 5, intent: 5, wait: 4, notice: 4, renew: 4, waitlong: 3, comm: 2};
  const rkey = x => `${x.kind}:${(x.t || x.n || x.i || x.c || {}).id}`;
  const learned = kind => {
    const s = (st.S.settings.remStats || {})[kind];
    if (!s || s.shown < 8) return 0;
    const r = (s.acted || 0) / s.shown;
    return r < 0.2 ? -2 : r < 0.4 ? -1 : 0;
  };
  M.remWeighted = () => {
    const S = st.S,
      d = today(),
      sn = S.settings.snooze || {};
    S.metrics.remSeen = S.metrics.remSeen || {};
    return M.dueReminders()
      .map(x => {
        const k = rkey(x);
        if (sn[k] && sn[k].until > d) return null;
        let w = BASE[x.kind] || 2;
        if (x.t && x.t.follow) w += Math.min(2, Math.max(0, -u.dTo(x.t.follow)) / 3);
        if (x.i && x.i.person && (PL.get(x.i.person) || {}).power === 'h') w += 1;
        const pid = (x.t || x.n || x.c || {}).pid;
        const p = pid && PL.get(pid);
        if (p && M.ews(p).score >= 7) w += 1;
        w += learned(x.kind);
        if (S.metrics.remSeen[k] !== d) {
          S.metrics.remSeen[k] = d;
          const rs = (S.settings.remStats[x.kind] = S.settings.remStats[x.kind] || {shown: 0, acted: 0});
          rs.shown++;
        }
        return {...x, w, k};
      })
      .filter(Boolean)
      .sort((a, b) => b.w - a.w);
  };
  const remBtn = x =>
    x.kind === 'unconf'
      ? `<button class="sm" data-rk="${x.kind}" data-a="confirmDel" data-id="${x.t.id}">Bekräftad</button><button class="sm" data-rk="${x.kind}" data-a="nudgeUnconf" data-id="${x.t.id}">Påminn</button>`
      : x.kind === 'wait' || x.kind === 'waitlong'
        ? `<button class="sm" data-rk="${x.kind}" data-a="nudge" data-id="${x.t.id}">Påminn</button>`
        : x.kind === 'notice'
          ? `${x.n.kind === 'impact' ? `<button class="sm" data-rk="${x.kind}" data-a="impactMsg" data-id="${x.n.id}">Skriv info</button>` : ''}<button class="sm" data-rk="${x.kind}" data-a="noticeDone" data-id="${x.n.id}">Klar</button>`
          : x.kind === 'window' || x.kind === 'heldLate'
            ? `<button class="sm" data-rk="${x.kind}" data-a="${x.kind === 'window' ? 'escalate' : 'heldIn'}" data-id="${x.t.id}">${x.kind === 'window' ? 'Eskalera' : 'Släpp in'}</button>`
            : x.kind === 'intent'
              ? `<button class="sm" data-rk="${x.kind}" data-a="intentDone" data-id="${x.i.id}">Gjort</button>`
              : x.kind === 'comm'
                ? `<button class="sm" data-rk="${x.kind}" data-a="commDone" data-id="${x.c.id}">Gjort</button>`
                : '';
  const REM_ICON = {
    wait: 'repeat',
    waitlong: 'clock',
    intent: 'star',
    notice: 'alert',
    comm: 'mail',
    renew: 'contract',
    unconf: 'question',
    window: 'decision',
    heldLate: 'clock'
  };
  const remRow = x =>
    `<div class="item rem"><span class="mut">${icon(REM_ICON[x.kind] || 'bell', 16)}</span><span>${esc(x.text)}</span><span class="row nw">${remBtn(x)}<button class="sm ghost" data-a="remLater" data-k="${esc(x.k)}">Senare</button></span></div>`;
  PL.remTriage = () => {
    const r = M.remWeighted();
    if (!r.length) return '';
    return (
      r.slice(0, 3).map(remRow).join('') +
      (r.length > 3
        ? `<details style="margin-top:6px">
          <summary class="small">Visa ${r.length - 3} till</summary>${r.slice(3).map(remRow).join('')}</details>`
        : '')
    );
  };
  document.addEventListener(
    'click',
    e => {
      const b = e.target.closest('[data-rk]');
      if (b && st.S) {
        const rs = (st.S.settings.remStats[b.dataset.rk] = st.S.settings.remStats[b.dataset.rk] || {shown: 1, acted: 0});
        rs.acted++;
      }
    },
    true
  );
  const release = async k => {
    const [kind, id] = k.split(':');
    const o = PL.get(id) || st.S.notices.find(n => n.id === id);
    if (kind === 'notice')
      return st.commit(
        'Släppte påminnelse',
        () => {
          o.done = true;
        },
        {silent: true}
      );
    if (!o) return;
    if (['wait', 'waitlong', 'unconf'].includes(kind))
      return PL.update(id, {status: 'dropped', doneAt: today()}, `Släppte efter upprepad snooze: ${o.title}`);
    if (kind === 'intent') return PL.update(id, {active: false}, 'Släppte påminnelse');
    if (kind === 'comm') return PL.update(id, {freq: 0}, 'Stängde av kommunikationspåminnelse');
    if (kind === 'renew') return PL.update(id, {renewBy: ''}, 'Tog bort förlängningspåminnelse');
  };
  PL.act.remLater = async el => {
    const d = await ui.choose('När vill du bli påmind?', [
      {label: 'Imorgon', value: 1},
      {label: 'Nästa vecka', value: 7}
    ]);
    if (d) await PL.act.remSnooze({dataset: {k: el.dataset.k, d}});
  };
  PL.act.remSnooze = async el => {
    const k = el.dataset.k,
      days = +el.dataset.d;
    const sn = st.S.settings.snooze[k] || {n: 0};
    const n = sn.n + 1;
    if (n >= 3 && (await ui.confirm(`Du har skjutit upp den här ${n - 1} gånger. Ska vi släppa den?`, 'Släpp'))) {
      await release(k);
      st.commit('Snooze', S => delete S.settings.snooze[k], {silent: true});
      ui.toast('Släppt', {undo: true});
      return;
    }
    st.commit(
      'Snoozade påminnelse',
      S => {
        S.settings.snooze[k] = {n, until: days === 1 ? u.addWorkdays(today(), 1) : u.plus(7)};
      },
      {silent: true}
    );
    ui.toast(days === 1 ? 'Tillbaka imorgon' : 'Tillbaka om en vecka');
  };

  /* ---------- 8. Bekräftad delegering (sluten kommunikation) ---------- */
  Object.assign(PL.act, {
    confirmDel: el => {
      const t = PL.get(el.dataset.id);
      ui.dialog({
        title: `Bekräftad: ${t.title}`,
        body: `<p>${esc(t.waitOn || 'Mottagaren')} har bekräftat. När räknar hen med att vara klar?</p>
          <div class="row sec">${[
            ['Idag', today()],
            ['Imorgon', u.addWorkdays(today(), 1)],
            [
              'Fredag',
              (() => {
                const d = u.plus((5 - u.today().getDay() + 7) % 7);
                return u.isWorkday(d) ? d : u.addWorkdays(d, 1);
              })()
            ],
            ['Nästa vecka', u.addWorkdays(u.plus(7, u.monday()), 4)]
          ]
            .map(
              ([l, d]) => `<button class="chip" style="min-height:40px" data-cd="${d}">${l} <span class="mut">${u.fmt(d)}</span></button>`
            )
            .join('')}</div><label>Annat datum<input type="date" id="cdD" value="${t.follow || u.addWorkdays(today(), 3)}"></label>`,
        onOpen: r =>
          r.addEventListener('click', e => {
            const b = e.target.closest('[data-cd]');
            if (!b) return;
            const d = b.dataset.cd;
            ui.close();
            PL.update(
              t.id,
              {confirmed: true, confirmedAt: today(), promise: d, follow: d, reviewAt: d},
              `Delegering bekräftad: ${t.title}`
            );
            ui.toast(`Bekräftad. Uppföljning ${u.fmt(d)}`);
          }),
        buttons: [
          {label: 'Avbryt'},
          {
            label: 'Spara',
            pri: 1,
            act: () => {
              const d = $('#cdD').value;
              PL.update(
                t.id,
                {confirmed: true, confirmedAt: today(), promise: d, follow: d, reviewAt: d},
                `Delegering bekräftad: ${t.title}`
              );
              ui.toast(`Bekräftad. Uppföljning ${u.fmt(d)}`);
            }
          }
        ]
      });
    },
    nudgeUnconf: el => {
      const t = PL.get(el.dataset.id);
      ui.copy(
        `Hej! Såg du min förfrågan om "${t.title}"${t.pid ? ` (${M.pname(t.pid)})` : ''}? Svara gärna OK och när du räknar med att vara klar, så vet jag att den är mottagen. Tack!`,
        'Påminnelse kopierad'
      );
      PL.update(t.id, {delegatedAt: today(), nudged: (t.nudged || 0) + 1}, 'Påminde om obekräftad delegering');
      M.saved(3, 'Påminnelse kopierad');
    }
  });
  M.delegStats = () =>
    Object.entries(
      u.groupBy(
        PL.all('tasks').filter(t => t.delegated),
        t => t.waitOn || 'Okänd'
      )
    )
      .map(([who, ts]) => ({
        who,
        n: ts.length,
        unconf: ts.filter(t => !t.confirmed && t.status === 'wait').length,
        everConf: ts.filter(t => t.confirmed).length
      }))
      .sort((a, b) => b.n - a.n);
  PL.delegHtml = () => {
    const s = M.delegStats();
    return `<section class="panel" style="margin-top:14px">
      <h2>Bekräftade delegeringar</h2>
      <p class="small mut">Var överlämningar brukar fallera, inte en bedömning av personen.</p>${s.map(x => ui.hbar(x.who, x.everConf, x.n, `${x.everConf} av ${x.n} bekräftade`)).join('') || ui.empty('Inga delegeringar ännu.')}</section>`;
  };

  /* ---------- Vy och widgets ---------- */
  PL.module({
    id: 'triage',
    name: 'Omvärdering och krisläge',
    level: 'grund',
    views: {
      omvardera: {
        title: 'Omvärdera',
        icon: 'review',
        count: () => M.reviewDue().length,
        render: () => {
          const r = M.reviewDue();
          const first = r[0];
          return `<div class="row sp sec">
            <div>
            <h1>Omvärdera</h1></div></div>${
              first
                ? `<section class="panel">
                  <p class="small mut">Nästa att omvärdera</p>
                  <h2>${esc(first.title)}</h2>
                  <p class="small mut">${reviewMeta(first)}</p>${reviewBtns(first)}</section>`
                : '<section class="panel"><h2>Inget att omvärdera</h2><p class="mut">Allt som är planerat eller delegerat ligger inom sin bevakningstid.</p></section>'
            }${
              r.length > 1
                ? `<section class="panel">
                  <h3>Resten</h3>${r
                    .slice(1)
                    .map(
                      t =>
                        `<div class="item"><span></span><button class="t" data-a="edit" data-id="${t.id}">${esc(t.title)}</button><span></span>
                          <div class="meta" style="grid-column:2/-1">${reviewMeta(t)}${reviewBtns(t)}</div></div>`
                    )
                    .join('')}</section>`
                : ''
            }
            <section class="panel">
            <h3>Bevakningstider</h3>
            <p class="small mut">Akut ${st.S.settings.review.akut}, Idag ${st.S.settings.review.idag}, Planera ${st.S.settings.review.planera}, Delegera ${st.S.settings.review.delegera} och Snabbspår ${st.S.settings.review.snabb} arbetsdagar. Ändra under Inställningar.</p></section>`;
        }
      }
    },
    widgets: {
      review: {
        title: 'Omvärdera',
        render: () => {
          const r = M.reviewDue();
          return r.length
            ? `<p><b class="big">${r.length}</b> att omvärdera</p>${r
                .slice(0, 3)
                .map(t => `<div class="small">• ${esc(t.title)}</div>`)
                .join('')}
              <p style="margin-top:8px"><a href="#omvardera">Omvärdera nu</a></p>`
            : '';
        }
      },
      fast: {
        title: 'Snabbspår',
        render: () => {
          const f = PL.all('tasks').filter(t => M.isOpen(t) && t.fast);
          return f.length ? f.map(t => ui.taskRow(t)).join('') : '';
        }
      },
      ews: {
        title: 'Varningspoäng',
        render: () =>
          PL.all('projects')
            .filter(p => p.status === 'Aktivt')
            .map(p => ({p, e: M.ews(p)}))
            .sort((a, b) => b.e.score - a.e.score)
            .map(
              ({p, e}) =>
                `<div class="item"><span>${ui.health(e.step.lvl, '')}</span><a href="#projekt-${p.id}">${esc(p.name)}</a><span class="b">${e.score}</span><span class="meta">${esc(e.step.text)}</span></div>`
            )
            .join('')
      }
    },
    cmds: [
      {name: 'Omvärdera', run: () => ui.go('omvardera')},
      {name: 'Krisläge: sortera inkorgen snabbt', run: () => PL.act.crisis()}
    ]
  });
  PL.triageParts = {sbar};
})();

/* Fånga: snabbinmatning, inkorg, triage, stressläge och introduktion. */
(function () {
  'use strict';
  const {u, st, model: M, ui} = PL;
  const {$, esc} = u;

  /* Snabbinmatning i toppen */
  const HINTS = ['#projekt', '@person', 'fredag, 15 jan, nästa vecka', '10:00 blir möte', '2h eller 2-4h', '!1–5 nytta'];
  const chip = (t, cls = '') => `<span class="chip ${cls}">${esc(t)}</span>`;
  const prev = () => {
    const v = $('#capIn').value.trim(),
      box = $('#capPrev');
    if (!st.S || st.locked) {
      box.innerHTML = '';
      return;
    }
    if (!v) {
      box.innerHTML = document.activeElement === $('#capIn') ? HINTS.map(t => chip(t, 'hint')).join('') : '';
      return;
    }
    const {r, tags} = M.parseCapture(v);
    box.innerHTML =
      tags
        .filter(t => !r.ask.some(a => a.to && t.startsWith(a.from))) // förslaget säger redan samma sak
        .map(t => chip(t))
        .join('') +
      r.ask
        .map(a =>
          a.to
            ? `<button type="button" class="chip fix" data-a="capFix" data-from="${esc(a.from)}" data-to="${esc(a.to)}">Menade du ${esc(a.name)}?</button>`
            : chip(`${a.from} finns inte`, 'warn')
        )
        .join('') +
      (M.findPnr(v).length ? chip('Personnummer? Skriv inte känsliga uppgifter', 'warn') : '') +
      chip(r.meeting ? 'Enter bokar mötet' : 'Enter lägger i inkorgen', 'hint');
  };
  $('#capIn').addEventListener('input', prev);
  $('#capIn').addEventListener('focus', prev);
  $('#capIn').addEventListener('blur', () =>
    setTimeout(() => {
      if (!$('#capIn').value.trim()) $('#capPrev').innerHTML = '';
    }, 150)
  );
  $('#capIn').addEventListener('keydown', e => {
    if (e.key === 'Escape') {
      e.target.value = '';
      prev();
      e.target.blur();
    }
  });
  $('#cap').addEventListener('submit', e => {
    e.preventDefault();
    const v = $('#capIn').value.trim();
    if (!v) return;
    if (PL.act.captureText(v)) {
      $('#capIn').value = '';
      prev();
    }
  });
  PL.act.capFix = el => {
    const f = $('#capIn');
    f.value = f.value.replace(el.dataset.from, el.dataset.to);
    f.focus();
    prev();
  };
  PL.act.fixName = el => {
    const t = PL.get(el.dataset.id),
      swap = x => (x === el.dataset.from ? el.dataset.to : x);
    if (t) PL.update(t.id, {owner: swap(t.owner), waitOn: swap(t.waitOn)}, `Bytte till ${el.dataset.to}`);
  };
  PL.act.capAnyway = el => PL.act.captureText(el.dataset.text, {always: true});
  PL.act.triFirst = el => {
    ui.state.triFirst = el.dataset.id;
    ui.render();
    window.scrollTo(0, 0);
  };
  PL.act.capFocus = () => $('#capIn').focus();
  $('#mCap').addEventListener('click', PL.act.capFocus);
  /* Tolkar en rad och skapar kortet, utan meddelanden. Returnerar {kind: 'task' | 'meeting' | 'twin' | 'empty', o, r}.
     pid: lägg direkt i projektet. base: värden från kortet som delas upp. note: texten på kortet. */
  const add = (v, {always, note = '', pid = '', base = {}, except} = {}) => {
    const {r} = M.parseCapture(v);
    if (r.title.length > 140) {
      // en hel text blir en kort rubrik med resten som text på kortet
      note = [v, note].filter(Boolean).join('\n');
      r.title = ui.cutText(r.title.split(/(?<=[.!?])\s/)[0], 90);
    }
    if (!r.title) return {kind: 'empty', r};
    const twin = !always && !r.meeting && PL.guard.twinTask(r.title, except);
    if (twin) return {kind: 'twin', o: twin, r};
    const project = r.pid && !(pid && r.pidGuess) ? r.pid : pid; // #projekt i texten går före, en gissning gör det inte
    if (r.meeting) {
      const o = PL.create(
        'meetings',
        {
          title: r.title,
          date: r.due || u.iso(u.today()),
          time: r.time,
          dur: r.dur,
          pids: project ? [project] : [],
          people: r.people,
          status: 'Planerat',
          ...(note ? {notes: note} : {})
        },
        `Bokade möte: ${r.title}`
      );
      ui.goal('fånga-möte');
      return {kind: 'meeting', o, r};
    }
    const direct = pid || (st.S.settings.captureDirect && (r.pid || r.due));
    const t = {
      title: r.title,
      pid: project,
      owner: r.owner || base.owner || 'Du',
      requester: r.requester || base.requester || '',
      waitOn: r.waitOn || '',
      value: r.value || 0,
      effort: r.effort || 0,
      eo: r.eo || '',
      ep: r.ep || '',
      due: r.due || base.due || '',
      type: r.type || '',
      status: r.wait ? 'wait' : direct ? 'todo' : 'inbox',
      deps: [],
      cls: 'Intern',
      captured: u.now()
    };
    if (note) t.note = note;
    if (t.status !== 'inbox') Object.assign(t, {...M.defaults(t), ...Object.fromEntries(Object.entries(t).filter(([, x]) => x))});
    if (pid) t.due = r.due || base.due || ''; // tjugo nya kort ska inte få samma påhittade deadline
    if (r.wait) {
      t.waitSince = u.iso(u.today());
      t.follow = u.addWorkdays(u.iso(u.today()), 2);
    }
    const o = PL.create('tasks', t, `Fångade: ${r.title}`);
    ui.goal('fånga');
    return {kind: 'task', o, r};
  };
  PL.capture = {add};
  PL.act.captureText = (v, {quiet, always} = {}) => {
    if (!st.S) return false;
    const {kind, o, r} = add(v, {always}),
      toast = quiet ? () => {} : ui.toast;
    if (kind === 'empty') {
      ui.toast('Skriv vad det gäller');
      return false;
    }
    if (kind === 'twin') {
      toast(`Finns redan: ${r.title}`, {
        ms: 8000,
        actions: [
          {label: 'Öppna', a: 'edit', data: {id: o.id}},
          {label: 'Lägg till ändå', a: 'capAnyway', data: {text: v}}
        ]
      });
      return true;
    }
    if (kind === 'meeting') {
      const clash = M.clash(o, o.id);
      toast(clash ? `Bokat, men krockar med ${clash.title} ${clash.time}` : `Möte ${u.fmtL(o.date)} ${o.time}: ${r.title}`, {
        undo: true,
        actions: [{label: 'Öppna', a: 'go', data: {v: 'mote', id: o.id}}]
      });
      return true;
    }
    const typo = r.ask.find(a => a.to && a.from[0] === '@');
    if (typo) {
      toast(`Sparat för ${typo.from.slice(1)}. Menade du ${typo.name}?`, {
        ms: 9000,
        actions: [{label: `Ja, ${typo.name}`, a: 'fixName', data: {id: o.id, from: typo.from.slice(1), to: typo.name}}]
      });
      return true;
    }
    toast(
      o.status === 'inbox' ? `I inkorgen: ${r.title}` : `Tillagd: ${r.title}`,
      o.status === 'inbox'
        ? {
            ms: 8000,
            actions: [
              ['idag', 'Idag'],
              ['planera', 'Planera'],
              ...(r.owner && r.owner !== 'Du' ? [['delegera', `Delegera till ${r.owner.split(' ')[0]}`]] : []),
              ['snabb', 'Snabbspår']
            ].map(([h, l]) => ({label: l, a: 'tri', data: {id: o.id, h}}))
          }
        : {undo: true}
    );
    return true;
  };

  /* Triage */
  const triage = (id, how, extra = {}, quiet) => {
    const t = PL.get(id);
    if (!t) return;
    const d = M.defaults(t);
    const today = u.iso(u.today());
    const base = {type: t.type || d.type, effort: t.effort || d.effort, owner: t.owner || 'Du', triaged: u.now()};
    const rv = st.S.settings.review || {};
    const rvAt = k => u.addWorkdays(today, +rv[k] || 3);
    const map = {
      akut: {...base, status: 'todo', due: today, value: 5, triage: 'akut', reviewAt: rvAt('akut')},
      snabb: {
        ...base,
        status: 'todo',
        fast: true,
        effort: Math.min(+t.effort || 0.25, 0.25),
        due: t.due || today,
        value: t.value || 2,
        triage: 'snabbspår',
        reviewAt: rvAt('snabb')
      },
      idag: {
        ...base,
        status: 'todo',
        due: t.due && t.due < today ? today : t.due || today,
        value: t.value || Math.max(3, d.value),
        triage: 'idag',
        reviewAt: rvAt('idag')
      },
      planera: {
        ...base,
        status: 'todo',
        due: t.due || d.due,
        value: t.value || d.value,
        triage: 'planera',
        reviewAt: rvAt('planera'),
        ...extra
      },
      delegera: {
        ...base,
        owner: 'Du',
        status: 'wait',
        value: t.value || d.value,
        waitOn: extra.waitOn || '',
        waitSince: today,
        follow: u.addWorkdays(today, 3),
        triage: 'delegera',
        reviewAt: rvAt('delegera'),
        delegated: true,
        delegatedAt: today,
        confirmed: false
      },
      slapp: {status: 'dropped', triage: 'släpp', doneAt: today}
    }[how];
    const held = how === 'planera' && M.shouldHold && M.shouldHold(map) ? ((map.held = true), (map.heldAt = today), true) : false;
    PL.update(id, map, `Triage (${how}${held ? ', magasin' : ''}): ${t.title}`);
    ui.goal('triage');
    if (quiet) return;
    if (held) {
      ui.toast('Veckan är full. Lagd i magasinet och släpps in när du blir klar med annat.', {undo: true, ms: 5000});
      return;
    }
    const nt = PL.get(id);
    ui.toast(
      how === 'planera'
        ? `Planerad till ${u.fmtL(nt.due)}, ${u.hrs(nt.effort)}`
        : {
            snabb: 'I snabbspåret – görs i dagens block för småsaker',
            akut: 'Akut – högst upp idag',
            idag: 'Planerad idag',
            delegera: 'Delegerad – påminnelse om 3 dagar',
            slapp: 'Släppt'
          }[how],
      {undo: true, actions: how === 'planera' ? [{label: 'Ändra', a: 'edit', data: {id}}] : []}
    );
  };
  PL.triage = triage;
  /* Välj person med ett klick: de man oftast delegerar till och intressenterna först */
  PL.pickPerson = title =>
    new Promise(res => {
      const cnt = {};
      PL.all('tasks').forEach(t => {
        if (t.waitOn) cnt[t.waitOn] = (cnt[t.waitOn] || 0) + 1;
      });
      PL.all('people').forEach(p => {
        cnt[p.name] = (cnt[p.name] || 0) + 0.5;
      });
      const names = Object.entries(cnt)
        .sort((a, b) => b[1] - a[1])
        .map(x => x[0])
        .slice(0, 10);
      ui.dialog({
        title,
        body: `<p class="small mut">Vem ligger bollen hos?</p>
          <div class="row sec">${names.map(n => `<button class="chip" style="min-height:40px" data-pk="${esc(n)}">${esc(n)}</button>`).join('')}</div><label>Annan person<input id="pkI"></label>`,
        onOpen: r =>
          r.addEventListener('click', e => {
            const b = e.target.closest('[data-pk]');
            if (b) {
              ui.close();
              res(b.dataset.pk);
            }
          }),
        buttons: [
          {
            label: 'Avbryt',
            act: () => {
              res(null);
            }
          },
          {
            label: 'Delegera',
            pri: 1,
            act: () => {
              const v = $('#pkI').value.trim();
              if (!v) return false;
              res(v);
            }
          }
        ]
      });
    });
  Object.assign(PL.act, {
    tri: async el => {
      const id = el.dataset.id,
        how = el.dataset.h;
      if (how === 'delegera') {
        const t0 = PL.get(id);
        const who = t0.waitOn || (t0.owner && t0.owner !== 'Du' ? t0.owner : await PL.pickPerson(`Delegera: ${t0.title}`));
        if (!who) return;
        triage(id, how, {waitOn: who});
        const t = PL.get(id);
        ui.copy(
          `Hej! Kan du ta hand om "${t.title}"${t.pid ? ` (${M.pname(t.pid)})` : ''}? Jag följer upp ${u.fmtL(t.follow)}. Svara gärna OK och när du räknar med att vara klar. Tack!`,
          'Delegerad. Förfrågan kopierad – klistra in i Teams eller e-post.'
        );
        M.saved(3, 'Delegeringstext skapad');
        return;
      }
      triage(id, how);
    },
    triConv: el => {
      const t = PL.get(el.dataset.id),
        to = el.dataset.to;
      const pid = t.pid || '';
      const map = {
        risk: ['risks', {text: t.title, pid, prob: 3, cons: 3, status: 'Öppen', owner: 'Du'}],
        note: ['notes', {title: t.title, pid, text: t.note || '', doc: 'Arbetsmaterial', cls: 'Intern'}],
        meeting: [
          'meetings',
          {title: t.title, date: u.iso(u.today()), time: '10:00', dur: 1, pids: pid ? [pid] : [], people: [], status: 'Planerat'}
        ],
        decision: ['decisions', {text: t.title, pid, date: u.iso(u.today()), doc: 'Arbetsmaterial', cls: 'Intern'}]
      }[to];
      st.commit(`Gjorde om "${t.title}" till ${to}`, S => {
        st.add(map[0], map[1]);
        S.tasks = S.tasks.filter(x => x.id !== t.id);
      });
      ui.toast('Omgjord', {undo: true});
    },
    stress: () => {
      st.commit(`Stressläge ${st.S.settings.stress ? 'av' : 'på'}`, S => (S.settings.stress = !S.settings.stress), {silent: true});
    }
  });

  PL.module({
    id: 'fanga',
    name: 'Fånga och triage',
    level: 'grund',
    desc: 'Inkorg, snabbinmatning och triage',
    views: {
      inkorg: {
        title: 'Inkorg',
        icon: 'inbox',
        count: () => PL.all('tasks').filter(t => t.status === 'inbox').length,
        render: () => {
          const S = st.S,
            inbox = PL.all('tasks')
              .filter(t => t.status === 'inbox')
              .sort((a, b) => (a.createdTs || '').localeCompare(b.createdTs || ''));
          const stress = S.settings.stress;
          const btns = t =>
            stress
              ? `<div class="tri stress"><button class="pri" data-a="tri" data-h="akut" data-id="${t.id}">Gör nu</button><button data-a="tri" data-h="planera" data-id="${t.id}">Senare</button><button data-a="tri" data-h="slapp" data-id="${t.id}">Släpp</button></div>`
              : `<div class="tri"><button class="pri" data-a="tri" data-h="akut" data-id="${t.id}" title="Gör idag, högst prioritet">Akut</button><button data-a="tri" data-h="idag" data-id="${t.id}">Idag</button><button data-a="tri" data-h="planera" data-id="${t.id}">Planera</button><button data-a="tri" data-h="delegera" data-id="${t.id}">Delegera</button><button data-a="tri" data-h="slapp" data-id="${t.id}">Släpp</button><button class="${t.effort && +t.effort <= 0.25 ? 'pri' : ''}" data-a="tri" data-h="snabb" data-id="${t.id}" title="15 minuter eller mindre">Snabbspår</button></div>
                <details class="more"><summary>Fler val</summary><div class="row small"><button class="lnk" data-a="q3" data-id="${t.id}">Hjälp mig med tre frågor</button><span class="mut">Gör om till:</span><button class="lnk" data-a="triConv" data-to="meeting" data-id="${t.id}">möte</button><button class="lnk" data-a="triConv" data-to="risk" data-id="${t.id}">risk</button><button class="lnk" data-a="triConv" data-to="decision" data-id="${t.id}">beslut</button><button class="lnk" data-a="triConv" data-to="note" data-id="${t.id}">anteckning</button></div>${PL.cards.isMany(t.note || '') ? `<div class="row small"><button class="lnk" data-a="cardSplit" data-id="${t.id}">Dela upp i flera kort</button></div>` : ''}</details>`;
          const at = inbox.findIndex(t => t.id === ui.state.triFirst); // den man klickat på tas först
          if (at > 0) inbox.unshift(inbox.splice(at, 1)[0]);
          const first = inbox[0];
          return `<div class="row sp sec">
            <div>
            <h1>Inkorg</h1>
            </div>
            <div class="row">${inbox.length > 15 ? `<button class="pri" data-a="crisis">Krisläge: sortera ${inbox.length} på några minuter</button>` : inbox.length > 1 ? '<button data-a="crisis">Snabbsortera</button>' : ''}<button data-a="stress" title="Visar bara tre stora knappar per uppgift" aria-pressed="${stress}">${stress ? 'Visa alla val' : 'Stressläge'}</button></div></div>${
              first
                ? `<section class="panel" aria-label="Triagera nästa">
                  <h2>${esc(first.title)}</h2>
                  <p class="small mut">${[first.pid ? M.pname(first.pid) : '', first.due ? `deadline ${u.fmt(first.due)}` : '', first.owner && first.owner !== 'Du' ? `@${first.owner}` : '', first.captured ? `fångad ${u.fmtTs(first.captured)}` : ''].filter(Boolean).map(esc).join(' · ')}</p>${ui.cardText(first)}${btns(first)}</section>`
                : '<section class="panel"><h2>Inkorgen är tom</h2></section>'
            }${
              inbox.length > 1
                ? `<section class="panel">
                  <h2>Sedan</h2>${inbox
                    .slice(1)
                    .map(
                      t =>
                        `<div class="item"><span></span><button class="t" data-a="triFirst" data-id="${t.id}">${esc(t.title)}</button>${ui.hasText(t) || '<span></span>'}</div>`
                    )
                    .join('')}</section>`
                : ''
            }${ui.why('<b>Akut</b> hamnar högst upp idag. <b>Idag</b> planeras in i dagens plan. <b>Planera</b> får en rimlig deadline och insats som du kan ändra. <b>Delegera</b> skriver en förfrågan och påminner dig efter tre arbetsdagar. <b>Släpp</b> tar bort utan dåligt samvete. <b>Snabbspår</b> samlar småsaker i ett block per dag.', 'Så fungerar triage')}`;
        }
      }
    },
    widgets: {
      inbox: {
        title: 'Inkorg',
        render: () => {
          const n = PL.all('tasks').filter(t => t.status === 'inbox');
          return n.length
            ? `<p><b class="bigt">${n.length}</b> att triagera</p>${n
                .slice(0, 3)
                .map(t => `<div class="small">• ${esc(t.title)}</div>`)
                .join('')}
              <p style="margin-top:8px"><a href="#inkorg">Triagera nu</a></p>`
            : '<p class="mut">Tom. Bra jobbat.</p>';
        }
      }
    },
    cmds: [
      {name: 'Fånga något nytt', key: 'N', run: () => $('#capIn').focus()},
      {name: 'Skapa flera kort från en lista', run: () => PL.act.cards()},
      {name: 'Gå till inkorgen', key: 'G I', run: () => ui.go('inkorg')},
      {name: 'Växla stressläge', run: () => PL.act.stress()}
    ]
  });

  /* ---------- Första starten: tre korta frågor, en i taget ---------- */
  const answers = {name: '', pass: ''};
  let step = 1;
  const STEPS = {
    1: () => `<h1>Välkommen</h1>
      <label>Vad heter du?<input id="oName" autocomplete="given-name" value="${esc(answers.name)}"></label>
      <button class="pri">Fortsätt</button>
      <p class="row alt"><button type="button" class="lnk" data-a="restoreFresh">Jag har en säkerhetskopia</button></p>`,
    2: () => `<h1>Välj en lösenfras</h1>
      <p class="mut">Den krypterar allt på enheten. Ingen kan återställa den åt dig.</p>
      <label>Minst 10 tecken<input id="oPass" type="password" autocomplete="new-password"></label>
      <label>En gång till<input id="oPass2" type="password" autocomplete="new-password"></label>
      <button class="pri">Fortsätt</button>
      <p class="row alt"><button type="button" class="lnk" data-a="onbSkip">Hoppa över</button></p>`,
    3: () => `<h1>Vad har du i huvudet?</h1>
      <label>En sak per rad<textarea id="oHead" placeholder="Ring leverantören på torsdag&#10;Boka styrgrupp"></textarea></label>
      <button class="pri">Skapa min plan</button>`
  };
  const finish = async head => {
    st.commit('Introduktion klar', S => {
      S.settings.me = answers.name || S.settings.me;
      S.settings.onboarded = true;
      /* Ett enda exempel, så att den som är ny har något att sortera */
      if (!S.tasks.length)
        st.add('tasks', {title: 'Example task', status: 'inbox', owner: 'Du', deps: [], cls: 'Intern', captured: u.now()});
    });
    head.forEach(line => PL.act.captureText(line, {quiet: true, always: true}));
    if (answers.pass) await st.setPass(answers.pass);
    answers.pass = '';
    step = 1;
    st.forgetUndo();
    if (navigator.storage && navigator.storage.persist) navigator.storage.persist().catch(() => {});
    ui.go('hem');
  };
  const submit = () => {
    if (step === 1) answers.name = $('#oName').value.trim();
    if (step === 2) {
      const [a, b] = [$('#oPass').value.trim(), $('#oPass2').value.trim()];
      if (a.length < 10) return ui.toast(a ? 'Lösenfrasen behöver minst 10 tecken' : 'Skriv en lösenfras, eller välj Hoppa över');
      if (a !== b) return ui.toast('Lösenfraserna är inte lika');
      answers.pass = a;
    }
    if (step === 3) return finish(PL.cards.lines($('#oHead').value));
    step++;
    ui.render();
  };
  PL.module({
    id: 'start',
    name: 'Introduktion',
    level: 'grund',
    views: {
      start: {
        title: 'Kom igång',
        hidden: true,
        render: () =>
          `<form id="onb" class="welcome" autocomplete="off"><span class="brand" aria-hidden="true"><span class="ln"><span class="hi">P</span>o</span><span class="ln"><span class="hi">L</span>aris</span></span>${STEPS[step]()}
            <p class="dots" role="img" aria-label="Steg ${step} av 3">${[1, 2, 3].map(i => `<i class="${i === step ? 'on' : ''}"></i>`).join('')}</p></form>`,
        after: () => {
          $('#onb').onsubmit = e => {
            e.preventDefault();
            submit();
          };
          const f = $('#onb input, #onb textarea');
          if (f && document.activeElement !== f) f.focus();
        }
      }
    },
    acts: {
      onbSkip: () => {
        answers.pass = '';
        step = 3;
        ui.render();
      }
    }
  });
})();

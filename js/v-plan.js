/* Planera: Idag, Vecka, Aktiviteter, fokusläge, avsluta dagen, veckostängning och sök. */
(function () {
  'use strict';
  const {u, st, model: M, ui, icon} = PL;
  const {$, $$, esc} = u;
  const COLORS = ['#2f6fe4', '#0e9f8e', '#7b8cf0', '#4fb3d9', '#5b7bd5', '#3fbfa8', '#8fa6e8', '#2a9d8f'];

  /* ---------- Åtgärder på aktiviteter ---------- */
  const done = id => {
    const t = PL.get(id);
    if (!t) return;
    PL.update(id, {status: 'done', doneAt: u.iso(u.today())}, `Klart: ${t.title}`);
    ui.goal('klar');
    ui.toast(`Klart: ${t.title}`, {undo: true});
  };
  const setStatus = async (id, s) => {
    const t = PL.get(id);
    if (s === 'doing') {
      const wip = PL.all('tasks').filter(x => x.status === 'doing').length;
      if (
        wip >= st.S.settings.wip &&
        !(await ui.confirm(
          `Du har redan ${wip} aktiviteter som pågår (gräns ${st.S.settings.wip}). Mer parallellt arbete gör allt långsammare. Starta ändå?`,
          'Starta ändå'
        ))
      )
        return;
    }
    const patch = {status: s};
    if (s === 'done') patch.doneAt = u.iso(u.today());
    if (s === 'wait') {
      patch.waitSince = u.iso(u.today());
      patch.follow = t.follow || u.addWorkdays(u.iso(u.today()), 3);
    }
    if (s === 'doing') patch.startedAt = t.startedAt || u.iso(u.today());
    PL.update(id, patch, `${M.slabel(s)}: ${t.title}`);
  };
  const nudgeText = t =>
    `Hej! Jag vill stämma av läget kring "${t.title}"${t.pid ? ` (${M.pname(t.pid)})` : ''}. Har du möjlighet att återkomma senast ${u.fmtL(u.addWorkdays(u.iso(u.today()), 2))}? Tack!`;
  Object.assign(PL.act, {
    qk: el => {
      const id = el.dataset.id,
        k = el.dataset.k,
        t = PL.get(id);
      ui.close();
      const td = u.iso(u.today());
      if (k === 'done') return done(id);
      if (k === 'split') return PL.act.cardSplit({dataset: {id}});
      if (k === 'delegate') return PL.act.tri({dataset: {id, h: 'delegera'}});
      if (k === 'fast') return PL.triage(id, 'snabb');
      const due = k === 'today' ? td : k === 'tomorrow' ? u.nextWorkday(u.plus(1)) : u.nextWorkday(u.plus(7, u.monday()));
      PL.update(
        id,
        {due, status: t.status === 'wait' || t.status === 'inbox' ? 'todo' : t.status, held: false},
        `Deadline ${u.fmtL(due)}: ${t.title}`
      );
      ui.toast(`Deadline ${u.fmtL(due)}`, {undo: true});
    },
    done: el => {
      if (el.type === 'checkbox' && !el.checked) return;
      done(el.dataset.id);
    },
    mv: el => {
      const t = PL.get(el.dataset.id);
      const i = M.BOARD.indexOf(t.status) + +el.dataset.d;
      if (i >= 0 && i < M.BOARD.length) setStatus(t.id, M.BOARD[i]);
    },
    setSt: el => setStatus(el.dataset.id, el.dataset.s),
    nudge: el => {
      const t = PL.get(el.dataset.id);
      ui.copy(nudgeText(t), 'Påminnelse kopierad – klistra in i Teams eller e-post');
      PL.update(t.id, {follow: u.addWorkdays(u.iso(u.today()), 2), nudged: (t.nudged || 0) + 1}, `Påminde om ${t.title}`);
      M.saved(3, 'Påminnelse kopierad');
    },
    noticeDone: el =>
      st.commit(
        'Klarmarkerade påminnelse',
        S => {
          const n = S.notices.find(x => x.id === el.dataset.id);
          if (n) n.done = true;
        },
        {silent: true}
      ),
    intentDone: el => PL.update(el.dataset.id, {active: false}, 'Påminnelse utförd'),
    commDone: el => PL.update(el.dataset.id, {last: u.iso(u.today())}, 'Kommunicerat'),
    focusMode: () => {
      const f = $('#focus');
      if (!f.hidden) {
        f.hidden = true;
        f.innerHTML = '';
        return;
      }
      const top = M.nextUp(3);
      f.innerHTML = `<div class="box">
        <h1>Fokus</h1>${top.map((t, i) => `<div class="f3"><b>${i + 1}</b><span class="grow">${esc(t.title)}<br><span class="small mut">${esc(M.pname(t.pid))}${t.effort ? ` · ${u.hrs(t.effort)}` : ''}</span>${t.next ? `<br><span class="small warnc">Nästa steg: ${esc(t.next)}</span>` : ''}</span><button class="sm" data-a="pauseTask" data-id="${t.id}">Pausa</button><button data-a="focusDone" data-id="${t.id}">Klar</button></div>`).join('') || '<p>Inget kvar att göra. Ta en paus.</p>'}<button class="pri" data-a="focusMode" style="margin-top:12px">Lämna fokusläget (F)</button></div>`;
      f.hidden = false;
      f.querySelector('button').focus();
    },
    focusDone: el => {
      done(el.dataset.id);
      $('#focus').hidden = true;
      PL.act.focusMode();
    },
    bulk: async el => {
      const ids = [...ui.sel];
      if (!ids.length) return;
      const k = el.dataset.k;
      if (k === 'clear') {
        ui.sel.clear();
        ui.render();
        return;
      }
      if (k === 'del') {
        if (!(await ui.confirm(`Ta bort ${ids.length} aktiviteter? Du kan ångra direkt efteråt.`, 'Ta bort', true))) return;
        st.commit(`Tog bort ${ids.length} aktiviteter`, S => {
          S.tasks = S.tasks.filter(t => !ids.includes(t.id));
          ids.forEach(id => M.unlink(S, id));
        });
        ui.sel.clear();
        ui.toast('Borttagna', {undo: true});
        return;
      }
      const patch = {};
      if (k === 'status') patch.status = $('#bkS').value;
      if (k === 'pid') patch.pid = $('#bkP').value;
      if (k === 'owner') {
        const v = await ui.prompt('Ny ansvarig', 'Ansvarig', 'Du');
        if (v === null) return;
        patch.owner = v;
      }
      st.commit(`Massändring av ${ids.length} aktiviteter`, () =>
        ids.forEach(id => {
          const t = PL.get(id);
          if (!t) return;
          if (k === 'shift') {
            const n = +$('#bkD').value || 0;
            if (t.due) t.due = u.plus(n, t.due);
          } else Object.assign(t, patch);
          if (patch.status === 'done') t.doneAt = u.iso(u.today());
          t.upd = u.now();
        })
      );
      ui.toast(`Ändrade ${ids.length} aktiviteter`, {undo: true});
      ui.goal('massändring');
    },
    selMode: () => {
      ui.selecting = !ui.selecting;
      ui.sel.clear();
      ui.render();
    },
    selAll: () => {
      const ids = ui._listIds || [];
      const all = ids.every(i => ui.sel.has(i));
      ids.forEach(i => (all ? ui.sel.delete(i) : ui.sel.add(i)));
      ui.render();
    },
    filt: el => {
      ui.state.filt = {...(ui.state.filt || {}), [el.dataset.k]: el.value};
      ui.render();
    },
    saveView: async () => {
      const name = await ui.prompt('Spara vy', 'Namn på vyn', '');
      if (!name) return;
      st.commit(`Sparade vy ${name}`, S => S.settings.savedSearches.push({id: u.uid(), name, f: {...(ui.state.filt || {})}}), {
        silent: true
      });
    },
    loadView: el => {
      const v = st.S.settings.savedSearches.find(x => x.id === el.dataset.id);
      ui.state.filt = {...v.f};
      ui.render();
    },
    delView: el =>
      st.commit('Tog bort vy', S => (S.settings.savedSearches = S.settings.savedSearches.filter(x => x.id !== el.dataset.id)), {
        silent: true
      }),
    closeDay: () => closeDay(),
    weekClose: () => weekClose(0)
  });

  /* ---------- Avsluta dagen ---------- */
  const closeDay = () => {
    const today = u.iso(u.today());
    const doneToday = PL.all('tasks').filter(t => t.doneAt === today && t.status === 'done');
    const plan = M.dayPlan();
    const left = [...new Set(plan.items.map(i => i.t))].filter(t => t.status !== 'done');
    ui.dialog({
      title: 'Avsluta dagen',
      body: `<h3>Det här blev gjort idag</h3>${doneToday.map(t => `<div class="row nw">${icon('check', 16)}${esc(t.title)}</div>`).join('') || '<p class="mut">Inget markerat klart idag. Det är okej, ibland går dagen åt till annat.</p>'}
        <h3 style="margin-top:14px">Kvar från planen</h3>${left.map(t => `<label class="row" style="color:var(--ink)"><input type="checkbox" class="cdMove" value="${t.id}" checked> Flytta till nästa arbetsdag: ${esc(t.title)}</label>`).join('') || '<p class="mut">Inget kvar.</p>'}${
          PL.all('tasks').filter(t => t.status === 'doing').length
            ? `<h3 style="margin-top:14px">Öppna loopar – nästa steg imorgon</h3>${PL.all('tasks')
                .filter(t => t.status === 'doing')
                .map(
                  t =>
                    `<label>${esc(t.title)}<input class="cdNext" data-id="${t.id}" value="${esc(t.next || '')}" placeholder="Var var jag och vad gör jag först?"></label>`
                )
                .join('')}`
            : ''
        }<label style="margin-top:14px;display:block">Töm huvudet: något du vill komma ihåg imorgon? En sak per rad hamnar i inkorgen.
        <textarea id="cdHead"></textarea></label>`,
      buttons: [
        {label: 'Avbryt'},
        {
          label: 'Avsluta dagen',
          pri: 1,
          act: () => {
            const mv = $$('.cdMove:checked').map(x => x.value);
            const nexts = $$('.cdNext').map(x => [x.dataset.id, x.value.trim()]);
            const head = PL.cards.lines($('#cdHead').value);
            const next = u.nextWorkday(u.plus(1));
            st.commit('Avslutade dagen', S => {
              mv.forEach(id => {
                const t = PL.get(id);
                if (t && (!t.due || t.due <= today)) t.due = next;
              });
              head.forEach(h => st.add('tasks', {title: h, status: 'inbox', deps: [], cls: 'Intern', captured: u.now()}));
              nexts.forEach(([id, v]) => {
                const t = PL.get(id);
                if (t && v) {
                  t.next = v;
                  t.pausedAt = u.now();
                }
              });
              S.settings.closedDays[today] = {done: doneToday.length, moved: mv.length};
            });
            ui.toast(`Bra jobbat. Vi ses ${u.fmtL(next)}.`);
          }
        }
      ]
    });
  };

  /* ---------- Veckostängning: guidat flöde, 15 minuter ---------- */
  const WSTEPS = [
    [
      'Töm inkorgen',
      () => {
        const n = PL.all('tasks').filter(t => t.status === 'inbox').length;
        return n
          ? `<p>${n} saker i inkorgen. <a href="#inkorg" data-a="weekCloseHide">Triagera dem</a> och kom tillbaka hit.</p>`
          : '<p class="okc">Inkorgen är tom.</p>';
      }
    ],
    [
      'Följ upp väntande',
      () => {
        const w = PL.all('tasks').filter(t => t.status === 'wait');
        return w.length
          ? w.map(t => ui.taskRow(t, {extra: `<button class="sm" data-a="nudge" data-id="${t.id}">Påminn</button>`})).join('')
          : '<p class="okc">Inget väntar på andra.</p>';
      }
    ],
    [
      'Uppdatera projektens hälsa',
      () =>
        PL.all('projects')
          .filter(p => p.status === 'Aktivt')
          .map(p => {
            const h = M.health(p);
            return `<div class="item"><span></span><button class="t" data-a="open" data-id="${p.id}">${esc(p.name)}</button>${ui.health(h.value)}<span class="meta">${esc(h.reasons.join(' · '))}</span></div>`;
          })
          .join('')
    ],
    [
      'Se nästa veckas plan',
      () => {
        const s = M.schedule({from: u.plus(7, u.monday())});
        return `<p>${u.num(s.hours, 1)} av ${u.num(s.usable, 1)} timmar planerade.</p>${s.overflow.length ? `<p class="warnc">${u.n(s.overflow.length, 'aktivitet', 'aktiviteter')} får inte plats.</p>` : ''}${s.days.map(d => `<div class="small"><b>${u.fmtL(d.date)}:</b> ${esc([...new Set(d.items.map(i => i.t.title))].join(', ') || '–')}</div>`).join('')}`;
      }
    ],
    [
      'Skriv veckans berättelse',
      () =>
        `<pre class="out" id="wStory">${esc(PL.comms.story())}</pre><button data-a="copyEl" data-src="#wStory" data-msg="Veckans berättelse kopierad">Kopiera</button>`
    ]
  ];
  const weekClose = i => {
    ui.dialog({
      title: `Veckostängning – steg ${i + 1} av ${WSTEPS.length}: ${WSTEPS[i][0]}`,
      wide: 1,
      body: `<div class="steps">${WSTEPS.map((s, j) => `<span class="${j <= i ? 'on' : ''}">${esc(s[0])}</span>`).join('')}</div>${WSTEPS[i][1]()}`,
      buttons: [
        ...(i > 0
          ? [
              {
                label: 'Tillbaka',
                left: 1,
                act: () => {
                  weekClose(i - 1);
                  return false;
                }
              }
            ]
          : []),
        {label: 'Stäng'},
        i < WSTEPS.length - 1
          ? {
              label: 'Nästa',
              pri: 1,
              act: () => {
                weekClose(i + 1);
                return false;
              }
            }
          : {
              label: 'Veckan är stängd',
              pri: 1,
              act: () => {
                st.commit(`Stängde vecka ${u.wk(u.today())}`, S => (S.settings.weekClosed[u.weekKey()] = u.now()));
                M.saved(20, 'Veckostängning');
                ui.toast('Veckan är stängd. Trevlig helg!');
              }
            }
      ]
    });
  };
  PL.act.weekCloseHide = () => ui.close();

  /* ---------- Widgets ---------- */
  const planHtml = () => {
    const p = M.dayPlan();
    const items = p.items;
    if (!items.length && !p.meet && !(p.fast || []).length)
      return '<p class="mut">Inget planerat. Lägg till aktiviteter eller triagera inkorgen.</p>';
    const segs =
      items
        .map(
          (it, i) =>
            `<span style="flex:${it.h};background:${COLORS[i % COLORS.length]}" title="${esc(`${it.t.title} ${it.h} h`)}">${esc(it.t.title)}</span>`
        )
        .join('') +
      (p.fastH ? `<span style="flex:${p.fastH};background:#8b7fd9">Snabbspår</span>` : '') +
      (p.meet ? `<span class="mt" style="flex:${p.meet}">Möten ${u.num(p.meet, 1)} h</span>` : '') +
      (p.buffer ? `<span class="buf" style="flex:${p.buffer}">Buffert</span>` : '') +
      (p.free > 0.2 ? `<span style="flex:${p.free};background:transparent;color:var(--mut)">Ledigt</span>` : '');
    return `${p.isToday ? '' : `<p class="infobox small">Idag är du ledig. Planen gäller ${u.fmtL(p.date)}.</p>`}
      <p class="small mut">${u.hrs(p.usable - p.free)} planerat av ${u.hrs(p.usable)}${p.meet ? ` · möten ${u.hrs(p.meet)}` : ''} · buffert ${u.hrs(p.buffer)}</p>
      <div class="plan" role="img" aria-label="Dagens plan, ${Math.round(((p.usable - p.free) / (p.usable || 1)) * 100)} procent fylld">${segs}</div>${[...new Map(items.map(i => [i.t.id, i])).values()].map(it => ui.taskRow(it.t, {extra: Math.abs(it.h - M.plannedEffort(it.t)) > 0.2 ? `<span class="small mut">${u.hrs(it.h)} idag</span>` : ''})).join('')}${
        p.fast && p.fast.length
          ? `<h3 style="margin-top:12px">Snabbspår ${u.num(p.fastH * 60, 0)} min</h3>
            <p class="small mut">Småsaker i ett block, en i taget.</p>${p.fast.map(t => ui.taskRow(t)).join('')}${p.fastOver && p.fastOver.length ? `<p class="small warnc">${p.fastOver.length} småsaker får inte plats i veckans block. Släpp eller delegera något.</p>` : ''}`
          : ''
      }`;
  };
  const remindersHtml = () => PL.remTriage();
  const loadHtml = (weeks = 6) =>
    `${M.weekLoad(weeks)
      .map(w =>
        ui.hbar(
          `v${w.wk}${w.mon === u.monday() ? ' (nu)' : ''}`,
          w.h,
          w.cap,
          `${u.num(w.h, 0)}/${u.num(w.cap, 0)} h`,
          1 - st.S.settings.buffer / 100
        )
      )
      .join('')}
      <p class="small mut">Planerat (aktiviteter med deadline och möten) mot kapacitet. Strecket visar gränsen med buffert.</p>`;
  const rowSel = t => ui.taskRow(t, {select: ui.selecting});
  PL.plan = {planHtml, loadHtml, remindersHtml, done, setStatus};

  PL.module({
    id: 'styra',
    name: 'Planering',
    level: 'grund',
    views: {
      idag: {
        title: 'Idag',
        icon: 'today',
        render: () => {
          const planned = new Set(M.dayPlan().items.map(i => i.t.id)),
            r = M.ranked().filter(t => !planned.has(t.id)),
            ms = M.maxScore();
          return `<div class="row sp sec">
            <h1>Idag</h1>
            <div class="row"><button data-a="closeDay">Avsluta dagen</button><button data-a="new" data-t="task">Ny aktivitet</button></div></div>
            <div class="g2">
            <section class="panel">
            <h2>Dagens plan</h2>${planHtml()}</section>
            <section class="panel">
            <h2>Påminnelser</h2>${remindersHtml() || '<p class="mut">Inga påminnelser.</p>'}</section></div>
            <details class="calm fold panel">
            <summary>Om du får tid över <span class="mut">${r.length}</span></summary>${ui.why('Det som inte ryms i dagens plan, rangordnat efter nytta, brådska, liten insats och hur många andra som väntar på det. Vikterna ändrar du under Inställningar.', 'Så rangordnas de')}${
              r
                .slice(0, 10)
                .map(t => ui.taskRow(t, {bar: M.score(t) / ms}))
                .join('') || ui.empty('Allt öppet ryms i dagens plan.')
            }</details>`;
        }
      },
      vecka: {
        title: 'Vecka',
        icon: 'week',
        render: () => {
          const off = +(ui.state.tab.vecka || 0);
          const from = off ? u.plus(7 * off, u.monday()) : u.iso(u.today());
          const s = M.schedule({from});
          return `<div class="row sp sec">
            <div>
            <h1>Veckoplan</h1></div>
            <div class="row"><button data-a="tab" data-k="vecka" data-v="${off - 1}" ${off <= 0 ? 'disabled' : ''}>${icon('left', 18)}Föregående</button><button data-a="tab" data-k="vecka" data-v="0">Denna</button><button data-a="tab" data-k="vecka" data-v="${off + 1}">Nästa${icon('right', 18)}</button><button data-a="weekClose">Veckostängning</button></div></div>${s.late.length ? `<div class="warnbox sec">Hinner inte före deadline: ${s.late.map(t => esc(t.title)).join(', ')}. Flytta deadline, sänk insatsen, delegera eller släpp något.</div>` : ''}
            <div class="week">${s.days
              .map((d, i) => {
                const gap = i ? u.daysBetween(s.days[i - 1].date, d.date) - 1 : 0;
                return `<div class="day${d.date === u.iso(u.today()) ? ' today' : ''}">
                  <h4><span>${u.fmtL(d.date)}</span><span class="small mut">${u.num(d.usable - d.free, 1)}/${u.num(d.usable, 1)} h</span></h4>${gap > 2 ? `<p class="small mut">Efter ${gap} lediga dagar</p>` : ''}${ui.bar((d.usable - d.free) / (d.usable || 1))}${d.meet ? `<p class="small mut" style="margin-top:6px">Möten ${u.num(d.meet, 1)} h</p>` : ''}${d.items.map(i => `<div class="card"><button class="t" data-a="edit" data-id="${i.t.id}">${esc(i.t.title)}</button><span class="small mut">${u.hrs(i.h)}${i.t.due ? ` · deadline ${u.fmt(i.t.due)}` : ''}</span></div>`).join('')}</div>`;
              })
              .join('')}</div>${
              s.overflow.length
                ? `<section class="panel" style="margin-top:14px">
                  <h2>Får inte plats</h2>${s.overflow.map(o => ui.taskRow(o.t, {extra: `<span class="small warnc">${esc(o.why)}</span>`})).join('')}</section>`
                : ''
            }
            <section class="panel" style="margin-top:14px">
            <h2>Belastning kommande veckor</h2>${loadHtml(8)}</section>`;
        }
      },
      aktiviteter: {
        title: 'Aktiviteter',
        icon: 'tasks',
        render: () => {
          const f = ui.state.filt || {};
          const q = (f.q || '').toLowerCase();
          const mode = ui.state.tab.akt || 'lista';
          const ts = PL.all('tasks').filter(
            t =>
              t.status !== 'inbox' &&
              (!f.pid || t.pid === f.pid) &&
              (!f.st || t.status === f.st) &&
              (f.st === 'done' ||
                f.st === 'dropped' ||
                mode === 'tavla' ||
                (t.status !== 'done' && t.status !== 'dropped') ||
                f.all === '1') &&
              (!f.type || t.type === f.type) &&
              (!q || `${t.title} ${t.owner || ''} ${t.waitOn || ''}`.toLowerCase().includes(q))
          );
          const rank = PL.withMemo(() => new Map(ts.map(t => [t.id, M.score(t)]))),
            score = (a, b) => rank.get(b.id) - rank.get(a.id);
          ts.sort((a, b) =>
            f.sort === 'due'
              ? (a.due || '9').localeCompare(b.due || '9')
              : f.sort === 'new'
                ? (b.createdTs || '').localeCompare(a.createdTs || '')
                : score(a, b)
          );
          ui._listIds = ts.map(t => t.id);
          const sel = ui.sel.size;
          const S = st.S;
          const filters = `<div class="row sec filters"><input type="search" placeholder="Filtrera" value="${esc(f.q || '')}" data-in="filtQ" aria-label="Filtrera aktiviteter">
            <select data-ch="filt" data-k="pid" aria-label="Projekt"><option value="">Alla projekt</option>${PL.all('projects')
              .map(p => `<option value="${p.id}"${f.pid === p.id ? ' selected' : ''}>${esc(p.name)}</option>`)
              .join('')}</select>
            <select data-ch="filt" data-k="st" aria-label="Status"><option value="">Öppna</option>${M.TSTAT.slice(1)
              .map(([k, l]) => `<option value="${k}"${f.st === k ? ' selected' : ''}>${l}</option>`)
              .join('')}</select>
            <select data-ch="filt" data-k="type" aria-label="Typ"><option value="">Alla typer</option>${S.config.types.map(x => `<option${f.type === x ? ' selected' : ''}>${esc(x)}</option>`).join('')}</select>
            <select data-ch="filt" data-k="sort" aria-label="Sortering"><option value="">Prioritet</option><option value="due"${f.sort === 'due' ? ' selected' : ''}>Deadline</option><option value="new"${f.sort === 'new' ? ' selected' : ''}>Nyast</option></select><button class="sm" data-a="saveView">Spara vy</button></div>${S.settings.savedSearches.length ? `<div class="row sec small"><span class="mut">Sparade vyer:</span>${S.settings.savedSearches.map(v => `<span class="chip"><button class="lnk" data-a="loadView" data-id="${v.id}">${esc(v.name)}</button><button class="lnk" data-a="delView" data-id="${v.id}" aria-label="Ta bort vyn ${esc(v.name)}">${icon('close', 14)}</button></span>`).join('')}</div>` : ''}`;
          const bulk = sel
            ? `<div class="panel sec row" role="region" aria-label="Massändring"><b>${sel} markerade</b>
              <select id="bkS">${M.TSTAT.slice(1)
                .map(([k, l]) => `<option value="${k}">${l}</option>`)
                .join('')}</select><button class="sm" data-a="bulk" data-k="status">Sätt status</button>
              <select id="bkP"><option value="">Inget projekt</option>${PL.all('projects')
                .map(p => `<option value="${p.id}">${esc(p.name)}</option>`)
                .join(
                  ''
                )}</select><button class="sm" data-a="bulk" data-k="pid">Flytta</button><input id="bkD" type="number" value="7" style="width:80px" aria-label="Dagar"><button class="sm" data-a="bulk" data-k="shift">Skjut deadline</button><button class="sm" data-a="bulk" data-k="owner">Ansvarig</button><button class="sm danger" data-a="bulk" data-k="del">Ta bort</button><button class="sm ghost" data-a="bulk" data-k="clear">Avmarkera</button></div>`
            : '';
          const head = `<div class="row sp sec">
            <h1>Aktiviteter</h1>
            <div class="row">
            <div class="tabs" style="margin:0;border:0"><button data-a="tab" data-k="akt" data-v="lista" class="${mode === 'lista' ? 'on' : ''}">Lista</button><button data-a="tab" data-k="akt" data-v="tavla" class="${mode === 'tavla' ? 'on' : ''}">Tavla</button></div><button class="pri" data-a="new" data-t="task">Ny aktivitet</button></div></div>`;
          if (mode === 'tavla')
            return `${head + filters}
              <div class="board">${M.BOARD.map((k, si) => {
                const c = ts.filter(t => t.status === k).slice(0, k === 'done' ? 30 : 200);
                return `<div class="col">
                  <h3>${M.slabel(k)}<span class="chip">${ts.filter(t => t.status === k).length}</span></h3>${c
                    .map(
                      t => `<div class="card"><button class="t" data-a="edit" data-id="${t.id}">${esc(t.title)}</button>
                        <div class="row small">${t.type ? `<span class="chip">${esc(t.type)}</span>` : ''}${ui.due(t)}<span class="mut">${esc(M.pname(t.pid))}</span>${ui.hasText(t)}</div>
                        <div class="row sp" style="margin-top:6px">${si > 0 ? `<button class="sm" data-a="mv" data-id="${t.id}" data-d="-1" aria-label="Flytta till ${M.slabel(M.BOARD[si - 1])}">${icon('left', 16)}</button>` : '<span></span>'}${si < 3 ? `<button class="sm" data-a="mv" data-id="${t.id}" data-d="1" aria-label="Flytta till ${M.slabel(M.BOARD[si + 1])}">${icon('right', 16)}</button>` : ''}</div></div>`
                    )
                    .join('')}</div>`;
              }).join('')}</div>`;
          return `${head + filters + bulk}
            <section class="panel">
            <div class="row sp"><span class="small mut">${u.n(ts.length, 'aktivitet', 'aktiviteter')}</span><span class="row">${ui.selecting ? '<button class="sm" data-a="selAll">Markera alla</button>' : ''}<button class="sm${ui.selecting ? ' pri' : ''}" data-a="selMode" aria-pressed="${!!ui.selecting}">${ui.selecting ? 'Klar' : 'Markera flera'}</button></span></div>
            <div id="aktList">${ts.length <= 150 ? ts.map(rowSel).join('') || ui.empty('Inga aktiviteter matchar.') : ''}</div></section>`;
        },
        after: () => {
          if ((ui._listIds || []).length > 150) ui.vlist($('#aktList'), ui._listIds.map(PL.get), rowSel, 66);
        }
      }
    },
    widgets: {
      plan: {title: 'Dagens plan', render: planHtml},
      reminders: {title: 'Påminnelser nu', render: remindersHtml},
      warn: {
        title: 'Varningar',
        render: () => {
          const w = M.warnings();
          return w.length
            ? w
                .map(
                  x =>
                    `<div class="item"><span>${ui.health(x.lvl, '')}</span><span>${esc(x.text)}</span>${x.go ? `<a class="small" href="#${x.go}">Åtgärda</a>` : ''}</div>`
                )
                .join('')
            : '';
        }
      },
      wait: {
        title: 'Bollen ligger hos andra',
        render: () => {
          const w = PL.all('tasks').filter(t => t.status === 'wait');
          return w.length
            ? w
                .map(t =>
                  ui.taskRow(t, {
                    extra: `${t.delegated && !t.confirmed ? `<button class="sm" data-a="confirmDel" data-id="${t.id}">Bekräftad</button>` : ''}<button class="sm" data-a="${t.delegated && !t.confirmed ? 'nudgeUnconf' : 'nudge'}" data-id="${t.id}">Påminn</button>`
                  })
                )
                .join('')
            : '';
        }
      },
      deliv: {
        title: 'Kommande leveranser',
        render: () => {
          const d = PL.all('deliverables')
            .filter(x => x.status !== 'Levererad' && x.status !== 'Struken' && x.due && u.dTo(x.due) <= 21)
            .sort((a, b) => a.due.localeCompare(b.due));
          return d
            .map(
              x =>
                `<div class="item"><span class="mut">${icon('deliv', 16)}</span><button class="t" data-a="edit" data-id="${x.id}">${esc(x.title)}</button><span class="${u.dTo(x.due) < 0 ? 'late' : 'mut'}">${u.fmt(x.due)}</span><span class="meta">${esc(M.pname(x.pid))}${x.mgmt ? ' · påverkar förvaltningen' : ''}</span></div>`
            )
            .join('');
        }
      },
      load: {title: 'Arbetsbelastning', render: () => loadHtml(4)},
      weekload: {title: 'Belastning 8 veckor', render: () => loadHtml(8)},
      delivered: {
        title: 'Levererat denna vecka',
        render: () => {
          const mon = u.monday();
          const d = PL.all('tasks').filter(t => t.status === 'done' && t.doneAt >= mon);
          return d.length
            ? `<p><b class="big">${d.length}</b> klara, ${u.num(
                u.sum(d, t => +t.effort || 0),
                1
              )} timmar</p>${d
                .slice(0, 8)
                .map(t => `<div class="small">${esc(t.title)}</div>`)
                .join('')}`
            : '<p class="mut">Veckan har just börjat.</p>';
        }
      },
      saved: {
        title: 'Tid sparad',
        render: () => {
          const k = u.weekKey();
          const m = st.S.metrics.saved[k] || {min: 0, items: {}};
          const tot = u.sum(Object.values(st.S.metrics.saved), x => x.min);
          return `<p><b class="big">${u.num(m.min / 60, 1)} h</b> denna vecka · ${u.num(tot / 60, 1)} h totalt</p>${Object.entries(m.items)
            .map(([k2, v]) => `<div class="small mut">${esc(k2)}: ${v}</div>`)
            .join('')}
            <p class="small mut">Uppskattat från automatiserade moment.</p>`;
        }
      }
    },
    acts: {
      wsPick: el => st.commit('Bytte arbetsyta', S => (S.settings.ws = el.value), {silent: true}),
      filtQ: u.debounce(el => {
        ui.state.filt = {...(ui.state.filt || {}), q: el.value};
        ui.render();
      }, 200)
    },
    cmds: [
      {name: 'Ny aktivitet', run: () => ui.newObj('task')},
      {name: 'Idag', key: 'G D', run: () => ui.go('idag')},
      {name: 'Veckoplan', key: 'G V', run: () => ui.go('vecka')},
      {name: 'Fokusläge', key: 'F', run: () => PL.act.focusMode()},
      {name: 'Avsluta dagen', run: closeDay},
      {name: 'Veckostängning', run: () => weekClose(0)},
      {name: 'Aktiviteter', key: 'G A', run: () => ui.go('aktiviteter')},
      {name: 'Ångra', key: 'Ctrl+Z', run: () => PL.act.undo()}
    ]
  });

  /* Sidopanel: sekundär information bredvid huvudytan */
  PL.sidePanel = () => {
    const inbox = PL.all('tasks').filter(t => t.status === 'inbox').length;
    const today = u.iso(u.today());
    const ms = PL.all('meetings')
      .filter(m => m.date === today && m.status !== 'Inställt')
      .sort((a, b) => (a.time || '').localeCompare(b.time || ''));
    return `<section class="panel">
      <h2>Påminnelser</h2>${remindersHtml() || '<p class="small mut">Inga just nu.</p>'}</section>${
        ms.length
          ? `<section class="panel">
            <h2>Möten idag</h2>${ms.map(m => `<div class="small"><b>${esc(m.time || '')}</b> <a href="#mote-${m.id}">${esc(m.title)}</a></div>`).join('')}</section>`
          : ''
      }${inbox ? `<section class="panel"><a href="#inkorg"><b>${inbox}</b> i inkorgen att triagera</a></section>` : ''}`;
  };

  /* Global sökning med filter och sparade sökningar */
  const TYPES = () => Object.entries(M.T).map(([k, t]) => [k, t.label]);
  PL.module({
    id: 'sok',
    name: 'Sök',
    level: 'grund',
    views: {
      sok: {
        title: 'Sök',
        icon: 'search',
        render: () => {
          const q = ui.state.tab.sq || '',
            ty = (ui.state.tab.st || '').split(',').filter(Boolean);
          const res = ui.search(q, ty);
          const g = u.groupBy(res, r => r.tk);
          const saved = st.S.settings.globalSearches || [];
          return `<h1 class="sec">Sök</h1><input data-in="sokQ" value="${esc(q)}" placeholder="Sök i allt: aktiviteter, projekt, personer, beslut, ändringar…" aria-label="Sök" class="sec">
            <div class="row sec">${TYPES()
              .map(
                ([k, l]) =>
                  `<button class="chip${ty.includes(k) ? ' acc' : ''}" data-a="sokT" data-k="${k}" aria-pressed="${ty.includes(k)}">${esc(l)}</button>`
              )
              .join(
                ''
              )}${q ? '<button class="sm" data-a="sokSave">Spara sökning</button>' : ''}</div>${saved.length ? `<div class="row sec small"><span class="mut">Sparade:</span>${saved.map(s => `<span class="chip"><button class="lnk" data-a="sokLoad" data-id="${s.id}">${esc(s.name)}</button><button class="lnk" data-a="sokDel" data-id="${s.id}" aria-label="Ta bort sökningen ${esc(s.name)}">${icon('close', 14)}</button></span>`).join('')}</div>` : ''}${
              q
                ? res.length
                  ? Object.entries(g)
                      .map(
                        ([tk, list]) =>
                          `<section class="panel">
                            <h2>${esc(M.T[tk].label)} <span class="small mut">${list.length}</span></h2>${list
                              .slice(0, 50)
                              .map(r =>
                                tk === 'task'
                                  ? ui.taskRow(r.o)
                                  : `<div class="item"><span></span>${ui.link(r.o)}<span class="small mut">${esc(M.pname(r.o.pid) || '')}</span></div>`
                              )
                              .join('')}</section>`
                      )
                      .join('')
                  : ui.empty('Inga träffar.')
                : '<p class="mut">Skriv minst ett ord. Alla ord måste finnas med.</p>'
            }`;
        }
      }
    },
    acts: {
      sokQ: u.debounce(el => {
        ui.state.tab.sq = el.value;
        ui.render();
      }, 180),
      sokT: el => {
        const ty = new Set((ui.state.tab.st || '').split(',').filter(Boolean));
        ty.has(el.dataset.k) ? ty.delete(el.dataset.k) : ty.add(el.dataset.k);
        ui.state.tab.st = [...ty].join(',');
        ui.render();
      },
      sokSave: async () => {
        const n = await ui.prompt('Spara sökning', 'Namn', ui.state.tab.sq);
        if (!n) return;
        st.commit(
          'Sparade sökning',
          S => {
            S.settings.globalSearches = S.settings.globalSearches || [];
            S.settings.globalSearches.push({id: u.uid(), name: n, q: ui.state.tab.sq, t: ui.state.tab.st || ''});
          },
          {silent: true}
        );
      },
      sokLoad: el => {
        const s = st.S.settings.globalSearches.find(x => x.id === el.dataset.id);
        ui.state.tab.sq = s.q;
        ui.state.tab.st = s.t;
        ui.render();
      },
      sokDel: el =>
        st.commit('Tog bort sökning', S => (S.settings.globalSearches = S.settings.globalSearches.filter(x => x.id !== el.dataset.id)), {
          silent: true
        })
    },
    cmds: [{name: 'Sök i allt', run: () => ui.go('sok')}]
  });
})();

/* PoLaris gränssnitt: skal, navigering, dialoger, formulär, sök, genvägar och arbetsytor. */
(function () {
  'use strict';
  const {u, st, model: M, icon} = PL;
  const {$, $$, esc} = u;
  const ui = (PL.ui = {});

  /* ---------- Tema och utseende ---------- */
  ui.applyLook = () => {
    const s = st.S ? st.S.settings : null, // låst: behåll utseendet från look.js
      h = document.documentElement;
    if (s)
      h.className = [`t-${s.theme}`, `d-${s.density}`, s.big ? 'big' : '', s.motion === false ? 'nomotion' : ''].filter(Boolean).join(' ');
    if (s)
      try {
        localStorage.setItem('polaris-look', h.className); // bara utseende, så att nästa start får rätt färg direkt
      } catch (e) {
        /* lagringen är avstängd: standardutseendet används vid start */
      }
    $('meta[name=theme-color]').content = getComputedStyle(document.body).backgroundColor;
  };

  /* ---------- Små renderare ---------- */
  ui.health = (v, txt) =>
    `<span class="st ${v}"><i aria-hidden="true"></i>${txt === '' ? `<span class="sr">${M.HEALTH[v]}</span>` : esc(txt || M.HEALTH[v])}</span>`;
  ui.bar = (pct, cls = '') =>
    `<div class="bar ${cls}" role="img" aria-label="${Math.round(pct * 100)} procent"><i style="width:${Math.round(u.clamp(pct, 0, 1) * 100)}%"></i></div>`;
  ui.hbar = (label, v, max, txt, mark) =>
    `<div class="hbar"><span>${esc(label)}</span><span class="tr"><i class="${v > max ? 'over' : ''}" style="width:${Math.round(u.clamp(v / (Math.max(max, v) || 1), 0, 1) * 100)}%"></i>${mark ? `<b style="left:${Math.round(u.clamp(mark, 0, 1) * 100)}%"></b>` : ''}</span><span class="right">${esc(txt)}</span></div>`;
  ui.link = (o, txt) => (o ? `<button class="lnk" data-a="open" data-id="${esc(o.id)}">${esc(txt || M.titleOf(o))}</button>` : '');
  ui.ai = o =>
    o && o.ai && !o.ai.approved ? ` <span class="chip tag-ai" title="Skapad med ${esc(o.ai.model)}, ej granskad">AI – granska</span>` : '';
  ui.cls = o =>
    o && o.secret
      ? ' <span class="chip" title="Sekretessmarkerad">Sekretess</span>'
      : o && o.cls === 'Känslig'
        ? ' <span class="chip">Känslig</span>'
        : '';
  /* Förklaringar som bara den nyfikne behöver ligger bakom "Så räknas det" */
  ui.why = (txt, label = 'Så räknas det') => `<details class="why"><summary>${esc(label)}</summary><p>${txt}</p></details>`;
  ui.empty = (txt, act) => `<p class="empty">${esc(txt)}${act ? ` ${act}` : ''}</p>`;
  ui.due = t => {
    if (!t.due) return '';
    const d = u.dTo(t.due);
    return `<span class="${d < 0 && M.isActive(t) ? 'late' : 'mut'}">${d < 0 && M.isActive(t) ? `${u.n(-d, 'dag', 'dagar')} sen` : u.rel(t.due) === 'idag' || u.rel(t.due) === 'imorgon' ? u.rel(t.due) : u.fmt(t.due)}</span>`;
  };
  ui.linkify = txt =>
    esc(txt)
      .replace(/(^|\s)([#@])([\wåäöÅÄÖ-]{2,})/g, (m, s, sig, w) => {
        const o = sig === '#' ? M.findProj(w) : M.findPerson(w);
        return o ? `${s}<button class="lnk" data-a="open" data-id="${o.id}">${sig}${esc(w)}</button>` : m;
      })
      .replace(/\n/g, '<br>');
  /* Aktivitetsrad, används överallt */
  const cutText = (s, n) => (s.length > n ? `${s.slice(0, n - 1).trimEnd()}…` : s);
  ui.cutText = cutText;
  /* Kortet har mer text än rubriken */
  ui.hasText = t =>
    t.note
      ? `<span class="mut hastext" title="${esc(cutText(t.note, 160))}">${icon('text', 14)}<span class="sr">har text</span></span>`
      : '';
  ui.taskRow = (t, o = {}) => {
    const p = t.pid ? PL.get(t.pid) : null;
    const blk = M.blocked(t);
    const meta = [
      o.why ? `<span class="warnc">${esc(o.why)}</span>` : '',
      p ? esc(p.name) : '',
      t.effort ? u.hrs(M.plannedEffort(t)) : '',
      t.owner && t.owner !== 'Du' ? `@${esc(t.owner)}` : '',
      t.waitOn
        ? `hos ${esc(t.waitOn)}${t.delegated && t.status === 'wait' ? (t.confirmed ? ` (bekräftad${t.promise ? ` till ${u.fmt(t.promise)}` : ''})` : ' <span class="warnc">(obekräftad)</span>') : ''}`
        : '',
      t.fast ? 'snabbspår' : '',
      t.held ? '<span class="warnc">i magasinet, planeras när det finns plats</span>' : '',
      blk ? `efter ”${esc(cutText(M.titleOf(M.blockers(t)[0]), 38))}”` : '',
      ui.hasText(t),
      t.recur ? `<span title="Återkommer">${icon('repeat', 13)}<span class="sr">återkommer</span></span>` : ''
    ]
      .filter(Boolean)
      .join(' · ');
    const lead = o.select
      ? `<input type="checkbox" class="ck" data-sel="${t.id}" aria-label="Markera ${esc(t.title)}"${ui.sel.has(t.id) ? ' checked' : ''}>`
      : t.status === 'done'
        ? `<span class="okc">${icon('check', 18)}<span class="sr">Klar</span></span>`
        : `<input type="checkbox" class="ck" data-a="done" data-id="${t.id}" aria-label="Markera klar: ${esc(t.title)}">`;
    return `<div class="item${ui.sel.has(t.id) ? ' sel' : ''}">${lead}<button class="t" data-a="edit" data-id="${t.id}">${esc(t.title)}</button><span class="row nw">${ui.due(t)}${o.extra || ''}</span><span class="meta">${t.next && t.status === 'doing' ? `<b class="warnc">Nästa steg: ${esc(t.next)}</b><br>` : ''}${meta}${ui.ai(t)}${ui.cls(t)}${t.status === 'doing' && !o.select ? ` <button class="lnk" data-a="pauseTask" data-id="${t.id}">Pausa</button>` : ''}</span>${o.bar !== undefined ? `<div style="grid-column:2/-1">${ui.bar(o.bar)}</div>` : ''}</div>`;
  };
  ui.sel = new Set();

  /* ---------- Navigering ---------- */
  ui.NAV = [
    // Alla vyer, grupperade. Det som visas direkt i menyn styrs av settings.pins, resten ligger under Fler.
    ['Nu', ['hem', 'inkorg', 'idag', 'vecka']],
    ['Arbete', ['portfolj', 'aktiviteter', 'moten', 'rapporter', 'itsm', 'omvardera', 'analys']],
    ['Samarbete', ['intressenter', 'lovat', 'beslut', 'anteckningar', 'sok', 'tips']]
  ];
  ui.PINS = ['hem', 'inkorg', 'idag', 'vecka', 'portfolj', 'aktiviteter', 'moten', 'rapporter'];
  ui.SYSTEM = ['installningar', 'integrationer', 'ai', 'data', 'sakerhet', 'diagnostik'];
  ui.state = {view: 'hem', id: '', tab: {}};
  ui.parse = () => {
    let h;
    try {
      h = decodeURIComponent(location.hash.slice(1));
    } catch (e) {
      h = '';
    }
    const i = h.indexOf('-');
    return i > 0 ? {view: h.slice(0, i), id: h.slice(i + 1)} : {view: h, id: ''};
  };
  ui.go = (view, id) => {
    const h = `#${view}${id ? `-${id}` : ''}`;
    if (location.hash === h) ui.render();
    else location.hash = h;
  };
  ui.visible = v => {
    const d = PL.views[v];
    if (!d || d.hidden) return false;
    const mod = PL.mods[d.mod],
      s = st.S.settings;
    if (s.modules[d.mod] === false) return false;
    return !(mod && mod.level === 'avancerad' && s.level !== 'avancerad' && s.modules[d.mod] !== true);
  };
  const navLink = (v, cls = '') => {
    const d = PL.views[v],
      cur = PL.views[ui.state.view] || {},
      on = v === ui.state.view || v === cur.parent,
      n = d.count ? d.count() : 0;
    return `<a href="#${v}" class="${cls}${on ? ' on' : ''}"${on ? ' aria-current="page"' : ''} title="${esc(d.title)}">${icon(d.icon)}<span class="nl">${esc(d.nav || d.title)}</span>${n ? `<span class="n">${n}<span class="sr"> att hantera</span></span>` : ''}</a>`;
  };
  ui.nav = () => {
    const system = ui.SYSTEM.includes(ui.state.view),
      inbox = PL.views.inkorg.count();
    const all = ui.NAV.flatMap(g => g[1]).filter(ui.visible),
      pins = all.filter(v => (st.S.settings.pins || ui.PINS).includes(v)),
      more = all.filter(v => !pins.includes(v)),
      cur = PL.views[ui.state.view] || {},
      inMore = more.includes(ui.state.view) || more.includes(cur.parent),
      open = st.S.local.navOpen || inMore;
    $('#side').innerHTML = `<div class="ng">${pins.map(v => navLink(v)).join('')}</div>${
      more.length
        ? `<div class="ng"><button class="navmore" data-a="navMore" aria-expanded="${!!open}">${icon(open ? 'up' : 'down')}<span class="nl">${open ? 'Färre' : 'Fler'}</span></button>${open ? more.map(v => navLink(v)).join('') : ''}</div>`
        : ''
    }
      <div class="ng end"><a href="#installningar" class="${system ? 'on' : ''}"${system ? ' aria-current="page"' : ''} title="Inställningar">${icon('settings')}<span class="nl">Inställningar</span></a></div>`;
    $('#subnav').innerHTML = system
      ? ui.SYSTEM.filter(ui.visible)
          .map(v => navLink(v))
          .join('')
      : '';
    $('#subnav').hidden = !system;
    $$('#mbar a').forEach(a => {
      const v = a.hash.slice(1),
        on = v === ui.state.view || (v === 'meny' && !['hem', 'inkorg', 'idag'].includes(ui.state.view));
      a.classList.toggle('on', on);
      on ? a.setAttribute('aria-current', 'page') : a.removeAttribute('aria-current');
    });
    $('#mInbox').textContent = inbox || '';
    $('#mInbox').hidden = !inbox;
    $('#bUndo').disabled = !st.canUndo();
    $('#bUndo').title = st.canUndo() ? `Ångra: ${st.undoLabel()} (Ctrl+Z)` : 'Inget att ångra';
    $('#bLock').hidden = !st.encrypted();
  };
  PL.act.navMore = () => {
    st.S.local.navOpen = $('.navmore').getAttribute('aria-expanded') !== 'true';
    st.touch();
    ui.nav();
    $('.navmore').focus();
  };
  ui.crumbs = list => {
    $('#crumbs').innerHTML =
      list && list.length > 1
        ? list
            .map((c, i) =>
              i < list.length - 1
                ? `<a href="#${c[1]}">${esc(c[0])}</a>${icon('right', 14)}`
                : `<span aria-current="location">${esc(c[0])}</span>`
            )
            .join('')
        : '';
  };
  PL.banners = [];

  /* Sidan ritas om efter varje ändring. Fokus, markör, utfällda delar och rullning ska då stå kvar där användaren var. */
  const signature = el =>
    el.id
      ? `#${CSS.escape(el.id)}`
      : el.tagName.toLowerCase() +
        Object.entries(el.dataset)
          .map(([k, v]) => `[data-${k.replace(/[A-Z]/g, c => `-${c.toLowerCase()}`)}="${CSS.escape(v)}"]`)
          .join('');
  const remember = main => {
    const el = document.activeElement,
      open = $$('details[open] > summary', main).map(s => s.textContent);
    let focus = null;
    if (el && main.contains(el) && el !== main) {
      const kind = el.tagName.toLowerCase() + (el.dataset.a ? `[data-a="${CSS.escape(el.dataset.a)}"]` : '');
      let range = null;
      try {
        range = [el.selectionStart, el.selectionEnd];
      } catch (e) {
        /* fältet saknar markör */
      }
      focus = {sig: signature(el), kind, at: $$(kind, main).indexOf(el), range};
    }
    return () => {
      $$('details > summary', main).forEach(s => {
        if (open.includes(s.textContent)) s.parentElement.open = true;
      });
      if (!focus) return;
      const same = $$(focus.kind, main); // samma knapp, annars den som tog dess plats i listan
      const next = $(focus.sig, main) || same[Math.min(focus.at, same.length - 1)] || main;
      next.focus({preventScroll: true});
      if (focus.range && focus.range[0] !== null && next.setSelectionRange)
        try {
          next.setSelectionRange(...focus.range);
        } catch (e) {
          /* fältet saknar markör */
        }
    };
  };
  ui.render = () => {
    if (!st.S || st.locked || st.sandbox()) return;
    const t0 = performance.now(),
      S = st.S;
    const {id} = ui.parse();
    let {view} = ui.parse();
    if (!PL.views[view]) view = PL.views[S.settings.start] ? S.settings.start : 'hem';
    if (!S.settings.onboarded && view !== 'start') view = 'start';
    const v = PL.views[view],
      main = $('#main'),
      restore = ui._focusMain ? null : remember(main);
    ui.state.view = view;
    ui.state.id = id;
    document.body.classList.toggle('onb', view === 'start');
    document.body.dataset.view = view;
    if (!v.parent && view !== 'start' && view !== 'meny') S.local.recent = [view, ...S.local.recent.filter(x => x !== view)].slice(0, 8);
    S.metrics.used[v.mod] = u.iso(u.today());
    PL.withMemo(() => {
      let html;
      try {
        html = v.render(id);
      } catch (e) {
        console.error(e);
        html = `<div class="warnbox">Vyn kunde inte visas: ${esc(e.message)}</div>`;
      }
      const side = S.settings.side && innerWidth >= 1400 && !['hem', 'start', 'idag', 'meny'].includes(view);
      main.innerHTML = side
        ? `<div class="withside"><div>${html}</div><aside class="side" aria-label="Sidopanel">${PL.sidePanel()}</aside></div>`
        : html;
      $$('.tabs button', main).forEach(b => b.setAttribute('aria-pressed', b.classList.contains('on')));
      ui.crumbs(v.crumbs && v.crumbs(id));
      ui.nav();
      $('#banners').innerHTML = PL.banners
        .map(f => {
          try {
            return f();
          } catch (e) {
            console.error(e);
            return '';
          }
        })
        .join('');
    });
    document.title = `${v.title} – PoLaris`;
    if (v.after)
      try {
        v.after(id);
      } catch (e) {
        console.error(e);
      }
    S.metrics.perf[view] = Math.round((performance.now() - t0) * 10) / 10;
    if (ui._focusMain) {
      main.focus({preventScroll: true});
      ui._focusMain = false;
    } else if (restore) restore();
    PL.bus.emit('rendered');
  };
  PL.bus.on('render', () => ui.render());
  addEventListener('hashchange', () => {
    if (PL.incoming && PL.incoming()) return;
    ui._focusMain = true;
    window.scrollTo(0, 0);
    ui.render();
  });

  /* ---------- Notis ----------
   Ligger kvar så länge man pekar på den eller har fokus i den, så att knapparna hinner användas. */
  const toast = $('#toast');
  let toastTimer = 0;
  const hideToast = ms => {
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => {
      if (toast.matches(':hover') || toast.contains(document.activeElement)) hideToast(1500);
      else toast.classList.remove('on');
    }, ms);
  };
  ui.toast = (msg, opt = {}) => {
    /* En öppen dialog täcker allt utanför den, så meddelandet flyttar in i dialogen och ut igen när den stängs */
    ($$('dialog[open]').pop() || document.body).append(toast);
    const btn = (label, a, data = {}) =>
      `<button class="sm ghost" data-a="${a}"${Object.entries(data)
        .map(([k, v]) => ` data-${k}="${esc(v)}"`)
        .join('')}>${esc(label)}</button>`;
    const buttons = (opt.actions || []).map(a => btn(a.label, a.a, a.data)).join('') + (opt.undo ? btn('Ångra', 'undo') : '');
    toast.innerHTML = `<span>${esc(msg)}</span>${buttons ? `<span class="row">${buttons}</span>` : ''}`;
    toast.classList.add('on');
    hideToast(opt.ms || (buttons ? 7000 : 3500));
  };
  $$('dialog').forEach(d => d.addEventListener('close', () => d.contains(toast) && document.body.append(toast)));
  toast.addEventListener('click', e => {
    if (e.target.closest('button')) toast.classList.remove('on');
  });

  /* ---------- Dialog ----------
   ui.dialog är sidans dialog. ui.confirm och ui.prompt öppnas ovanpå, så att det man höll på med ligger kvar. */
  const dlg = $('#dlg'),
    ask = $('#ask');
  let guard = null;
  const drawButtons = (host, buttons, done) => {
    host.innerHTML = buttons
      .map(
        (b, i) =>
          `<button type="button" data-di="${i}" class="${[b.pri ? 'pri' : '', b.danger ? 'danger' : '', b.left ? 'left' : ''].join(' ').trim()}">${esc(b.label)}</button>`
      )
      .join('');
    $$('[data-di]', host).forEach(
      el =>
        (el.onclick = async () => {
          const b = buttons[+el.dataset.di];
          if (host.dataset.busy) return; // dubbelklick ska inte spara två gånger
          host.dataset.busy = '1';
          try {
            if (b.act && (await b.act()) === false) return;
          } finally {
            delete host.dataset.busy;
          }
          done();
        })
    );
  };
  ui.dialog = ({title, body, buttons = [], wide, onOpen, dirty}) => {
    $('#dlgT').textContent = title;
    const host = $('#dlgB').cloneNode(false); // ny yta varje gång, så att förra dialogens lyssnare försvinner
    host.innerHTML = body;
    $('#dlgB').replaceWith(host);
    dlg.classList.toggle('wide', !!wide);
    let typed = false;
    guard = dirty || (() => typed);
    $('#dlgB').oninput = e => (typed = typed || e.target.tagName === 'TEXTAREA');
    const mine = (ui._dlgNo = (ui._dlgNo || 0) + 1);
    drawButtons($('#dlgF'), buttons, () => {
      if (ui._dlgNo === mine) ui.close();
    }); // en knapp kan ha öppnat nästa dialog
    if (!dlg.open) dlg.showModal();
    $('#dlgB').scrollTop = 0;
    if (onOpen) onOpen($('#dlgB'));
    /* På pekskärm skulle fokus i ett fält dra upp tangentbordet över det man vill läsa */
    const field = $('#dlgB input:not([type=hidden]):not([type=checkbox]):not([type=radio]),#dlgB select,#dlgB textarea');
    const target = field && (!field.value || !matchMedia('(pointer: coarse)').matches) ? field : $('#dlgX');
    target.focus({preventScroll: true});
  };
  /* Enter i ett textfält sparar, som i de flesta formulär. I flerradiga fält krävs Ctrl+Enter. */
  dlg.addEventListener('keydown', e => {
    if (e.key !== 'Enter' || e.isComposing || e.defaultPrevented) return;
    const plain = e.target.matches('input:not([type=checkbox]):not([type=file])');
    if (!(e.ctrlKey || e.metaKey) && !plain) return;
    const ok = $('#dlgF .pri');
    if (!ok) return;
    e.preventDefault();
    ok.click();
  });
  ui.close = () => {
    guard = null;
    if (dlg.open) dlg.close();
  };
  const tryClose = async () => {
    if (
      !guard ||
      !guard() ||
      (await ui.confirm('Du har ändringar som inte är sparade. Vill du kasta dem?', 'Kasta', true, 'Fortsätt redigera'))
    )
      ui.close();
  };
  $('#dlgX').onclick = tryClose;
  dlg.addEventListener('cancel', e => {
    e.preventDefault();
    tryClose();
  });
  const askDialog = ({title, body, buttons, read}) =>
    new Promise(res => {
      let out = null;
      $('#askT').textContent = title;
      $('#askB').innerHTML = body;
      drawButtons(
        $('#askF'),
        buttons.map(b => ({
          ...b,
          act: () => {
            if (!b.ok) return;
            const v = 'value' in b ? b.value : read();
            if (v === undefined) return false;
            out = v;
          }
        })),
        () => {
          ask.close();
          ask.onclose();
        }
      );
      ask.onclose = () => {
        if (ask.open || !ask.onclose) return; // stängningen av en tidigare fråga
        ask.onclose = null;
        $('#askB').innerHTML = '';
        res(out);
      };
      ask.showModal();
      const f = $('#askB input') || $('#askF .pri') || $('#askF button');
      f.focus();
      if (f.select) f.select();
      $('#askB').onkeydown = e => {
        if (e.key === 'Enter' && e.target.tagName === 'INPUT') {
          e.preventDefault();
          $(`#askF [data-di="${buttons.findIndex(b => b.ok)}"]`).click();
        }
      };
    });
  ui.confirm = async (text, ok = 'Ja', danger, no = 'Avbryt') =>
    (await askDialog({
      title: 'Bekräfta',
      body: `<p>${esc(text)}</p>`,
      read: () => true,
      buttons: [{label: no}, {label: ok, ok: 1, pri: !danger, danger}]
    })) === true;
  /* Välj ett av flera alternativ. Avbryt ger null. */
  ui.choose = (text, options) =>
    askDialog({
      title: 'Vad vill du göra?',
      body: `<p>${esc(text)}</p>`,
      buttons: [{label: 'Avbryt', left: 1}, ...options.map((o, i) => ({...o, ok: 1, pri: !o.danger && !i}))]
    });
  /* Något som inte går att få tillbaka: skriv ordet för att bekräfta */
  ui.confirmWord = async (text, word) =>
    (await askDialog({
      title: 'Bekräfta',
      body: `<p>${esc(text)}</p><label>Skriv ${word} för att fortsätta<input autocomplete="off"></label>`,
      read: () => ($('#askB input').value.trim().toUpperCase() === word ? true : void ui.toast(`Skriv ${word}`)),
      buttons: [{label: 'Avbryt'}, {label: 'Fortsätt', ok: 1, danger: 1}]
    })) === true;
  ui.unsaved = () => !!(dlg.open && guard && guard());
  ui.prompt = (title, label, val = '') =>
    askDialog({
      title,
      body: `<label>${esc(label)}<input value="${esc(val)}"></label>`,
      read: () => $('#askB input').value,
      buttons: [{label: 'Avbryt'}, {label: 'OK', ok: 1, pri: 1}]
    });
  /* Lösenfras: dold inmatning. repeat kräver att den skrivs två gånger. */
  ui.askPass = (title, label, {repeat, note} = {}) =>
    askDialog({
      title,
      body: `${note ? `<p class="small mut">${esc(note)}</p>` : ''}<label>${esc(label)}<input type="password" autocomplete="${repeat ? 'new-password' : 'current-password'}"></label>${repeat ? '<label>Upprepa<input type="password" autocomplete="new-password"></label>' : ''}`,
      read: () => {
        const [a, b] = $$('#askB input').map(x => x.value);
        if (!a) {
          ui.toast('Skriv lösenfrasen');
          return undefined;
        }
        if (repeat && a.length < 10) {
          ui.toast('Lösenfrasen behöver minst 10 tecken');
          return undefined;
        }
        if (repeat && a !== b) {
          ui.toast('Lösenfraserna är inte lika');
          return undefined;
        }
        return a;
      },
      buttons: [{label: 'Avbryt'}, {label: 'OK', ok: 1, pri: 1}]
    });
  /* Stänger allt som ligger ovanpå sidan. Används när appen låses. */
  ui.closeAll = () => {
    guard = null;
    [dlg, ask, $('#pal')].forEach(d => {
      if (d.open) d.close();
    });
    [
      '#dlgB',
      '#dlgF',
      '#askB',
      '#palL',
      '#main',
      '#side',
      '#subnav',
      '#banners',
      '#crumbs',
      '#capPrev',
      '#tip',
      '#toast',
      '#focus',
      '#crisis'
    ].forEach(s => {
      const el = $(s);
      if (el) el.innerHTML = '';
    });
    ['#focus', '#crisis'].forEach(s => {
      if ($(s)) $(s).hidden = true;
    });
    toast.classList.remove('on');
    $('#capIn').value = '';
    $('#palIn').value = '';
    document.title = 'PoLaris';
  };

  /* ---------- Generiska formulär från typspecifikationen ---------- */
  ui.field = (f, o) => {
    const v = f.custom ? ((o.cf || {})[f.k] ?? '') : (o[f.k] ?? '');
    const id = `f_${f.k}`;
    const optsOf = () => (typeof f.o === 'function' ? f.o(o) : f.o).map(x => (Array.isArray(x) ? x : [x, x]));
    let inp;
    if (f.t === 'sel')
      inp = `<select id="${id}">${optsOf()
        .map(([val, lab]) => `<option value="${esc(val)}"${String(val) === String(v) ? ' selected' : ''}>${esc(lab)}</option>`)
        .join('')}</select>`;
    else if (f.t === 'area') inp = `<textarea id="${id}" class="grow" data-pnr="1">${esc(v)}</textarea>`;
    else if (f.t === 'bool') inp = `<span class="row"><input type="checkbox" id="${id}"${v ? ' checked' : ''}> Ja</span>`;
    else if (f.t === 'multi') {
      const ov = optsOf();
      inp = ov.length
        ? `<div class="chk" id="${id}" style="max-height:180px;overflow:auto;border:1px solid var(--line);border-radius:10px;padding:4px 10px">${ov.map(([val, lab]) => `<label><input type="checkbox" value="${esc(val)}"${(v || []).includes(val) ? ' checked' : ''}>${esc(lab)}</label>`).join('')}</div>`
        : '<p class="small mut">Inget att välja ännu.</p>';
    } else
      inp = `<input id="${id}" type="${f.t === 'date' ? 'date' : f.t === 'time' ? 'time' : 'text'}" value="${esc(f.t === 'num' ? u.numText(v) : v)}"${f.t === 'num' ? ' inputmode="decimal" autocomplete="off"' : ''}${f.t === 'text' ? ' data-pnr="1"' : ''}>`;
    return `<label class="${f.full ? 'full' : ''}"${(f.adv && st.S.settings.level !== 'avancerad') || (o._new && f.more) ? ' data-adv="1"' : ''}>${esc(f.l)}${inp}</label>`;
  };
  ui.readForm = (fields, o) => {
    const out = {cf: {...(o.cf || {})}};
    fields.forEach(f => {
      const el = $(`#f_${f.k}`);
      if (!el) return;
      let v;
      if (f.t === 'multi') v = $$('input:checked', el).map(x => x.value);
      else if (f.t === 'bool') v = el.checked;
      else if (f.t === 'num') v = u.parseHours(el.value);
      else v = el.value;
      if (f.k === 'value' || f.k === 'prob' || f.k === 'cons') v = +v;
      if (f.custom) out.cf[f.k] = v;
      else out[f.k] = v;
    });
    return out;
  };
  ui.pnrCheck = root => {
    const hits = $$('[data-pnr]', root).flatMap(el => M.findPnr(el.value));
    let w = $('#pnrW', root);
    if (hits.length) {
      if (!w) {
        w = document.createElement('div');
        w.id = 'pnrW';
        w.className = 'warnbox full';
        root.prepend(w);
      }
      w.textContent = `Det ser ut som ett personnummer (${hits.join(', ')}). Skriv inte känsliga personuppgifter i fritext.`;
    } else if (w) w.remove();
  };
  ui.form = (tk, obj = {}, opt = {}) => {
    let touched = false;
    const T = M.T[tk],
      isNew = !obj.id;
    const fields = M.fieldsFor(tk);
    const advHidden = st.S.settings.level !== 'avancerad';
    const fobj = {...obj, _new: isNew};
    const quick =
      tk === 'task' && !isNew && M.isActive(obj)
        ? `<div class="row sec" role="group" aria-label="Snabbval">${[
            ['done', 'Klar'],
            ['today', 'Idag'],
            ['tomorrow', 'Imorgon'],
            ['nextweek', 'Nästa vecka'],
            ['delegate', 'Delegera'],
            ['fast', 'Snabbspår'],
            ...(PL.cards.isMany(obj.note || '') ? [['split', 'Dela upp']] : [])
          ]
            .map(
              ([k, l]) =>
                `<button type="button" class="sm${k === 'done' ? ' pri' : ''}" data-a="qk" data-k="${k}" data-id="${obj.id}">${l}</button>`
            )
            .join('')}</div>`
        : '';
    const body = `${quick + (opt.top || '')}
      <div class="form" id="frm">${fields.map(f => ui.field(f, fobj)).join('')}</div>${fields.some(f => (f.adv && advHidden) || (isNew && f.more)) ? '<p><button class="lnk" type="button" id="showAdv">Visa fler fält</button></p>' : ''}${opt.bottom || ''}${
        !isNew
          ? `${(() => {
              const h = st.S.history.filter(x => x.id === obj.id).slice(0, 8);
              return h.length
                ? `<details style="margin-top:10px">
                  <summary class="small">Historik (${h.length})</summary>${h.map(x => `<div class="small mut">${u.fmtTs(x.ts)} · ${esc(x.text)}</div>`).join('')}</details>`
                : '';
            })()}
            <p class="small mut">Skapad ${u.fmt(obj.created)}${obj.upd ? ` · ändrad ${u.fmtTs(obj.upd)}` : ''}${obj.auto ? ` · ${esc(obj.auto)}` : ''}</p>`
          : ''
      }`;
    ui.dialog({
      title: opt.title || ((isNew ? 'Ny ' : '') + T.label.toLowerCase()).replace(/^./, c => c.toUpperCase()),
      body,
      buttons: [
        ...(!isNew
          ? [
              {
                label: 'Ta bort',
                danger: 1,
                left: 1,
                act: async () => {
                  const how = await PL.guard.removing(obj);
                  if (!how) return false;
                  PL.guard.remove(obj, how);
                  ui.toast('Borttaget', {undo: true});
                }
              }
            ]
          : []),
        ...(opt.extraButtons || []),
        {
          label: 'Avbryt',
          act: async () => {
            await tryClose();
            return false;
          }
        },
        {
          label: 'Spara',
          pri: 1,
          act: async () => {
            const data = ui.readForm(fields, obj);
            const tf = T.title;
            if (tk === 'meeting' && !data.title)
              data.title = `Avstämning${(data.pids || [])[0] ? `: ${M.pname(data.pids[0])}` : (data.people || []).length ? ` med ${data.people.map(M.pername).join(', ')}` : ''}`;
            if (!data[tf] && tf !== 'then') {
              const f = $(`#f_${tf}`);
              ui.toast(`Fyll i ${T.fields.find(x => x.k === tf).l.toLowerCase()}`);
              if (f) f.focus();
              return false;
            }
            if (!ui.showIssues($('#dlgB'), M.check(tk, data, obj), true)) return false;
            if (tk === 'project' && !(await PL.guard.closing(obj, data))) return false;
            if (opt.beforeSave && opt.beforeSave(data) === false) return false;
            if (isNew) {
              const o = PL.create(T.coll, {...obj, ...data}, `Skapade ${T.label.toLowerCase()}: ${M.titleOf(data)}`);
              opt.onSave && opt.onSave(o);
              ui.goal(`skapa-${tk}`);
              ui.toast('Sparat');
            } else {
              PL.update(obj.id, data, `Ändrade ${M.titleOf({...obj, ...data})}`);
              opt.onSave && opt.onSave(PL.get(obj.id));
              ui.toast('Sparat', {undo: true});
            }
          }
        }
      ],
      dirty: () => touched,
      onOpen: root => {
        root.addEventListener('input', () => {
          touched = true;
          ui.pnrCheck(root);
        });
        root.addEventListener('change', () => {
          touched = true;
          ui.showIssues(root, M.check(tk, ui.readForm(fields, obj), obj));
        });
        ui.resetIssues();
        ui.pnrCheck(root);
        const sa = $('#showAdv');
        if (sa)
          sa.onclick = () => {
            $$('[data-adv]', root).forEach(x => x.removeAttribute('data-adv'));
            sa.remove();
          };
        const mSel = $('#f_model', root);
        if (mSel && tk === 'project')
          mSel.onchange = () => {
            const ph = $('#f_phase', root);
            ph.innerHTML = M.opts
              .phases({model: mSel.value})
              .map(p => `<option>${esc(p)}</option>`)
              .join('');
          };
        const pSel = $('#f_pid', root),
          dSel = $('#f_did', root);
        if (pSel && dSel)
          pSel.addEventListener('change', () => {
            dSel.innerHTML = M.opts
              .deliv({pid: pSel.value})
              .map(([v, l]) => `<option value="${esc(v)}">${esc(l)}</option>`)
              .join('');
          });
        if ($('#f_title', root) && $('#f_note', root)) ui.pasteOne($('#f_title', root), $('#f_note', root));
        if (tk === 'task' && isNew) {
          const ti = $('#f_title', root),
            ty = $('#f_type', root),
            pp = $('#f_pid', root);
          let tyT = false,
            ppT = !!obj.pid;
          ty && ty.addEventListener('change', () => (tyT = true));
          pp && pp.addEventListener('change', () => (ppT = true));
          ti &&
            ti.addEventListener(
              'input',
              u.debounce(() => {
                const g = M.inferType(ti.value);
                if (g && !tyT && ty) {
                  ty.value = g;
                  const d = M.defaults({type: g});
                  const ef = $('#f_effort', root);
                  if (ef && !obj.effort) ef.value = d.effort;
                }
                const gp = M.inferProject(ti.value);
                if (gp && !ppT && pp) {
                  pp.value = gp;
                  pp.dispatchEvent(new Event('change'));
                }
              }, 250)
            );
        }
        opt.onOpen && opt.onOpen(root);
      }
    });
  };
  ui.edit = id => {
    const tk = M.typeOf(id);
    if (!tk) return;
    ui.form(
      tk,
      PL.get(id),
      ['task', 'risk'].includes(tk)
        ? {
            extraButtons: [
              {
                label: 'Eskalera',
                act: () => {
                  PL.act.escalate({dataset: {id}});
                }
              }
            ]
          }
        : {}
    );
  };
  ui.newObj = (tk, preset = {}) => {
    const base =
      {
        task: () => ({status: 'todo', ...M.defaults(preset), cls: 'Intern', deps: []}),
        project: () => ({
          kind: 'Projekt',
          model: 'pps',
          phase: 'Idé',
          status: 'Aktivt',
          owner: 'Du',
          start: u.iso(u.today()),
          end: u.plus(120),
          cls: 'Intern',
          budget: {},
          checks: {}
        }),
        person: () => ({power: 'h', interest: 'h', cadence: 14, last: u.iso(u.today()), legal: 'Allmänt intresse', pids: [], mood: []}),
        decision: () => ({
          date: u.iso(u.today()),
          doc: 'Arbetsmaterial',
          cls: 'Intern',
          by: preset.pid && PL.get(preset.pid) ? M.pername(PL.get(preset.pid).sponsor) : ''
        }),
        risk: () => ({prob: 3, cons: 3, status: 'Öppen', owner: 'Du'}),
        change: () => ({status: 'Utkast', risk: 'Låg', services: [], checks: {}}),
        service: () => ({kind: 'System', status: 'Planerad'}),
        incident: () => ({date: u.iso(u.today()), sev: '3', status: 'Öppen'}),
        meeting: () => ({date: u.iso(u.today()), time: '10:00', dur: 1, status: 'Planerat', pids: [], people: []}),
        comm: () => ({channel: 'E-post', freq: 14}),
        deliverable: () => ({status: 'Planerad', services: []}),
        intent: () => ({trigger: 'meeting', active: true}),
        note: () => ({doc: 'Arbetsmaterial', cls: 'Intern'}),
        consultant: () => ({})
      }[tk] || (() => ({}));
    ui.form(tk, {...base(), ...preset});
  };
  ui.open = id => {
    const tk = M.typeOf(id);
    const route = {project: 'projekt', person: 'person', meeting: 'mote', change: 'andring', service: 'tjanst'}[tk];
    if (route) ui.go(route, id);
    else ui.edit(id);
  };

  /* ---------- Sök ---------- */
  ui.search = (q, types) => {
    q = q.trim().toLowerCase();
    if (!q) return [];
    const words = q.split(/\s+/);
    const out = [];
    Object.entries(M.T).forEach(([tk, T]) => {
      if (types && types.length && !types.includes(tk)) return;
      PL.all(T.coll).forEach(o => {
        const txt = `${M.textOf(o)} ${o.owner || ''} ${o.waitOn || ''} ${o.ext || ''} ${o.email || ''} ${o.role || ''}`.toLowerCase();
        if (words.every(w => txt.includes(w)))
          out.push({o, tk, score: (M.titleOf(o).toLowerCase().startsWith(q) ? 2 : 0) + (M.titleOf(o).toLowerCase().includes(q) ? 1 : 0)});
      });
    });
    return out.sort((a, b) => b.score - a.score).slice(0, 200);
  };

  /* ---------- Kommandopalett (Ctrl+K) ---------- */
  const pal = $('#pal');
  let palItems = [],
    palSel = 0;
  ui.palette = () => {
    if (pal.open) return;
    $('#palIn').value = '';
    palDraw();
    pal.showModal();
    $('#palIn').focus();
  };
  const palDraw = () => {
    const q = $('#palIn').value.trim().toLowerCase();
    const recent = !q
      ? st.S.local.recent
          .filter(v => PL.views[v] && v !== ui.state.view)
          .slice(0, 4)
          .map(v => ({label: PL.views[v].title, hint: 'Senast besökt', run: () => ui.go(v)}))
      : [];
    const cmds = PL.cmds
      .filter(c => (!c.when || c.when()) && (!q || c.name.toLowerCase().includes(q) || (c.kw || '').includes(q)))
      .slice(0, q ? 8 : 14)
      .map(c => ({label: c.name, hint: c.key || 'Kommando', run: c.run}));
    const res =
      q.length > 1
        ? ui
            .search(q)
            .slice(0, 12)
            .map(r => ({label: M.titleOf(r.o), hint: M.T[r.tk].label, run: () => ui.open(r.o.id)}))
        : [];
    palItems = [...recent, ...res, ...cmds];
    palSel = 0;
    $('#palL').innerHTML =
      palItems
        .map(
          (it, i) =>
            `<div role="option" id="po${i}" data-pi="${i}" aria-selected="${i === palSel}"><span>${esc(it.label)}</span><span class="small mut">${esc(it.hint)}</span></div>`
        )
        .join('') || `<p class="mut">Inga träffar. Tryck Enter för att fånga "${esc(q)}" till inkorgen.</p>`;
    palMark();
  };
  const palMark = () => {
    $$('#palL [data-pi]').forEach((el, i) => el.setAttribute('aria-selected', i === palSel));
    const cur = $(`#po${palSel}`);
    cur ? $('#palIn').setAttribute('aria-activedescendant', cur.id) : $('#palIn').removeAttribute('aria-activedescendant');
  };
  $('#palIn').addEventListener('input', palDraw);
  $('#palX').addEventListener('click', () => pal.close());
  pal.addEventListener('click', e => {
    if (e.target === pal) pal.close();
  });
  $('#palIn').addEventListener('keydown', e => {
    if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
      e.preventDefault();
      palSel = u.clamp(palSel + (e.key === 'ArrowDown' ? 1 : -1), 0, palItems.length - 1);
      palMark();
      $(`#po${palSel}`)?.scrollIntoView({block: 'nearest'});
    }
    if (e.key === 'Enter') {
      e.preventDefault();
      const it = palItems[palSel];
      pal.close();
      if (it) it.run();
      else if ($('#palIn').value.trim()) PL.act.captureText($('#palIn').value.trim());
    }
  });
  $('#palL').addEventListener('click', e => {
    const el = e.target.closest('[data-pi]');
    if (!el) return;
    pal.close();
    palItems[+el.dataset.pi].run();
  });

  /* ---------- Kopiera och spara filer ---------- */
  ui.copy = async (text, msg = 'Kopierat', html) => {
    try {
      if (html && window.ClipboardItem)
        await navigator.clipboard.write([
          new ClipboardItem({'text/html': new Blob([html], {type: 'text/html'}), 'text/plain': new Blob([text], {type: 'text/plain'})})
        ]);
      else await navigator.clipboard.writeText(text);
      ui.toast(msg);
      return true;
    } catch (e) {
      ui.dialog({
        title: 'Kopiera manuellt',
        body: `<p class="small mut">Webbläsaren tillät inte automatisk kopiering. Markera texten och kopiera.</p>
          <textarea id="cpT" style="min-height:300px">${esc(text)}</textarea>`,
        buttons: [{label: 'Stäng'}],
        onOpen: r => {
          const t = $('#cpT', r);
          t.select();
        }
      });
      return false;
    }
  };
  ui.saveFile = async (filename, data, mime = 'text/plain') => {
    try {
      if (window.claude && window.claude.use) {
        const dl = await Promise.race([window.claude.use('downloads'), new Promise(r => setTimeout(() => r(null), 1500))]);
        if (dl) {
          await dl.save({filename, data});
          ui.toast(`Fil sparad: ${filename}`);
          return true;
        }
      }
    } catch (e) {
      if (e && e.name === 'AbortError') return false;
    }
    try {
      const a = document.createElement('a');
      a.href = URL.createObjectURL(new Blob([data], {type: mime}));
      a.download = filename;
      document.body.appendChild(a);
      a.click();
      setTimeout(() => {
        URL.revokeObjectURL(a.href);
        a.remove();
      }, 500);
      ui.toast(`Fil skapad: ${filename}`);
      return true;
    } catch (e) {
      ui.toast('Kunde inte spara filen här. Använd Kopiera.');
      return false;
    }
  };
  ui.pickFile = accept =>
    new Promise(res => {
      const f = $('#fileIn');
      f.value = '';
      f.accept = accept || '';
      f.oncancel = () => res(null);
      f.onchange = () => {
        const file = f.files[0];
        if (!file) return res(null);
        file.arrayBuffer().then(buf => {
          const {text, error} = u.decodeFile(buf);
          if (error) ui.toast(error, {ms: 9000});
          res(error ? null : {name: file.name, text});
        });
      };
      f.click();
    });

  /* ---------- Mätpunkter: klick per mål (lokalt) ---------- */
  let clicks = 0;
  document.addEventListener(
    'click',
    () => {
      clicks++;
      if (st.S) st.S.metrics.clicks++;
    },
    true
  );
  ui.goal = name => {
    if (!st.S) return;
    const g = st.S.metrics.goals;
    g.push({name, clicks, ts: u.now()});
    if (g.length > 500) g.splice(0, g.length - 500);
    clicks = 0;
  };

  /* ---------- Arbetsytor med widgets ---------- */
  ui.editWs = false;
  ui.workspace = wsId => {
    const S = st.S;
    const ws = S.config.workspaces.find(w => w.id === wsId) || S.config.workspaces[0];
    const widgets = ws.widgets.filter(w => PL.widgets[w] && S.settings.modules[PL.widgets[w].mod] !== false);
    const cells = widgets
      .map((w, i) => {
        const W = PL.widgets[w];
        let inner;
        try {
          inner = W.render();
        } catch (e) {
          inner = `<p class="warnc">Fel i widget: ${esc(e.message)}</p>`;
        }
        if (!inner && !ui.editWs) return '';
        return `<section class="panel widget" draggable="${ui.editWs}" data-w="${w}" aria-label="${esc(W.title)}">
          <div class="wtools"><button class="sm" data-a="wsMove" data-w="${w}" data-d="-1" aria-label="Flytta upp">${icon('up', 16)}</button><button class="sm" data-a="wsMove" data-w="${w}" data-d="1" aria-label="Flytta ner">${icon('down', 16)}</button><button class="sm danger" data-a="wsDel" data-w="${w}" aria-label="Ta bort widget">${icon('close', 16)}</button></div>
          <h2>${esc(W.title)}</h2>${inner || '<p class="mut small">Inget att visa just nu.</p>'}</section>`;
      })
      .join('');
    const add = ui.editWs
      ? `<div class="panel">
        <h3>Lägg till widget</h3>
        <div class="row">${Object.entries(PL.widgets)
          .filter(([k]) => !ws.widgets.includes(k))
          .map(([k, W]) => `<button class="sm" data-a="wsAdd" data-w="${k}">+ ${esc(W.title)}</button>`)
          .join('')}</div></div>`
      : '';
    return `<div class="${ui.editWs ? 'edit' : ''}" id="wsGrid" data-ws="${ws.id}"><div class="g2">${cells}</div>${add}</div>`;
  };
  const wsMut = (f, label) => {
    const id = ($('#wsGrid') || {}).dataset?.ws || st.S.settings.ws;
    st.commit(
      label,
      S => {
        const ws = S.config.workspaces.find(w => w.id === id);
        f(ws);
      },
      {silent: true}
    );
  };
  Object.assign(PL.act, {
    wsEdit: () => {
      ui.editWs = !ui.editWs;
      ui.render();
    },
    wsMove: el =>
      wsMut(ws => {
        const i = ws.widgets.indexOf(el.dataset.w),
          j = i + +el.dataset.d;
        if (j < 0 || j >= ws.widgets.length) return;
        [ws.widgets[i], ws.widgets[j]] = [ws.widgets[j], ws.widgets[i]];
      }, 'Flyttade widget'),
    wsDel: el =>
      wsMut(ws => {
        ws.widgets = ws.widgets.filter(x => x !== el.dataset.w);
      }, 'Tog bort widget'),
    wsAdd: el =>
      wsMut(ws => {
        ws.widgets.push(el.dataset.w);
      }, 'Lade till widget')
  });
  let dragW = null;
  document.addEventListener('dragstart', e => {
    const w = e.target.closest && e.target.closest('[data-w][draggable=true]');
    if (w) {
      dragW = w.dataset.w;
      e.dataTransfer.effectAllowed = 'move';
    }
  });
  document.addEventListener('dragover', e => {
    if (dragW && e.target.closest('[data-w]')) e.preventDefault();
  });
  document.addEventListener('drop', e => {
    const t = e.target.closest('[data-w]');
    if (!dragW || !t) return;
    e.preventDefault();
    const to = t.dataset.w,
      from = dragW;
    dragW = null;
    if (to === from) return;
    wsMut(ws => {
      const a = ws.widgets;
      a.splice(a.indexOf(from), 1);
      a.splice(a.indexOf(to), 0, from);
    }, 'Flyttade widget');
  });

  /* ---------- Virtuell lista för långa listor ---------- */
  ui.vlist = (host, rows, rowFn, h = 64) => {
    if (!host) return;
    const box = document.createElement('div');
    box.style.cssText = `position:relative;height:${rows.length * h}px`;
    host.innerHTML = '';
    host.style.cssText = 'max-height:70vh;overflow:auto';
    host.appendChild(box);
    const draw = () => {
      const top = host.scrollTop,
        vis = Math.ceil(host.clientHeight / h) + 8;
      const from = Math.max(0, Math.floor(top / h) - 4);
      box.innerHTML = rows
        .slice(from, from + vis)
        .map(
          (r, i) => `<div style="position:absolute;left:0;right:0;top:${(from + i) * h}px;height:${h}px;overflow:hidden">${rowFn(r)}</div>`
        )
        .join('');
    };
    host.onscroll = () => requestAnimationFrame(draw);
    draw();
  };

  /* ---------- Händelsedelegering ---------- */
  document.addEventListener('click', async e => {
    const el = e.target.closest('[data-a]');
    if (!el) return;
    if (el.tagName === 'INPUT' && el.type === 'checkbox' && el.dataset.a !== 'done') return;
    const f = PL.act[el.dataset.a];
    if (!f) return;
    if (el.tagName === 'A' || el.tagName === 'BUTTON') e.preventDefault();
    try {
      await f(el, e);
    } catch (err) {
      console.error(err);
      ui.toast(`Något gick fel: ${err.message}`);
    }
  });
  document.addEventListener('change', e => {
    const el = e.target;
    if (el.dataset.sel) {
      el.checked ? ui.sel.add(el.dataset.sel) : ui.sel.delete(el.dataset.sel);
      ui.render();
      return;
    }
    const f = el.dataset.ch && PL.act[el.dataset.ch];
    if (f) f(el, e);
  });
  document.addEventListener('input', e => {
    const el = e.target;
    const f = el.dataset.in && PL.act[el.dataset.in];
    if (f) f(el, e);
  });
  Object.assign(PL.act, {
    open: el => ui.open(el.dataset.id),
    edit: el => ui.edit(el.dataset.id),
    go: el => ui.go(el.dataset.v, el.dataset.id),
    new: el => ui.newObj(el.dataset.t, el.dataset.pre ? JSON.parse(el.dataset.pre) : {}),
    undo: () => {
      const l = st.undo();
      ui.applyLook();
      ui.toast(l ? `Ångrade: ${l}` : 'Inget att ångra');
    },
    tab: el => {
      ui.state.tab[el.dataset.k] = el.dataset.v;
      ui.render();
    },
    copyEl: el => {
      const t = $(el.dataset.src);
      ui.copy(t.innerText || t.value, el.dataset.msg || 'Kopierat');
    }
  });

  /* Element som beter sig som knappar men inte är det, till exempel rutorna i beroendegrafen */
  document.addEventListener('keydown', e => {
    if ((e.key === 'Enter' || e.key === ' ') && e.target.matches && e.target.matches('[role=button][data-a]:not(button)')) {
      e.preventDefault();
      e.target.dispatchEvent(new MouseEvent('click', {bubbles: true}));
    }
  });

  /* ---------- Kortkommandon ---------- */
  let gPrefix = false;
  document.addEventListener('keydown', e => {
    const typing = /INPUT|TEXTAREA|SELECT/.test(document.activeElement.tagName) || document.activeElement.isContentEditable;
    if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') {
      e.preventDefault();
      if (st.S && !st.locked) ui.palette();
      return;
    }
    if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'z' && !typing) {
      e.preventDefault();
      PL.act.undo();
      return;
    }
    if (typing || e.ctrlKey || e.metaKey || e.altKey || !st.S || st.locked || dlg.open || ask.open || pal.open) return;
    if (gPrefix) {
      gPrefix = false;
      const map = {
        h: 'hem',
        i: 'inkorg',
        d: 'idag',
        v: 'vecka',
        a: 'aktiviteter',
        p: 'portfolj',
        r: 'rapporter',
        m: 'moten',
        s: 'installningar',
        t: 'itsm',
        n: 'analys'
      };
      if (map[e.key]) {
        e.preventDefault();
        ui.go(map[e.key]);
      }
      return;
    }
    if (e.key === 'g') {
      gPrefix = true;
      setTimeout(() => (gPrefix = false), 1200);
      return;
    }
    if (e.key === 'n') {
      e.preventDefault();
      $('#capIn').focus();
      return;
    }
    if (e.key === '/') {
      e.preventDefault();
      ui.palette();
      return;
    }
    if (e.key === 'f') {
      e.preventDefault();
      PL.act.focusMode();
      return;
    }
    if (e.key === '?') {
      e.preventDefault();
      PL.act.help();
      return;
    }
  });
  PL.act.help = () =>
    ui.dialog({
      title: 'Hjälp och kortkommandon',
      body: `
        <table>
        <tbody>${[
          ['N', 'Fånga något nytt'],
          ['Ctrl+K eller /', 'Sök och kommandon'],
          ['Ctrl+Z', 'Ångra senaste ändring'],
          ['F', 'Fokusläge'],
          ['G sedan H', 'Hem'],
          ['G sedan I', 'Inkorg'],
          ['G sedan D', 'Idag'],
          ['G sedan V', 'Vecka'],
          ['G sedan A', 'Aktiviteter'],
          ['G sedan P', 'Portfölj'],
          ['G sedan T', 'ITSM'],
          ['G sedan M', 'Möten'],
          ['G sedan R', 'Rapporter'],
          ['G sedan N', 'Analys'],
          ['G sedan S', 'Inställningar'],
          ['?', 'Den här hjälpen']
        ]
          .map(([k, v]) => `<tr><td><kbd>${k}</kbd></td><td>${v}</td></tr>`)
          .join('')}</tbody></table>
        <h3 style="margin-top:14px">Snabbinmatning</h3>
        <p class="small">#projekt · @ansvarig · åt:person (lovat till) · !1–5 nytta · 2h eller 30min insats · idag, imorgon, fre, +3, v12, 2026-03-01 · /typ · väntar</p>`,
      buttons: [
        {label: 'Alla tips', act: () => PL.act.tipsAll()},
        {label: 'Stäng', pri: 1}
      ]
    });
})();

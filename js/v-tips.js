/* Tips första gången man besöker en sida, dolda funktioner när de blir användbara, och uträkningen av sparad tid.
   Ett tips i taget, aldrig mitt i skrivandet, och alltid möjligt att stänga av. */
(function () {
  'use strict';
  const {u, st, model: M, ui, icon} = PL;
  const {$, $$, esc} = u;
  const WEEKS = 44; // arbetsveckor per år, utan semester och helgdagar

  /* ---------- Sparad tid ----------
     n: gånger i veckan, hand: minuter utan PoLaris, app: minuter med. Startvärdena är antaganden som användaren ändrar själv. */
  const JOBS = [
    {id: 'moten', name: 'Agenda och protokoll', n: 3, hand: 15, app: 5},
    {id: 'rapport', name: 'Statusrapport', n: 1, hand: 35, app: 5},
    {id: 'inkorg', name: 'Sortera inkorgen', n: 5, hand: 10, app: 5},
    {id: 'vecka', name: 'Stänga och planera veckan', n: 1, hand: 30, app: 10},
    {id: 'paminn', name: 'Delegera och påminna', n: 5, hand: 4, app: 1},
    {id: 'utskick', name: 'Utskick till intressenter', n: 1, hand: 20, app: 5},
    {id: 'eskalera', name: 'Eskalera ett problem', n: 0.25, hand: 20, app: 5}
  ];
  const jobs = () => JOBS.map(j => ({...j, ...((st.S.settings.time || {})[j.id] || {})}));
  const perYear = j => (Math.max(0, j.hand - j.app) * j.n * WEEKS) / 60;
  PL.time = {jobs, perYear, total: () => u.sum(jobs(), perYear), WEEKS};
  const hours = h => u.n(Math.round(h), 'timme', 'timmar');
  const savedMin = () => u.sum(Object.values(st.S.metrics.saved), x => x.min);

  /* ---------- Tipsen ----------
     view: sidan det hör till. at: det som pekas ut. more: dold funktion, visas först när when() stämmer.
     time: uppgiften i JOBS som uträkningen gäller. keys: bara när det finns ett tangentbord. */
  const mouse = () => matchMedia('(pointer: fine)').matches;
  const seenView = v => st.S.local.tips.seen[v];
  const open = () => PL.all('tasks').filter(M.isOpen).length;
  const inbox = () => PL.views.inkorg.count();
  const TOKENS = [
    ['på torsdag', 'datum'],
    ['@Elin', 'person'],
    ['#projekt', 'projekt'],
    ['2h', 'tidsåtgång'],
    ['!5', 'viktigt'],
    ['möte 10:00', 'bokas']
  ];
  const TIPS = [
    {
      id: 'fanga',
      view: 'hem',
      at: '#cap',
      chain: 1,
      title: 'Skriv som du pratar',
      text: 'PoLaris förstår det här medan du skriver. Tryck för att prova:',
      extra: () => {
        const p = PL.all('projects')[0];
        return `<div class="tokens">${TOKENS.map(([t, what]) => {
          const word = t === '#projekt' && p ? `#${p.name.split(/[\s:]+/)[0]}` : t;
          return `${t === '#projekt' && !p ? `<code>${t}</code>` : `<button type="button" class="chip" data-a="tipTry" data-t="${esc(word)}">${esc(word)}</button>`}<span>${what}</span>`;
        }).join('')}</div>`;
      }
    },
    {
      id: 'hem',
      view: 'hem',
      chain: 1,
      title: 'Hem: en sak i taget',
      text: 'Överst står det du bör göra härnäst. Under ligger resten av dagen och det som väntar på dig.'
    },
    {
      id: 'sok',
      view: 'hem',
      at: '#bSearch',
      chain: 1,
      title: 'Hitta allt härifrån',
      text: () =>
        mouse()
          ? 'Sök i allt eller skriv ett kommando, till exempel ”fokus”. Kortkommando: Ctrl+K.'
          : 'Sök i allt eller skriv ett kommando, till exempel ”fokus”.'
    },
    {
      id: 'inkorg',
      view: 'inkorg',
      title: 'Inkorg: bestäm en sak i taget',
      text: 'Välj Idag, Planera eller Släpp. Planen räknar ut resten.',
      time: 'inkorg'
    },
    {
      id: 'idag',
      view: 'idag',
      title: 'Idag: det som ryms',
      text: 'Möten är borträknade och det finns luft kvar för det oväntade. Bocka av när något är klart.'
    },
    {
      id: 'vecka',
      view: 'vecka',
      title: 'Vecka: planen räknas ut åt dig',
      text: 'Den tar hänsyn till deadlines, möten, helgdagar och vad som måste bli klart först.',
      time: 'vecka'
    },
    {
      id: 'portfolj',
      view: 'portfolj',
      title: 'Portfölj: alla projekt på en sida',
      text: 'Färgen räknas ut från deadlines, budget och risker. Det som behöver dig mest står först.'
    },
    {
      id: 'projekt',
      view: 'projekt',
      title: 'Projekt: allt på ett ställe',
      text: 'Aktiviteter, budget, beslut och risker. Grindkontrollen visar vad som saknas inför nästa fas.'
    },
    {
      id: 'aktiviteter',
      view: 'aktiviteter',
      title: 'Aktiviteter: hela listan',
      text: 'Filtrera och spara vyer, eller byt till Tavla. Markera flera för att ändra många på en gång.'
    },
    {
      id: 'moten',
      view: 'moten',
      title: 'Möten: före, under och efter',
      text: 'Hämta möten från Outlook med en .ics-fil. Öppna ett möte för agenda och protokoll.',
      time: 'moten'
    },
    {
      id: 'mote',
      view: 'mote',
      title: 'Protokoll som blir aktiviteter',
      text: 'Skriv ”- [ ] Boka lokal @Elin fre” eller ”Beslut: …” i anteckningarna. Ett klick gör dem till kort.',
      time: 'moten'
    },
    {
      id: 'rapporter',
      view: 'rapporter',
      title: 'Rapporter: skrivna av din data',
      text: 'Välj projekt och mottagare, läs igenom och kopiera till mejl eller Teams.',
      time: 'rapport'
    },
    {
      id: 'itsm',
      view: 'itsm',
      title: 'ITSM: ändringar och system',
      text: 'Följ en ändring till CAB och driftsättning. En checklista visar när den kan lämnas över till förvaltningen.'
    },
    {
      id: 'omvardera',
      view: 'omvardera',
      title: 'Omvärdera: inget glöms bort',
      text: 'Det du planerat eller delegerat kommer tillbaka hit när det är dags att titta på det igen.',
      time: 'paminn'
    },
    {
      id: 'analys',
      view: 'analys',
      title: 'Analys: varför det tar tid',
      text: 'Se var arbetet fastnar, och prova vad som händer om något blir försenat.'
    },
    {
      id: 'intressenter',
      view: 'intressenter',
      title: 'Intressenter: rätt person i tid',
      text: 'Kartan visar inflytande och intresse. Du får veta när det är dags att höra av dig.',
      time: 'utskick'
    },
    {id: 'lovat', view: 'lovat', title: 'Löften: vad du lovat vem', text: 'Skriv åt:Elin när du fångar något, så hamnar det här.'},
    {
      id: 'beslut',
      view: 'beslut',
      title: 'Beslut: ta dem bara en gång',
      text: 'Vem som beslutade, när och på vilket underlag. Listan går att exportera till diariet.'
    },
    {
      id: 'anteckningar',
      view: 'anteckningar',
      title: 'Anteckningar som länkar sig själva',
      text: 'Skriv #projekt eller @person i texten, så blir det en länk åt båda hållen.'
    },
    {
      id: 'sokning',
      view: 'sok',
      title: 'Sök: spara det du ofta letar efter',
      text: 'Alla ord måste finnas med. En sparad sökning når du med ett klick.'
    },
    {
      id: 'installningar',
      view: 'installningar',
      title: 'Gör PoLaris till ditt',
      text: 'Under Utseende väljer du tema och vilka sidor som ligger i menyn.'
    },
    {
      id: 'data',
      view: 'data',
      title: 'Data: din säkerhetskopia',
      text: 'Allt ligger bara på den här enheten. Spara en kopia på en säker plats.'
    },
    {
      id: 'sakerhet',
      view: 'sakerhet',
      title: 'Säkerhet: lås med en lösenfras',
      text: 'Den krypterar allt. Ingen kan återställa den åt dig, så spara den i en lösenordshanterare.'
    },
    {
      id: 'integrationer',
      view: 'integrationer',
      title: 'Outlook, Teams och Excel',
      text: 'Filer fungerar direkt. Med bokmärket skickar du markerad text från webben till PoLaris.'
    },
    {
      id: 'ai',
      view: 'ai',
      title: 'AI på dina villkor',
      text: 'Du ser allt innan det skickas. Namn byts mot koder, och känsligt lämnas utanför.'
    },

    /* Dolda funktioner */
    {
      id: 'flera',
      more: 1,
      at: '#capMany',
      title: 'Klistra in en hel lista',
      text: 'Varje rad blir ett eget kort, eller allt ett enda. Du väljer.',
      when: () => PL.all('tasks').length >= 3
    },
    {
      id: 'fragor',
      more: 1,
      view: 'inkorg',
      title: 'Svårt att bestämma?',
      text: 'Under Fler val finns tre korta frågor som föreslår vad du ska göra med kortet.',
      when: () => seenView('inkorg') && inbox() >= 2
    },
    {
      id: 'krislage',
      more: 1,
      view: 'inkorg',
      title: 'För mycket på en gång?',
      text: 'Snabbsortera visar ett kort i taget med fyra stora val, som i akutens väntrum.',
      when: () => seenView('inkorg') && inbox() >= 6,
      time: 'inkorg'
    },
    {
      id: 'fokus',
      more: 1,
      view: 'idag',
      at: '#bFocus',
      title: 'Fokusläge',
      text: () => `Döljer allt utom de tre som står på tur.${mouse() ? ' Kortkommando: F.' : ''}`,
      when: () => seenView('idag') && open() >= 3
    },
    {
      id: 'avsluta',
      more: 1,
      view: 'idag',
      title: 'Avsluta dagen',
      text: 'Knappen högst upp flyttar det som blev kvar och tömmer huvudet inför imorgon.',
      when: () => seenView('idag') && new Date().getHours() >= 15
    },
    {
      id: 'angra',
      more: 1,
      at: '#bUndo',
      title: 'Du kan inte förstöra något',
      text: () => `Ångra tar tillbaka ett steg i taget, även ett borttaget projekt.${mouse() ? ' Kortkommando: Ctrl+Z.' : ''}`,
      when: () => st.canUndo() && PL.all('tasks').length >= 5
    },
    {
      id: 'intervall',
      more: 1,
      view: 'aktiviteter',
      title: 'Osäker på hur lång tid något tar?',
      text: 'Skriv 2-4h i stället för 3h. Prognosen för slutdatumet räknar med osäkerheten.',
      when: () => seenView('aktiviteter') && open() >= 3
    },
    {
      id: 'veckostangning',
      more: 1,
      view: 'vecka',
      title: 'Stäng veckan i fem steg',
      text: 'Veckostängning går igenom inkorg, väntande, projekt och nästa vecka. Sist skrivs veckans berättelse.',
      when: () => seenView('vecka') && [4, 5].includes(new Date().getDay()),
      time: 'vecka'
    },
    {
      id: 'genvagar',
      more: 1,
      keys: 1,
      title: 'Byt sida utan mus',
      text: 'G och sedan D går till Idag, G och sedan I till Inkorg. N fångar något nytt. Tryck ? för alla.',
      when: () => Object.keys(st.S.local.tips.seen).length >= 7
    },
    {
      id: 'eskalera',
      more: 1,
      view: 'projekt',
      title: 'Eskalera utan att formulera',
      text: 'Eskalera skriver läge, bakgrund, bedömning och förslag åt dig. Du läser igenom och skickar.',
      when: () => seenView('projekt'),
      time: 'eskalera'
    },
    {
      id: 'sparat',
      more: 1,
      title: 'Du har redan sparat tid',
      text: () => `Ungefär ${u.num(savedMin())} minuter, uppskattat från det du gjort i appen.`,
      when: () => savedMin() >= 30,
      link: 1
    }
  ];
  const value = x => (typeof x === 'function' ? x() : x);
  const timeLine = t => {
    if (t.link) return '<p class="tiptime"><button class="lnk" data-a="tipTime">Så räknas det</button></p>';
    const j = t.time && jobs().find(x => x.id === t.time),
      h = j ? perYear(j) : 0;
    return h >= 1
      ? `<p class="tiptime">${icon('clock', 16)}<span>Kan spara ${hours(h)} per år. <button class="lnk" data-a="tipTime">Så räknas det</button></span></p>`
      : '';
  };

  /* ---------- Vad som visas när ---------- */
  const box = $('#tip');
  const tips = (PL.tips = {paused: false, list: TIPS, now: null});
  const mem = () => {
    const l = st.S.local;
    l.tips = l.tips || {seen: {}, off: false, last: 0};
    return l.tips;
  };
  let place = '', // sidan man är på
    used = false, // ett tips räcker per besök på en sida
    shownAt = 0,
    timer = 0;
  const pick = () => {
    const {seen, last} = mem(),
      v = ui.state.view,
      ok = t => !seen[t.id] && (!t.view || t.view === v) && (!t.keys || mouse()) && (!t.when || t.when());
    return TIPS.find(t => !t.more && ok(t)) || (Date.now() - last > 4 * 60000 ? TIPS.find(t => t.more && ok(t)) : null);
  };
  const busy = () => {
    const f = document.activeElement,
      typing = f && /INPUT|TEXTAREA/.test(f.tagName) && f.value;
    return typing || $('dialog[open],#toast.on,#focus:not([hidden]),#crisis:not([hidden])');
  };
  const position = () => {
    const t = tips.now;
    if (!t) return;
    const at = t.at && $(t.at),
      r = at && at.offsetParent ? at.getBoundingClientRect() : null;
    box.classList.toggle('corner', !r);
    if (!r) return box.removeAttribute('style');
    const w = Math.min(360, innerWidth - 24),
      left = u.clamp(t.id === 'fanga' ? r.left : r.left + r.width / 2 - w / 2, 12, innerWidth - w - 12);
    const low = $('#top').getBoundingClientRect().bottom;
    box.style.cssText = `width:${w}px;left:${left}px;top:${low + 8}px;--arrow:${u.clamp(r.left + Math.min(r.width / 2, 60) - left, 20, w - 20)}px`;
  };
  const show = t => {
    tips.now = t;
    used = true;
    shownAt = Date.now();
    $$('.tipped').forEach(x => x.classList.remove('tipped'));
    if (t.at && $(t.at)) $(t.at).classList.add('tipped');
    const chain = TIPS.filter(x => x.chain),
      step = chain.indexOf(t);
    box.innerHTML = `<h2>${esc(value(t.title))}</h2><p>${esc(value(t.text))}</p>${t.extra ? t.extra() : ''}${timeLine(t)}
      <div class="row"><button class="pri sm" data-a="tipOk">${step >= 0 && step < chain.length - 1 ? 'Nästa' : 'Okej'}</button><button class="ghost sm" data-a="tipOff">Visa inga tips</button></div>`;
    box.hidden = false;
    position();
  };
  const hide = seen => {
    const t = tips.now;
    if (t && seen) {
      mem().seen[t.id] = 1;
      mem().last = Date.now();
      st.touch();
    }
    tips.now = null;
    box.hidden = true;
    box.innerHTML = '';
    $$('.tipped').forEach(x => x.classList.remove('tipped'));
    return t;
  };
  const soon = (ms = 700) => {
    clearTimeout(timer);
    timer = setTimeout(() => {
      if (
        !st.S ||
        st.locked ||
        tips.paused ||
        tips.now ||
        used ||
        !st.S.settings.onboarded ||
        mem().off ||
        ui.state.view === 'tips' ||
        document.hidden
      )
        return;
      const t = pick();
      if (!t) return;
      if (busy()) soon(1500);
      else show(t);
    }, ms);
  };
  PL.bus.on('rendered', () => {
    if (!st.S || !st.S.settings.onboarded) return;
    const here = `${ui.state.view}/${ui.state.id || ''}`;
    if (here !== place) {
      place = here;
      used = false;
      if (tips.now) hide(Date.now() - shownAt > 2500); // den som bara passerade får se det nästa gång
    }
    if (tips.now) position();
    else soon();
  });
  PL.bus.on('locked', () => hide());
  addEventListener('resize', position);
  if (window.ResizeObserver) new ResizeObserver(position).observe($('#top'));
  document.addEventListener('keydown', e => {
    if (e.key !== 'Escape' || !tips.now || $('dialog[open]')) return;
    hide(true);
  });

  /* ---------- Sidan Tips: uträkningen och alla tips ---------- */
  const timeView = () => {
    const done = savedMin(),
      f = (j, k, label) =>
        `<input inputmode="decimal" autocomplete="off" data-ch="timeSet" data-id="${j.id}" data-k="${k}" value="${u.numText(j[k])}" aria-label="${esc(`${j.name}: ${label}`)}">`;
    return `<section class="panel">
      <p class="bigt"><b>${hours(PL.time.total())}</b> per år</p>
      <p class="mut">Så mycket kan PoLaris spara om siffrorna stämmer för dig. De är antaganden, så ändra dem till dina egna.</p>
      <table class="stack timetab">
      <thead><tr><th>Uppgift</th><th>Gånger i veckan</th><th>Minuter utan</th><th>Minuter med</th><th class="right">Per år</th></tr></thead>
      <tbody>${jobs()
        .map(
          j =>
            `<tr><td data-l="Uppgift">${esc(j.name)}</td><td data-l="Gånger i veckan">${f(j, 'n', 'gånger i veckan')}</td><td data-l="Minuter utan">${f(j, 'hand', 'minuter utan PoLaris')}</td><td data-l="Minuter med">${f(j, 'app', 'minuter med PoLaris')}</td><td data-l="Per år" class="right">${u.num(perYear(j))} h</td></tr>`
        )
        .join('')}</tbody></table>
      <p class="small mut">(Minuter utan − minuter med) × gånger i veckan × ${WEEKS} arbetsveckor.</p>
      ${st.S.settings.time ? '<button class="sm" data-a="timeReset">Återställ siffrorna</button>' : ''}</section>
      ${done ? `<section class="panel"><h2>Hittills</h2><p>${u.num(done / 60, 1)} timmar, uppskattat från det du gjort i appen.</p></section>` : ''}`;
  };
  const listView = () => {
    const row = t =>
        `<div class="tiprow"><h3>${esc(value(t.title))}</h3><p>${t.id === 'fanga' ? 'Datum, @person, #projekt, 2h, !5 och klockslag känns igen medan du skriver.' : esc(value(t.text))}</p></div>`,
      show = t => (!t.keys || mouse()) && !t.link;
    return `<section class="panel"><h2>Smarta funktioner</h2><div class="tipgrid">${TIPS.filter(t => (t.more || t.at) && show(t))
      .map(row)
      .join('')}</div></section>
      <section class="panel"><h2>Sidorna</h2><div class="tipgrid">${TIPS.filter(
        t => !t.more && !t.at && show(t) && (PL.views[t.view].parent || PL.views[t.view].hidden || ui.visible(t.view))
      )
        .map(row)
        .join('')}</div></section>
      <button data-a="tipReset">Visa tipsen igen när jag går runt</button>`;
  };

  PL.module({
    id: 'tips',
    name: 'Tips och tidsvinst',
    level: 'grund',
    views: {
      tips: {
        title: 'Tips',
        icon: 'tips',
        render: () => {
          const tab = ui.state.tab.tips || 'tid';
          return `<h1 class="sec">Tips</h1><div class="tabs">${[
            ['tid', 'Tidsvinst'],
            ['alla', 'Alla tips']
          ]
            .map(([k, l]) => `<button class="${k === tab ? 'on' : ''}" data-a="tab" data-k="tips" data-v="${k}">${l}</button>`)
            .join('')}</div>${tab === 'tid' ? timeView() : listView()}`;
        }
      }
    },
    cmds: [
      {name: 'Tips: alla funktioner', run: () => PL.act.tipsAll()},
      {name: 'Tidsvinst', run: () => PL.act.tipTime()}
    ],
    acts: {
      tipOk: () => {
        const t = hide(true),
          next = t && t.chain && TIPS.find(x => x.chain && !mem().seen[x.id]);
        if (next) show(next);
      },
      tipOff: () => {
        mem().off = true;
        hide(true);
        ui.toast('Tipsen är avstängda. De finns kvar under Fler → Tips.', {ms: 6000});
      },
      tipTry: el => {
        const f = $('#capIn');
        f.value = `${f.value.trim() || 'Ring leverantören'} ${el.dataset.t}`;
        f.focus();
        f.dispatchEvent(new Event('input'));
      },
      tipTime: () => {
        ui.state.tab.tips = 'tid';
        hide(true);
        ui.go('tips');
        ui.render();
      },
      tipsAll: () => {
        ui.state.tab.tips = 'alla';
        ui.closeAll && $('#dlg').open && ui.close();
        ui.go('tips');
        ui.render();
      },
      tipReset: () => {
        st.S.local.tips = {seen: {}, off: false, last: 0};
        st.touch();
        ui.go('hem');
      },
      timeSet: el => {
        const {id, k} = el.dataset,
          v = u.parseNum(el.value);
        if (v === '' || Number.isNaN(v) || v < 0 || v > (k === 'n' ? 100 : 600)) {
          ui.toast('Skriv ett rimligt tal');
          return ui.render();
        }
        st.commit(
          'Tidsvinst',
          S => {
            const all = (S.settings.time = S.settings.time || {});
            all[id] = {...all[id], [k]: v};
          },
          {silent: true}
        );
      },
      timeReset: () => st.commit('Tidsvinst', S => delete S.settings.time, {silent: true})
    }
  });
})();

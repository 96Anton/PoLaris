/* Hem: nästa sak, resten av dagen och det viktigaste som behöver dig. Allt annat ligger ett klick bort. */
(function () {
  'use strict';
  const {u, st, model: M, ui} = PL;
  const {esc} = u;
  const today = () => u.iso(u.today());
  const nowHM = () => {
    const d = new Date();
    return `${u.pad(d.getHours())}:${u.pad(d.getMinutes())}`;
  };
  const inboxCount = () => PL.all('tasks').filter(t => t.status === 'inbox').length;
  const nextMeeting = () =>
    PL.all('meetings')
      .filter(m => m.date === today() && m.status !== 'Inställt' && (m.time || '99') >= nowHM())
      .sort((a, b) => (a.time || '').localeCompare(b.time || ''))[0];
  const planned = () => [...new Map(M.dayPlan().items.map(i => [i.t.id, i.t])).values()].filter(t => t.status !== 'done');

  /* ---------- Översta ytan: en hälsning och en enda sak att göra ---------- */
  const nextCard = () => {
    const [next] = M.nextUp(1);
    if (next)
      return `<div class="next">
        <p class="lbl">Nästa</p>
        <h2>${esc(next.title)}</h2>
        <p class="small mut">${esc([M.pname(next.pid), next.effort ? u.hrs(M.plannedEffort(next)) : ''].filter(Boolean).join(' · '))}</p>${next.next ? `<p class="small warnc">Nästa steg: ${esc(next.next)}</p>` : ''}
        <div class="row"><button class="pri" data-a="done" data-id="${next.id}">Klar</button><button class="ghost" data-a="edit" data-id="${next.id}">Öppna</button></div></div>`;
    if (inboxCount())
      return `<div class="next">
        <p class="lbl">Nästa</p>
        <h2>${inboxCount() === 1 ? `Sortera ”${esc(PL.all('tasks').find(t => t.status === 'inbox').title)}”` : `Sortera ${inboxCount()} saker`}</h2>
        <p class="small mut">Så hamnar det i din plan.</p>
        <div class="row"><button class="pri" data-a="go" data-v="inkorg">Till inkorgen</button></div></div>`;
    if (PL.all('tasks').length) return '<div class="next"><h2>Inget kvar idag</h2><p class="small mut">Bra jobbat.</p></div>';
    return `<div class="next">
      <h2>Vad har du i huvudet?</h2>
      <div class="row"><button class="pri" data-a="capFocus">Fånga något</button><button class="ghost" data-a="newProject">Nytt projekt</button></div></div>`;
  };
  const hero = () => {
    const h = new Date().getHours(),
      day = M.dayPlan(),
      n = planned().length,
      mt = nextMeeting();
    const parts = [
      day.isToday ? (n ? u.n(n, 'sak', 'saker') + ' idag' : '') : `Ledig idag. Åter ${u.fmtL(day.date)}`,
      mt ? `möte ${esc(mt.time)}` : ''
    ];
    return `<section class="hero" aria-label="Översikt">
      <div>
      <h1>${h < 10 ? 'God morgon' : h < 18 ? 'Hej' : 'God kväll'}${st.S.settings.me ? `, ${esc(st.S.settings.me)}` : ''}</h1>
      <p class="lead">${parts.filter(Boolean).join(' · ') || 'Inget planerat idag'}</p>${h >= 15 && n ? '<button class="sm" data-a="closeDay">Avsluta dagen</button>' : ''}</div>${nextCard()}</section>`;
  };

  /* ---------- Resten av dagen: bara rubriker ---------- */
  const later = () => {
    const [first] = M.nextUp(1),
      rest = planned().filter(t => !first || t.id !== first.id),
      day = M.dayPlan(),
      small = (day.fast || []).length;
    const row = t =>
      `<div class="item"><input type="checkbox" class="ck" data-a="done" data-id="${t.id}" aria-label="Markera klar: ${esc(t.title)}"><button class="t" data-a="edit" data-id="${t.id}">${esc(t.title)}</button>${t.due && t.due < today() ? '<span class="late small">sen</span>' : '<span></span>'}</div>`;
    if (!rest.length && !small) return '';
    return `${rest.slice(0, 4).map(row).join('')}${rest.length > 4 || small ? `<p class="more"><a href="#idag">${[rest.length > 4 ? `${rest.length - 4} till` : '', small ? `${small} i snabbspåret` : ''].filter(Boolean).join(' · ')}</a></p>` : ''}`;
  };

  /* ---------- Behöver dig: de tre viktigaste, en rad var ---------- */
  const act = x => {
    const id = (x.t || x.n || x.i || x.c || {}).id;
    const impact = x.n && x.n.kind === 'impact';
    const m = {
      wait: ['nudge', 'Påminn'],
      waitlong: ['nudge', 'Påminn'],
      unconf: ['confirmDel', 'Bekräftad'],
      window: ['edit', 'Öppna'],
      heldLate: ['heldIn', 'Släpp in'],
      notice: impact ? ['impactMsg', 'Skriv'] : ['noticeDone', 'Klar'],
      intent: ['intentDone', 'Gjort'],
      renew: ['edit', 'Öppna'],
      comm: ['commDone', 'Gjort']
    }[x.kind];
    return m ? `<button class="sm" data-rk="${x.kind}" data-a="${m[0]}" data-id="${id}">${m[1]}</button>` : '';
  };
  const link = (to, label) => `<button class="sm" data-a="go" data-v="${to}">${label}</button>`;
  const feed = () => {
    const rows = [],
      add = (w, text, button) => rows.push({w, text, button});
    M.warnings().forEach(w => add(w.lvl === 'r' ? 9 : 1.5, w.text, w.go ? link(w.go, 'Visa') : ''));
    M.remWeighted().forEach(x => add(x.w || 4, x.short || x.text, act(x)));
    if (inboxCount() && M.nextUp(1).length) add(5.5, `${inboxCount()} i inkorgen`, link('inkorg', 'Sortera'));
    if (M.reviewDue().length) add(5, `${M.reviewDue().length} att omvärdera`, link('omvardera', 'Visa'));
    rows.sort((a, b) => b.w - a.w);
    if (!rows.length) return '';
    const row = r => `<div class="item"><span class="line" title="${esc(r.text)}">${esc(r.text)}</span>${r.button}</div>`;
    return `<div class="feed">${rows.slice(0, 3).map(row).join('')}${rows.length > 3 ? `<details class="more"><summary>${rows.length - 3} till</summary>${rows.slice(3).map(row).join('')}</details>` : ''}</div>`;
  };

  /* ---------- Framåt: möten, leveranser, ändringar och beslut i en tidslinje ---------- */
  const upcoming = () => {
    const t = today(),
      end14 = u.plus(14),
      out = [],
      add = (d, s, o, kind, go) => out.push({d, s, o, kind, go});
    PL.all('meetings')
      .filter(m => m.status !== 'Inställt' && (m.date > t || (m.date === t && (m.time || '99') >= nowHM())) && m.date <= u.plus(7))
      .forEach(m => add(m.date, m.time || '', m, 'Möte', `mote-${m.id}`));
    PL.all('deliverables')
      .filter(d => d.due && d.due >= t && d.due <= end14 && d.status !== 'Levererad' && d.status !== 'Struken')
      .forEach(d => add(d.due, '', d, 'Leverans'));
    PL.all('changes')
      .filter(c => c.window && c.window >= t && c.window <= end14 && !['Genomförd', 'Avbruten', 'Återställd'].includes(c.status))
      .forEach(c => add(c.window, '', c, 'Ändring', `andring-${c.id}`));
    M.windows()
      .filter(w => !w.closed && w.idx <= 10)
      .forEach(w => add(w.date, '', w.t, 'Beslut'));
    return out.sort((a, b) => (a.d + a.s).localeCompare(b.d + b.s));
  };
  const ahead = () => {
    const list = upcoming();
    if (!list.length) return '';
    const row = x =>
      `<div class="item"><span class="d">${x.d === today() ? 'Idag' : esc(u.fmtL(x.d))}${x.s ? ` ${esc(x.s)}` : ''}</span>${x.go ? `<a href="#${x.go}">${esc(M.titleOf(x.o))}</a>` : ui.link(x.o)}<span class="small mut">${x.kind}</span></div>`;
    return `<div class="ahead">${list.slice(0, 8).map(row).join('')}</div>`;
  };

  /* ---------- Sidan ---------- */
  const block = (title, html) => (html ? `<section class="calm"><h2>${title}</h2>${html}</section>` : '');
  const calmHome = () => {
    const n = upcoming().length;
    return `<div class="calmgrid">${block('Sedan', later())}${block('Behöver dig', feed())}</div>${n ? `<details class="calm fold"><summary>Kommande två veckor <span class="mut">${n}</span></summary>${ahead()}</details>` : ''}`;
  };
  const home = () => {
    const S = st.S,
      ws = S.config.workspaces.find(w => w.id === S.settings.ws) || S.config.workspaces[0],
      standard = ws.id === 'hem' && String(ws.widgets) === 'plan,attention,ahead' && !ui.editWs;
    const pick =
      S.config.workspaces.length > 2 || ws.id !== 'hem' || ui.editWs
        ? `<select data-ch="wsPick" aria-label="Arbetsyta">${S.config.workspaces.map(w => `<option value="${w.id}"${w.id === ws.id ? ' selected' : ''}>${esc(w.name)}</option>`).join('')}</select>`
        : '';
    return `<div class="home">${hero()}${standard ? calmHome() : ui.workspace(ws.id)}
      <div class="homefoot">${pick}<button class="ghost sm" data-a="wsEdit">${ui.editWs ? 'Klar' : 'Anpassa'}</button></div></div>`;
  };
  /* Exempeldata ska aldrig kunna förväxlas med egen data */
  PL.banners.push(() =>
    st.S.sample
      ? `<div class="ban quiet"><span>Exempeldata</span><button class="sm" data-a="startReal">Börja på riktigt</button></div>`
      : ''
  );

  PL.module({
    id: 'hem',
    name: 'Hem',
    level: 'grund',
    views: {hem: {title: 'Hem', icon: 'home', render: home}},
    widgets: {attention: {title: 'Behöver dig', render: feed}, ahead: {title: 'Framåt', render: ahead}}
  });
})();

/* PoLaris start: läs data (eller visa lås), kör dagliga rutiner, autolås, länkar in, offline och uppdateringar. */
(function () {
  'use strict';
  const {u, st, model: M, ui, icon} = PL;
  const {$, $$, esc} = u;
  const t0 = performance.now();
  $$('[data-icon]').forEach(el => el.insertAdjacentHTML('afterbegin', icon(el.dataset.icon)));

  /* ---------- Lås ---------- */
  const app = $('#app'),
    lock = $('#lock');
  const opened = () => {
    lock.hidden = true;
    lock.innerHTML = '';
    app.inert = false;
  };
  PL.bus.on('unlocked', opened);
  const lockScreen = msg => {
    ui.closeAll();
    lock.hidden = false;
    app.inert = true;
    lock.innerHTML = `<form class="box" id="unl" autocomplete="off"><span class="lockic">${icon('lock', 26)}</span>
      <h1>PoLaris är låst</h1>
      <p class="mut">Datan är krypterad på den här enheten.</p>${msg ? `<p class="warnbox" role="alert">${esc(msg)}</p>` : ''}<label>Lösenfras<input type="password" id="unP" autocomplete="current-password"></label><button class="pri">Lås upp</button>
      <details class="why">
      <summary>Glömt lösenfrasen?</summary>
      <p>Ingen kan återställa den. Du kan börja om från en säkerhetskopia.</p><button type="button" class="sm" data-a="restoreFresh">Välj säkerhetskopia</button></details></form>`;
    $('#unP').focus();
    $('#unl').onsubmit = async e => {
      e.preventDefault();
      const b = $('#unl .pri');
      b.disabled = true;
      b.textContent = 'Låser upp…';
      try {
        await st.unlock($('#unP').value);
      } catch (err) {
        console.warn(err);
        return lockScreen('Fel lösenfras. Kontrollera Caps Lock och tangentbordets språk.');
      }
      opened();
      start();
    };
  };
  PL.bus.on('locked', () => lockScreen());
  let lastActive = Date.now();
  ['pointerdown', 'keydown', 'scroll'].forEach(e => addEventListener(e, () => (lastActive = Date.now()), {passive: true, capture: true}));
  const autolock = () => {
    if (st.S && !st.locked && st.encrypted() && Date.now() - lastActive > (st.S.settings.autolock || 15) * 60000) st.lock();
  };
  setInterval(autolock, 20000);
  document.addEventListener('visibilitychange', autolock);

  /* ---------- Något gick fel med lagringen: visa vägar vidare, skriv aldrig över ---------- */
  const failed = e => {
    console.error(e);
    $('#main').innerHTML = `<section class="panel narrow">
      <h1>PoLaris kunde inte öppna din data</h1>
      <p>${esc(e.message)}</p>
      <p class="mut">Inget har skrivits över.</p>
      <div class="row"><button class="pri" id="fRetry">Försök igen</button><button id="fRestore">Återställ från säkerhetskopia</button><button id="fRaw">Spara en kopia av den sparade datan</button></div></section>`;
    $('#fRetry').onclick = () => location.reload();
    $('#fRestore').onclick = () => PL.act.restoreFresh();
    $('#fRaw').onclick = async () =>
      ui.saveFile(
        'polaris-radata.json',
        JSON.stringify({state: await PL.db.get('state'), meta: await PL.db.get('meta')}),
        'application/json'
      );
  };
  PL.bus.on('saveError', () =>
    ui.toast('Kunde inte spara på enheten. Gör en säkerhetskopia nu.', {ms: 12000, actions: [{label: 'Säkerhetskopia', a: 'backup'}]})
  );

  PL.banners.push(() =>
    PL.db.mode() === 'mem' ? '<div class="ban bad">Webbläsaren tillåter inte lagring här. Allt försvinner när du stänger fliken.</div>' : ''
  );

  /* ---------- Länkar in: …#fanga=Ring%20Maria%20fredag, från delning, bokmärke eller Power Automate ---------- */
  PL.incoming = () => {
    const m = location.hash.match(/^#fanga=(.*)$/s);
    if (!m || !st.S || st.locked) return false;
    let text;
    try {
      text = decodeURIComponent(m[1].replace(/\+/g, ' '));
    } catch (e) {
      text = m[1];
    }
    history.replaceState(null, '', '#inkorg');
    ui.render();
    if (PL.cards.isMany(text)) {
      PL.act.cardsOpen({text}); // flera rader: välj ett kort eller flera
      return true;
    }
    const f = $('#capIn');
    f.value = text.replace(/\s+/g, ' ').trim().slice(0, 500);
    f.focus();
    f.dispatchEvent(new Event('input')); // användaren bekräftar själv med Enter
    return true;
  };

  /* ---------- Start ---------- */
  let daily = '';
  const routines = () => {
    const d = u.iso(u.today());
    if (daily === d) return;
    daily = d;
    M.snapshot();
    const late = PL.all('tasks').filter(t => M.isOpen(t) && t.due && t.due < d).length;
    M.magasinDaily();
    st.touch();
    if (late) ui.toast(`${u.n(late, 'försenad aktivitet', 'försenade aktiviteter')} ligger först i dagens plan`);
  };
  const start = async () => {
    u.useHolidays = st.S.settings.holidays !== false;
    ui.applyLook();
    if (st.S.settings.onboarded) routines();
    await PL.autoBackup.load().catch(e => console.warn('Säkerhetskopian kunde inte återupptas', e));
    try {
      if (location.search.includes('code=')) await PL.graph.finish();
    } catch (e) {
      console.error(e);
      ui.toast('Inloggningen mot Microsoft 365 misslyckades');
    }
    if (!PL.incoming()) ui.render();
    PL.bootMs = performance.now() - t0;
  };
  setInterval(() => {
    if (!st.S || st.locked) return;
    if (st.S.settings.onboarded) routines();
    if (!$('dialog[open]') && !/INPUT|TEXTAREA|SELECT/.test(document.activeElement.tagName)) ui.render();
  }, 5 * 60000);
  $('#bLock').onclick = () => st.lock();
  $('#bSearch').onclick = () => ui.palette();
  $('#bUndo').onclick = () => PL.act.undo();
  $('#bFocus').onclick = () => PL.act.focusMode();
  $('.skip').onclick = e => {
    e.preventDefault();
    $('#main').focus();
  };

  /* ---------- Offline och uppdatering (bara från en https-adress) ---------- */
  let waiting = null;
  PL.act.updateApp = async () => {
    await st.saveNow();
    if (waiting) waiting.postMessage('aktivera');
  };
  PL.banners.push(() =>
    waiting
      ? '<div class="ban info">En ny version av PoLaris finns. <button class="sm pri" data-a="updateApp">Uppdatera nu</button></div>'
      : ''
  );
  const offline = async () => {
    if ((location.protocol !== 'https:' && location.hostname !== 'localhost') || !('serviceWorker' in navigator) || window.claude) return;
    const had = !!navigator.serviceWorker.controller;
    let reloading = false;
    navigator.serviceWorker.addEventListener('controllerchange', () => {
      if (had && !reloading) {
        reloading = true;
        location.reload();
      }
    });
    const reg = await navigator.serviceWorker.register('sw.js');
    const found = w => {
      waiting = w;
      if (st.S) ui.render();
    };
    if (reg.waiting && had) found(reg.waiting);
    reg.addEventListener('updatefound', () => {
      const w = reg.installing;
      w.addEventListener('statechange', () => {
        if (w.state === 'installed' && navigator.serviceWorker.controller) found(w);
      });
    });
    setInterval(() => reg.update().catch(() => {}), 60 * 60000);
  };

  (async () => {
    try {
      const r = await st.boot();
      if (r === 'locked') lockScreen();
      else {
        if (r === 'new') st.load(PL.blank());
        await start();
      }
    } catch (e) {
      failed(e);
    }
    offline().catch(e => console.warn('Offlineläget kunde inte startas', e));
  })();
})();

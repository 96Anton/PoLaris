/* Självtester. Körs i appen under Diagnostik och av tests/e2e.mjs. De arbetar på en kopia av exempeldatan,
   så användarens data rörs aldrig. */
(function () {
  'use strict';
  const {u, st, model: M} = PL;
  const eq = (a, b, m) => {
    if (JSON.stringify(a) !== JSON.stringify(b))
      throw new Error((m ? m + ': ' : '') + 'väntade ' + JSON.stringify(b) + ', fick ' + JSON.stringify(a));
  };
  const ok = (c, m) => {
    if (!c) throw new Error(m || 'Villkoret uppfylldes inte');
  };
  const iso = fn => () => st.isolated(M.sample(), fn);

  PL.test(
    'Snabbinmatning tolkar projekt, person, nytta, insats och datum',
    iso(() => {
      const {r} = M.parseCapture('Ring leverantören #Passer @Elin !4 2h imorgon /Möte');
      eq(r.title, 'Ring leverantören');
      ok(r.pid, 'projekt saknas');
      eq(r.owner, 'Elin Berg');
      eq(r.value, 4);
      eq(r.effort, 2);
      eq(r.due, u.plus(1));
      eq(r.type, 'Möte');
    })
  );
  PL.test(
    'Snabbinmatning förstår veckodag, +dagar, minuter och väntar',
    iso(() => {
      const a = M.parseCapture('x fre').r;
      ok(u.pd(a.due).getDay() === 5);
      eq(M.parseCapture('x +3').r.due, u.plus(3));
      eq(M.parseCapture('x 30min').r.effort, 0.5);
      ok(M.parseCapture('x väntar').r.wait);
    })
  );
  PL.test('Veckonummer och årsskifte (vecka 53)', () => {
    eq(u.wk('2026-12-31'), 53);
    eq(u.weekKey('2027-01-01'), '2026-v53');
    eq(u.wk('2027-01-04'), 1);
    eq(u.addWorkdays('2026-12-30', 1), '2027-01-04');
    eq(u.monday('2027-01-03'), '2026-12-28');
  });
  PL.test('Svenska helgdagar räknas inte som arbetsdagar', () => {
    eq(u.easter(2027), '2027-03-28');
    ok(!u.isWorkday('2026-12-25'));
    ok(!u.isWorkday('2027-03-26'), 'långfredag');
    ok(!u.isWorkday('2027-06-25'), 'midsommarafton');
    ok(u.isWorkday('2027-01-07'));
    eq(u.addWorkdays('2026-12-23', 1), '2026-12-28');
  });
  PL.test('Personnummer upptäcks med kontrollsiffra', () => {
    ok(M.findPnr('ring 19121212-1212 nu').length === 1, 'giltigt missades');
    ok(M.findPnr('ring 19121212-1213').length === 0, 'ogiltigt flaggades');
    ok(M.findPnr('ordernr 2024-1234').length === 0);
  });
  PL.test(
    'Avidentifiering byter namn och e-post och kan återställas',
    iso(() => {
      const a = M.anonymize('Maria Lind (maria.lind@exempel.se) och Johan');
      ok(!/Maria|Johan|@/.test(a.text), a.text);
      eq(M.deanonymize(a.text, a.map), 'Maria Lind (maria.lind@exempel.se) och Johan Ek');
    })
  );
  PL.test(
    'Prioritering: försenat och hög nytta före lågt',
    iso(S => {
      const a = {id: 'a', value: 5, effort: 1, due: u.plus(-1), deps: []},
        b = {id: 'b', value: 1, effort: 8, due: u.plus(30), deps: []};
      ok(M.score(a) > M.score(b));
    })
  );
  PL.test(
    'Schemaläggning håller kapaciteten och beroenden',
    iso(S => {
      const s = M.schedule();
      s.days.forEach(d => ok(u.sum(d.items, i => i.h) <= d.usable + 0.01, 'överbokad dag ' + d.date));
      const pos = {};
      s.days.forEach((d, i) =>
        d.items.forEach(it => {
          if (pos[it.t.id] === undefined) pos[it.t.id] = i;
        })
      );
      S.tasks
        .filter(t => pos[t.id] !== undefined)
        .forEach(t =>
          (t.deps || []).forEach(dep => {
            if (pos[dep] !== undefined) ok(pos[dep] <= pos[t.id], 'beroende i fel ordning');
          })
        );
    })
  );
  PL.test(
    'Blockerade aktiviteter syns inte i Nästa bästa åtgärd',
    iso(S => {
      const blocked = S.tasks.find(t => M.blocked(t));
      ok(blocked, 'exemplet saknar blockerad');
      ok(!M.ranked().includes(blocked));
    })
  );
  PL.test(
    'Hälsa beräknas och kan ändras med motivering',
    iso(S => {
      const p = S.projects.find(x => x.name.includes('IoT'));
      const h = M.health(p);
      ok(h.calc === 'y' || h.calc === 'r', 'försenat beslut borde ge gul eller röd');
      p.healthOverride = {value: 'g', reason: 'Test'};
      eq(M.health(p).value, 'g');
    })
  );
  PL.test(
    'Kritisk linje följer beroenden',
    iso(S => {
      const p = S.projects.find(x => x.name.includes('passer'));
      const c = M.cpm(p.id);
      ok(c.path.length >= 3, 'för kort kritisk linje');
      const w = M.whatIf(p.id, c.path[0], 10);
      ok(w.finishTo > w.finishFrom, 'försening påverkade inte slutet');
    })
  );
  PL.test(
    'Regel skapar aktivitet när ändring godkänns',
    iso(S => {
      const c = S.changes[0];
      const n = S.tasks.length;
      PL.update(c.id, {status: 'Godkänd'}, 'test');
      ok(S.tasks.length === n + 1, 'ingen aktivitet skapades');
      ok(/Planera driftsättning/.test(S.tasks[S.tasks.length - 1].title));
    })
  );
  PL.test(
    'Återkommande aktivitet skapas när den blir klar',
    iso(S => {
      const t = S.tasks.find(x => x.recur);
      const n = S.tasks.length;
      PL.update(t.id, {status: 'done', doneAt: u.iso(u.today())}, 'test');
      ok(S.tasks.length === n + 1);
      const nx = S.tasks[S.tasks.length - 1];
      eq(nx.status, 'todo');
      ok(nx.due > t.due);
    })
  );
  PL.test(
    'Ångra återställer föregående läge',
    iso(S => {
      const t = S.tasks[0],
        before = t.title;
      PL.update(t.id, {title: 'Ändrad'}, 'test');
      st.undo();
      eq(PL.get(t.id).title, before);
    })
  );
  PL.test('Kryptering: låsa och öppna ger samma text, fel nyckel nekas', async () => {
    if (!PL.crypto.ok()) throw new Error('WebCrypto saknas');
    const salt = PL.crypto.salt();
    const k = await PL.crypto.key('rätt lösenfras', salt, 1000);
    const box = await PL.crypto.seal(k, 'hemligt åäö');
    eq(await PL.crypto.open(k, box), 'hemligt åäö');
    const k2 = await PL.crypto.key('fel lösenfras', salt, 1000);
    let fail = false;
    try {
      await PL.crypto.open(k2, box);
    } catch (e) {
      fail = true;
    }
    ok(fail, 'fel nyckel öppnade');
  });
  PL.test('Migrering från första versionen (v1) till aktuellt schema', () => {
    const v1 = {
      v: 1,
      projects: [
        {
          id: 'p1',
          name: 'X',
          phase: 'Genomförande',
          health: 'y',
          owner: 'Du',
          start: '2026-01-01',
          end: '2026-06-01',
          goal: 'g',
          checks: {}
        }
      ],
      tasks: [{id: 't1', title: 'A', pid: 'p1', status: 'todo', due: '', value: 3, effort: 1, type: 'Aktivitet'}],
      people: [{id: 'x', name: 'N', pids: ['p1']}],
      log: [
        {id: 'l1', pid: 'p1', kind: 'Risk', text: 'R', date: '2026-01-02'},
        {id: 'l2', pid: 'p1', kind: 'Beslut', text: 'B', date: '2026-01-03'}
      ],
      settings: {}
    };
    const {s} = PL.migrate(JSON.parse(JSON.stringify(v1)));
    eq(s.schema, PL.SCHEMA);
    eq(s.tasks.length, 1);
    eq(s.risks.length, 1);
    eq(s.decisions.length, 1);
    eq(s.projects[0].healthOverride.value, 'y');
    ok(Array.isArray(s.notices));
  });
  PL.test('CSV med semikolon och citattecken tolkas rätt', () => {
    const r = u.csvParse('\uFEFFNumber;Short description;State\r\nINC1;"Fel; i kö";Open\r\nINC2;"Säger ""hej""";Closed');
    eq(r.length, 2);
    eq(r[0]['Short description'], 'Fel; i kö');
    eq(r[1]['Short description'], 'Säger "hej"');
  });
  PL.test('Kalenderfil (.ics) kan skapas och läsas tillbaka', () => {
    const t = PL.ics.make([{id: 'a', date: '2026-03-04', time: '09:30', dur: 1.5, title: 'Möte, viktigt'}]);
    const e = PL.ics.parse(t);
    eq(e.length, 1);
    eq(e[0].date, '2026-03-04');
    eq(e[0].time, '09:30');
    eq(e[0].summary, 'Möte, viktigt');
    eq(e[0].dur, 1.5);
  });
  PL.test(
    'Protokoll blir aktiviteter, beslut och risker',
    iso(() => {
      const r = PL.people.parseNotes('- [ ] Skicka underlag @Elin fre\nBeslut: Vi kör etapp 3\nRisk: Budget saknas\nVanlig rad');
      eq(r.length, 3);
      eq(r[0].k, 'task');
      eq(r[0].owner, 'Elin Berg');
      eq(r[1].k, 'decision');
      eq(r[2].k, 'risk');
    })
  );
  PL.test(
    'Klassning stoppar känsligt till molntjänst men inte lokal modell',
    iso(() => {
      ok(!M.aiAllowed([{cls: 'Känslig'}], 'azure').ok);
      ok(M.aiAllowed([{cls: 'Känslig'}], 'ollama').ok);
      ok(!M.aiAllowed([{secret: true}], 'ollama').ok);
    })
  );
  PL.test(
    'Portföljsimulering: mer arbete ger längre väntan',
    iso(() => {
      const a = M.portfolioSim(0),
        b = M.portfolioSim(15);
      ok(b.factor >= a.factor);
    })
  );
  PL.test(
    'Alla vyer kan ritas utan fel',
    iso(S => {
      S.settings.level = 'avancerad';
      const ids = {
        projekt: S.projects[0].id,
        person: S.people[0].id,
        mote: S.meetings[0].id,
        andring: S.changes[0].id,
        tjanst: S.services[0].id
      };
      Object.entries(PL.views).forEach(([k, v]) => {
        const h = v.render(ids[k] || '');
        ok(typeof h === 'string' && h.length > 20, 'tom vy ' + k);
        ok(!/Vyn kunde inte visas/.test(h), k);
      });
      Object.entries(PL.widgets).forEach(([k, w]) => {
        const h = w.render();
        ok(typeof h === 'string', 'widget ' + k);
      });
    })
  );
  PL.test('Prestanda: schemaläggning och sökning med 2 000 aktiviteter', () =>
    st.isolated(M.testData(2000), () => {
      let t0 = performance.now();
      M.schedule();
      const sch = performance.now() - t0;
      t0 = performance.now();
      PL.ui.search('testaktivitet 19');
      const se = performance.now() - t0;
      ok(se < 300, 'sökning tog ' + Math.round(se) + ' ms');
      ok(sch < 300, 'schemaläggning tog ' + Math.round(sch) + ' ms');
    })
  );
  PL.test(
    'Snabbinmatning förstår fraser, klockslag och gissar typ och projekt',
    iso(() => {
      const a = M.parseCapture('Skicka underlag nästa vecka').r;
      eq(u.pd(a.due).getDay(), 5);
      ok(a.due > u.plus(4), 'nästa vecka');
      eq(M.parseCapture('x om 3 dagar').r.due, u.plus(3));
      ok(/-01-15$/.test(M.parseCapture('x 15 jan').r.due));
      const m = M.parseCapture('Avstämning @Maria fre 10:00 #Passer').r;
      ok(m.meeting, 'blev inget möte');
      eq(m.time, '10:00');
      ok(m.ownerId, 'person saknas');
      eq(M.parseCapture('Ring leverantören om API').r.type, 'Kommunikation');
      ok(M.parseCapture('Testa passerkort i hus 9').r.pid, 'projekt gissades inte');
      const w = M.parseCapture('Underlag @Johan väntar').r;
      eq(w.waitOn, 'Johan Ek');
    })
  );
  PL.test(
    'Fånga ett möte skapar möte direkt, planera sker utan formulär',
    iso(S => {
      const n = S.meetings.length;
      PL.act.captureText('Möte @Elin imorgon 14:30 om kort');
      eq(S.meetings.length, n + 1);
      const t = S.tasks.find(x => x.status === 'inbox');
      PL.triage(t.id, 'planera', {}, true);
      ok(PL.get(t.id).due && PL.get(t.id).status === 'todo');
    })
  );
  PL.test('Tal och datum tolkas som folk skriver dem', () => {
    eq(u.parseNum('1,5'), 1.5);
    eq(u.parseNum('2 400 000 kr'), 2400000);
    eq(u.parseNum('2.400.000'), 2400000);
    eq(u.parseNum('2,4 mkr'), 2400000);
    eq(u.parseNum('250 tkr'), 250000);
    eq(u.parseNum(''), '');
    ok(Number.isNaN(u.parseNum('två')));
    eq(u.parseHours('30 min'), 0.5);
    eq(u.parseHours('1 h 30 min'), 1.5);
    eq(u.anyDate('24/12/2027'), '2027-12-24');
    eq(u.anyDate('12/24/2027'), '2027-12-24');
    eq(u.anyDate('2027-12-24T10:00'), '2027-12-24');
    eq(u.anyDate('snart'), '');
  });
  PL.test('Filer: svenska Excel, UTF-8, tomt och fel format', () => {
    eq(u.decodeFile(new Uint8Array([197, 228, 246]).buffer).text, 'Åäö');
    eq(u.decodeFile(new TextEncoder().encode('Åäö').buffer).text, 'Åäö');
    ok(u.decodeFile(new ArrayBuffer(0)).error);
    ok(u.decodeFile(new Uint8Array([0x50, 0x4b, 3, 4]).buffer).error);
  });
  PL.test(
    'Misstag upptäcks: stavning, krockar, cirklar och slut före start',
    iso(S => {
      eq(M.similar('Mraia', 'people').name, 'Maria Lind');
      eq(M.similar('Xylofon', 'people'), null);
      const m = S.meetings[0];
      ok(M.clash({date: m.date, time: m.time, dur: 1}), 'krock missades');
      ok(!M.clash(m, m.id), 'mötet krockar med sig självt');
      const [a, b] = S.tasks.filter(t => t.status === 'todo' && !(t.deps || []).length);
      PL.update(a.id, {deps: [b.id]});
      ok(M.depLoop(b.id, [a.id]), 'cirkel missades');
      ok(M.check('project', {start: '2027-05-01', end: '2027-01-01'}).some(x => x.lvl === 'stop'));
      ok(M.check('task', {due: '0202-01-05', status: 'todo'}).some(x => x.lvl === 'stop'));
      ok(!M.check('task', PL.get(a.id), PL.get(a.id)).some(x => x.lvl !== 'hint'), 'oförändrat formulär ska gå att spara');
    })
  );
  PL.test('Kort: rader, punkter och rubrik tolkas rätt', () => {
    eq(PL.cards.lines('1. Ett\r\n\r\n- Två\n• [ ] Tre\n-5 grader ute\n10.30 möte').join('|'), 'Ett|Två|Tre|-5 grader ute|10.30 möte');
    eq(PL.cards.asOne('\n- Rubrik\n\n  Rad 1\nRad 2\n').note, '  Rad 1\nRad 2');
    eq(PL.cards.guess('Ring Maria\nBoka lokal'), 'many');
    eq(PL.cards.guess('Hej Anton,\nKan du titta på det här?'), 'one');
  });
  PL.test('Tre frågor räknar fram rätt kategori', () => {
    eq(M.q3(0, 0, 1).cat, 'slapp');
    eq(M.q3(1, 0, 0).cat, 'snabb');
    eq(M.q3(1, 0, 1).cat, 'planera');
    eq(M.q3(2, 1, 1).cat, 'idag');
    eq(M.q3(0, 3, 2).cat, 'akut');
    eq(M.q3(3, 2, 1).cat, 'akut');
  });
  PL.test(
    'Triage sätter bevakningstid och omvärderingen hittar förfallna',
    iso(S => {
      const t = S.tasks.find(x => x.status === 'inbox');
      PL.triage(t.id, 'idag', {}, true);
      ok(PL.get(t.id).reviewAt > u.iso(u.today()), 'ingen bevakningstid');
      PL.get(t.id).reviewAt = u.plus(-1);
      ok(
        M.reviewDue().some(x => x.id === t.id),
        'syns inte i kön'
      );
    })
  );
  PL.test(
    'Delegering via triage är obekräftad tills den bekräftas',
    iso(S => {
      const t = S.tasks.find(x => x.status === 'inbox');
      PL.triage(t.id, 'delegera', {waitOn: 'Kalle'}, true);
      const x = PL.get(t.id);
      ok(x.delegated && !x.confirmed);
      x.delegatedAt = u.plus(-5);
      ok(
        M.dueReminders().some(r => r.kind === 'unconf' && r.t.id === t.id),
        'obekräftad saknas bland påminnelser'
      );
    })
  );
  PL.test(
    'Snabbspår får ett eget block och tar inte plats från fokusarbetet',
    iso(S => {
      const t = S.tasks.find(x => x.status === 'inbox');
      PL.triage(t.id, 'snabb', {}, true);
      const p = M.dayPlan();
      ok(
        p.fast.some(x => x.id === t.id),
        'saknas i blocket'
      );
      ok(!p.items.some(i => i.t.id === t.id), 'ligger även i vanliga planen');
      ok(!M.ranked().some(x => x.id === t.id));
    })
  );
  PL.test(
    'Varningspoäng ligger mellan 0 och 18 och ger en åtgärd',
    iso(S =>
      S.projects.forEach(p => {
        const e = M.ews(p);
        ok(e.score >= 0 && e.score <= 18);
        ok(e.step.text);
      })
    )
  );
  PL.test(
    'SBAR-underlag byggs för aktivitet, risk och projekt',
    iso(S => {
      [S.tasks.find(t => M.dependents(t.id).length), S.risks[0], S.projects[0]].forEach(o => {
        const x = PL.triageParts.sbar(o.id);
        ok(x.S && x.B && x.rec.length, M.titleOf(o));
      });
    })
  );
  PL.test(
    'Påminnelser kan snoozas och vägs',
    iso(S => {
      const r = M.remWeighted();
      ok(r.length, 'inga påminnelser');
      S.settings.snooze[r[0].k] = {n: 1, until: u.plus(2)};
      ok(!M.remWeighted().some(x => x.k === r[0].k), 'snoozad syns');
    })
  );
  PL.test(
    'Trepunktsestimat: 2-5h tolkas och PERT-värdet används i planen',
    iso(() => {
      const {r} = M.parseCapture('Skriv rapport 2-5h');
      eq([r.eo, r.ep, r.effort], [2, 5, 3.5]);
      const t = {effort: 3, eo: 2, ep: 7, type: 'Test'};
      eq(Math.round(M.plannedEffort(t) * 100) / 100, 3.5);
    })
  );
  PL.test(
    'Kalibrering lär sig av svar och påverkar planerad insats',
    iso(S => {
      for (let i = 0; i < 6; i++) M.calUpdate('Ändring', 2);
      const f = M.calFactor('Ändring');
      ok(f > 1.4 && f <= 2, 'faktor ' + f);
      ok(M.plannedEffort({effort: 1, type: 'Ändring'}) > 1.4);
      eq(M.calFactor('Möte'), 1);
    })
  );
  PL.test(
    'Ensembleprognos: 50 ≤ 80 ≤ 95 procent och stabil mellan körningar',
    iso(S => {
      const p = S.projects[0];
      const a = M.ensemble(p.id);
      ok(a.p50 <= a.p80 && a.p80 <= a.p95, JSON.stringify(a));
      S.history.unshift({ts: 'x'});
      const b = M.ensemble(p.id);
      eq(a.p80, b.p80, 'samma underlag gav olika svar');
    })
  );
  PL.test(
    'Beslutsfönster räknas bakåt från leveranser och beroenden',
    iso(S => {
      const d = S.tasks.find(t => t.title.startsWith('Godkänn testprotokoll'));
      d.type = 'Beslut';
      const w = M.window(d.id);
      ok(w, 'inget fönster');
      ok(w.idx <= u.wdIndex(d.due), 'fönstret senare än egen deadline');
    })
  );
  PL.test(
    'Magasinet håller tillbaka vid full vecka och släpper in när något blir klart',
    iso(S => {
      for (let i = 0; i < 12; i++)
        S.tasks.push({
          id: 'f' + i,
          title: 'Fyll ' + i,
          status: 'todo',
          effort: 4,
          value: 3,
          due: u.addWorkdays(u.iso(u.today()), 2),
          deps: [],
          type: 'Aktivitet'
        });
      st.reindex();
      const t = S.tasks.find(x => x.status === 'inbox');
      PL.triage(t.id, 'planera', {}, true);
      ok(PL.get(t.id).held, 'hölls inte tillbaka');
      ok(!M.isOpen(PL.get(t.id)), 'räknas som öppen');
      M.release(1);
      ok(!PL.get(t.id).held, 'släpptes inte in');
    })
  );
  PL.test('Arbetsdagsindex hoppar över helger och helgdagar', () => {
    const d = u.addWorkdays(u.iso(u.today()), 7);
    eq(u.wdIndex(d), 7);
  });

  /* ---------- Tillagda i 2.0: varje test bevakar ett fel som hittades i granskningen ---------- */
  PL.test(
    'Tolken förstår vardagssvenska',
    iso(() => {
      const d = s => M.parseCapture(s).r;
      const wd = s => u.pd(d(s).due).getDay();
      eq(wd('Ring Elin på torsdag'), 4);
      eq(d('Ring Elin på torsdag').title, 'Ring Elin');
      eq(d('Rapport senast fredag').title, 'Rapport');
      eq(wd('Rapport senast fredag'), 5);
      eq(d('Boka lokal i morgon').due, u.plus(1));
      eq(d('Svara i övermorgon').due, u.plus(2));
      eq(d('Svara i övermorgon').title, 'Svara');
      const nt = d('Avstämning nästa tisdag 13:00');
      eq(nt.due, u.plus(8, u.monday()));
      eq(nt.title, 'Avstämning');
      ok(nt.meeting);
      eq(d('Avvikelserapport den 5 januari').title, 'Avvikelserapport');
      ok(/-01-05$/.test(d('Avvikelserapport den 5 januari').due));
      eq(d('Klar om två veckor').due, u.plus(14));
      eq(d('Klar v. 12').due.length, 10);
    })
  );
  PL.test(
    'Tolken tar aldrig bort text den inte förstår',
    iso(() => {
      const t = s => M.parseCapture(s).r;
      eq(t('Uppgradera ServiceNow till version 12.30').title, 'Uppgradera ServiceNow till version 12.30');
      eq(t('Jour 24/7 gäller').title, 'Jour 24/7 gäller');
      eq(t('Jour 24/7 gäller').due, '');
      eq(t('Skicka 1/3 av fakturan').title, 'Skicka 1/3 av fakturan');
      eq(t('Ring Maria 10:00').title, 'Ring Maria kl 10:00');
      eq(t('Kolla vad Maria väntar på för svar').wait, false);
      eq(t('Beställ 2 st kortläsare').title, 'Beställ 2 st kortläsare');
    })
  );
  PL.test(
    'Möten får tid, längd och flera deltagare',
    iso(() => {
      const a = M.parseCapture('Workshop @Maria @Elin fre kl 9-11').r;
      ok(a.meeting);
      eq(a.time, '09:00');
      eq(a.dur, 2);
      eq(a.people.length, 2);
      const b = M.parseCapture('Avstämning @Maria imorgon 13.30 30 min').r;
      eq(b.time, '13:30');
      eq(b.dur, 0.5);
      eq(M.parseCapture('Möte @Kalle 10:00').r.title, 'Möte Kalle');
    })
  );
  PL.test('Typ gissas även för ord som börjar på å, ä och ö', () => {
    eq(M.inferType('Ändring av regel'), 'Ändring');
    eq(M.inferType('Återkoppla till Maria'), 'Kommunikation');
    eq(M.inferType('Lansering pilot felanmälan'), 'Leverans');
  });
  PL.test(
    'Avidentifiering klarar Åsa, genitiv, efternamn och namn utanför registret',
    iso(S => {
      S.people.push({id: 'a1', name: 'Åsa Öberg', pids: []}, {id: 'a2', name: 'Örjan Ek', pids: []});
      S.tasks.push({id: 'k', title: 'x', owner: 'Kalle Svensson', status: 'todo', deps: []});
      st.reindex();
      const {text, map} = M.anonymize('Åsa, Örjans plan, Marias budget, Öberg och Kalle Svensson på 070-123 45 67 om etapp 2 2026-12-24');
      ok(!/Åsa|Örjan|Maria|Öberg|Kalle|Svensson|070/.test(text), text);
      ok(/etapp 2 2026-12-24/.test(text), text);
      ok(/Marias? Linds? budget|Maria Linds budget/.test(M.deanonymize(text, map)), M.deanonymize(text, map));
    })
  );
  PL.test(
    'Känsligt utelämnas ur underlag till AI och export',
    iso(S => {
      const p = S.projects[0],
        t = S.tasks.find(x => x.pid === p.id && x.status === 'todo');
      t.title = 'Hemlig larmkod';
      t.cls = 'Känslig';
      const w = M.withoutSensitive('azure', () => PL.comms.status(p.id, 'Beställare') + PL.ai.portfolioText());
      ok(!/Hemlig larmkod/.test(w.value), 'läckte');
      eq(w.left, 1);
      eq(PL.get(t.id).title, 'Hemlig larmkod');
      ok(M.sensitiveIn('text om hemlig larmkod', 'azure').length === 1);
      ok(!M.sensitiveIn('text om hemlig larmkod', 'ollama').length);
      p.cls = 'Känslig';
      ok(!M.withoutSensitive('azure', () => PL.ai.portfolioText()).value.includes(p.name), 'känsligt projekt läckte');
    })
  );
  PL.test(
    'Radering av person rensar alla texter och historiken',
    iso(S => {
      const p = S.people.find(x => x.name === 'Maria Lind');
      S.tasks[0].title = 'Marias och Maria Linds underlag';
      st.log('ändring', 'Kontakt med Maria Lind');
      st.commit('Raderade', X => M.erasePerson(X, p), {full: true});
      ok(!/Maria|Lind\b/.test(JSON.stringify([S.tasks, S.meetings, S.decisions, S.history, S.people])), 'namnet finns kvar');
    })
  );
  PL.test(
    'Ångra tar tillbaka en återkommande aktivitet i ett steg',
    iso(S => {
      const t = S.tasks.find(x => x.recur),
        n = S.tasks.length;
      PL.update(t.id, {status: 'done', doneAt: u.iso(u.today())}, 'Klart');
      eq(S.tasks.length, n + 1);
      eq(st.undo(), 'Klart');
      eq(PL.all('tasks').length, n);
      eq(PL.get(t.id).status, 'todo');
    })
  );
  PL.test('Återkommande hamnar aldrig bakåt i tiden, och månadsskiften stämmer', () => {
    ok(M.nextOccurrence('weekly', u.plus(-21)) > u.iso(u.today()));
    eq(M.nextOccurrence('monthly', '2099-01-31'), '2099-02-28');
    eq(M.nextOccurrence('weekly', '2099-01-05'), '2099-01-12');
  });
  PL.test(
    'Hem, fokusläge och dagens plan är överens om nästa sak',
    iso(() => {
      const [a] = M.nextUp(1),
        first = M.dayPlan()
          .items.map(i => i.t)
          .find(t => !M.blocked(t));
      eq(a.id, first.id);
      eq(M.nextUp(3)[0].id, a.id);
    })
  );
  PL.test(
    'Grindbeslut loggar det verkliga läget',
    iso(async S => {
      const keep = PL.ui.confirm,
        p = S.projects.find(x => x.model === 'agil');
      PL.ui.confirm = async () => true;
      try {
        await PL.act.nextPhase({dataset: {id: p.id}});
      } finally {
        PL.ui.confirm = keep;
      }
      const d = S.decisions[S.decisions.length - 1];
      ok(/0 av \d punkter klara/.test(d.basis), d.basis);
      eq(d.by, 'Maria Lind');
    })
  );
  PL.test('Outlook: UTC-tider, återkommande möten och inställda tillfällen', () => {
    const wrap = x => 'BEGIN:VCALENDAR\n' + x + '\nEND:VCALENDAR',
      ev = x => 'BEGIN:VEVENT\n' + x + '\nEND:VEVENT';
    const [a] = PL.ics.parse(wrap(ev('UID:1\nSUMMARY:Teams\nDTSTART:20270108T090000Z\nDTEND:20270108T103000Z')));
    eq(a.dur, 1.5);
    const w = PL.ics.parse(
      wrap(
        ev(
          'UID:2\nSUMMARY:Vecka\nDTSTART;TZID=W. Europe Standard Time:20260907T090000\nDTEND;TZID=W. Europe Standard Time:20260907T100000\nRRULE:FREQ=WEEKLY;BYDAY=MO\nEXDATE;TZID=W. Europe Standard Time:20270111T090000'
        )
      ),
      {from: '2027-01-01', to: '2027-01-31'}
    );
    eq(
      w.map(x => x.date),
      ['2027-01-04', '2027-01-18', '2027-01-25']
    );
    eq(w[0].time, '09:00');
    const m = PL.ics.parse(wrap(ev('UID:3\nSUMMARY:SG\nDTSTART:20260113T090000\nDTEND:20260113T100000\nRRULE:FREQ=MONTHLY;BYDAY=2TU')), {
      from: '2027-01-01',
      to: '2027-03-31'
    });
    eq(
      m.map(x => x.date),
      ['2027-01-12', '2027-02-09', '2027-03-09']
    );
  });
  PL.test('Text som ser ut som en formel körs inte i Excel', () => {
    ok(u.csvMake([{a: '=HYPERLINK("x")'}], [['a', 'A']]).includes("'=HYPERLINK"));
    ok(u.csvMake([{a: '-5'}], [['a', 'A']]).endsWith('\n-5'));
  });
  PL.test('Importerade filer kan inte smuggla in kod via id', () => {
    const evil = 'x" onmouseover="alert(1)';
    const d = PL.cleanIds({
      tasks: [
        {id: evil, deps: [evil], title: 'a "b" <c>'},
        {id: 'ok1', pid: evil}
      ]
    });
    ok(!/onmouseover/.test(JSON.stringify(d)));
    eq(d.tasks[0].id, d.tasks[1].pid);
    eq(d.tasks[0].id, d.tasks[0].deps[0]);
    eq(d.tasks[0].title, 'a "b" <c>');
    eq(d.tasks[1].id, 'ok1');
  });
  PL.test('Ändringar i två flikar slås ihop utan att något försvinner', () => {
    const o = (id, title) => ({id, title}),
      base = {tasks: [o('a', '1'), o('b', '1'), o('c', '1')], settings: {cap: 6, wip: 5}, history: []};
    const mine = {tasks: [o('a', 'min'), o('c', '1'), o('ny1', 'x')], settings: {cap: 7, wip: 5}, history: [{ts: '2', text: 'min'}]},
      theirs = {
        tasks: [o('a', '1'), o('b', '1'), o('c', 'deras'), o('ny2', 'y')],
        settings: {cap: 6, wip: 3},
        history: [{ts: '1', text: 'deras'}]
      };
    const r = PL.merge(base, mine, theirs);
    eq(
      r.tasks.map(t => t.id + t.title),
      ['amin', 'cderas', 'ny2y', 'ny1x']
    );
    eq(r.settings, {cap: 7, wip: 3});
    eq(
      r.history.map(h => h.text),
      ['min', 'deras']
    );
  });
})();

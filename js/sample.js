/* Påhittad testdata för självtesterna och webbläsartesterna. Visas aldrig i appen. */
(function () {
  'use strict';
  const {u} = PL;
  const M = PL.model;

  /* ---------- Exempeldata ---------- */
  M.sample = () => {
    const S = PL.blank();
    M.ensure(S);
    S.sample = true;
    S.settings.onboarded = true;
    const P = o => {
      o.id = o.id || u.uid();
      o.created = u.plus(-60);
      S.projects.push(o);
      return o;
    };
    const per = o => {
      o.id = u.uid();
      o.created = u.plus(-50);
      o.mood = o.mood || [];
      o.legal = o.legal || 'Allmänt intresse';
      S.people.push(o);
      return o;
    };
    const maria = per({
      name: 'Maria Lind',
      role: 'Beställare, fastighetschef',
      email: 'maria.lind@exempel.se',
      power: 'h',
      interest: 'h',
      cadence: 14,
      last: u.plus(-16),
      mood: [
        {date: u.plus(-40), v: 1},
        {date: u.plus(-16), v: 0, note: 'Orolig för tidplanen'}
      ]
    });
    const elin = per({
      name: 'Elin Berg',
      role: 'Säkerhetssamordnare',
      email: 'elin.berg@exempel.se',
      power: 'l',
      interest: 'h',
      cadence: 7,
      last: u.plus(-3)
    });
    const johan = per({
      name: 'Johan Ek',
      role: 'IT-förvaltningsledare',
      email: 'johan.ek@exempel.se',
      power: 'h',
      interest: 'l',
      cadence: 21,
      last: u.plus(-12)
    });
    const lev = per({
      name: 'Leverantör AB',
      role: 'Leverantör passersystem',
      email: 'support@exempel.se',
      power: 'l',
      interest: 'l',
      cadence: 14,
      last: u.plus(-5)
    });
    const sg = per({
      name: 'Styrgruppen',
      role: 'Styrgrupp digitalisering',
      email: 'styrgrupp@exempel.se',
      power: 'h',
      interest: 'h',
      cadence: 30,
      last: u.plus(-28)
    });
    const p1 = P({
      name: 'Digitalt passersystem',
      kind: 'Projekt',
      area: 'Säkerhet',
      model: 'pps',
      phase: 'Genomförande',
      status: 'Aktivt',
      owner: 'Du',
      sponsor: maria.id,
      start: u.plus(-90),
      end: u.plus(55),
      goal: 'Ersätta nyckelhantering med digitala passerkort i 12 byggnader',
      cls: 'Intern',
      budget: {total: 2400000, spent: 1650000, earned: 1500000},
      checks: {}
    });
    const p2 = P({
      name: 'IoT-sensorer energi',
      kind: 'Projekt',
      area: 'Energi',
      model: 'agil',
      phase: 'Sprintar',
      status: 'Aktivt',
      owner: 'Du',
      sponsor: maria.id,
      start: u.plus(-20),
      end: u.plus(120),
      goal: 'Mäta temperatur och energi i realtid för att sänka förbrukningen 10 %',
      cls: 'Intern',
      budget: {total: 900000, spent: 120000},
      checks: {}
    });
    const p3 = P({
      name: 'Felanmälan i ServiceNow',
      kind: 'Projekt',
      area: 'Service',
      model: 'pps',
      phase: 'Genomförande',
      status: 'Aktivt',
      owner: 'Du',
      sponsor: johan.id,
      start: u.plus(-60),
      end: u.plus(25),
      goal: 'All felanmälan för fastigheter via ITSM-portalen',
      cls: 'Intern',
      budget: {total: 600000, spent: 380000},
      checks: {}
    });
    const p4 = P({
      name: 'Uppdrag: Konsultuppföljning',
      kind: 'Uppdrag',
      area: 'Styrning',
      model: 'enkel',
      phase: 'Pågår',
      status: 'Aktivt',
      owner: 'Du',
      start: u.plus(-30),
      end: u.plus(60),
      goal: 'Följa upp konsultavtal och förlängningar',
      cls: 'Intern',
      budget: {},
      checks: {}
    });
    maria.pids = [p1.id, p2.id];
    elin.pids = [p1.id];
    johan.pids = [p2.id, p3.id];
    lev.pids = [p1.id];
    sg.pids = [p1.id, p2.id, p3.id];
    const s1 = {
      id: u.uid(),
      name: 'Passersystem',
      kind: 'System',
      owner: johan.id,
      status: 'Planerad',
      sla: 'Vardagar 07–17, åtgärd inom 4 h',
      opsBudget: 180000
    };
    const s2 = {
      id: u.uid(),
      name: 'ServiceNow felanmälan',
      kind: 'Tjänst',
      owner: johan.id,
      status: 'I förvaltning',
      sla: 'Prio 1 inom 2 h'
    };
    const s3 = {
      id: u.uid(),
      name: 'Fastighetsnät (VLAN sensorer)',
      kind: 'System',
      owner: johan.id,
      status: 'I förvaltning',
      sla: 'Dygnet runt'
    };
    S.services.push(s1, s2, s3);
    const D = o => {
      o.id = u.uid();
      o.created = u.plus(-40);
      S.deliverables.push(o);
      return o;
    };
    const d1 = D({title: 'Etapp 2 driftsatt (hus 4–8)', pid: p1.id, due: u.plus(18), status: 'Pågår', mgmt: true, services: [s1.id]});
    const d2 = D({title: 'Testprotokoll hus 4 godkänt', pid: p1.id, due: u.plus(2), status: 'Pågår', services: [s1.id]});
    const d3 = D({title: 'Sensorpilot i två byggnader', pid: p2.id, due: u.plus(35), status: 'Planerad', mgmt: true, services: [s3.id]});
    const d4 = D({title: 'Utbildning fastighetsvärdar', pid: p3.id, due: u.plus(14), status: 'Planerad', services: [s2.id]});
    const T = (title, pid, status, due, value, effort, type, extra = {}) => {
      const t = {
        id: u.uid(),
        title,
        pid,
        status,
        due,
        value,
        effort,
        type,
        owner: 'Du',
        deps: [],
        cls: 'Intern',
        created: u.plus(-(5 + Math.floor(Math.random() * 20))),
        doneAt: status === 'done' ? u.plus(-Math.floor(1 + Math.random() * 10)) : '',
        ...extra
      };
      S.tasks.push(t);
      return t;
    };
    const t1 = T('Godkänn testprotokoll passerkort, hus 4', p1.id, 'todo', u.plus(1), 5, 1, 'Leverans', {did: d2.id, requester: maria.id});
    const t2 = T('Svar från leverantör om API till låssystemet', p1.id, 'wait', u.plus(3), 4, 0.5, 'Begäran', {
      waitOn: 'Leverantör AB',
      follow: u.iso(u.today()),
      waitSince: u.plus(-6)
    });
    const t3 = T('Ändringsbegäran för driftsättning etapp 2', p1.id, 'todo', u.plus(6), 5, 2, 'Ändring', {did: d1.id, deps: [t1.id]});
    T('Utbilda vaktmästare i nya kortsystemet', p1.id, 'todo', u.plus(15), 3, 3, 'Utbildning', {did: d1.id, deps: [t3.id]});
    T('Driftsättning etapp 2', p1.id, 'todo', u.plus(18), 5, 4, 'Leverans', {did: d1.id, deps: [t3.id, t2.id]});
    T('Ändringsbegäran: brandväggsregel för sensorer', p2.id, 'doing', u.plus(4), 4, 1, 'Ändring');
    T('Workshop med drifttekniker om sensorplacering', p2.id, 'todo', u.plus(9), 3, 3, 'Möte');
    T('Välj två pilotbyggnader', p2.id, 'todo', u.plus(-2), 4, 1.5, 'Beslut', {did: d3.id, requester: maria.id});
    T('Konfigurera kategorier för felanmälan', p3.id, 'doing', u.plus(5), 3, 2, 'Ändring');
    T('Utbildningsmaterial för fastighetsvärdar', p3.id, 'todo', u.plus(10), 3, 4, 'Leverans', {did: d4.id});
    T('Beslut om förlängning av konsultavtal', p4.id, 'todo', u.plus(6), 4, 0.5, 'Beslut', {requester: sg.id});
    T('Veckorapport till beställare', '', 'todo', u.nextWorkday(u.plus((5 - u.today().getDay() + 7) % 7)), 3, 0.5, 'Kommunikation', {
      recur: 'weekly'
    });
    T('Uppföljning incident: larm utan passage', p1.id, 'done', '', 3, 1, 'Incident');
    T('Lansering pilot felanmälan', p3.id, 'done', u.plus(-8), 5, 2, 'Leverans');
    T('Kravlista sensorplattform', p2.id, 'done', u.plus(-5), 4, 3, 'Leverans');
    T('Ring Elin om behörighetsnivåer', p1.id, 'inbox', '', 0, 0, '');
    T('Kolla om budgeten för etapp 3 är beslutad', '', 'inbox', '', 0, 0, '');
    S.changes.push({
      id: u.uid(),
      title: 'Ny brandväggsregel för sensornätet',
      pid: p2.id,
      services: [s3.id],
      risk: 'Medel',
      status: 'Inskickad',
      window: u.plus(8),
      cab: u.plus(5),
      ext: 'CHG0012345',
      impact: 'Ingen påverkan för användare',
      rollback: 'Ta bort regeln',
      created: u.plus(-3),
      checks: {}
    });
    S.changes.push({
      id: u.uid(),
      title: 'Nya kategorier i felanmälan',
      pid: p3.id,
      services: [s2.id],
      risk: 'Låg',
      status: 'Genomförd',
      window: u.plus(-9),
      ext: 'CHG0012001',
      created: u.plus(-20),
      checks: {}
    });
    S.incidents.push({
      id: u.uid(),
      title: 'Felanmälningar hamnar i fel kö',
      service: s2.id,
      pid: p3.id,
      date: u.plus(-7),
      sev: '3',
      status: 'Öppen',
      ext: 'INC0098765',
      created: u.plus(-7)
    });
    S.risks.push({
      id: u.uid(),
      pid: p1.id,
      text: 'Leverantören hinner inte leverera API före etapp 2',
      prob: 3,
      cons: 4,
      owner: 'Du',
      action: 'Daglig avstämning, plan B med manuell import',
      status: 'Öppen',
      created: u.plus(-10)
    });
    S.risks.push({
      id: u.uid(),
      pid: p2.id,
      text: 'Förvaltningen saknar tid att ta emot sensorplattformen',
      prob: 4,
      cons: 4,
      owner: 'Johan Ek',
      action: 'Boka överlämningsplan i januari',
      status: 'Öppen',
      created: u.plus(-5)
    });
    S.decisions.push({
      id: u.uid(),
      pid: p1.id,
      date: u.plus(-8),
      text: 'Etapp 2 omfattar hus 4–8',
      by: 'Styrgruppen',
      basis: 'Lägesrapport december',
      doc: 'Upprättad handling',
      cls: 'Intern'
    });
    S.decisions.push({
      id: u.uid(),
      pid: p2.id,
      date: u.plus(-15),
      text: 'Agilt arbetssätt med tvåveckorssprintar',
      by: 'Maria Lind',
      basis: 'Förstudie',
      doc: 'Arbetsmaterial',
      cls: 'Intern'
    });
    S.meetings.push({
      id: u.uid(),
      title: 'Avstämning passersystem',
      date: u.iso(u.today()),
      time: '13:00',
      dur: 1,
      pids: [p1.id],
      people: [maria.id, elin.id],
      purpose: 'Gå igenom testresultat',
      outcome: 'Beslut om etapp 2-start',
      status: 'Planerat',
      agenda: '',
      notes: ''
    });
    S.meetings.push({
      id: u.uid(),
      title: 'Styrgrupp digitalisering',
      date: u.plus(7),
      time: '09:00',
      dur: 2,
      pids: [p1.id, p2.id, p3.id],
      people: [sg.id],
      purpose: 'Lägesrapport',
      outcome: 'Beslut om etapp 3',
      status: 'Planerat'
    });
    S.comms.push({
      id: u.uid(),
      pid: p1.id,
      audience: 'Styrgrupp',
      message: 'Läge, avvikelser och beslut',
      channel: 'Möte',
      freq: 30,
      last: u.plus(-28)
    });
    S.comms.push({
      id: u.uid(),
      pid: p1.id,
      audience: 'Medarbetare i hus 4–8',
      message: 'Nya passerkort och när de gäller',
      channel: 'Intranät',
      freq: 14,
      last: u.plus(-20)
    });
    S.consultants.push({
      id: u.uid(),
      name: 'Konsult Systemintegration AB',
      pid: p1.id,
      rate: 1250,
      cap: 800,
      used: 690,
      end: u.plus(40),
      renewBy: u.plus(12)
    });
    S.intents.push({id: u.uid(), trigger: 'meeting', person: maria.id, then: 'Ta upp budget för etapp 3', active: true});
    S.notes.push({
      id: u.uid(),
      title: 'Tankar om etapp 3',
      pid: p1.id,
      text: 'Kolla med @Johan om #Passer kan återanvända nätet från #IoT. Behöver beslut av styrgruppen.',
      doc: 'Arbetsmaterial',
      cls: 'Intern',
      created: u.plus(-4)
    });
    S.metrics.saved[u.weekKey()] = {min: 45, items: {'Statusrapport genererad': 1, 'Påminnelse kopierad': 3}};
    for (let i = 14; i >= 0; i--)
      S.snaps[u.plus(-i)] = {open: 9 + (i % 3), late: Math.max(0, 3 - (i >> 2)), wip: 2, inbox: 2, wait: 1, waitAge: 6 - i * 0.3};
    PL.COLLS.forEach(c => S[c].forEach(o => (o.demo = true))); // så att "Börja på riktigt" bara tar bort exemplen
    return S;
  };
  M.testData = (n = 2000) => {
    const S = M.sample();
    const pids = S.projects.map(p => p.id);
    for (let i = 0; i < n; i++)
      S.tasks.push({
        id: 'x' + i,
        title: 'Testaktivitet ' + i,
        pid: pids[i % pids.length],
        status: ['todo', 'doing', 'wait', 'done'][i % 4],
        due: u.plus((i % 60) - 20),
        value: 1 + (i % 5),
        effort: 1 + (i % 4),
        type: 'Aktivitet',
        owner: 'Du',
        deps: [],
        cls: 'Intern',
        created: u.plus(-(i % 90)),
        doneAt: i % 4 === 3 ? u.plus(-(i % 30)) : ''
      });
    return S;
  };
  /* Webbläsartesterna börjar här */
  PL.useSample = () => {
    PL.st.load(M.sample());
    M.snapshot();
    PL.st.touch();
    PL.ui.applyLook();
    PL.ui.go('hem');
  };
})();

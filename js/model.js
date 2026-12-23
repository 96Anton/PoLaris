/* PoLaris modell: standardkonfiguration, objekttyper, prioritering, schemaläggning, hälsa, regler och analys. */
(function () {
  'use strict';
  const {u, st} = PL;
  const M = (PL.model = {});

  /* ---------- Konstanter ---------- */
  M.TSTAT = [
    ['inbox', 'Inkorg'],
    ['todo', 'Att göra'],
    ['doing', 'Pågår'],
    ['wait', 'Väntar på annan'],
    ['done', 'Klart'],
    ['dropped', 'Släppt']
  ];
  M.BOARD = ['todo', 'doing', 'wait', 'done'];
  M.CLS = ['Öppen', 'Intern', 'Känslig'];
  M.DOC = ['Arbetsmaterial', 'Upprättad handling'];
  M.LEGAL = ['Allmänt intresse', 'Myndighetsutövning', 'Avtal', 'Rättslig förpliktelse', 'Berättigat intresse (ej myndighetsutövning)'];
  M.CHSTAT = ['Utkast', 'Inskickad', 'Godkänd', 'Genomförd', 'Återställd', 'Avbruten'];
  M.DSTAT = ['Planerad', 'Pågår', 'Levererad', 'Struken'];
  M.HEALTH = {g: 'Grön', y: 'Gul', r: 'Röd'};
  M.slabel = k => (st.S && st.S.config.labels && st.S.config.labels[k]) || (M.TSTAT.find(s => s[0] === k) || [k, k])[1];

  /* ---------- Standardkonfiguration ---------- */
  const ph = (name, checks, tasks = []) => ({name, checks, tasks});
  M.defaultConfig = () => ({
    types: ['Aktivitet', 'Leverans', 'Ändring', 'Incident', 'Problem', 'Begäran', 'Möte', 'Beslut', 'Kommunikation', 'Utbildning'],
    models: [
      {
        id: 'pps',
        name: 'PPS',
        phases: [
          ph('Idé', ['Behov och nytta beskrivet', 'Beställare identifierad', 'Grov kostnadsbild']),
          ph(
            'Förstudie',
            [
              'Nuläge och målbild',
              'Alternativ utredda, även befintliga system',
              'Informationssäkerhetsklassning gjord',
              'Rekommendation till beslut'
            ],
            [{title: 'Skriv förstudierapport', type: 'Leverans', effort: 8, offset: 20}]
          ),
          ph(
            'Planering',
            ['Projektplan och tidplan', 'Resurser bokade', 'Riskanalys gjord', 'Kommunikationsplan klar', 'Mottagare i förvaltning utsedd'],
            [
              {title: 'Projektplan', type: 'Leverans', effort: 6, offset: 14},
              {title: 'Kommunikationsplan', type: 'Kommunikation', effort: 2, offset: 14}
            ]
          ),
          ph(
            'Genomförande',
            [
              'Leveranser enligt plan',
              'Ändringar via ändringshantering',
              'Test och acceptans klar',
              'Användare utbildade',
              'Införande och användning följs upp'
            ],
            [
              {title: 'Utbildningsplan för användare', type: 'Utbildning', effort: 3, offset: 30},
              {title: 'Följ upp användningen efter införande', type: 'Aktivitet', effort: 2, offset: 60}
            ]
          ),
          ph(
            'Avslut',
            [
              'Överlämning till förvaltning klar',
              'SLA och driftavtal på plats',
              'Erfarenheter dokumenterade',
              'Slutrapport',
              'Personuppgifter och anteckningar gallrade'
            ],
            [
              {title: 'Slutrapport', type: 'Leverans', effort: 4, offset: 10},
              {title: 'Gallra personuppgifter och anteckningar', type: 'Aktivitet', effort: 1, offset: 14}
            ]
          )
        ]
      },
      {
        id: 'pm3',
        name: 'PM³-inspirerat förvaltningsuppdrag',
        phases: [
          ph('Behov', ['Behov registrerat', 'Nytta bedömd']),
          ph('Prioritering', ['Prioriterat i förvaltningsgrupp', 'Finansiering klar']),
          ph('Genomförande', ['Ändring via ändringshantering', 'Test klar']),
          ph('Leverans', ['Driftsatt', 'Användare informerade']),
          ph('Uppföljning', ['Nytta följd upp'])
        ]
      },
      {
        id: 'agil',
        name: 'Agilt',
        phases: [
          ph('Backlog', ['Produktmål', 'Backlog prioriterad']),
          ph('Sprintar', ['Sprintmål', 'Demo hållen']),
          ph('Release', ['Release godkänd', 'Ändring registrerad']),
          ph('Uppföljning', ['Retrospektiv', 'Nytta mätt'])
        ]
      },
      {id: 'enkel', name: 'Litet uppdrag', phases: [ph('Pågår', ['Mål tydligt']), ph('Klart', ['Avstämt med beställare'])]}
    ],
    templates: [
      {
        id: 'sys',
        name: 'Systeminförande',
        model: 'pps',
        deliverables: [
          {title: 'Kravspecifikation', offset: 30},
          {title: 'Driftsättning', offset: 90, mgmt: true}
        ],
        tasks: [
          {title: 'Identifiera intressenter', type: 'Aktivitet', effort: 2, offset: 5},
          {title: 'Informationssäkerhetsklassning', type: 'Aktivitet', effort: 3, offset: 15},
          {title: 'Ändringsbegäran inför driftsättning', type: 'Ändring', effort: 2, offset: 75}
        ],
        comms: [
          {audience: 'Styrgrupp', message: 'Läge, avvikelser, beslut', channel: 'Möte', freq: 30},
          {audience: 'Användare', message: 'Vad förändras och när', channel: 'Intranät', freq: 30}
        ]
      },
      {
        id: 'chg',
        name: 'Ändring i befintligt system',
        model: 'pm3',
        deliverables: [{title: 'Driftsatt ändring', offset: 30, mgmt: true}],
        tasks: [
          {title: 'Skriv ändringsbegäran', type: 'Ändring', effort: 1, offset: 3},
          {title: 'Test i testmiljö', type: 'Aktivitet', effort: 3, offset: 20}
        ],
        comms: [{audience: 'Förvaltning', message: 'Planerad ändring och påverkan', channel: 'E-post', freq: 14}]
      },
      {
        id: 'small',
        name: 'Litet uppdrag',
        model: 'enkel',
        deliverables: [],
        tasks: [{title: 'Stäm av mål med beställaren', type: 'Möte', effort: 1, offset: 2}],
        comms: []
      }
    ],
    checklists: {
      golive: {
        name: 'Go/no-go inför driftsättning',
        items: [
          'Test och acceptans godkända',
          'Återställningsplan testad',
          'Förvaltning och support informerade',
          'Användare informerade',
          'Ändringsbegäran godkänd i CAB',
          'Ansvarig på plats under och efter driftsättning',
          'Kommunikation vid störning förberedd'
        ]
      },
      handover: {
        name: 'Överlämning till förvaltning',
        items: [
          'Driftdokumentation överlämnad',
          'Supportprocess och kontaktvägar klara',
          'Kunskapsartiklar publicerade',
          'SLA och driftavtal på plats',
          'Driftbudget beslutad',
          'Förvaltningsledare har bekräftat mottagande',
          'Behörigheter överlämnade'
        ]
      },
      absence: {
        name: 'Inför frånvaro',
        items: ['Ersättare utsedd', 'Överlämning skickad', 'Autosvar satt', 'Väntande ärenden kommunicerade']
      },
      briefing: {
        name: 'Briefing före möte',
        items: ['Syfte och önskat utfall', 'Vem fattar beslut', 'Underlag skickat', 'Risker och känsliga frågor']
      }
    },
    fields: {},
    labels: {},
    rules: [
      {
        id: 'r1',
        on: 'changes',
        field: 'status',
        to: 'Godkänd',
        act: 'task',
        title: 'Planera driftsättning för {title}',
        offset: 2,
        active: true
      },
      {
        id: 'r2',
        on: 'deliverables',
        field: 'status',
        to: 'Levererad',
        act: 'task',
        title: 'Starta överlämning till förvaltning: {title}',
        offset: 3,
        active: true,
        cond: 'mgmt'
      },
      {
        id: 'r3',
        on: 'projects',
        field: 'status',
        to: 'Avslutat',
        act: 'task',
        title: 'Gallra personuppgifter och anteckningar i {name}',
        offset: 14,
        active: true
      }
    ],
    prompts: [
      {
        id: 'actions',
        name: 'Anteckningar till beslut och aktiviteter',
        text: 'Gå igenom mötesanteckningarna nedan. Svara ENDAST med JSON i formatet {"aktiviteter":[{"titel":"","ansvarig":"","deadline":"ÅÅÅÅ-MM-DD eller tom"}],"beslut":[{"text":""}],"risker":[{"text":""}]}. Hitta inte på något som inte står i texten.\n\n{data}'
      },
      {
        id: 'status',
        name: 'Statusrapport',
        text: 'Skriv om underlaget nedan till en kort statusrapport på svenska för mottagaren {mottagare}. Börja med läget i en mening, lyft avvikelser, risker och vad som behövs från mottagaren. Högst 200 ord. Hitta inte på uppgifter.\n\n{data}'
      },
      {
        id: 'risks',
        name: 'Föreslå risker',
        text: 'Du är en erfaren projektledare i offentlig sektor. Föreslå upp till 8 konkreta risker för projektet nedan. Svara ENDAST med JSON {"risker":[{"text":"","sannolikhet":1,"konsekvens":1,"atgard":""}]}.\n\n{data}'
      },
      {
        id: 'ask',
        name: 'Fråga om portföljen',
        text: 'Besvara frågan utifrån portföljdata nedan. Svara kort på svenska och hänvisa till projekt och aktiviteter vid namn. Säg om svaret inte går att utläsa.\n\nFråga: {fraga}\n\n{data}'
      },
      {
        id: 'premortem',
        name: 'Pre-mortem',
        text: 'Anta att projektet nedan har misslyckats om ett år. Lista de mest troliga orsakerna. Svara ENDAST med JSON {"risker":[{"text":"","sannolikhet":1,"konsekvens":1,"atgard":""}]}.\n\n{data}'
      }
    ],
    reportTpl: {
      Styrgrupp: {tone: 'Kort och beslutsinriktat', sections: ['lage', 'avvikelser', 'beslut', 'ekonomi', 'risker']},
      Beställare: {tone: 'Nytta och tidplan i fokus', sections: ['lage', 'klart', 'nasta', 'avvikelser', 'risker']},
      Förvaltning: {tone: 'Vad som kommer att påverka driften', sections: ['lage', 'kommande', 'andringar', 'overlamning']},
      Leverantör: {tone: 'Konkreta åtaganden och datum', sections: ['nasta', 'vantar', 'avvikelser']},
      Användare: {tone: 'Enkelt och konkret, vad förändras för mig', sections: ['lage', 'kommande']}
    },
    workspaces: [
      {id: 'hem', name: 'Hem', widgets: ['plan', 'attention', 'ahead']},
      {
        id: 'oversikt',
        name: 'Översikt (alla widgets)',
        widgets: [
          'warn',
          'plan',
          'reminders',
          'inbox',
          'review',
          'magasin',
          'windows',
          'fast',
          'wait',
          'meetings',
          'deliv',
          'ews',
          'load',
          'delivered',
          'saved'
        ]
      }
    ],
    profiles: [
      {id: 'mon', name: 'Måndagsplanering', widgets: ['warn', 'inbox', 'weekload', 'plan', 'wait', 'deliv', 'comms'], density: 'std'},
      {id: 'sg', name: 'Styrgruppsdag', widgets: ['warn', 'ews', 'portfolio', 'risks', 'decisions', 'deliv', 'meetings'], density: 'std'},
      {id: 'focus', name: 'Fokusdag', widgets: ['plan', 'reminders', 'delivered'], density: 'air'}
    ]
  });
  M.defaultSettings = () => ({
    me: '',
    cap: 6.5,
    buffer: 15,
    wip: 5,
    waitDays: 3,
    theme: 'dark',
    density: 'std',
    big: false,
    motion: true,
    level: 'grund',
    modules: {},
    autolock: 15,
    start: 'hem',
    stress: false,
    onboarded: false,
    lastBackup: null,
    savedSearches: [],
    w: {value: 3, urgency: 3, quick: 1, block: 1},
    captureDirect: false,
    ws: 'hem',
    backupDays: 7,
    ai: {
      provider: 'manual',
      anonymize: true,
      azure: {endpoint: '', deployment: '', apiVersion: '2024-06-01'},
      ollama: {url: 'http://localhost:11434', model: 'llama3.1'},
      approved: {manual: 'Microsoft Copilot (godkänd)', azure: '', ollama: ''},
      approvedOk: {manual: true, azure: false, ollama: false}
    },
    graph: {on: false, clientId: '', tenant: 'organizations', write: false},
    side: false,
    closedDays: {},
    weekClosed: {},
    hiddenSuggest: {},
    review: {akut: 1, idag: 1, planera: 5, delegera: 3, snabb: 2},
    fastBlock: 0.5,
    snooze: {},
    remStats: {}
  });
  const deep = (t, s) => {
    Object.entries(s).forEach(([k, v]) => {
      if (t[k] === undefined) t[k] = u.clone(v);
      else if (v && typeof v === 'object' && !Array.isArray(v) && t[k] && typeof t[k] === 'object') deep(t[k], v);
    });
    return t;
  };
  /* Fyller på med nya standardvärden och flyttar äldre inställningar till sin nya plats. Rör aldrig användarens egna val. */
  M.ensure = S => {
    const s = S.settings;
    if (!s.themeV4) {
      if (s.theme !== 'hc') s.theme = 'dark'; // mörkt är standard från 2.1
      s.themeV4 = true;
    }
    deep(s, M.defaultSettings());
    deep(S.config, M.defaultConfig());
    if (!s.wsV4) {
      const hem = S.config.workspaces.find(w => w.id === 'hem');
      if (hem) hem.widgets = ['plan', 'attention', 'ahead'];
      s.wsV4 = true;
    }
    if (s.recent) {
      S.local.recent = s.recent;
      delete s.recent;
    }
    if (s.rep) {
      S.local.rep = s.rep;
      delete s.rep;
    }
    return S;
  };
  M.unlink = (S, id) => {
    S.tasks.forEach(t => {
      if (t.deps) t.deps = t.deps.filter(x => x !== id);
      if (t.pid === id) t.pid = '';
      if (t.did === id) t.did = '';
      if (t.requester === id) t.requester = '';
    });
    ['people', 'meetings'].forEach(c =>
      S[c].forEach(o => {
        if (o.pids) o.pids = o.pids.filter(x => x !== id);
        if (o.people) o.people = o.people.filter(x => x !== id);
      })
    );
    ['deliverables', 'changes'].forEach(c =>
      S[c].forEach(o => {
        if (o.services) o.services = o.services.filter(x => x !== id);
        if (o.pid === id) o.pid = '';
      })
    );
    ['decisions', 'risks', 'comms', 'consultants', 'incidents', 'notes'].forEach(c =>
      S[c].forEach(o => {
        if (o.pid === id) o.pid = '';
      })
    );
  };

  /* ---------- Objekttyper och fält (driver formulär, sök, export) ---------- */
  const opts = {
    proj: () => {
      const last = {};
      PL.all('tasks').forEach(t => {
        if (t.pid) {
          const ts = t.upd || t.createdTs || t.created || '';
          if (!last[t.pid] || ts > last[t.pid]) last[t.pid] = ts;
        }
      });
      return [
        ['', '– inget –'],
        ...PL.all('projects')
          .slice()
          .sort((a, b) => (a.status === 'Avslutat') - (b.status === 'Avslutat') || (last[b.id] || '').localeCompare(last[a.id] || ''))
          .map(p => [p.id, p.name + (p.status === 'Avslutat' ? ' (avslutat)' : '')])
      ];
    },
    people: () => [['', '– ingen –'], ...PL.all('people').map(p => [p.id, p.name])],
    peopleM: () => PL.all('people').map(p => [p.id, p.name]),
    projM: () => PL.all('projects').map(p => [p.id, p.name]),
    serv: () => PL.all('services').map(s => [s.id, s.name]),
    deliv: o => [
      ['', '– ingen –'],
      ...PL.all('deliverables')
        .filter(d => !o || !o.pid || d.pid === o.pid)
        .map(d => [d.id, d.title])
    ],
    tasks: o =>
      PL.all('tasks')
        .filter(t => t.id !== (o && o.id) && t.status !== 'done' && t.status !== 'dropped')
        .map(t => [t.id, t.title]),
    types: () => st.S.config.types,
    models: () => st.S.config.models.map(m => [m.id, m.name]),
    phases: o => (st.S.config.models.find(m => m.id === (o && o.model)) || st.S.config.models[0]).phases.map(p => p.name)
  };
  M.opts = opts;
  const F = (k, l, t = 'text', o, x = {}) => ({k, l, t, o, ...x});
  M.T = {
    task: {
      coll: 'tasks',
      label: 'Aktivitet',
      title: 'title',
      fields: [
        F('title', 'Vad ska göras', 'text', 0, {full: 1}),
        F('pid', 'Projekt/uppdrag', 'sel', opts.proj),
        F('did', 'Leverans', 'sel', opts.deliv, {adv: 1}),
        F('type', 'Typ', 'sel', opts.types),
        F('status', 'Status', 'sel', () => M.TSTAT.map(([k]) => [k, M.slabel(k)]), {more: 1}),
        F('owner', 'Ansvarig'),
        F('requester', 'Lovat till', 'sel', opts.people, {more: 1}),
        F('due', 'Deadline', 'date'),
        F('value', 'Nytta/effekt 1–5', 'sel', [1, 2, 3, 4, 5]),
        F('effort', 'Insats, mest troligt (h)', 'num'),
        F('eo', 'Insats lägst (h)', 'num', 0, {more: 1}),
        F('ep', 'Insats högst (h)', 'num', 0, {more: 1}),
        F('waitOn', 'Bollen ligger hos', 'text', 0, {more: 1}),
        F('follow', 'Följ upp', 'date', 0, {more: 1}),
        F('deps', 'Beroende av', 'multi', opts.tasks, {adv: 1, full: 1}),
        F(
          'recur',
          'Återkommer',
          'sel',
          [
            ['', 'Nej'],
            ['daily', 'Varje arbetsdag'],
            ['weekly', 'Varje vecka'],
            ['biweekly', 'Varannan vecka'],
            ['monthly', 'Varje månad']
          ],
          {more: 1}
        ),
        F('cls', 'Klassning', 'sel', M.CLS, {more: 1}),
        F('note', 'Anteckning', 'area', 0, {full: 1})
      ]
    },
    deliverable: {
      coll: 'deliverables',
      label: 'Leverans',
      title: 'title',
      fields: [
        F('title', 'Leverans', 'text', 0, {full: 1}),
        F('pid', 'Projekt', 'sel', opts.proj),
        F('due', 'Datum', 'date'),
        F('status', 'Status', 'sel', M.DSTAT),
        F('mgmt', 'Påverkar förvaltningen', 'bool'),
        F('services', 'Berörda tjänster och system', 'multi', opts.serv, {full: 1}),
        F('note', 'Beskrivning', 'area', 0, {full: 1})
      ]
    },
    project: {
      coll: 'projects',
      label: 'Projekt/uppdrag',
      title: 'name',
      fields: [
        F('name', 'Namn', 'text', 0, {full: 1}),
        F('kind', 'Sort', 'sel', ['Projekt', 'Uppdrag']),
        F('area', 'Portföljområde'),
        F('model', 'Projektmodell', 'sel', opts.models),
        F('phase', 'Fas', 'sel', opts.phases),
        F('status', 'Status', 'sel', ['Aktivt', 'Pausat', 'Avslutat']),
        F('owner', 'Projektledare'),
        F('sponsor', 'Beställare', 'sel', opts.people),
        F('start', 'Start', 'date'),
        F('end', 'Slut', 'date'),
        F('goal', 'Effektmål', 'area', 0, {full: 1}),
        F('cls', 'Klassning', 'sel', M.CLS)
      ]
    },
    person: {
      coll: 'people',
      label: 'Intressent',
      title: 'name',
      fields: [
        F('name', 'Namn', 'text', 0, {full: 1}),
        F('role', 'Roll'),
        F('org', 'Organisation'),
        F('email', 'E-post'),
        F('power', 'Inflytande', 'sel', [
          ['h', 'Högt'],
          ['l', 'Lågt']
        ]),
        F('interest', 'Intresse', 'sel', [
          ['h', 'Högt'],
          ['l', 'Lågt']
        ]),
        F('cadence', 'Kontakt var x:e dag', 'num', 0, {more: 1}),
        F('last', 'Senaste kontakt', 'date', 0, {more: 1}),
        F('legal', 'Rättslig grund', 'sel', M.LEGAL, {more: 1}),
        F('pids', 'Projekt', 'multi', opts.projM, {full: 1}),
        F('note', 'Anteckning (inga känsliga uppgifter)', 'area', 0, {full: 1})
      ]
    },
    decision: {
      coll: 'decisions',
      label: 'Beslut',
      title: 'text',
      fields: [
        F('text', 'Beslut', 'area', 0, {full: 1}),
        F('pid', 'Projekt', 'sel', opts.proj),
        F('date', 'Datum', 'date'),
        F('by', 'Beslutsfattare'),
        F('basis', 'Underlag/grund'),
        F('doc', 'Handlingsstatus', 'sel', M.DOC, {more: 1}),
        F('secret', 'Sekretessmarkerad', 'bool', 0, {more: 1}),
        F('cls', 'Klassning', 'sel', M.CLS, {more: 1})
      ]
    },
    risk: {
      coll: 'risks',
      label: 'Risk',
      title: 'text',
      fields: [
        F('text', 'Risk', 'area', 0, {full: 1}),
        F('pid', 'Projekt', 'sel', opts.proj),
        F('prob', 'Sannolikhet 1–5', 'sel', [1, 2, 3, 4, 5]),
        F('cons', 'Konsekvens 1–5', 'sel', [1, 2, 3, 4, 5]),
        F('owner', 'Ägare'),
        F('action', 'Åtgärd', 'area', 0, {full: 1}),
        F('status', 'Status', 'sel', ['Öppen', 'Hanteras', 'Stängd'])
      ]
    },
    change: {
      coll: 'changes',
      label: 'Ändring (RFC)',
      title: 'title',
      fields: [
        F('title', 'Ändring', 'text', 0, {full: 1}),
        F('pid', 'Projekt', 'sel', opts.proj),
        F('did', 'Leverans', 'sel', opts.deliv),
        F('services', 'Berörda tjänster och system', 'multi', opts.serv, {full: 1}),
        F('risk', 'Risk', 'sel', ['Låg', 'Medel', 'Hög']),
        F('status', 'Status', 'sel', M.CHSTAT),
        F('window', 'Ändringsfönster', 'date'),
        F('cab', 'CAB-datum', 'date'),
        F('ext', 'Ärendenummer'),
        F('impact', 'Påverkan för användare och drift', 'area', 0, {full: 1}),
        F('rollback', 'Återställningsplan', 'area', 0, {full: 1}),
        F('test', 'Testplan', 'area', 0, {full: 1})
      ]
    },
    service: {
      coll: 'services',
      label: 'Tjänst/system',
      title: 'name',
      fields: [
        F('name', 'Namn', 'text', 0, {full: 1}),
        F('kind', 'Sort', 'sel', ['Tjänst', 'System']),
        F('owner', 'Förvaltningsledare', 'sel', opts.people),
        F('status', 'Status', 'sel', ['Planerad', 'I förvaltning', 'Avvecklas']),
        F('sla', 'SLA'),
        F('opsBudget', 'Driftbudget per år (kr)', 'num'),
        F('note', 'Beskrivning', 'area', 0, {full: 1})
      ]
    },
    incident: {
      coll: 'incidents',
      label: 'Incident',
      title: 'title',
      fields: [
        F('title', 'Incident', 'text', 0, {full: 1}),
        F('service', 'Tjänst/system', 'sel', () => [['', '–'], ...opts.serv()]),
        F('pid', 'Projekt', 'sel', opts.proj),
        F('date', 'Datum', 'date'),
        F('sev', 'Prioritet', 'sel', [
          ['1', '1 Kritisk'],
          ['2', '2 Hög'],
          ['3', '3 Normal'],
          ['4', '4 Låg']
        ]),
        F('status', 'Status', 'sel', ['Öppen', 'Löst']),
        F('ext', 'Ärendenummer')
      ]
    },
    meeting: {
      coll: 'meetings',
      label: 'Möte',
      title: 'title',
      fields: [
        F('title', 'Möte', 'text', 0, {full: 1}),
        F('date', 'Datum', 'date'),
        F('time', 'Tid', 'time'),
        F('dur', 'Längd i timmar', 'num'),
        F('pids', 'Projekt', 'multi', opts.projM, {full: 1}),
        F('people', 'Deltagare', 'multi', opts.peopleM, {full: 1}),
        F('purpose', 'Syfte'),
        F('outcome', 'Önskat utfall'),
        F('agenda', 'Agenda', 'area', 0, {full: 1, more: 1}),
        F('notes', 'Anteckningar och protokoll', 'area', 0, {full: 1, more: 1}),
        F('debrief', 'Uppföljning efter mötet', 'area', 0, {full: 1, more: 1}),
        F('status', 'Status', 'sel', ['Planerat', 'Genomfört', 'Inställt'], {more: 1})
      ]
    },
    comm: {
      coll: 'comms',
      label: 'Kommunikationsaktivitet',
      title: 'audience',
      fields: [
        F('pid', 'Projekt', 'sel', opts.proj),
        F('audience', 'Målgrupp'),
        F('message', 'Budskap', 'area', 0, {full: 1}),
        F('channel', 'Kanal', 'sel', ['E-post', 'Teams', 'Intranät', 'Möte']),
        F('freq', 'Var x:e dag', 'num'),
        F('last', 'Senast', 'date')
      ]
    },
    consultant: {
      coll: 'consultants',
      label: 'Konsult',
      title: 'name',
      fields: [
        F('name', 'Namn/bolag', 'text', 0, {full: 1}),
        F('pid', 'Projekt', 'sel', opts.proj),
        F('rate', 'Timpris (kr)', 'num'),
        F('cap', 'Avtalade timmar', 'num'),
        F('used', 'Upparbetade timmar', 'num'),
        F('end', 'Avtalet slutar', 'date'),
        F('renewBy', 'Beslut om förlängning senast', 'date')
      ]
    },
    intent: {
      coll: 'intents',
      label: 'Påminnelse "när X, gör Y"',
      title: 'then',
      fields: [
        F('trigger', 'När', 'sel', [
          ['meeting', 'Jag har möte med'],
          ['done', 'En aktivitet blir klar'],
          ['date', 'Ett datum infaller']
        ]),
        F('person', 'Person (vid möte)', 'sel', opts.people),
        F('task', 'Aktivitet (när klar)', 'sel', o => [['', '–'], ...opts.tasks(o)]),
        F('date', 'Datum', 'date'),
        F('then', '…då ska jag', 'text', 0, {full: 1}),
        F('active', 'Aktiv', 'bool')
      ]
    },
    note: {
      coll: 'notes',
      label: 'Anteckning',
      title: 'title',
      fields: [
        F('title', 'Rubrik', 'text', 0, {full: 1}),
        F('pid', 'Projekt', 'sel', opts.proj),
        F('text', 'Text (använd #projekt och @person för länkar)', 'area', 0, {full: 1}),
        F('doc', 'Handlingsstatus', 'sel', M.DOC),
        F('secret', 'Sekretessmarkerad', 'bool'),
        F('cls', 'Klassning', 'sel', M.CLS)
      ]
    }
  };
  M.typeOf = id => {
    const c = st.coll(id);
    return Object.keys(M.T).find(k => M.T[k].coll === c);
  };
  M.titleOf = o => (o ? o.title || o.name || o.text || o.audience || o.then || '(utan namn)' : '');
  M.fieldsFor = tk => [...M.T[tk].fields, ...(st.S.config.fields[tk] || []).map(f => ({...f, custom: 1}))];

  /* ---------- Hjälpare för relationer ---------- */
  M.proj = id => PL.get(id);
  M.pname = id => {
    const p = PL.get(id);
    return p ? p.name : '';
  };
  M.person = id => PL.get(id);
  M.pername = id => {
    const p = PL.get(id);
    return p ? p.name : '';
  };
  M.tasksOf = pid => (PL.memo('tasksByProject', () => u.groupBy(PL.all('tasks'), t => t.pid || ''))[pid] || []).slice();
  /* Pausade projekt planeras inte, men aktiviteterna finns kvar i projektet */
  M.paused = t => !!t.pid && (PL.get(t.pid) || {}).status === 'Pausat';
  M.isOpen = t => (t.status === 'todo' || t.status === 'doing') && !t.held && !M.paused(t);
  M.isActive = t => !['done', 'dropped', 'inbox'].includes(t.status) && !t.held;
  /* Kalibrering (bayesiansk, med glömska) och trepunktsestimat */
  M.calFactor = type => {
    const S = st.S;
    if (!S || S.settings.calibrate === false) return 1;
    const c = (S.settings.calib || {})[type || 'Aktivitet'];
    if (!c || c.n < 1) return 1;
    return u.clamp(Math.exp(c.s / (c.n + 2)), 0.5, 3);
  };
  M.calSpread = type => {
    const c = ((st.S && st.S.settings.calib) || {})[type || 'Aktivitet'];
    if (!c || c.n < 2) return 0.35;
    const m = c.s / c.n;
    return u.clamp(Math.sqrt(Math.max(0, c.s2 / c.n - m * m)), 0.15, 0.8);
  };
  M.calUpdate = (type, ratio) => {
    const S = st.S;
    S.settings.calib = S.settings.calib || {};
    const k = type || 'Aktivitet';
    const c = (S.settings.calib[k] = S.settings.calib[k] || {n: 0, s: 0, s2: 0});
    const x = Math.log(ratio);
    c.n = c.n * 0.92 + 1;
    c.s = c.s * 0.92 + x;
    c.s2 = c.s2 * 0.92 + x * x;
  };
  M.threePoint = t => {
    const m = Math.max(0.1, (+t.effort || 1) * M.calFactor(t.type));
    const o = +t.eo > 0 ? +t.eo : m * 0.75;
    const p = +t.ep > 0 ? +t.ep : m * Math.exp(1.6 * M.calSpread(t.type));
    return {o: Math.min(o, m), m, p: Math.max(p, m), explicit: +t.eo > 0 && +t.ep > 0};
  };
  M.plannedEffort = t => {
    const e = M.threePoint(t);
    return e.explicit ? (e.o + 4 * e.m + e.p) / 6 : e.m;
  };
  M.blocked = t => M.blockers(t).length > 0;
  M.dependents = id =>
    PL.memo('dependents', () => {
      const by = new Map();
      PL.all('tasks').forEach(t => {
        if (M.isActive(t)) (t.deps || []).forEach(d => (by.has(d) ? by.get(d).push(t) : by.set(d, [t])));
      });
      return by;
    }).get(id) || [];
  M.blockers = t => (t.deps || []).map(PL.get).filter(x => x && x.status !== 'done' && x.status !== 'dropped');

  /* ---------- Prioritering ---------- */
  M.urg = t => {
    const d = u.dTo(t.due);
    if (d === null) return 1;
    if (d < 0) return 5;
    if (d <= 1) return 4.5;
    if (d <= 3) return 4;
    if (d <= 7) return 3;
    if (d <= 14) return 2;
    return 1;
  };
  M.score = t => {
    const w = st.S.settings.w;
    const q = t.effort <= 1 ? 2 : t.effort <= 2 ? 1 : 0;
    const b = Math.min(3, M.dependents(t.id).length);
    return (+t.value || 3) * w.value + M.urg(t) * w.urgency + q * w.quick + b * (w.block || 0);
  };
  M.maxScore = () => {
    const w = st.S.settings.w;
    return 5 * w.value + 5 * w.urgency + 2 * w.quick + 3 * (w.block || 0) || 1;
  };
  const byScore = ts => {
    const score = new Map(ts.map(t => [t.id, M.score(t)]));
    return (a, b) => score.get(b.id) - score.get(a.id);
  };
  M.sortByScore = ts => PL.withMemo(() => ts.slice().sort(byScore(ts)));
  M.ranked = () => PL.withMemo(() => M.sortByScore(PL.all('tasks').filter(t => M.isOpen(t) && !t.fast && !M.blocked(t))));
  /* Nästa saker att göra. Samma ordning överallt: dagens plan först, sedan det som ger mest. */
  M.nextUp = (n = 1) =>
    PL.withMemo(() =>
      [
        ...new Map(
          [
            ...M.dayPlan()
              .items.map(i => i.t)
              .filter(t => !M.blocked(t)),
            ...M.ranked()
          ].map(t => [t.id, t])
        ).values()
      ].slice(0, n)
    );

  /* ---------- Möten per dag (timmar) ---------- */
  M.meetHours = date =>
    u.sum(
      PL.all('meetings').filter(m => m.date === date && m.status !== 'Inställt'),
      m => +m.dur || 1
    );

  /* ---------- Schemaläggning (operationsanalys): kapacitet, deadlines, beroenden, buffert ---------- */
  M.schedule = (opts = {}) => PL.withMemo(() => PL.memo(`schedule:${JSON.stringify(opts)}`, () => schedule(opts)));
  const schedule = opts => {
    const S = st.S,
      cap = +S.settings.cap || 6.5,
      buf = (+S.settings.buffer || 0) / 100;
    const n = opts.days || 5;
    let d = u.nextWorkday(opts.from || u.iso(u.today()));
    const days = [];
    for (let i = 0; i < n; i++) {
      const meet = M.meetHours(d);
      const usable = Math.max(0, cap * (1 - buf) - meet);
      days.push({date: d, cap, meet, buffer: cap * buf, usable, free: usable, items: []});
      d = u.nextWorkday(u.plus(1, d));
    }
    const fastAll = PL.all('tasks').filter(t => M.isOpen(t) && t.fast),
      fastScore = byScore(fastAll);
    const fast = fastAll.sort((a, b) => (a.due || '9').localeCompare(b.due || '9') || fastScore(a, b));
    const block = +S.settings.fastBlock || 0.5;
    const fq = [...fast];
    days.forEach(dd => {
      dd.fast = [];
      dd.fastH = 0;
      if (!fq.length) return;
      let h = 0;
      while (fq.length && (h + Math.max(0.1, +fq[0].effort || 0.25) <= block + 0.001 || !dd.fast.length)) {
        const t = fq.shift();
        h += Math.max(0.1, +t.effort || 0.25);
        dd.fast.push(t);
      }
      dd.fastH = Math.min(h, dd.usable);
      dd.usable -= dd.fastH;
      dd.free = dd.usable;
    });
    const fastOver = fq;
    const pool = PL.all('tasks').filter(t => M.isOpen(t) && !t.fast),
      poolScore = byScore(pool);
    const horizonEnd = days[days.length - 1].date;
    const order = [...pool].sort((a, b) => {
      const ad = a.due && a.due <= horizonEnd ? a.due : '9999',
        bd = b.due && b.due <= horizonEnd ? b.due : '9999';
      return ad === bd ? poolScore(a, b) : ad < bd ? -1 : 1;
    });
    const placed = {},
      overflow = [],
      late = [],
      start = u.iso(u.today()); // late: hinner inte. Redan försenat syns ändå i planen.
    const place = (t, stack = new Set()) => {
      if (placed[t.id] !== undefined || stack.has(t.id)) return placed[t.id] ?? -1;
      stack.add(t.id);
      let startDay = 0;
      for (const dep of t.deps || []) {
        const x = PL.get(dep);
        if (!x || x.status === 'done' || x.status === 'dropped') continue;
        if (!M.isOpen(x)) {
          placed[t.id] = -1;
          overflow.push({t, why: `Väntar på ${M.titleOf(x)}`});
          return -1;
        }
        const e = place(x, stack);
        if (e < 0) {
          placed[t.id] = -1;
          overflow.push({t, why: M.depLoop(t.id, t.deps) ? 'Aktiviteterna väntar på varandra' : 'Beroende får inte plats'});
          return -1;
        }
        startDay = Math.max(startDay, e);
      }
      let rem = Math.max(0.25, M.plannedEffort(t)),
        last = -1;
      for (let i = startDay; i < days.length && rem > 0.001; i++) {
        const take = Math.min(rem, days[i].free);
        if (take >= Math.min(rem, 0.25) - 0.001 && take > 0.001) {
          days[i].items.push({t, h: Math.round(take * 100) / 100});
          days[i].free -= take;
          rem -= take;
          last = i;
        }
      }
      if (rem > 0.001) {
        placed[t.id] = -1;
        overflow.push({t, why: `Får inte plats denna vecka (${u.num(rem, 1)} h kvar)`});
        return -1;
      }
      placed[t.id] = last;
      if (t.due && t.due >= start && days[last].date > t.due) late.push(t);
      return last;
    };
    order.forEach(t => place(t));
    const lateDue = overflow.filter(o => o.t.due && o.t.due >= start && o.t.due <= horizonEnd).map(o => o.t);
    return {
      days,
      overflow,
      fastOver,
      late: [...late, ...lateDue],
      hours: u.sum(days, x => x.usable - x.free),
      usable: u.sum(days, x => x.usable)
    };
  };
  M.dayPlan = () => {
    const s = M.schedule({days: 1}),
      day = s.days[0];
    return {...day, isToday: day.date === u.iso(u.today()), overflow: s.overflow, fastOver: s.fastOver};
  };

  /* ---------- Belastning per vecka ---------- */
  M.weekLoad = (weeks = 6) => {
    const S = st.S,
      cap = (+S.settings.cap || 6.5) * 5;
    const out = [];
    let mon = u.monday();
    const open = PL.all('tasks')
      .filter(M.isActive)
      .filter(t => t.status !== 'wait');
    for (let i = 0; i < weeks; i++) {
      const end = u.plus(6, mon);
      const tasks = open.filter(t => t.due && t.due <= end && (i === 0 || t.due >= mon));
      const meet = u.sum(
        PL.all('meetings').filter(m => m.date >= mon && m.date <= end && m.status !== 'Inställt'),
        m => +m.dur || 1
      );
      const h = u.sum(tasks, t => M.plannedEffort(t)) + meet;
      out.push({mon, wk: u.wk(mon), h, meet, cap, pct: h / cap});
      mon = u.plus(7, mon);
    }
    return out;
  };

  /* ---------- Hälsa: beräknad från data, kan ändras med motivering ---------- */
  M.health = p => PL.memo(`health:${p.id}`, () => health(p));
  const health = p => {
    const ts = M.tasksOf(p.id).filter(M.isActive),
      reasons = [];
    let lvl = 'g';
    const late = ts.filter(t => t.due && u.dTo(t.due) < 0);
    const dl = PL.all('deliverables').filter(
      d => d.pid === p.id && d.status !== 'Levererad' && d.status !== 'Struken' && d.due && u.dTo(d.due) < 0
    );
    const longWait = ts.filter(t => t.status === 'wait' && t.waitSince && u.dTo(t.waitSince) < -7);
    const b = M.budget(p);
    const risksHigh = PL.all('risks').filter(r => r.pid === p.id && r.status !== 'Stängd' && r.prob * r.cons >= 15);
    const up = x => {
      if (x === 'r') lvl = 'r';
      else if (x === 'y' && lvl === 'g') lvl = 'y';
    };
    if (dl.length) {
      up('r');
      reasons.push(u.n(dl.length, 'leverans försenad', 'leveranser försenade'));
    }
    if (late.length) {
      up(late.length / Math.max(1, ts.length) > 0.2 ? 'r' : 'y');
      reasons.push(u.n(late.length, 'aktivitet försenad', 'aktiviteter försenade'));
    }
    if (longWait.length) {
      up('y');
      reasons.push(`${u.n(longWait.length, 'aktivitet har', 'aktiviteter har')} väntat på andra i mer än en vecka`);
    }
    if (b.total && b.forecast > b.total * 1.1) {
      up('r');
      reasons.push(`Prognos ${Math.round((b.forecast / b.total - 1) * 100)} % över budget`);
    } else if (b.total && b.forecast > b.total) {
      up('y');
      reasons.push('Prognos över budget');
    }
    if (risksHigh.length) {
      up('y');
      reasons.push(u.n(risksHigh.length, 'hög risk', 'höga risker'));
    }
    if (p.end && u.dTo(p.end) < 0 && p.status !== 'Avslutat') {
      up('r');
      reasons.push('Slutdatum passerat');
    }
    if (!reasons.length) reasons.push('Inga avvikelser i data');
    const ov = p.healthOverride && p.healthOverride.value ? p.healthOverride : null;
    return {calc: lvl, value: ov ? ov.value : lvl, reasons, override: ov};
  };
  M.budget = p => PL.memo(`budget:${p.id}`, () => budget(p));
  const budget = p => {
    const b = p.budget || {};
    const cons = PL.all('consultants').filter(c => c.pid === p.id);
    const consCost = u.sum(cons, c => (+c.used || 0) * (+c.rate || 0));
    const total = +b.total || 0,
      spent = +b.spent || 0,
      earned = +b.earned || 0;
    const pct = M.progress(p).pct;
    let forecast = +b.forecast || 0;
    let fc = 'angiven';
    if (!forecast && spent && pct >= 0.3) {
      forecast = Math.round((spent + earned) / pct);
      fc = 'beräknad från förbrukning och framdrift';
    }
    if (!forecast) {
      forecast = Math.max(total, spent + earned);
      fc = spent + earned > total ? 'redan förbrukat' : 'samma som budget';
    }
    return {total, spent, earned, forecast, fc, consCost, cons};
  };
  M.progress = p => {
    const ts = M.tasksOf(p.id).filter(t => t.status !== 'dropped' && t.status !== 'inbox');
    const tot = u.sum(ts, t => +t.effort || 1),
      done = u.sum(
        ts.filter(t => t.status === 'done'),
        t => +t.effort || 1
      );
    return {pct: tot ? done / tot : 0, done: ts.filter(t => t.status === 'done').length, n: ts.length};
  };
  M.phases = p => (st.S.config.models.find(m => m.id === p.model) || st.S.config.models[0]).phases;

  /* Smarta standardval (beteendeekonomi): typisk insats per typ från historiken, rimlig deadline */
  M.defaults = (t = {}) => {
    const type = t.type || 'Aktivitet';
    const hist = PL.all('tasks')
      .filter(x => x.type === type && +x.effort > 0)
      .map(x => +x.effort);
    const effort =
      t.effort || (hist.length >= 3 ? u.median(hist) : {Möte: 1, Beslut: 0.5, Leverans: 4, Ändring: 2, Kommunikation: 1}[type] || 1);
    const value = t.value || 3;
    const due = t.due || (value >= 4 ? u.addWorkdays(u.iso(u.today()), 3) : u.addWorkdays(u.iso(u.today()), 7));
    return {type, effort, value, due, owner: t.owner || 'Du'};
  };

  /* ---------- Länkar (#projekt, @person) och bakåtlänkar ---------- */
  M.textOf = o =>
    ['title', 'name', 'text', 'note', 'notes', 'agenda', 'debrief', 'impact', 'goal', 'message', 'action', 'basis']
      .map(k => o[k] || '')
      .join(' ');
  M.mentions = text => {
    const out = [];
    String(text || '').replace(/(^|\s)([#@])([\wåäöÅÄÖ-]{2,})/g, (m, s, sig, w) => {
      const o = sig === '#' ? M.findProj(w) : M.findPerson(w);
      if (o) out.push(o.id);
      return m;
    });
    return out;
  };
  M.backlinks = id => {
    const res = [];
    PL.COLLS.forEach(c =>
      PL.all(c).forEach(o => {
        if (o.id === id) return;
        if (M.mentions(M.textOf(o)).includes(id)) res.push(o);
      })
    );
    return res;
  };

  /* ---------- Regler, återkommande aktiviteter, påminnelser, notiser ---------- */
  /* Nästa gång för en återkommande aktivitet: samma rytm, men aldrig bakåt i tiden */
  M.nextOccurrence = (recur, due) => {
    const today = u.iso(u.today()),
      base = due || today;
    let next = base;
    for (let i = 1; next <= base || next <= today; i++)
      next =
        recur === 'daily'
          ? u.addWorkdays(next < today ? today : next, 1)
          : recur === 'weekly'
            ? u.plus(7 * i, base)
            : recur === 'biweekly'
              ? u.plus(14 * i, base)
              : u.plusMonths(i, base);
    return next;
  };
  let inRules = false;
  M.runHooks = ({ctx, opts}) => {
    if (inRules || !ctx) return;
    /* Klardatum följer statusen, oavsett om den ändras med en knapp, i formuläret eller i en import */
    if (ctx.obj && ctx.prev && st.coll(ctx.obj.id) === 'tasks' && ctx.obj.status !== ctx.prev.status) {
      if (ctx.obj.status === 'done' && !ctx.obj.doneAt) ctx.obj.doneAt = u.iso(u.today());
      if (!['done', 'dropped'].includes(ctx.obj.status) && ctx.obj.doneAt) ctx.obj.doneAt = '';
    }
    const early = (ctx.created || []).map(id => PL.get(id)).filter(d => d && st.coll(d.id) === 'deliverables' && d.mgmt);
    if (early.length) {
      inRules = true;
      try {
        st.commit(
          'Tidig notis till förvaltning',
          S =>
            early.forEach(d => {
              const owners = (d.services || [])
                .map(PL.get)
                .filter(s => s && s.owner)
                .map(s => s.owner);
              S.notices.push({
                id: u.uid(),
                ts: u.now(),
                kind: 'impact',
                text: `Ny leverans som påverkar förvaltningen: "${d.title}" (${u.fmt(d.due)}). Informera förvaltningen tidigt.`,
                pid: d.pid,
                people: owners,
                ref: d.id,
                done: false
              });
            }),
          {kind: 'automatik', norender: true}
        );
      } finally {
        inRules = false;
      }
    }
    if (!ctx.obj || !ctx.prev) return;
    const o = ctx.obj,
      prev = ctx.prev,
      coll = st.coll(o.id),
      S = st.S;
    const todo = [];
    (S.config.rules || [])
      .filter(r => r.active && r.on === coll && o[r.field] !== prev[r.field] && String(o[r.field]) === String(r.to))
      .forEach(r => {
        if (r.cond === 'mgmt' && !o.mgmt) return;
        const title = r.title.replace(/\{(\w+)\}/g, (m, k) => o[k] || '');
        todo.push(s => {
          st.add('tasks', {
            title,
            pid: o.pid || (coll === 'projects' ? o.id : ''),
            status: 'todo',
            type: 'Aktivitet',
            value: 4,
            effort: 1,
            owner: 'Du',
            due: u.addWorkdays(u.iso(u.today()), +r.offset || 1),
            auto: `Regel: ${r.name || r.title}`
          });
          M.saved(5, 'Regel skapade aktivitet');
        });
      });
    if (coll === 'tasks' && o.status === 'done' && prev.status !== 'done') {
      if (o.recur)
        todo.push(s => {
          const next = M.nextOccurrence(o.recur, o.due);
          st.add('tasks', {
            ...u.clone(o),
            id: undefined,
            status: 'todo',
            due: next,
            doneAt: '',
            created: undefined,
            createdTs: undefined,
            calibrated: false,
            actual: undefined,
            retriaged: undefined,
            reviewAt: '',
            next: ''
          });
          M.saved(2, 'Återkommande aktivitet skapad');
        });
      S.intents
        .filter(i => i.active && i.trigger === 'done' && i.task === o.id)
        .forEach(i =>
          todo.push(() => {
            S.notices.push({id: u.uid(), ts: u.now(), kind: 'intent', text: `Påminnelse: ${i.then}`, ref: o.id, done: false});
          })
        );
    }
    if (coll === 'tasks' && o.status === 'wait' && prev.status !== 'wait') o.waitSince = u.iso(u.today());
    if ((coll === 'deliverables' || coll === 'changes') && (o.due || o.window) !== (prev.due || prev.window)) {
      const pid = o.pid;
      const people = PL.all('people')
        .filter(p => (p.pids || []).includes(pid))
        .map(p => p.id);
      (o.services || []).forEach(sid => {
        const s = PL.get(sid);
        if (s && s.owner && !people.includes(s.owner)) people.push(s.owner);
      });
      if (people.length)
        todo.push(() =>
          S.notices.push({
            id: u.uid(),
            ts: u.now(),
            kind: 'impact',
            text: `Datum ändrat för "${M.titleOf(o)}" (${u.fmt(prev.due || prev.window)} → ${u.fmt(o.due || o.window)}). Informera berörda.`,
            pid,
            people,
            ref: o.id,
            done: false
          })
        );
    }
    if (todo.length) {
      inRules = true;
      try {
        st.commit('Automatik', s => todo.forEach(f => f(s)), {kind: 'automatik', norender: true});
      } finally {
        inRules = false;
      }
    }
  };
  PL.bus.on('commit', M.runHooks);
  /* Tid sparad: uppskattade minuter per automatiserat moment */
  M.saved = (min, what) => {
    const S = st.S;
    if (!S) return;
    const k = u.weekKey();
    const m = (S.metrics.saved[k] = S.metrics.saved[k] || {min: 0, items: {}});
    m.min += min;
    m.items[what] = (m.items[what] || 0) + 1;
    st.touch();
  };
  /* Dagliga ögonblicksbilder för trender och ledande indikatorer */
  M.snapshot = () => {
    const S = st.S,
      d = u.iso(u.today());
    const ts = PL.all('tasks');
    const waits = ts.filter(t => t.status === 'wait');
    S.snaps[d] = {
      open: ts.filter(M.isOpen).length,
      late: ts.filter(t => M.isActive(t) && t.due && t.due < d && t.status !== 'wait').length,
      wip: ts.filter(t => t.status === 'doing').length,
      inbox: ts.filter(t => t.status === 'inbox').length,
      wait: waits.length,
      waitAge: waits.length ? u.sum(waits, t => -u.dTo(t.waitSince || t.created || d)) / waits.length : 0,
      ews: Object.fromEntries(
        PL.all('projects')
          .filter(p => p.status === 'Aktivt')
          .map(p => [p.id, M.ews(p).score])
      )
    };
    const keys = Object.keys(S.snaps).sort();
    while (keys.length > 400) delete S.snaps[keys.shift()];
  };
  /* Andra moduler kan lägga till egna påminnelser och varningar */
  M.reminderSources = [];
  M.warningSources = [];
  M.dueReminders = () => PL.memo('reminders', () => [...reminders(), ...M.reminderSources.flatMap(f => f())]);
  const reminders = () => {
    const S = st.S,
      today = u.iso(u.today()),
      out = [];
    PL.all('tasks')
      .filter(t => t.status === 'wait' && t.delegated && !t.confirmed && t.delegatedAt && u.addWorkdays(t.delegatedAt, 1) <= today)
      .forEach(t =>
        out.push({
          kind: 'unconf',
          t,
          text: `Obekräftad delegering: ${t.title}${t.waitOn ? ` till ${t.waitOn}` : ''} (sedan ${u.fmt(t.delegatedAt)})`
        })
      );
    PL.all('tasks')
      .filter(t => t.status === 'wait' && !(t.delegated && !t.confirmed) && (!t.follow || t.follow <= today))
      .forEach(t => out.push({kind: 'wait', t, text: `Följ upp: ${t.title}${t.waitOn ? ` (hos ${t.waitOn})` : ''}`}));
    PL.all('tasks')
      .filter(t => t.status === 'wait' && t.waitSince && -u.dTo(t.waitSince) >= S.settings.waitDays && t.follow > today)
      .forEach(t =>
        out.push({
          kind: 'waitlong',
          t,
          text: `${t.title} har legat hos ${t.waitOn || 'annan'} i ${u.n(-u.dTo(t.waitSince), 'dag', 'dagar')}`
        })
      );
    const todaysPeople = new Set(
      PL.all('meetings')
        .filter(m => m.date === today && m.status !== 'Inställt')
        .flatMap(m => m.people || [])
    );
    S.intents
      .filter(
        i => i.active && ((i.trigger === 'meeting' && todaysPeople.has(i.person)) || (i.trigger === 'date' && i.date && i.date <= today))
      )
      .forEach(i =>
        out.push({kind: 'intent', i, text: (i.trigger === 'meeting' ? `Möte med ${M.pername(i.person)} idag: ` : 'Idag: ') + i.then})
      );
    S.notices.filter(n => !n.done).forEach(n => out.push({kind: 'notice', n, text: n.text}));
    PL.all('comms')
      .filter(c => c.freq && (!c.last || u.daysBetween(c.last, today) >= c.freq))
      .forEach(c =>
        out.push({
          kind: 'comm',
          c,
          text: `Kommunicera till ${c.audience}${c.pid ? ` (${M.pname(c.pid)})` : ''}: ${c.message || ''}`
        })
      );
    PL.all('consultants')
      .filter(c => c.renewBy && u.dTo(c.renewBy) <= 30 && u.dTo(c.renewBy) >= -7)
      .forEach(c => out.push({kind: 'renew', c, text: `Beslut om förlängning för ${c.name} senast ${u.fmt(c.renewBy)}`}));
    return out;
  };

  /* ---------- Varningar: orealistiska planer, WIP, belastning, backup ---------- */
  M.warnings = () => PL.withMemo(() => PL.memo('warnings', () => [...warnings(), ...M.warningSources.flatMap(f => f())]));
  const warnings = () => {
    const S = st.S,
      w = [];
    const ts = PL.all('tasks');
    const wip = ts.filter(t => t.status === 'doing').length;
    if (wip > S.settings.wip)
      w.push({
        lvl: 'y',
        text: `${wip} aktiviteter pågår samtidigt (din gräns är ${S.settings.wip}). Avsluta något innan du börjar på nytt.`,
        go: 'aktiviteter'
      });
    const sch = M.schedule();
    if (sch.late.length)
      w.push({
        lvl: 'r',
        text: `${u.n(sch.late.length, 'aktivitet', 'aktiviteter')} hinner inte bli klar${sch.late.length === 1 ? '' : 'a'} före deadline.`,
        go: 'vecka'
      });
    const noTime = ts.filter(
      t => M.isOpen(t) && t.due && u.dTo(t.due) >= 0 && u.dTo(t.due) <= 2 && (+t.effort || 1) > S.settings.cap * (u.dTo(t.due) + 1)
    );
    if (noTime.length)
      w.push({
        lvl: 'r',
        text: `${u.n(noTime.length, 'aktivitet tar', 'aktiviteter tar')} längre tid än du har kvar till deadline.`,
        go: 'vecka'
      });
    const depBad = ts.filter(
      t =>
        M.isActive(t) &&
        t.due &&
        (t.deps || []).some(d => {
          const x = PL.get(d);
          return x && x.due && x.due > t.due && x.status !== 'done';
        })
    );
    if (depBad.length)
      w.push({
        lvl: 'y',
        kind: 'plan',
        text: `${u.n(depBad.length, 'aktivitet', 'aktiviteter')} har deadline före något som måste bli klart först.`,
        go: 'aktiviteter'
      });
    const wl = M.weekLoad(3).filter(x => x.pct > 1);
    if (wl.length) w.push({lvl: 'y', kind: 'plan', text: `Vecka ${wl.map(x => x.wk).join(', ')} är överbelastad.`, go: 'vecka'});
    const lb = S.settings.lastBackup;
    const much = PL.all('tasks').length > 5; // en ny användare ska inte mötas av varningar
    if (PL.autoBackup.state !== 'on' && (lb ? u.dTo(lb.slice(0, 10)) < -(S.settings.backupDays || 7) : much))
      w.push({
        lvl: 'y',
        text: lb ? `Säkerhetskopian är ${-u.dTo(lb.slice(0, 10))} dagar gammal` : 'Ingen säkerhetskopia ännu',
        go: 'data'
      });
    if (!st.encrypted() && much) w.push({lvl: 'y', text: 'Datan är inte krypterad', go: 'sakerhet'});
    return w;
  };

  /* ---------- Analys ---------- */
  M.kpi = () => {
    const ts = PL.all('tasks'),
      since = u.plus(-30);
    const done = ts.filter(t => t.status === 'done' && t.doneAt && t.doneAt >= since);
    const lead = u.median(done.map(t => Math.max(0, u.daysBetween(t.created || t.doneAt, t.doneAt))));
    const withDue = done.filter(t => t.due);
    const onTime = withDue.length ? withDue.filter(t => t.doneAt <= t.due).length / withDue.length : null;
    return {lead, onTime, done: done.length, open: ts.filter(M.isOpen).length};
  };
  M.lateTrend = (weeks = 8) => {
    const out = [];
    let mon = u.plus(-7 * (weeks - 1), u.monday());
    for (let i = 0; i < weeks; i++) {
      const end = u.plus(6, mon);
      const due = PL.all('tasks').filter(t => t.due && t.due >= mon && t.due <= end && t.status !== 'dropped');
      const late = due.filter(t => (t.status !== 'done' ? t.due < u.iso(u.today()) : t.doneAt > t.due));
      out.push({wk: u.wk(mon), mon, n: due.length, late: late.length});
      mon = u.plus(7, mon);
    }
    return out;
  };
  /* Takt: klar insats per vecka de senaste fyra veckorna. Med få avslutade aktiviteter säger takten ingenting, då ges ingen prognos. */
  M.velocity = pid => {
    const since = u.plus(-28),
      done = M.tasksOf(pid).filter(t => t.status === 'done' && t.doneAt >= since);
    return {perWeek: u.sum(done, t => +t.effort || 1) / 4, n: done.length};
  };
  M.forecast = p => {
    const rem = u.sum(M.tasksOf(p.id).filter(M.isActive), t => +t.effort || 1),
      {perWeek: v, n} = M.velocity(p.id);
    return {rem, v, n, date: rem && v && n >= 4 ? u.plus(Math.ceil((rem / v) * 7)) : null};
  };
  /* En enda formulering om slutdatum, för projektsidan och alla rapporter */
  M.outlook = p => {
    const e = M.ensemble(p.id);
    if (!e) return null;
    const late = !!p.end && e.p80 > p.end;
    return {
      ...e,
      late,
      text: late
        ? `Slutdatum är i fara: 80 procents sannolikhet först ${u.fmt(e.p80)}, planerat ${u.fmt(p.end)}`
        : `Det registrerade arbetet ryms${p.end ? ` före slutdatum ${u.fmt(p.end)}` : ''} (80 procents sannolikhet klart ${u.fmt(e.p80)})`
    };
  };
  M.leading = () => {
    const keys = Object.keys(st.S.snaps).sort();
    const now = st.S.snaps[keys[keys.length - 1]] || {};
    const then = st.S.snaps[keys[Math.max(0, keys.length - 8)]] || now;
    return {now, then, waitRising: (now.waitAge || 0) > (then.waitAge || 0) + 1, lateRising: (now.late || 0) > (then.late || 0)};
  };
  M.bottlenecks = () => {
    const g = u.groupBy(
      PL.all('tasks').filter(t => t.status === 'wait'),
      t => t.waitOn || 'Okänd'
    );
    return Object.entries(g)
      .map(([who, ts]) => ({who, n: ts.length, age: u.sum(ts, t => -u.dTo(t.waitSince || t.created)) / ts.length, ts}))
      .sort((a, b) => b.n - a.n || b.age - a.age);
  };
  M.busFactor = () => {
    const open = PL.all('tasks').filter(M.isActive);
    const tot = u.sum(open, t => +t.effort || 1) || 1;
    const g = u.groupBy(open, t => t.owner || 'Okänd');
    return Object.entries(g)
      .map(([who, ts]) => ({
        who,
        h: u.sum(ts, t => +t.effort || 1),
        share: u.sum(ts, t => +t.effort || 1) / tot,
        crit: ts.filter(t => M.dependents(t.id).length > 0).length,
        n: ts.length
      }))
      .sort((a, b) => b.h - a.h);
  };

  /* Kritisk linje (CPM) och vad-händer-om. Varaktighet i arbetsdagar = insats / fokustid per dag. */
  M.cpm = (pid, delay, durFn) => (delay || durFn ? cpm(pid, delay || {}, durFn) : PL.memo(`cpm:${pid}`, () => cpm(pid, {})));
  const cpm = (pid, delay, durFn) => {
    const ts = PL.all('tasks').filter(t => (!pid || t.pid === pid) && M.isActive(t));
    const ids = new Set(ts.map(t => t.id));
    const per = Math.max(1, (+st.S.settings.cap || 6.5) * 0.6);
    const dur = t => (durFn ? durFn(t, per) : Math.max(1, Math.ceil(M.plannedEffort(t) / per))) + (+delay[t.id] || 0);
    const ES = {},
      EF = {},
      pred = {};
    const visiting = new Set();
    const calc = t => {
      if (EF[t.id] !== undefined) return EF[t.id];
      if (visiting.has(t.id)) return 0;
      visiting.add(t.id);
      let es = 0,
        p = null;
      (t.deps || [])
        .filter(d => ids.has(d))
        .forEach(d => {
          const e = calc(PL.get(d));
          if (e > es) {
            es = e;
            p = d;
          }
        });
      ES[t.id] = es;
      pred[t.id] = p;
      EF[t.id] = es + dur(t);
      visiting.delete(t.id);
      return EF[t.id];
    };
    ts.forEach(calc);
    let end = null;
    ts.forEach(t => {
      if (!end || EF[t.id] > EF[end.id]) end = t;
    });
    const path = [];
    let c = end ? end.id : null;
    while (c) {
      path.unshift(c);
      c = pred[c];
    }
    const start = u.iso(u.today());
    const date = id => u.addWorkdays(start, EF[id]);
    return {ts, ES, EF, path, date, finish: end ? date(end.id) : null};
  };
  M.whatIf = (pid, taskId, days) => {
    const a = M.cpm(pid),
      b = M.cpm(pid, {[taskId]: days});
    const moved = a.ts
      .filter(t => b.EF[t.id] !== a.EF[t.id])
      .map(t => ({t, from: a.date(t.id), to: b.date(t.id), lateNow: t.due && b.date(t.id) > t.due}));
    const dl = PL.all('deliverables')
      .filter(d => moved.some(m => m.t.did === d.id))
      .map(d => ({d, to: u.iso(new Date(Math.max(...moved.filter(m => m.t.did === d.id).map(m => u.pd(m.to)))))}));
    return {moved, dl, finishFrom: a.finish, finishTo: b.finish};
  };
  /* Portföljsimulering (köteori): väntetidsfaktor ρ/(1−ρ) vid beläggning ρ */
  M.portfolioSim = extraHoursPerWeek => {
    const wl = M.weekLoad(4);
    const cap = wl[0].cap;
    const load = u.sum(wl, w => w.h) / 4;
    const rho = Math.min(0.98, load / cap),
      rho2 = Math.min(0.98, (load + extraHoursPerWeek) / cap);
    const f = r => r / (1 - r);
    return {cap, load, rho, rho2, factor: f(rho2) / Math.max(0.05, f(rho)), over: load + extraHoursPerWeek > cap};
  };

  /* ---------- Rapportunderlag ---------- */
  M.reportData = (pid, days = 14) => {
    const since = u.plus(-days),
      ps = pid ? [PL.get(pid)].filter(Boolean) : PL.all('projects').filter(p => p.status !== 'Avslutat');
    return ps.map(p => {
      const ts = M.tasksOf(p.id);
      const h = M.health(p);
      return {
        p,
        h,
        phase: p.phase,
        b: M.budget(p),
        prog: M.progress(p),
        outlook: M.outlook(p),
        done: ts.filter(t => t.status === 'done' && t.doneAt >= since),
        doing: ts.filter(t => t.status === 'doing'),
        next: ts
          .filter(t => t.status === 'todo')
          .sort((a, b) => (a.due || '9').localeCompare(b.due || '9'))
          .slice(0, 5),
        wait: ts.filter(t => t.status === 'wait'),
        late: ts.filter(t => M.isActive(t) && t.due && u.dTo(t.due) < 0 && t.status !== 'wait'),
        decide: ts.filter(t => t.type === 'Beslut' && M.isActive(t)),
        decisions: PL.all('decisions').filter(d => d.pid === p.id && d.date >= since && !d.secret),
        risks: PL.all('risks')
          .filter(r => r.pid === p.id && r.status !== 'Stängd')
          .sort((a, b) => b.prob * b.cons - a.prob * a.cons)
          .slice(0, 3),
        deliv: PL.all('deliverables')
          .filter(d => d.pid === p.id && d.status !== 'Levererad' && d.status !== 'Struken')
          .sort((a, b) => (a.due || '9').localeCompare(b.due || '9')),
        changes: PL.all('changes').filter(c => c.pid === p.id && !['Genomförd', 'Avbruten', 'Återställd'].includes(c.status))
      };
    });
  };
})();

/* Integrationer: Microsoft 365 steg 1 (filer) och steg 2 (Graph, tillval), samt AI-lagret med förhandsvisning, avidentifiering, promptbibliotek och logg. */
(function () {
  'use strict';
  const {u, st, model: M, ui} = PL;
  const {$, $$, esc} = u;

  /* ---------- iCalendar ---------- */
  const icsEsc = s =>
    String(s || '')
      .replace(/\\/g, '\\\\')
      .replace(/[,;]/g, m => `\\${m}`)
      .replace(/\n/g, '\\n');
  PL.ics = {
    make: events =>
      [
        'BEGIN:VCALENDAR',
        'VERSION:2.0',
        'PRODID:-//PoLaris//SV',
        'CALSCALE:GREGORIAN',
        ...events.flatMap(e => {
          const d = e.date.replace(/-/g, '');
          const end = u.plus(1, e.date).replace(/-/g, '');
          return [
            'BEGIN:VEVENT',
            `UID:${e.id}@plapp`,
            `DTSTAMP:${new Date().toISOString().replace(/[-:]/g, '').slice(0, 15)}Z`,
            e.time ? `DTSTART:${d}T${e.time.replace(':', '')}00` : `DTSTART;VALUE=DATE:${d}`,
            e.time
              ? (() => {
                  const m = Math.min(23 * 60 + 59, +e.time.slice(0, 2) * 60 + +e.time.slice(3, 5) + Math.round((+e.dur || 1) * 60));
                  return `DTEND:${d}T${u.pad(Math.floor(m / 60))}${u.pad(m % 60)}00`;
                })()
              : `DTEND;VALUE=DATE:${end}`,
            `SUMMARY:${icsEsc(e.title)}`,
            `DESCRIPTION:${icsEsc(e.desc || '')}`,
            'END:VEVENT'
          ];
        }),
        'END:VCALENDAR'
      ].join('\r\n'),
    /* Läser möten. Återkommande möten blir ett möte per tillfälle, från en vecka bakåt till tio veckor framåt. */
    parse: (txt, {from = u.plus(-7), to = u.plus(70)} = {}) => {
      const lines = txt.replace(/\r?\n[ \t]/g, '').split(/\r?\n/),
        out = [];
      let e = null;
      const when = (v, key) => {
        const m = v.match(/(\d{4})(\d{2})(\d{2})(?:T(\d{2})(\d{2}))?/);
        if (!m) return null;
        if (!m[4]) return {date: `${m[1]}-${m[2]}-${m[3]}`, time: ''};
        const d = /Z$/.test(v) ? new Date(Date.UTC(+m[1], m[2] - 1, +m[3], +m[4], +m[5])) : new Date(+m[1], m[2] - 1, +m[3], +m[4], +m[5]);
        return {date: u.iso(d), time: `${u.pad(d.getHours())}:${u.pad(d.getMinutes())}`, at: +d, key};
      };
      for (const l of lines) {
        if (l === 'BEGIN:VEVENT') {
          e = {attendees: [], skip: new Set()};
          continue;
        }
        if (l === 'END:VEVENT') {
          if (e && e.date && e.status !== 'CANCELLED') out.push(e);
          e = null;
          continue;
        }
        if (!e) continue;
        const i = l.search(/:(?=(?:[^"]*"[^"]*")*[^"]*$)/),
          key = l.slice(0, i).split(';')[0],
          v = l
            .slice(i + 1)
            .replace(/\\n/gi, '\n')
            .replace(/\\([,;\\])/g, '$1');
        if (key === 'SUMMARY') e.summary = v;
        else if (key === 'UID') e.uid = v;
        else if (key === 'STATUS') e.status = v;
        else if (key === 'RRULE') e.rule = v;
        else if (key === 'DESCRIPTION') e.desc = v.slice(0, 2000);
        else if (key === 'ATTENDEE') e.attendees.push(v.replace(/^mailto:/i, ''));
        else if (key === 'EXDATE')
          v.split(',').forEach(x => {
            const w = when(x);
            if (w) e.skip.add(w.date);
          });
        else if (key === 'RECURRENCE-ID') {
          const w = when(v);
          e.replaces = w && w.date;
        } else if (key === 'DTSTART') {
          const w = when(v);
          if (w) {
            e.date = w.date;
            e.time = w.time;
            e.at = w.at;
          }
        } else if (key === 'DTEND') {
          const w = when(v);
          if (w && w.at && e.at) e.dur = Math.max(0.25, (w.at - e.at) / 36e5);
        }
      }
      const moved = u.groupBy(
        out.filter(x => x.replaces),
        x => x.uid
      ); // enskilda tillfällen som flyttats
      return out.flatMap(x => {
        const clean = ({skip, rule, at, replaces, status, ...rest}) => rest;
        if (!x.rule || x.replaces) return [clean(x)];
        (moved[x.uid] || []).forEach(m => x.skip.add(m.replaces));
        return occurrences(x, from, to).map(date => ({...clean(x), date, uid: `${x.uid}_${date}`}));
      });
    }
  };
  const ICS_DAYS = ['SU', 'MO', 'TU', 'WE', 'TH', 'FR', 'SA'];
  const occurrences = (e, from, to) => {
    const r = Object.fromEntries(e.rule.split(';').map(x => x.split('='))),
      step = Math.max(1, +r.INTERVAL || 1),
      until = r.UNTIL ? r.UNTIL.replace(/^(\d{4})(\d{2})(\d{2}).*/, '$1-$2-$3') : '9999',
      max = +r.COUNT || 1e4,
      out = [];
    let n = 0;
    const hit = d => {
      if (d < e.date) return true;
      if (d > until || d > to || ++n > max) return false;
      if (d >= from && !e.skip.has(d)) out.push(d);
      return true;
    };
    const by = (r.BYDAY || '').split(',').filter(Boolean);
    if (r.FREQ === 'DAILY') {
      for (let d = e.date; ; d = u.plus(step, d)) if (((!by.length || by.includes(ICS_DAYS[u.pd(d).getDay()])) && !hit(d)) || d > to) break;
    } else if (r.FREQ === 'WEEKLY') {
      const days = (by.length ? by : [ICS_DAYS[u.pd(e.date).getDay()]])
        .map(x => (ICS_DAYS.indexOf(x.slice(-2)) + 6) % 7)
        .sort((a, b) => a - b);
      for (let mon = u.monday(e.date), go = true; go && mon <= to; mon = u.plus(7 * step, mon))
        for (const x of days) if (!(go = hit(u.plus(x, mon)))) break;
    } else if (r.FREQ === 'MONTHLY') {
      // samma dag i månaden, eller t.ex. 2TU (andra tisdagen) och -1FR (sista fredagen)
      const nth = by[0] && (by[0].match(/^(-?\d)/) ? +by[0].match(/^(-?\d)/)[1] : +r.BYSETPOS || 1),
        wd = by[0] && ICS_DAYS.indexOf(by[0].slice(-2));
      for (let i = 0; i < 600; i += step) {
        const first = u.plusMonths(i, `${e.date.slice(0, 8)}01`);
        let d = u.plusMonths(i, e.date);
        if (by[0]) {
          const last = u.plus(-1, u.plusMonths(1, first));
          d =
            nth > 0
              ? u.plus(((wd - u.pd(first).getDay() + 7) % 7) + 7 * (nth - 1), first)
              : u.plus(-((u.pd(last).getDay() - wd + 7) % 7), last);
        }
        if (!hit(d) || d > to) break;
      }
    } else hit(e.date);
    return out;
  };

  /* ---------- Microsoft 365 steg 1: filer ---------- */
  Object.assign(PL.act, {
    bookmarklet: () =>
      ui.copy(
        `javascript:void(open('${location.origin}${location.pathname}#fanga='+encodeURIComponent(String(getSelection())||document.title),'polaris'))`,
        'Kopierat. Skapa ett nytt bokmärke i webbläsaren och klistra in det som adress.'
      ),
    icsExport: () => {
      const ev = [
        ...PL.all('deliverables')
          .filter(d => d.due && d.status !== 'Levererad')
          .map(d => ({id: d.id, date: d.due, title: `Leverans: ${d.title}`, desc: M.pname(d.pid)})),
        ...PL.all('changes')
          .filter(c => c.window && !['Genomförd', 'Avbruten'].includes(c.status))
          .map(c => ({id: c.id, date: c.window, title: `Ändring: ${c.title}`, desc: c.ext || ''})),
        ...PL.all('tasks')
          .filter(t => M.isActive(t) && t.due && (t.type === 'Beslut' || t.type === 'Leverans'))
          .map(t => ({id: t.id, date: t.due, title: `${t.type}: ${t.title}`, desc: M.pname(t.pid)})),
        ...PL.all('consultants')
          .filter(c => c.renewBy)
          .map(c => ({id: c.id, date: c.renewBy, title: `Beslut om förlängning: ${c.name}`}))
      ];
      ui.saveFile('polaris-leveranser.ics', PL.ics.make(ev), 'text/calendar');
      M.saved(5, 'Kalenderexport');
    },
    plannerImport: async () => {
      const f = await ui.pickFile('.csv,text/csv');
      if (!f) return;
      const rows = u.csvParse(f.text);
      const col = (r, n) => {
        const k = Object.keys(r).find(h => n.some(x => h.toLowerCase().includes(x)));
        return k ? r[k] : '';
      };
      const items = rows
        .map(r => ({
          title: col(r, ['uppgiftsnamn', 'task name', 'title', 'rubrik', 'namn']),
          bucket: col(r, ['bucket', 'bucketnamn']),
          due: u.anyDate(col(r, ['förfallodatum', 'due', 'deadline'])),
          who: col(r, ['tilldelad', 'assigned']),
          done: /klar|completed|slutförd/i.test(col(r, ['status', 'förlopp', 'progress']))
        }))
        .filter(x => x.title);
      if (!items.length) {
        ui.toast(
          rows.length
            ? `Hittade ingen kolumn med rubrik. Filen har: ${Object.keys(rows[0]).slice(0, 6).join(', ')}`
            : 'Filen har inga rader',
          {ms: 9000}
        );
        return;
      }
      ui.dialog({
        title: `Importera ${items.length} uppgifter från ${f.name}`,
        body: `<label>Koppla till projekt
          <select id="plP">${M.opts
            .proj()
            .map(([v, l]) => `<option value="${v}">${esc(l)}</option>`)
            .join('')}</select></label>
          <p class="small mut">Fungerar med exporten från Planner ("Exportera plan till Excel", spara som CSV) och med egna Excel-listor med kolumnerna Titel, Förfallodatum och Tilldelad till.</p>${items
            .slice(0, 10)
            .map(x => `<div class="small">• ${esc(x.title)}${x.due ? ` – ${esc(x.due)}` : ''}</div>`)
            .join('')}`,
        buttons: [
          {label: 'Avbryt'},
          {
            label: 'Importera',
            pri: 1,
            act: () => {
              const pid = $('#plP').value,
                have = new Set(PL.all('tasks').map(t => `${t.title}|${t.pid || ''}`)),
                fresh = items.filter(x => !have.has(`${x.title}|${pid}`)),
                same = items.length - fresh.length;
              if (!fresh.length) return ui.toast('Allt i filen finns redan');
              st.commit(`Importerade ${fresh.length} från Planner`, () =>
                fresh.forEach(x =>
                  st.add('tasks', {
                    title: x.title,
                    pid,
                    due: x.due,
                    owner: x.who || 'Du',
                    status: x.done ? 'done' : 'todo',
                    doneAt: x.done ? u.iso(u.today()) : '',
                    value: 3,
                    effort: 1,
                    type: 'Aktivitet',
                    note: x.bucket ? `Bucket: ${x.bucket}` : '',
                    deps: [],
                    cls: 'Intern'
                  })
                )
              );
              M.saved(fresh.length, 'Planner-import');
              ui.toast(`${fresh.length} importerade${same ? `, ${same} fanns redan` : ''}`, {undo: true});
            }
          }
        ]
      });
    },
    excelExport: () => {
      ui.saveFile(
        `polaris-aktiviteter-${u.iso(u.today())}.csv`,
        u.csvMake(PL.all('tasks'), [
          ['title', 'Titel'],
          [t => M.pname(t.pid), 'Projekt'],
          [t => M.slabel(t.status), 'Status'],
          ['type', 'Typ'],
          ['owner', 'Ansvarig'],
          ['due', 'Deadline'],
          ['value', 'Nytta'],
          ['effort', 'Insats (h)'],
          ['waitOn', 'Väntar på'],
          [t => M.pername(t.requester), 'Lovat till'],
          ['cls', 'Klassning']
        ]),
        'text/csv'
      );
    },
    paExport: () => {
      const {value, left} = M.withoutSensitive('', () => ({
        tasks: PL.all('tasks')
          .filter(M.isActive)
          .map(t => ({
            id: t.id,
            title: t.title,
            project: M.pname(t.pid),
            status: t.status,
            due: t.due || null,
            owner: t.owner,
            waitOn: t.waitOn || null
          })),
        deliverables: PL.all('deliverables').map(d => ({
          id: d.id,
          title: d.title,
          project: M.pname(d.pid),
          due: d.due || null,
          status: d.status
        })),
        reminders: M.dueReminders().map(r => r.text),
        projects: PL.all('projects').map(p => ({id: p.id, name: p.name, health: M.health(p).value, phase: p.phase, end: p.end}))
      }));
      ui.saveFile(
        'polaris-export.json',
        JSON.stringify(
          {
            schema: 'plapp.powerautomate.v1',
            exported: u.now(),
            ...value,
            ...(left
              ? {
                  note: u.n(
                    left,
                    'känsligt eller sekretessmarkerat objekt är utelämnat',
                    'känsliga eller sekretessmarkerade objekt är utelämnade'
                  )
                }
              : {})
          },
          null,
          2
        ),
        'application/json'
      );
    }
  });

  /* ---------- Microsoft Graph (steg 2, tillval): PKCE i webbläsaren, token bara i minnet ---------- */
  const G = (PL.graph = {token: null, exp: 0});
  const b64url = buf =>
    btoa(String.fromCharCode(...new Uint8Array(buf)))
      .replace(/\+/g, '-')
      .replace(/\//g, '_')
      .replace(/=+$/, '');
  G.scopes = () => [
    'User.Read',
    'Calendars.Read',
    'Tasks.Read',
    ...(st.S.settings.graph.write ? ['Mail.ReadWrite', 'Tasks.ReadWrite'] : [])
  ];
  G.redirect = () => location.origin + location.pathname;
  G.available = () => location.protocol === 'https:' || location.hostname === 'localhost';
  G.login = async () => {
    const g = st.S.settings.graph;
    if (!g.clientId) {
      ui.toast('Ange klient-id från appregistreringen först');
      return;
    }
    if (!G.available()) {
      ui.toast('Graph kräver att PoLaris körs från en godkänd https-adress');
      return;
    }
    const ver = b64url(crypto.getRandomValues(new Uint8Array(32)));
    const chal = b64url(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(ver)));
    const state = b64url(crypto.getRandomValues(new Uint8Array(12)));
    sessionStorage.setItem('pl.pkce', JSON.stringify({ver, state}));
    location.href = `https://login.microsoftonline.com/${encodeURIComponent(g.tenant || 'organizations')}/oauth2/v2.0/authorize?${new URLSearchParams({client_id: g.clientId, response_type: 'code', redirect_uri: G.redirect(), response_mode: 'query', scope: G.scopes().join(' '), code_challenge: chal, code_challenge_method: 'S256', state})}`;
  };
  G.finish = async () => {
    const q = new URLSearchParams(location.search);
    if (!q.get('code')) return false;
    const saved = JSON.parse(sessionStorage.getItem('pl.pkce') || '{}');
    sessionStorage.removeItem('pl.pkce');
    history.replaceState(null, '', `${location.pathname}#integrationer`);
    if (q.get('state') !== saved.state) {
      ui.toast('Inloggningen kunde inte verifieras');
      return false;
    }
    const g = st.S.settings.graph;
    const r = await fetch(`https://login.microsoftonline.com/${encodeURIComponent(g.tenant || 'organizations')}/oauth2/v2.0/token`, {
      method: 'POST',
      headers: {'Content-Type': 'application/x-www-form-urlencoded'},
      body: new URLSearchParams({
        client_id: g.clientId,
        grant_type: 'authorization_code',
        code: q.get('code'),
        redirect_uri: G.redirect(),
        code_verifier: saved.ver,
        scope: G.scopes().join(' ')
      })
    });
    const j = await r.json();
    if (!j.access_token) {
      ui.toast(`Inloggning misslyckades: ${j.error_description || j.error || r.status}`);
      return false;
    }
    G.token = j.access_token;
    G.exp = Date.now() + (j.expires_in || 3600) * 1000;
    st.log('integration', 'Inloggad mot Microsoft Graph (token endast i minnet)');
    ui.toast('Ansluten till Microsoft 365');
    return true;
  };
  G.get = async path => {
    if (!G.token || Date.now() > G.exp) throw new Error('Inte inloggad mot Microsoft 365');
    const r = await fetch(`https://graph.microsoft.com/v1.0${path}`, {headers: {Authorization: `Bearer ${G.token}`}});
    if (!r.ok) throw new Error(`Graph svarade ${r.status}`);
    return r.json();
  };
  Object.assign(PL.act, {
    graphLogin: () => G.login(),
    graphCal: async () => {
      const from = new Date(),
        to = new Date(Date.now() + 14 * 864e5);
      const j = await G.get(
        `/me/calendarView?startDateTime=${from.toISOString()}&endDateTime=${to.toISOString()}&$top=100&$select=subject,start,end,attendees,iCalUId`
      );
      const have = new Set(PL.all('meetings').map(m => m.uid));
      const nw = (j.value || []).filter(e => !have.has(e.iCalUId));
      st.commit(`Hämtade ${nw.length} möten från Outlook`, () =>
        nw.forEach(e => {
          const s = new Date(`${e.start.dateTime}Z`),
            en = new Date(`${e.end.dateTime}Z`);
          st.add('meetings', {
            title: e.subject,
            date: u.iso(s),
            time: `${u.pad(s.getHours())}:${u.pad(s.getMinutes())}`,
            dur: Math.max(0.25, (en - s) / 36e5),
            uid: e.iCalUId,
            status: 'Planerat',
            pids: [],
            people: PL.all('people')
              .filter(p => (e.attendees || []).some(a => (a.emailAddress.address || '').toLowerCase() === (p.email || '').toLowerCase()))
              .map(p => p.id)
          });
        })
      );
      ui.toast(u.n(nw.length, 'nytt möte', 'nya möten'));
    },
    graphPlanner: async () => {
      const j = await G.get('/me/planner/tasks?$top=100');
      const have = new Set(PL.all('tasks').map(t => t.ext));
      const nw = (j.value || []).filter(t => !have.has(`planner:${t.id}`) && t.percentComplete < 100);
      st.commit(`Hämtade ${nw.length} uppgifter från Planner`, () =>
        nw.forEach(t =>
          st.add('tasks', {
            title: t.title,
            ext: `planner:${t.id}`,
            due: t.dueDateTime ? t.dueDateTime.slice(0, 10) : '',
            status: 'inbox',
            deps: [],
            cls: 'Intern',
            captured: u.now()
          })
        )
      );
      ui.toast(`${nw.length} uppgifter till inkorgen`);
    },
    graphSet: el =>
      st.commit(
        'Ändrade Graph-inställning',
        S => {
          const k = el.dataset.k;
          S.settings.graph[k] = el.type === 'checkbox' ? el.checked : el.value.trim();
        },
        {silent: true, norender: el.type !== 'checkbox'}
      )
  });

  /* ---------- AI-lagret ---------- */
  const A = (PL.ai = {});
  A.providers = {
    manual: 'Kopiera och klistra (t.ex. Copilot)',
    azure: 'Azure OpenAI i egen tenant',
    ollama: 'Lokal modell (Ollama på datorn)'
  };
  A.label = () => {
    const s = st.S.settings.ai;
    const p = s.provider;
    return (s.approved[p] || A.providers[p]) + (s.approvedOk[p] ? '' : ' – ej markerad som godkänd');
  };
  let aiKey = ''; // API-nyckel finns bara i minnet under sessionen
  A.portfolioText = () =>
    M.reportData('')
      .map(
        r =>
          `${r.p.name} (${r.phase}, ${M.HEALTH[r.h.value]}, slut ${r.p.end || '–'}): ${r.h.reasons.join('; ')}. Öppet: ${M.tasksOf(r.p.id)
            .filter(M.isActive)
            .map(
              t =>
                t.title +
                (t.due ? ` [${t.due}]` : '') +
                (t.status === 'wait' ? ` [väntar på ${t.waitOn || 'annan'}]` : '') +
                (M.blocked(t) ? ' [blockerad]' : '')
            )
            .join('; ')}. Risker: ${r.risks.map(x => x.text).join('; ')}`
      )
      .join('\n');
  A.call = async prompt => {
    const s = st.S.settings.ai;
    if (s.provider === 'azure') {
      if (!s.azure.endpoint || !s.azure.deployment) throw new Error('Ange endpoint och deployment för Azure OpenAI');
      if (!aiKey) {
        aiKey = await ui.askPass('API-nyckel', 'Nyckel för Azure OpenAI', {note: 'Nyckeln sparas bara i minnet tills du stänger fliken.'});
        if (!aiKey) throw new Error('Ingen nyckel');
      }
      const r = await fetch(
        `${s.azure.endpoint.replace(/\/$/, '')}/openai/deployments/${encodeURIComponent(s.azure.deployment)}/chat/completions?api-version=${encodeURIComponent(s.azure.apiVersion)}`,
        {
          method: 'POST',
          headers: {'Content-Type': 'application/json', 'api-key': aiKey},
          body: JSON.stringify({
            messages: [
              {role: 'system', content: 'Du är en assistent för en projektledare i offentlig sektor. Svara på svenska.'},
              {role: 'user', content: prompt}
            ],
            temperature: 0.2
          })
        }
      );
      const j = await r.json();
      if (!r.ok) throw new Error(j.error ? j.error.message : `Fel ${r.status}`);
      return j.choices[0].message.content;
    }
    if (s.provider === 'ollama') {
      const r = await fetch(`${s.ollama.url.replace(/\/$/, '')}/api/generate`, {
        method: 'POST',
        headers: {'Content-Type': 'application/json'},
        body: JSON.stringify({model: s.ollama.model, prompt, stream: false})
      });
      const j = await r.json();
      if (!r.ok) throw new Error(j.error || `Fel ${r.status}`);
      return j.response;
    }
    return null;
  };
  A.log = (fn, chars, ok) => {
    st.S.ailog.unshift({ts: u.now(), fn, provider: st.S.settings.ai.provider, model: A.label(), chars, ok});
    if (st.S.ailog.length > 500) st.S.ailog.length = 500;
    st.touch();
  };
  /* Kör en prompt: utelämna känsligt → avidentifiera → förhandsvisa → skicka eller kopiera → granska svaret.
   vars är en funktion som skriver underlaget, så att den kan köras på data där känsligt är borttaget.
   opt.objs är det som användaren uttryckligen valt (ett möte, ett projekt). Är det känsligt stoppas allt. */
  const lineList = objs =>
    `<ul class="small">${objs
      .slice(0, 6)
      .map(o => `<li>${esc(M.titleOf(o))}</li>`)
      .join('')}${objs.length > 6 ? `<li>och ${objs.length - 6} till</li>` : ''}</ul>`;
  A.run = (pid, vars, opt = {}) => {
    const S = st.S,
      tpl = S.config.prompts.find(p => p.id === pid);
    if (!tpl) return;
    const prov = S.settings.ai.provider;
    const chk = M.aiAllowed(opt.objs || [], prov);
    if (!chk.ok) {
      ui.dialog({
        title: 'Får inte skickas till AI',
        body: `<div class="warnbox">Det här är klassat som känsligt eller sekretessmarkerat.</div>${lineList(chk.block)}
          <p class="small mut">Känsligt får bara gå till en lokal modell på din dator. Sekretessmarkerat lämnar aldrig PoLaris. Ändra klassningen om den är fel.</p>`,
        buttons: [{label: 'Stäng', pri: 1}]
      });
      return;
    }
    const scope = M.withoutSensitive(prov, vars),
      data = scope.value;
    let text = tpl.text.replace(/\{(\w+)\}/g, (m, k) => (data[k] !== undefined ? data[k] : m));
    let map = {};
    const stop = txt => M.sensitiveIn(M.deanonymize(txt, map), prov); // sista kontrollen, även efter att användaren redigerat
    if (S.settings.ai.anonymize) {
      const a = M.anonymize(text);
      text = a.text;
      map = a.map;
    }
    const pnr = M.findPnr(text);
    ui.dialog({
      title: `${opt.title || tpl.name} – förhandsvisning`,
      wide: 1,
      body: `<p class="small"><b>Mottagare:</b> ${esc(A.label())}${S.settings.ai.approvedOk[prov] ? '' : ' <span class="warnc">Kontrollera att tjänsten är godkänd av din organisation.</span>'}</p>${Object.keys(map).length ? `<p class="small okc">${Object.keys(map).length} namn, e-postadresser och telefonnummer är ersatta med koder. De sätts tillbaka i svaret.</p>` : ''}${scope.left ? `<p class="small okc">${u.n(scope.left, 'känsligt objekt är utelämnat', 'känsliga objekt är utelämnade')} ur underlaget.</p>` : ''}${stop(text).length ? `<div class="warnbox">Texten nämner något som är klassat som känsligt. Ta bort det innan du skickar.${lineList(stop(text))}</div>` : ''}${pnr.length ? '<div class="warnbox">Texten innehåller något som liknar personnummer. Ta bort det innan du skickar.</div>' : ''}
        <p class="small mut">Exakt det här skickas. Du kan redigera.</p>
        <textarea id="aiP" style="min-height:280px">${esc(text)}</textarea>`,
      buttons: [
        {label: 'Avbryt'},
        {
          label: prov === 'manual' ? 'Kopiera och klistra in svaret' : 'Skicka',
          pri: 1,
          act: async () => {
            const p = $('#aiP').value;
            if (M.findPnr(p).length) {
              ui.toast('Ta bort personnumret först');
              return false;
            }
            const bad = stop(p);
            if (bad.length) {
              ui.toast(`Ta bort det känsliga först: ${M.titleOf(bad[0])}`);
              return false;
            }
            if (prov === 'manual') {
              await ui.copy(p, `Prompten är kopierad. Klistra in i ${S.settings.ai.approved.manual || 'AI-tjänsten'}.`);
              A.log(tpl.name, p.length, true);
              A.paste(tpl, map, opt);
              return false;
            }
            ui.toast(`Skickar till ${A.label()}…`, {ms: 8000});
            try {
              const ans = await A.call(p);
              A.log(tpl.name, p.length, true);
              A.result(tpl, M.deanonymize(ans, map), opt);
            } catch (e) {
              A.log(tpl.name, p.length, false);
              ui.toast(`AI-anropet misslyckades: ${e.message}`, {ms: 6000});
            }
            return false;
          }
        }
      ]
    });
  };
  A.paste = (tpl, map, opt) =>
    ui.dialog({
      title: 'Klistra in svaret',
      wide: 1,
      body: '<p class="small mut">Klistra in svaret från AI-tjänsten. Koder som Person1 byts tillbaka till namn.</p><textarea id="aiA" style="min-height:260px"></textarea>',
      buttons: [
        {label: 'Avbryt'},
        {
          label: 'Granska svaret',
          pri: 1,
          act: () => {
            A.result(tpl, M.deanonymize($('#aiA').value, map), opt);
            return false;
          }
        }
      ]
    });
  A.result = (tpl, ans, opt) => {
    const model = A.label();
    let j = null;
    const m = String(ans).match(/\{[\s\S]*\}/);
    if (m) {
      try {
        j = JSON.parse(m[0]);
      } catch (e) {
        /* svaret var vanlig text */
      }
    }
    if (j && (j.aktiviteter || j.beslut || j.risker)) {
      const items = [
        ...(j.aktiviteter || []).map(x => ({
          k: 'task',
          title: x.titel || x.title,
          owner: x.ansvarig,
          due: /^\d{4}-\d{2}-\d{2}$/.test(x.deadline || '') ? x.deadline : ''
        })),
        ...(j.beslut || []).map(x => ({k: 'decision', title: x.text})),
        ...(j.risker || []).map(x => ({
          k: 'risk',
          title: x.text,
          prob: +x.sannolikhet || 3,
          cons: +x.konsekvens || 3,
          action: x.atgard || ''
        }))
      ].filter(x => x.title);
      ui.dialog({
        title: 'Granska AI-förslag',
        wide: 1,
        body: `<p class="small mut">Från ${esc(model)}. Inget sparas förrän du godkänner. Allt märks "AI – granska" tills du har redigerat det.</p>
          <div class="chk">${items.map((x, i) => `<label><input type="checkbox" class="aiI" value="${i}" checked><span><b>${{task: 'Aktivitet', decision: 'Beslut', risk: 'Risk'}[x.k]}:</b> ${esc(x.title)}${x.owner ? ` · @${esc(x.owner)}` : ''}${x.due ? ` · ${esc(x.due)}` : ''}${x.action ? ` · ${esc(x.action)}` : ''}</span></label>`).join('')}</div>`,
        buttons: [
          {label: 'Avbryt'},
          {
            label: 'Spara valda',
            pri: 1,
            act: () => {
              const pick = $$('.aiI:checked').map(x => items[+x.value]);
              const pid = opt.pid || '';
              const ai = {model, ts: u.now(), approved: false};
              st.commit(`Sparade ${pick.length} AI-förslag`, () =>
                pick.forEach(x => {
                  if (x.k === 'task')
                    st.add('tasks', {
                      title: x.title,
                      pid,
                      owner: x.owner || 'Du',
                      due: x.due || M.defaults({}).due,
                      status: 'inbox',
                      value: 3,
                      effort: 1,
                      type: 'Aktivitet',
                      deps: [],
                      cls: 'Intern',
                      ai: {...ai}
                    });
                  else if (x.k === 'decision')
                    st.add('decisions', {text: x.title, pid, date: u.iso(u.today()), doc: 'Arbetsmaterial', cls: 'Intern', ai: {...ai}});
                  else
                    st.add('risks', {
                      text: x.title,
                      pid,
                      prob: x.prob,
                      cons: x.cons,
                      action: x.action,
                      status: 'Öppen',
                      owner: 'Du',
                      src: 'AI',
                      ai: {...ai}
                    });
                })
              );
              M.saved(pick.length * 3, 'AI-förslag');
              ui.toast(`${pick.length} sparade och märkta för granskning`, {undo: true});
            }
          }
        ]
      });
      return;
    }
    ui.dialog({
      title: 'AI-svar – granska innan du använder det',
      wide: 1,
      body: `<p class="small"><span class="chip tag-ai">AI-genererad text från ${esc(model)}</span> Kontrollera fakta innan du skickar.</p>
        <textarea id="aiR" style="min-height:320px">${esc(ans)}</textarea>`,
      buttons: [
        {
          label: 'Kopiera',
          act: () => {
            ui.copy($('#aiR').value, 'Kopierat');
            M.saved(10, 'AI-text');
            return false;
          }
        },
        {label: 'Stäng', pri: 1}
      ]
    });
  };
  /* AI-märkning släpps när objektet redigeras och sparas av användaren */
  PL.bus.on('commit', ({label, ctx}) => {
    if (ctx && ctx.obj && ctx.obj.ai && !ctx.obj.ai.approved && /^Ändrade/.test(label)) {
      ctx.obj.ai.approved = true;
      ctx.obj.ai.approvedAt = u.now();
    }
  });
  Object.assign(PL.act, {
    aiNotes: el => {
      const m = PL.get(el.dataset.id);
      const notes = $('#mtNotes') ? $('#mtNotes').value : m.notes;
      A.run('actions', () => ({data: notes}), {
        title: 'Tolka mötesanteckningar',
        objs: [m, ...(m.pids || []).map(PL.get)],
        pid: (m.pids || [])[0]
      });
    },
    aiRisks: () => {
      const p = PL.get($('#aiProj').value);
      if (!p) return;
      A.run(
        'risks',
        () => ({
          data: `${p.name}. Mål: ${p.goal || ''}. Fas: ${p.phase}. Slut: ${p.end}. Öppna aktiviteter: ${M.tasksOf(p.id)
            .filter(M.isActive)
            .map(t => t.title)
            .join('; ')}`
        }),
        {objs: [p], pid: p.id}
      );
    },
    aiPremortem: () => {
      const p = PL.get($('#aiProj').value);
      if (!p) return;
      A.run(
        'premortem',
        () => ({
          data: `${p.name}. Mål: ${p.goal || ''}. Fas: ${p.phase}. Risker idag: ${PL.all('risks')
            .filter(r => r.pid === p.id)
            .map(r => r.text)
            .join('; ')}`
        }),
        {objs: [p], pid: p.id}
      );
    },
    aiAsk: () => {
      const q = $('#aiQ').value.trim();
      if (!q) return;
      A.run('ask', () => ({fraga: q, data: A.portfolioText()}));
    },
    aiSet: el =>
      st.commit(
        'Ändrade AI-inställning',
        S => {
          const p = el.dataset.k.split('.');
          let o = S.settings.ai;
          while (p.length > 1) o = o[p.shift()];
          o[p[0]] = el.type === 'checkbox' ? el.checked : el.value;
        },
        {silent: true, norender: el.type !== 'checkbox' && el.tagName !== 'SELECT'}
      ),
    promptEdit: el => {
      const p = st.S.config.prompts.find(x => x.id === el.dataset.id) || {id: u.uid(), name: '', text: '{data}'};
      const isNew = !st.S.config.prompts.includes(p);
      ui.dialog({
        title: 'Prompt',
        wide: 1,
        body: `<label>Namn<input id="ppN" value="${esc(p.name)}"></label><label>Text. Platshållare: {data}, {mottagare}, {fraga}
          <textarea id="ppT" style="min-height:240px">${esc(p.text)}</textarea></label>`,
        buttons: [
          ...(!isNew
            ? [
                {
                  label: 'Ta bort',
                  danger: 1,
                  left: 1,
                  act: () => st.commit('Tog bort prompt', S => (S.config.prompts = S.config.prompts.filter(x => x.id !== p.id)))
                }
              ]
            : []),
          {label: 'Avbryt'},
          {
            label: 'Spara',
            pri: 1,
            act: () =>
              st.commit('Sparade prompt', S => {
                p.name = $('#ppN').value;
                p.text = $('#ppT').value;
                if (isNew) S.config.prompts.push(p);
              })
          }
        ]
      });
    },
    promptRun: el => A.run(el.dataset.id, () => ({data: A.portfolioText(), mottagare: 'Styrgrupp', fraga: ''}))
  });

  PL.module({
    id: 'integrationer',
    name: 'Microsoft 365',
    level: 'grund',
    views: {
      integrationer: {
        title: 'Microsoft 365',
        icon: 'plug',
        render: () => {
          const g = st.S.settings.graph;
          return `<h1 class="sec">Microsoft 365</h1>
            <p class="mut sec">Steg 1 fungerar direkt utan behörigheter. Steg 2 kräver en godkänd appregistrering och slås på separat.</p>
            <section class="panel">
            <h2>Snabbfångst från Outlook, Teams och webbläsaren</h2>
            <p class="small mut">Lägg till bokmärket i webbläsaren. Markera en rubrik i ett mejl eller på en sida och klicka på bokmärket, så öppnas PoLaris med texten ifylld. På mobilen kan du dela text till PoLaris när appen är installerad.</p>
            <div class="row"><button data-a="bookmarklet">Kopiera bokmärket</button></div>${ui.why(`Power Automate och andra verktyg kan länka till <code>${esc(location.origin + location.pathname)}#fanga=text</code>. Texten ligger efter # i adressen och skickas därför aldrig till någon server. Inget sparas förrän du trycker Enter.`, 'Länka från andra verktyg')}</section>
            <section class="panel">
            <h2>Steg 1: filer</h2>
            <div class="g2">${[
              [
                'Outlook-kalender',
                'Exportera leveranser, ändringsfönster, beslut och förlängningsdatum som .ics. Importera möten från Outlook.',
                '<button data-a="icsExport">Exportera .ics</button><button data-a="importIcs">Importera möten (.ics)</button>'
              ],
              [
                'Planner och Excel',
                'Importera uppgifter från Planners Excel-export (CSV). Exportera aktiviteter till Excel.',
                '<button data-a="plannerImport">Importera CSV</button><button data-a="excelExport">Exportera till Excel</button>'
              ],
              [
                'Outlook-e-post och Teams',
                'Rapporter och påminnelser kan sparas som e-postutkast (.eml) som öppnas i Outlook, eller kopieras som Teams-text.',
                '<a href="#rapporter">Till rapporter</a>'
              ],
              [
                'Power Automate',
                'Spara polaris-export.json i en OneDrive-mapp. Ett flöde kan läsa filen och till exempel skicka påminnelser eller uppdatera en SharePoint-lista. Känsliga objekt utelämnas.',
                '<button data-a="paExport">Exportera JSON</button>'
              ],
              [
                'ServiceNow och andra ITSM-verktyg',
                'Importera ärenden via CSV och kopiera färdiga ärendetexter.',
                '<a href="#itsm">Till ITSM</a>'
              ]
            ]
              .map(([h, p, b]) => `<div><h3>${h}</h3><p class="small mut">${p}</p><div class="row">${b}</div></div>`)
              .join('')}</div></section>
            <section class="panel">
            <h2>Steg 2: Microsoft Graph (tillval)</h2>
            <p class="small mut">Kräver en appregistrering av typen SPA i Entra ID, gjord av IT, med omdirigerings-URI <code>${esc(G.redirect())}</code>. Token sparas bara i minnet. Inga data sparas i molnet.</p>${G.available() ? '' : `<div class="infobox">PoLaris körs nu från ${esc(location.protocol.replace(':', ''))}. Graph fungerar bara när appen körs från en godkänd https-adress, till exempel en intern webbserver eller SharePoint-sida som IT godkänt.</div>`}
            <div class="form" style="margin-top:10px"><label class="row" style="color:var(--ink)"><input type="checkbox" data-ch="graphSet" data-k="on"${g.on ? ' checked' : ''}>Aktivera Microsoft Graph</label><label>Klient-id (Application ID)<input data-ch="graphSet" data-k="clientId" value="${esc(g.clientId)}"></label><label>Tenant<input data-ch="graphSet" data-k="tenant" value="${esc(g.tenant)}"></label><label class="row" style="color:var(--ink)"><input type="checkbox" data-ch="graphSet" data-k="write"${g.write ? ' checked' : ''}>Tillåt skrivning (utkast och uppgifter)</label></div>
            <p class="small"><b>Behörigheter som begärs:</b> ${G.scopes().map(esc).join(', ')}</p>${g.on ? `<div class="row"><button class="pri" data-a="graphLogin">${G.token ? 'Logga in igen' : 'Logga in'}</button><button data-a="graphCal" ${G.token ? '' : 'disabled'}>Hämta möten 14 dagar</button><button data-a="graphPlanner" ${G.token ? '' : 'disabled'}>Hämta Planner-uppgifter</button></div>` : ''}</section>`;
        }
      },
      ai: {
        title: 'AI',
        icon: 'ai',
        render: () => {
          const s = st.S.settings.ai;
          return `<h1 class="sec">AI-assistent</h1>
            <p class="mut sec">AI hjälper till, du beslutar. Allt som skickas visas först, och klassningen styr vad som får lämna appen.</p>
            <div class="g2">
            <section class="panel">
            <h2>Tjänst</h2><label>Leverantör
            <select data-ch="aiSet" data-k="provider">${Object.entries(A.providers)
              .map(([k, l]) => `<option value="${k}"${s.provider === k ? ' selected' : ''}>${esc(l)}</option>`)
              .join('')}</select></label>${
              s.provider === 'azure'
                ? `<label>Endpoint<input data-ch="aiSet" data-k="azure.endpoint" value="${esc(s.azure.endpoint)}" placeholder="https://namn.openai.azure.com"></label><label>Deployment<input data-ch="aiSet" data-k="azure.deployment" value="${esc(s.azure.deployment)}"></label><label>API-version<input data-ch="aiSet" data-k="azure.apiVersion" value="${esc(s.azure.apiVersion)}"></label>
                  <p class="small mut">Nyckeln frågas efter vid första anropet och sparas bara i minnet.</p>`
                : ''
            }${
              s.provider === 'ollama'
                ? `<label>Adress<input data-ch="aiSet" data-k="ollama.url" value="${esc(s.ollama.url)}"></label><label>Modell<input data-ch="aiSet" data-k="ollama.model" value="${esc(s.ollama.model)}"></label>
                  <p class="small mut">Lokal modell: inget lämnar datorn. Sätt OLLAMA_ORIGINS så att PoLaris får anropa den.</p>`
                : ''
            }<label>Namn på tjänsten som visas<input data-ch="aiSet" data-k="approved.${s.provider}" value="${esc(s.approved[s.provider] || '')}"></label><label class="row" style="color:var(--ink)"><input type="checkbox" data-ch="aiSet" data-k="approvedOk.${s.provider}"${s.approvedOk[s.provider] ? ' checked' : ''}>Tjänsten är godkänd av min organisation</label><label class="row" style="color:var(--ink)"><input type="checkbox" data-ch="aiSet" data-k="anonymize"${s.anonymize ? ' checked' : ''}>Ersätt namn och e-post med koder innan något skickas</label></section>
            <section class="panel">
            <h2>Fråga om portföljen</h2><label>Fråga<input id="aiQ" placeholder="Vad blockerar etapp 2?"></label><button class="pri" data-a="aiAsk" style="margin-top:8px">Fråga</button><label style="margin-top:16px;display:block">Projekt
            <select id="aiProj">${PL.all('projects')
              .map(p => `<option value="${p.id}">${esc(p.name)}</option>`)
              .join('')}</select></label>
            <div class="row" style="margin-top:8px"><button data-a="aiRisks">Föreslå risker</button><button data-a="aiPremortem">AI-pre-mortem</button></div>
            <p class="small mut" style="margin-top:8px">Tolka mötesanteckningar gör du på mötessidan. Förbättra rapporter gör du under Rapporter.</p></section></div>
            <section class="panel">
            <div class="row sp">
            <h2>Promptbibliotek</h2><button class="sm" data-a="promptEdit" data-id="">+ Ny prompt</button></div>${st.S.config.prompts.map(p => `<div class="item"><span></span><button class="t" data-a="promptEdit" data-id="${p.id}">${esc(p.name)}</button><button class="sm" data-a="promptRun" data-id="${p.id}">Kör med portföljen</button></div>`).join('')}</section>
            <section class="panel">
            <h2>AI-logg</h2>
            <p class="small mut">Varje anrop loggas lokalt: när, vilken funktion, vilken tjänst och hur mycket text. Inga AI-funktioner bedömer eller rangordnar personer.</p>${
              st.S.ailog
                .slice(0, 30)
                .map(
                  l =>
                    `<div class="small">${u.fmtTs(l.ts)} · ${esc(l.fn)} · ${esc(l.model)} · ${l.chars} tecken${l.ok ? '' : ' · <span class="late">misslyckades</span>'}</div>`
                )
                .join('') || ui.empty('Inga anrop ännu.')
            }</section>`;
        }
      }
    },
    cmds: [
      {name: 'Exportera leveranser till Outlook (.ics)', run: () => PL.act.icsExport()},
      {name: 'Importera från Planner (CSV)', run: () => PL.act.plannerImport()},
      {name: 'Fråga AI om portföljen', run: () => ui.go('ai')},
      {name: 'Microsoft 365-integrationer', run: () => ui.go('integrationer')}
    ]
  });
})();

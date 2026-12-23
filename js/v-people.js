/* Personer och möten: intressenter (GDPR), stämning, "vad jag lovat vem", möten med briefing, agenda, protokoll och påminnelser i sammanhang. */
(function () {
  'use strict';
  const {u, st, model: M, ui, icon} = PL;
  const {$, $$, esc} = u;

  /* Öppna punkter med en person: lovat, väntar på hen, hens ansvar, risker där hen äger */
  const openWith = pid => {
    const p = PL.get(pid);
    if (!p) return [];
    const first = p.name.split(' ')[0].toLowerCase(),
      full = p.name.toLowerCase();
    const mine = PL.all('tasks').filter(
      t =>
        M.isActive(t) &&
        (t.requester === pid ||
          (t.waitOn || '').toLowerCase().includes(first) ||
          (t.owner || '').toLowerCase() === full ||
          (t.owner || '').toLowerCase() === first ||
          M.mentions(`${t.title} ${t.note || ''}`).includes(pid))
    );
    const risks = PL.all('risks').filter(r => r.status !== 'Stängd' && (r.owner || '').toLowerCase().includes(first));
    const intents = PL.all('intents').filter(i => i.active && i.trigger === 'meeting' && i.person === pid);
    return {tasks: mine, risks, intents};
  };
  const openHtml = pid => {
    const o = openWith(pid);
    const n = o.tasks.length + o.risks.length + o.intents.length;
    if (!n) return '<p class="small mut">Inga öppna punkter.</p>';
    return (
      o.intents
        .map(
          i =>
            `<div class="item"><span class="acc-c">${icon('star', 16)}</span><span>${esc(i.then)}</span><button class="sm" data-a="intentDone" data-id="${i.id}">Gjort</button></div>`
        )
        .join('') +
      o.tasks
        .map(t =>
          ui.taskRow(t, {
            extra:
              t.requester === pid ? '<span class="chip">lovat</span>' : t.status === 'wait' ? '<span class="chip">väntar på</span>' : ''
          })
        )
        .join('') +
      o.risks
        .map(
          r =>
            `<div class="item"><span class="warnc">${icon('alert', 16)}</span><button class="t" data-a="edit" data-id="${r.id}">Risk: ${esc(r.text)}</button><span></span></div>`
        )
        .join('')
    );
  };
  PL.people = {openWith, openHtml};

  /* Stämning över tid (−2 till +2) som minigraf */
  const spark = mood => {
    if (!mood || !mood.length) return '<span class="small mut">Ingen stämning loggad</span>';
    const w = 160,
      h = 34,
      pts = mood.slice(-12);
    const xs = i => (pts.length === 1 ? w / 2 : 6 + (i * (w - 12)) / (pts.length - 1)),
      ys = v => h / 2 - (v * (h / 2 - 4)) / 2;
    return `<svg width="${w}" height="${h}" role="img" aria-label="Stämning senast ${pts[pts.length - 1].v > 0 ? 'positiv' : pts[pts.length - 1].v < 0 ? 'negativ' : 'neutral'}"><line x1="0" x2="${w}" y1="${h / 2}" y2="${h / 2}" stroke="currentColor" opacity=".2"/><polyline fill="none" stroke="var(--acc)" stroke-width="2" points="${pts.map((p, i) => `${xs(i)},${ys(p.v)}`).join(' ')}"/>${pts.map((p, i) => `<circle cx="${xs(i)}" cy="${ys(p.v)}" r="3" fill="var(--acc)"><title>${esc(`${u.fmt(p.date)}: ${p.v}${p.note ? ` – ${p.note}` : ''}`)}</title></circle>`).join('')}</svg>`;
  };

  Object.assign(PL.act, {
    contacted: el => {
      const p = PL.get(el.dataset.id);
      PL.update(p.id, {last: u.iso(u.today())}, `Kontakt med ${p.name}`);
    },
    mood: el => {
      const p = PL.get(el.dataset.id);
      ui.dialog({
        title: `Stämning hos ${p.name}`,
        body: `<p class="small mut">Hur upplever du inställningen till förändringen just nu? Logga över tid för att se trender. Bedöm förändringen, inte personen.</p>
          <div class="row">${[
            [-2, 'Mycket negativ'],
            [-1, 'Negativ'],
            [0, 'Neutral'],
            [1, 'Positiv'],
            [2, 'Mycket positiv']
          ]
            .map(
              ([v, l]) =>
                `<label class="row" style="color:var(--ink)"><input type="radio" name="mv" value="${v}"${v === 0 ? ' checked' : ''}>${l}</label>`
            )
            .join('')}</div><label>Kort notering (inga känsliga uppgifter)<input id="mN" data-pnr="1"></label>`,
        buttons: [
          {label: 'Avbryt'},
          {
            label: 'Spara',
            pri: 1,
            act: () => {
              const v = +$('input[name=mv]:checked').value;
              PL.update(
                p.id,
                {mood: [...(p.mood || []), {date: u.iso(u.today()), v, note: $('#mN').value.trim()}]},
                `Stämning för ${p.name}`
              );
            }
          }
        ]
      });
    },
    extract: el => {
      const p = PL.get(el.dataset.id);
      const refs = PL.COLLS.flatMap(c =>
        PL.all(c).filter(
          o => o.id !== p.id && (JSON.stringify(o).includes(p.id) || JSON.stringify(o).toLowerCase().includes(p.name.toLowerCase()))
        )
      ).map(o => ({typ: M.T[M.typeOf(o.id)]?.label, titel: M.titleOf(o), id: o.id}));
      const doc = {
        registerutdrag: 'PoLaris',
        datum: u.iso(u.today()),
        person: {
          namn: p.name,
          roll: p.role,
          organisation: p.org,
          epost: p.email,
          rattsligGrund: p.legal,
          anteckning: p.note,
          stamning: p.mood,
          senasteKontakt: p.last
        },
        forekommerI: refs,
        historik: st.S.history.filter(h => h.text.toLowerCase().includes(p.name.toLowerCase())).map(h => ({tid: h.ts, text: h.text}))
      };
      const txt = JSON.stringify(doc, null, 2);
      ui.dialog({
        title: `Registerutdrag: ${p.name}`,
        wide: 1,
        body: `<p class="small mut">Allt PoLaris har om personen, inklusive var namnet förekommer.</p><pre class="out" id="exT">${esc(txt)}</pre>`,
        buttons: [
          {
            label: 'Kopiera',
            act: () => {
              ui.copy(txt, 'Registerutdrag kopierat');
              return false;
            }
          },
          {
            label: 'Spara fil',
            act: () => {
              ui.saveFile(`registerutdrag-${p.name.replace(/\W+/g, '-')}.json`, txt, 'application/json');
              return false;
            }
          },
          {label: 'Stäng', pri: 1}
        ]
      });
    },
    erase: async el => {
      const p = PL.get(el.dataset.id);
      if (
        !(await ui.confirm(
          `Radera ${p.name} helt? Namnet ersätts med "[borttagen]" i alla texter och i historiken. Återställningspunkterna på enheten tas bort. Du kan ångra tills du stänger appen, men säkerhetskopior du sparat som filer måste du ta bort själv.`,
          'Radera',
          true
        ))
      )
        return;
      st.commit('Raderade en person', S => M.erasePerson(S, p), {kind: 'gdpr', full: true});
      await st.dropSnapshots();
      ui.go('intressenter');
      ui.toast('Personen är raderad', {undo: true});
    },
    /* Möten */
    agenda: el => {
      const m = PL.get(el.dataset.id);
      const lines = [`Syfte: ${m.purpose || '–'}`, `Önskat utfall: ${m.outcome || '–'}`, ''];
      (m.pids || []).forEach(pid => {
        const r = M.reportData(pid)[0];
        if (!r) return;
        lines.push(`${r.p.name} – läge ${M.HEALTH[r.h.value].toLowerCase()}`);
        r.decide.forEach(t => {
          const w = M.window(t.id);
          lines.push(`  Beslut behövs: ${t.title}${w && w.date ? ` (senast ${u.fmt(w.date)})` : ''}`);
        });
        r.late.forEach(t => lines.push(`  Försenat: ${t.title}`));
        r.risks.forEach(x => lines.push(`  Risk: ${x.text}`));
      });
      (m.people || []).forEach(pid => {
        const o = openWith(pid);
        if (o.tasks.length || o.intents.length) {
          lines.push(`Med ${M.pername(pid)}:`);
          o.intents.forEach(i => lines.push(`  ${i.then}`));
          o.tasks.forEach(t =>
            lines.push(`  ${t.title}${t.status === 'wait' ? ' (väntar på svar)' : t.requester === pid ? ' (lovat)' : ''}`)
          );
        }
      });
      lines.push('', 'Övriga frågor', 'Nästa steg och ansvar');
      PL.update(m.id, {agenda: lines.join('\n')}, `Agenda för ${m.title}`);
      M.saved(10, 'Agenda genererad');
    },
    protocol: el => {
      let m = PL.get(el.dataset.id);
      const ta = $('#mtNotes');
      if (ta && ta.value !== (m.notes || '')) {
        PL.update(m.id, {notes: ta.value}, 'Sparade mötesanteckningar');
        m = PL.get(m.id);
      }
      const pid = (m.pids || [])[0] || '';
      const items = parseNotes(m.notes || '');
      if (!items.length) {
        ui.toast('Hittade inga aktiviteter, beslut eller risker. Skriv "- [ ] text @person fre", "Beslut: …" eller "Risk: …".');
        return;
      }
      ui.dialog({
        title: 'Skapa från protokollet',
        body: `<p class="small mut">Bocka ur det som inte ska skapas.</p>
          <div class="chk">${items.map((x, i) => `<label><input type="checkbox" class="pI" value="${i}" checked><span><b>${{task: 'Aktivitet', decision: 'Beslut', risk: 'Risk'}[x.k]}:</b> ${esc(x.title)}${x.owner ? ` · @${esc(x.owner)}` : ''}${x.due ? ` · ${u.fmt(x.due)}` : ''}</span></label>`).join('')}</div>`,
        buttons: [
          {label: 'Avbryt'},
          {
            label: 'Skapa',
            pri: 1,
            act: () => {
              const pick = $$('.pI:checked').map(x => items[+x.value]);
              st.commit(`Skapade ${pick.length} punkter från ${m.title}`, () =>
                pick.forEach(x => {
                  if (x.k === 'task')
                    st.add('tasks', {
                      title: x.title,
                      pid,
                      owner: x.owner || 'Du',
                      due: x.due || M.defaults({}).due,
                      status: x.owner && x.owner !== 'Du' ? 'wait' : 'todo',
                      waitOn: x.owner && x.owner !== 'Du' ? x.owner : '',
                      waitSince: u.iso(u.today()),
                      follow: x.due || u.addWorkdays(u.iso(u.today()), 3),
                      value: 3,
                      effort: 1,
                      type: 'Aktivitet',
                      deps: [],
                      cls: 'Intern',
                      src: `Möte: ${m.title}`
                    });
                  else if (x.k === 'decision')
                    st.add('decisions', {
                      text: x.title,
                      pid,
                      date: m.date,
                      by: `Mötet ${m.title}`,
                      basis: 'Protokoll',
                      doc: 'Arbetsmaterial',
                      cls: 'Intern'
                    });
                  else st.add('risks', {text: x.title, pid, prob: 3, cons: 3, status: 'Öppen', owner: 'Du', src: 'Möte'});
                })
              );
              M.saved(pick.length * 2, 'Protokoll omvandlat');
              ui.toast(`${pick.length} punkter skapade`, {undo: true});
            }
          }
        ]
      });
    },
    importIcs: async () => {
      const f = await ui.pickFile('.ics,text/calendar');
      if (!f) return;
      const evs = PL.ics.parse(f.text);
      if (!evs.length) {
        ui.toast('Hittade inga möten i filen. Exportera kalendern från Outlook som .ics.', {ms: 7000});
        return;
      }
      const have = new Set(
        PL.all('meetings')
          .map(m => m.uid)
          .filter(Boolean)
      );
      const nw = evs.filter(e => !have.has(e.uid));
      st.commit(`Importerade ${nw.length} möten`, () =>
        nw.forEach(e =>
          st.add('meetings', {
            title: e.summary || 'Möte',
            date: e.date,
            time: e.time,
            dur: e.dur,
            uid: e.uid,
            status: 'Planerat',
            pids: [],
            people: PL.all('people')
              .filter(p => (e.attendees || []).some(a => a.toLowerCase().includes((p.email || '§').toLowerCase())))
              .map(p => p.id),
            note: e.desc || ''
          })
        )
      );
      ui.toast(
        u.n(nw.length, 'möte importerat', 'möten importerade') + (evs.length > nw.length ? `, ${evs.length - nw.length} fanns redan` : ''),
        {undo: true}
      );
    }
  });
  /* Tolka protokoll: "- [ ] Text @Namn fre", "Åtgärd: …", "Beslut: …", "Risk: …" */
  const parseNotes = txt =>
    txt
      .split('\n')
      .map(l => l.trim())
      .filter(Boolean)
      .map(l => {
        let m;
        if ((m = l.match(/^beslut\s*:\s*(.+)/i))) return {k: 'decision', title: m[1]};
        if ((m = l.match(/^risk\s*:\s*(.+)/i))) return {k: 'risk', title: m[1]};
        if ((m = l.match(/^(?:-\s*\[\s?\]|\[\s?\]|åtgärd\s*:|att göra\s*:|todo\s*:)\s*(.+)/i))) {
          const {r} = M.parseCapture(m[1]);
          return {k: 'task', title: r.title, owner: r.owner, due: r.due};
        }
        return null;
      })
      .filter(Boolean);
  PL.people.parseNotes = parseNotes;

  const personPage = id => {
    const p = PL.get(id);
    if (!p) return ui.empty('Personen finns inte.');
    const ago = p.last ? -u.dTo(p.last) : null;
    return `<div class="row sp sec">
      <div>
      <h1>${esc(p.name)}</h1>
      <p class="mut">${esc([p.role, p.org].filter(Boolean).join(' · '))}</p></div>
      <div class="row"><button data-a="contacted" data-id="${id}">Kontaktad idag</button><button data-a="mood" data-id="${id}">Logga stämning</button><button data-a="edit" data-id="${id}">Redigera</button></div></div>
      <div class="g2">
      <section class="panel">
      <h2>Öppet med ${esc(p.name.split(' ')[0])}</h2>${openHtml(id)}
      <div class="row"><button class="sm" data-a="new" data-t="meeting" data-pre='${esc(JSON.stringify({people: [id], pids: (p.pids || []).slice(0, 1)}))}'>+ Möte</button><button class="sm" data-a="new" data-t="intent" data-pre='${esc(JSON.stringify({trigger: 'meeting', person: id, active: true}))}'>+ "Nästa gång vi ses ska jag…"</button></div></section>
      <section class="panel">
      <h2>Relation</h2>
      <p class="small">Inflytande ${p.power === 'h' ? 'högt' : 'lågt'}, intresse ${p.interest === 'h' ? 'högt' : 'lågt'} · kontakt var ${p.cadence || '–'}:e dag · senast ${ago === null ? '–' : `${ago} dagar sedan`}${ago !== null && ago >= p.cadence ? ' <span class="late">dags att höra av sig</span>' : ''}</p>
      <p class="small">${spark(p.mood)}</p>
      <p class="small">Projekt: ${(p.pids || []).map(x => ui.link(PL.get(x))).join(', ') || '–'}</p>
      <p class="small">${esc(p.email || '')}</p></section>
      <section class="panel">
      <h2>Möten</h2>${
        PL.all('meetings')
          .filter(m => (m.people || []).includes(id))
          .sort((a, b) => (b.date || '').localeCompare(a.date || ''))
          .slice(0, 8)
          .map(
            m =>
              `<div class="item"><span class="small mut">${u.fmt(m.date)}</span><a href="#mote-${m.id}">${esc(m.title)}</a><span class="small mut">${esc(m.status)}</span></div>`
          )
          .join('') || ui.empty('Inga möten.')
      }</section>
      <section class="panel">
      <h2>Personuppgifter (GDPR)</h2>
      <p class="small">Rättslig grund: ${esc(p.legal || 'ej angiven')}</p>
      <p class="small mut">Spara bara det som behövs för projektarbetet. Personen gallras när alla projekt hen hör till är avslutade.</p>
      <div class="row"><button class="sm" data-a="extract" data-id="${id}">Registerutdrag</button><button class="sm danger" data-a="erase" data-id="${id}">Radera personen</button></div></section></div>${PL.proj.backlinksHtml(id)}`;
  };

  const meetingPage = id => {
    const m = PL.get(id);
    if (!m) return ui.empty('Mötet finns inte.');
    const bc = (m.cl || {}).briefing || {};
    const bn = st.S.config.checklists.briefing.items.length;
    const bok = Object.values(bc).filter(Boolean).length;
    return `<div class="row sp sec">
      <div>
      <h1>${esc(m.title)}</h1>
      <p class="mut">${u.fmtL(m.date)} ${esc(m.time || '')} · ${u.num(m.dur || 1, 1)} h · ${esc(m.status)}</p></div>
      <div class="row"><button data-a="edit" data-id="${id}">Redigera</button>${m.status !== 'Genomfört' ? `<button data-a="mtDone" data-id="${id}">Markera genomfört</button>` : ''}</div></div>
      <div class="g2">
      <section class="panel">
      <h2>Före: briefing (${bok}/${bn})</h2>
      <p class="small"><b>Syfte:</b> ${esc(m.purpose || '–')}<br><b>Önskat utfall:</b> ${esc(m.outcome || '–')}</p><button class="sm" data-a="checklist" data-id="${id}" data-c="briefing">Briefing-checklista</button>
      <h3 style="margin-top:12px">Öppna punkter med deltagarna</h3>${(m.people || []).map(pid => `<h4>${ui.link(PL.get(pid))}</h4>${openHtml(pid)}`).join('') || '<p class="small mut">Lägg till deltagare för att se vad du har öppet med dem.</p>'}</section>
      <section class="panel">
      <div class="row sp">
      <h2>Agenda</h2><button class="sm" data-a="agenda" data-id="${id}">Bygg agenda av öppna punkter</button></div><pre class="out" id="agT">${esc(m.agenda || 'Ingen agenda ännu.')}</pre><button class="sm" data-a="copyEl" data-src="#agT" data-msg="Agenda kopierad" style="margin-top:6px">Kopiera</button></section></div>
      <section class="panel">
      <div class="row sp">
      <h2>Under: anteckningar och protokoll</h2>
      <div class="row"><button class="sm pri" data-a="protocol" data-id="${id}">Skapa aktiviteter, beslut och risker</button><button class="sm" data-a="aiNotes" data-id="${id}">Låt AI tolka</button></div></div>
            <textarea id="mtNotes" data-pnr="1" data-in="mtAuto" data-k="notes" data-id="${id}" style="min-height:200px" aria-label="Mötesanteckningar" placeholder="Sparas medan du skriver.&#10;&#10;- [ ] Aktivitet @person fre&#10;Beslut: …&#10;Risk: …">${esc(m.notes || '')}</textarea></section>
      <section class="panel">
      <h2>Efter: uppföljning</h2>
      <textarea id="mtDeb" data-in="mtAuto" data-k="debrief" data-id="${id}" aria-label="Uppföljning" placeholder="Vad gick bra? Vad tar vi med oss?">${esc(m.debrief || '')}</textarea></section>`;
  };
  const keepNotes = u.debounce(
    id => PL.get(id) && st.commit('Mötesanteckningar', () => {}, {silent: true, norender: true, join: `anteckningar${id}`}),
    600
  );
  Object.assign(PL.act, {
    /* Anteckningar sparas medan man skriver. Allt man skrivit i samma fält blir ett steg i Ångra. */
    mtAuto: el => {
      const {id, k} = el.dataset;
      PL.get(id)[k] = el.value;
      st.touch();
      keepNotes(id);
    },
    mtDone: el => {
      const id = el.dataset.id;
      const m0 = PL.get(id);
      const notes = $('#mtNotes') ? $('#mtNotes').value : m0.notes;
      st.commit(`Möte genomfört: ${m0.title}`, () => {
        const m = PL.get(id);
        m.status = 'Genomfört';
        m.notes = notes;
        if ($('#mtDeb')) m.debrief = $('#mtDeb').value;
        (m.people || []).forEach(pid => {
          const p = PL.get(pid);
          if (p && (!p.last || p.last < m.date)) p.last = m.date;
        });
      });
      ui.toast('Genomfört. Kontakten med deltagarna är registrerad.');
      if (parseNotes(notes || '').length) setTimeout(() => PL.act.protocol({dataset: {id}}), 50);
    },
    pplF: el => {
      ui.state.tab.pplq = el.value;
      ui.render();
    }
  });

  PL.module({
    id: 'personer',
    name: 'Intressenter och möten',
    level: 'grund',
    views: {
      intressenter: {
        title: 'Intressenter',
        icon: 'people',
        render: () => {
          const q = (ui.state.tab.pplq || '').toLowerCase();
          const ps = PL.all('people').filter(p => !q || `${p.name} ${p.role} ${p.org}`.toLowerCase().includes(q));
          const quad = [
            ['h', 'h', 'Hantera nära', 1],
            ['h', 'l', 'Håll nöjda'],
            ['l', 'h', 'Håll informerade'],
            ['l', 'l', 'Bevaka']
          ];
          return `<div class="row sp sec">
            <div>
            <h1>Intressenter</h1></div><button class="pri" data-a="new" data-t="person">Ny intressent</button></div>
            <section class="panel">
            <div class="matrix" role="group" aria-label="Intressentkarta: inflytande och intresse">${quad
              .map(
                ([pw, it, l, k]) =>
                  `<div class="${k ? 'key' : ''}"><b>${l}</b>${ps
                    .filter(p => p.power === pw && p.interest === it)
                    .map(p => `<a class="chip" href="#person-${p.id}">${esc(p.name)}</a>`)
                    .join(' ')}</div>`
              )
              .join('')}</div>
            <p class="small mut" style="margin-top:6px">Övre raden: högt inflytande. Vänster kolumn: högt intresse.</p></section><input placeholder="Sök person" value="${esc(ui.state.tab.pplq || '')}" data-in="pplF" style="margin:14px 0" aria-label="Sök person">
            <section class="panel">${ps
              .map(p => {
                const ago = p.last ? -u.dTo(p.last) : 999;
                const over = ago >= (p.cadence || 30);
                const o = openWith(p.id);
                const lastMood = (p.mood || []).slice(-1)[0];
                return `<div class="item"><span>${over ? `<span class="late" title="Dags att höra av sig">${icon('bell', 16)}<span class="sr">Dags att höra av sig</span></span>` : ''}</span><a href="#person-${p.id}" class="b">${esc(p.name)}</a><button class="sm" data-a="contacted" data-id="${p.id}">Kontaktad</button><span class="meta">${esc(p.role || '')} · senast ${ago === 999 ? '–' : `${ago} d sedan`} · ${o.tasks.length} öppna punkter${lastMood ? ` · stämning ${lastMood.v > 0 ? '+' : ''}${lastMood.v}` : ''}</span></div>`;
              })
              .join('')}</section>`;
        }
      },
      person: {
        title: 'Person',
        parent: 'intressenter',
        render: personPage,
        crumbs: id => [
          ['Intressenter', 'intressenter'],
          [M.pername(id), `person-${id}`]
        ]
      },
      lovat: {
        title: 'Vad jag lovat vem',
        nav: 'Löften',
        icon: 'promise',
        render: () => {
          const ts = PL.all('tasks').filter(t => t.requester && M.isActive(t));
          const g = u.groupBy(ts, t => t.requester);
          return `<h1 class="sec">Vad jag lovat vem</h1>
            <p class="mut sec">Ange "Lovat till" på en aktivitet, eller skriv åt:Namn i snabbinmatningen.</p>${
              Object.entries(g)
                .map(
                  ([pid, list]) =>
                    `<section class="panel">
                      <h2>${ui.link(PL.get(pid))} <span class="small mut">${list.length}</span></h2>${list
                        .sort((a, b) => (a.due || '9').localeCompare(b.due || '9'))
                        .map(t => ui.taskRow(t))
                        .join('')}</section>`
                )
                .join('') || ui.empty('Inga löften registrerade.')
            }
            <section class="panel">
            <h2>Påminnelser "när X, gör Y"</h2>${
              PL.all('intents')
                .map(
                  i =>
                    `<div class="item"><span><span class="${i.active ? 'acc-c' : 'mut'}">${icon('star', 16)}<span class="sr">${i.active ? 'Aktiv' : 'Avslutad'}</span></span></span><button class="t" data-a="edit" data-id="${i.id}">${esc(i.then)}</button><span class="small mut">${esc(i.trigger === 'meeting' ? `vid möte med ${M.pername(i.person)}` : i.trigger === 'done' ? `när ${M.titleOf(PL.get(i.task))} är klar` : `den ${u.fmt(i.date)}`)}</span></div>`
                )
                .join('') || ui.empty('Inga.')
            }<button class="sm" data-a="new" data-t="intent">+ Ny påminnelse</button></section>`;
        }
      },
      moten: {
        title: 'Möten',
        icon: 'meeting',
        render: () => {
          const today = u.iso(u.today());
          const up = PL.all('meetings')
            .filter(m => m.date >= today)
            .sort((a, b) => (a.date + a.time).localeCompare(b.date + b.time));
          const past = PL.all('meetings')
            .filter(m => m.date < today)
            .sort((a, b) => b.date.localeCompare(a.date))
            .slice(0, 15);
          const row = m =>
            `<div class="item"><span class="small mut">${u.fmtL(m.date)} ${esc(m.time || '')}</span><a href="#mote-${m.id}" class="b">${esc(m.title)}</a><span></span><span class="meta">${[(m.people || []).map(M.pername).join(', '), m.status === 'Planerat' ? '' : m.status, m.notes && m.status === 'Genomfört' ? 'protokoll finns' : ''].filter(Boolean).map(esc).join(' · ')}</span></div>`;
          return `<div class="row sp sec">
            <h1>Möten</h1>
            <div class="row"><button data-a="importIcs">Importera från Outlook (.ics)</button><button class="pri" data-a="new" data-t="meeting">Nytt möte</button></div></div>
            <section class="panel">
            <h2>Kommande</h2>${up.map(row).join('') || ui.empty('Inga kommande möten.')}</section>
            <section class="panel">
            <h2>Tidigare</h2>${past.map(row).join('') || ui.empty('Inga.')}</section>`;
        }
      },
      mote: {
        title: 'Möte',
        parent: 'moten',
        render: meetingPage,
        after: id => {
          const m = PL.get(id);
          if (m && !m.agenda && m.status === 'Planerat' && ((m.pids || []).length || (m.people || []).length))
            PL.act.agenda({dataset: {id}});
        },
        crumbs: id => [
          ['Möten', 'moten'],
          [M.titleOf(PL.get(id)), `mote-${id}`]
        ]
      }
    },
    widgets: {
      meetings: {
        title: 'Möten idag',
        render: () => {
          const ms = PL.all('meetings')
            .filter(m => m.date === u.iso(u.today()) && m.status !== 'Inställt')
            .sort((a, b) => (a.time || '').localeCompare(b.time || ''));
          return ms
            .map(
              m =>
                `<div class="item"><span class="small b">${esc(m.time || '')}</span><a href="#mote-${m.id}">${esc(m.title)}</a><span></span>
                  <div class="meta">${(m.people || [])
                    .map(pid => {
                      const o = openWith(pid);
                      const n = o.tasks.length + o.intents.length;
                      return esc(M.pername(pid)) + (n ? ` <span class="chip acc">${n} öppna</span>` : '');
                    })
                    .join(' · ')}</div></div>`
            )
            .join('');
        }
      },
      contacts: {
        title: 'Dags att höra av sig',
        render: () =>
          PL.all('people')
            .filter(p => p.last && -u.dTo(p.last) >= (p.cadence || 30))
            .map(
              p =>
                `<div class="item"><span></span><a href="#person-${p.id}">${esc(p.name)}</a><button class="sm" data-a="contacted" data-id="${p.id}">Kontaktad</button><span class="meta">${-u.dTo(p.last)} dagar sedan</span></div>`
            )
            .join('')
      }
    },
    cmds: [
      {name: 'Nytt möte', run: () => ui.newObj('meeting')},
      {name: 'Möten', key: 'G M', run: () => ui.go('moten')},
      {name: 'Ny intressent', run: () => ui.newObj('person')},
      {name: 'Vad jag lovat vem', run: () => ui.go('lovat')},
      {name: 'Importera möten från Outlook (.ics)', run: () => PL.act.importIcs()}
    ]
  });
})();

/* Kommunicera: statusrapport, styrgruppspaket, veckans berättelse, frånvaroöverlämning, kommunikationsplan, påverkade intressenter, diarieexport. */
(function () {
  'use strict';
  const {u, st, model: M, ui, icon} = PL;
  const {$, esc} = u;
  const C = (PL.comms = {});
  const L = (h, a, f) => (a.length ? `\n${h}:\n${a.map(x => `  • ${f(x)}`).join('\n')}` : '');

  /* Statusrapport per mottagare, mallstyrd */
  C.status = (pid, aud = 'Styrgrupp', days = 14) => {
    const tpl = st.S.config.reportTpl[aud] || st.S.config.reportTpl['Styrgrupp'];
    const t = u.today();
    let out = `Statusrapport vecka ${u.wk(t)}, ${t.toLocaleDateString('sv-SE')}\nTill: ${aud} (${tpl.tone.toLowerCase()})\n`;
    M.reportData(pid, days).forEach(r => {
      const s = tpl.sections;
      out += `\n━━ ${r.p.name} ━━\n`;
      if (s.includes('lage'))
        out += `Läge: ${M.HEALTH[r.h.value]} – ${r.h.override ? r.h.override.reason : r.h.reasons.join(', ')}\nFas: ${r.phase} · ${Math.round(r.prog.pct * 100)} % klart · slutdatum ${r.p.end || '–'}\n${r.outlook ? `${r.outlook.text}\n` : ''}`;
      if (s.includes('klart')) out += L(`Klart senaste ${days} dagarna`, r.done, x => x.title);
      if (s.includes('nasta')) out += L('Närmast på tur', r.next, x => x.title + (x.due ? ` – ${x.due}` : ''));
      if (s.includes('avvikelser')) out += L('Avvikelser', r.late, x => `${x.title} (skulle varit klart ${x.due})`);
      if (s.includes('vantar')) out += L('Väntar på er', r.wait, x => x.title + (x.waitOn ? ` – ${x.waitOn}` : ''));
      if (s.includes('beslut'))
        out +=
          L('Beslut som behövs', r.decide, x => x.title + (x.due ? ` senast ${x.due}` : '')) +
          L('Fattade beslut', r.decisions, x => x.text);
      if (s.includes('ekonomi') && r.b.total)
        out += `\nEkonomi: budget ${u.kr(r.b.total)}, utfall ${u.kr(r.b.spent)}, prognos ${u.kr(r.b.forecast)}${r.b.forecast > r.b.total ? ' (över budget)' : ''}\n`;
      if (s.includes('risker'))
        out += L('Största riskerna', r.risks, x => `${x.text} (${x.prob * x.cons})${x.action ? ` – åtgärd: ${x.action}` : ''}`);
      if (s.includes('kommande'))
        out += L(
          'Kommande leveranser',
          r.deliv,
          x => `${x.title} – ${x.due || 'datum saknas'}${x.mgmt ? ' (påverkar förvaltningen)' : ''}`
        );
      if (s.includes('andringar')) out += L('Planerade ändringar', r.changes, x => `${x.title} – ${x.window || '–'} (${x.status})`);
      if (s.includes('overlamning'))
        out += L(
          'Överlämning',
          PL.all('services').filter(sv => sv.status === 'Planerad' && r.deliv.some(d => (d.services || []).includes(sv.id))),
          x => `${x.name} – förvaltningsledare ${M.pername(x.owner) || '–'}`
        );
    });
    return out;
  };
  /* Styrgruppspaket: en sida, samma format för alla projekt */
  C.steering = pid =>
    M.reportData(pid)
      .map(
        r =>
          `<article class="panel sg" style="break-after:page">
            <h2>${esc(r.p.name)}</h2>
            <p class="small mut">Lägesrapport vecka ${u.wk(u.today())} · ${esc(r.phase)} · ${Math.round(r.prog.pct * 100)} % klart · slut ${u.fmt(r.p.end)}</p>
            <table>
            <tbody>
            <tr>
            <th style="width:28%">Läge</th>
            <td>${ui.health(r.h.value)} ${esc(r.h.override ? r.h.override.reason : r.h.reasons.join(', '))}</td></tr>${r.outlook ? `<tr><th>Tidplan</th><td>${esc(r.outlook.text)}</td></tr>` : ''}<tr>
            <th>Avvikelser</th>
            <td>${r.late.map(x => `${esc(x.title)} (${u.fmt(x.due)})`).join('<br>') || 'Inga'}</td></tr>
            <tr>
            <th>Beslut som krävs</th>
            <td><b>${r.decide.map(x => esc(x.title)).join('<br>') || 'Inga'}</b></td></tr>
            <tr>
            <th>Ekonomi</th>
            <td>${r.b.total ? `Budget ${u.kr(r.b.total)} · utfall ${u.kr(r.b.spent)} · prognos ${u.kr(r.b.forecast)}` : 'Ingen budget angiven'}</td></tr>
            <tr>
            <th>Största riskerna</th>
            <td>${r.risks.map(x => `${esc(x.text)} (${x.prob * x.cons})`).join('<br>') || 'Inga öppna'}</td></tr>
            <tr>
            <th>Nästa leveranser</th>
            <td>${
              r.deliv
                .slice(0, 3)
                .map(x => `${esc(x.title)} – ${u.fmt(x.due)}`)
                .join('<br>') || '–'
            }</td></tr></tbody></table></article>`
      )
      .join('');
  /* Veckans berättelse */
  C.story = () => {
    const mon = u.monday();
    const done = PL.all('tasks').filter(t => t.status === 'done' && t.doneAt >= mon);
    const g = u.groupBy(done, t => M.pname(t.pid) || 'Övrigt');
    const dec = PL.all('decisions').filter(d => d.date >= mon);
    const nr = PL.all('risks').filter(r => (r.created || '') >= mon);
    let s = `Vecka ${u.wk(u.today())} i korthet\n\n`;
    s += done.length
      ? `Jag blev klar med ${done.length} saker, totalt ${u.num(
          u.sum(done, t => +t.effort || 0),
          1
        )} timmar. `
      : 'Den här veckan blev inget markerat klart. ';
    s += `${Object.entries(g)
      .map(([p, ts]) => `I ${p} blev ${ts.map(t => t.title.toLowerCase()).join(', ')} klart.`)
      .join(' ')}\n`;
    if (dec.length) s += `\nBeslut: ${dec.map(d => d.text).join('; ')}.\n`;
    if (nr.length) s += `\nNya risker: ${nr.map(r => r.text).join('; ')}.\n`;
    const w = PL.all('tasks').filter(t => t.status === 'wait');
    if (w.length) s += `\nVäntar på andra: ${w.map(t => t.title + (t.waitOn ? ` (${t.waitOn})` : '')).join('; ')}.\n`;
    const nx = M.schedule({from: u.plus(7, mon)}).days.flatMap(d => d.items.map(i => i.t.title));
    if (nx.length) s += `\nNästa vecka fokuserar jag på: ${[...new Set(nx)].slice(0, 5).join(', ')}.\n`;
    return s;
  };
  /* Frånvaroöverlämning */
  C.absence = (from, to, sub) => {
    const ts = PL.all('tasks').filter(M.isActive);
    const inP = t => t.due && t.due >= from && t.due <= to;
    return `Överlämning under min frånvaro ${from} – ${to}\nErsättare: ${sub || '–'}\n${L(
      'Deadlines under frånvaron',
      ts.filter(inP).sort((a, b) => a.due.localeCompare(b.due)),
      t => `${t.due} ${t.title}${t.pid ? ` (${M.pname(t.pid)})` : ''}`
    )}${L(
      'Väntar på andra (följ upp)',
      ts.filter(t => t.status === 'wait'),
      t => t.title + (t.waitOn ? ` – ${t.waitOn}` : '')
    )}${L(
      'Möten',
      PL.all('meetings').filter(m => m.date >= from && m.date <= to),
      m => `${m.date} ${m.time || ''} ${m.title}`
    )}${L(
      'Leveranser',
      PL.all('deliverables').filter(d => d.due && d.due >= from && d.due <= u.plus(7, to) && d.status !== 'Levererad'),
      d => `${d.due} ${d.title}`
    )}${L(
      'Ändringar',
      PL.all('changes').filter(c => c.window && c.window >= from && c.window <= to),
      c => `${c.window} ${c.title} (${c.status})`
    )}${L(
      'Projektens läge',
      PL.all('projects').filter(p => p.status === 'Aktivt'),
      p => `${p.name}: ${M.HEALTH[M.health(p).value]}`
    )}${L(
      'Viktiga kontakter',
      PL.all('people').filter(p => p.power === 'h'),
      p => `${p.name}, ${p.role || ''} ${p.email || ''}`
    )}`;
  };
  /* Texten i den rapport som visas nu, skriven på nytt av datan (så att känsligt kan utelämnas för AI) */
  C.current = () => {
    const r = st.S.local.rep;
    return r.tab === 'berattelse'
      ? C.story()
      : r.tab === 'franvaro'
        ? C.absence($('#abF').value, $('#abT').value, $('#abS').value)
        : C.status(r.pid, r.aud, r.days);
  };
  /* Anpassa text till kanal */
  C.forChannel = (text, ch, subject) =>
    ch === 'Teams'
      ? text.replace(/━━ (.+) ━━/g, '**$1**').replace(/\n{2,}/g, '\n\n')
      : ch === 'Intranät'
        ? (subject ? `${subject}\n\n` : '') + text.replace(/━━ (.+) ━━/g, '$1').replace(/ {2}• /g, '– ')
        : `${subject ? `Ämne: ${subject}\n\n` : ''}Hej,\n\n${text}\n\nVänliga hälsningar\n${st.S.settings.me || ''}`;
  C.toHtml = txt =>
    `<div style="font-family:Calibri,Arial,sans-serif;font-size:11pt">${esc(txt)
      .replace(/━━ (.+?) ━━/g, '<h2 style="font-size:14pt;color:#0b1f4b">$1</h2>')
      .replace(/^(.+):$/gm, '<b>$1:</b>')
      .replace(/\n/g, '<br>')}</div>`;
  C.wordDoc = (title, html) =>
    `<html xmlns:o="urn:schemas-microsoft-com:office:office" xmlns:w="urn:schemas-microsoft-com:office:word"><head><meta charset="utf-8"><title>${esc(title)}</title><style>body{font-family:Calibri,Arial;font-size:11pt}h1,h2{color:#0b1f4b}table{border-collapse:collapse;width:100%}th,td{border:1px solid #999;padding:6px;text-align:left;vertical-align:top}th{background:#eef1f8}</style></head><body>
      <h1>${esc(title)}</h1>${html}</body></html>`;
  C.eml = (to, subject, body) =>
    [
      `To: ${to.join(', ')}`,
      `Subject: =?utf-8?B?${btoa(unescape(encodeURIComponent(subject)))}?=`,
      'X-Unsent: 1',
      'MIME-Version: 1.0',
      'Content-Type: text/plain; charset=utf-8',
      'Content-Transfer-Encoding: 8bit',
      '',
      body
    ].join('\r\n');

  /* Kommunikationsplan för ett projekt */
  C.planHtml = pid => {
    const cs = PL.all('comms').filter(c => c.pid === pid);
    const today = u.iso(u.today());
    return `<div class="row sp sec">
      <span></span><button data-a="new" data-t="comm" data-pre='${esc(JSON.stringify({pid}))}'>+ Kommunikationsaktivitet</button></div>
      <section class="panel">
      <table class="stack">
      <thead>
      <tr>
      <th>Målgrupp</th>
      <th>Budskap</th>
      <th>Kanal</th>
      <th>Rytm</th>
      <th>Senast</th>
      <th></th></tr></thead>
      <tbody>${cs
        .map(c => {
          const due = c.freq && (!c.last || u.daysBetween(c.last, today) >= c.freq);
          return `<tr>
            <td data-l="Målgrupp"><button class="lnk" data-a="edit" data-id="${c.id}">${esc(c.audience)}</button></td>
            <td data-l="Budskap">${esc(c.message)}</td>
            <td data-l="Kanal">${esc(c.channel)}</td>
            <td data-l="Rytm">var ${c.freq || '–'} d</td>
            <td data-l="Senast"${due ? ' class="late"' : ''}>${u.fmt(c.last)}${due ? ' – dags' : ''}</td>
            <td><button class="sm" data-a="commWrite" data-id="${c.id}">Skriv</button></td></tr>`;
        })
        .join('')}</tbody></table>${cs.length ? '' : ui.empty('Ingen kommunikationsplan ännu.')}</section>
      <section class="panel">
      <h3>Intressenter i projektet</h3>${PL.all('people')
        .filter(p => (p.pids || []).includes(pid))
        .map(p => `<a class="chip" href="#person-${p.id}">${esc(p.name)}</a>`)
        .join(' ')}</section>`;
  };

  const textDialog = (title, txt, opt = {}) => {
    const ch = opt.channel || 'E-post';
    const to = opt.to || [];
    ui.dialog({
      title,
      wide: 1,
      body: `<div class="row sec"><label>Kanal
        <select id="tdC">${['E-post', 'Teams', 'Intranät'].map(c => `<option${c === ch ? ' selected' : ''}>${c}</option>`).join('')}</select></label>${to.length ? `<span class="small mut">Mottagare: ${esc(to.join(', '))}</span>` : ''}</div>
        <textarea id="tdT" style="min-height:340px">${esc(C.forChannel(txt, ch, opt.subject))}</textarea>`,
      onOpen: r => {
        $('#tdC', r).onchange = e => ($('#tdT', r).value = C.forChannel(txt, e.target.value, opt.subject));
      },
      buttons: [
        {
          label: 'Kopiera',
          act: () => {
            ui.copy($('#tdT').value, 'Kopierat');
            opt.onDone && opt.onDone();
            return false;
          }
        },
        {
          label: 'Spara som e-postutkast (.eml)',
          act: () => {
            ui.saveFile(
              `${(opt.subject || 'utkast').replace(/[^\wåäöÅÄÖ -]/g, '')}.eml`,
              C.eml(to, opt.subject || title, $('#tdT').value),
              'message/rfc822'
            );
            opt.onDone && opt.onDone();
            return false;
          }
        },
        ...(opt.ai
          ? [
              {
                label: 'Förbättra med AI',
                act: () => {
                  PL.ai.run('status', () => ({data: $('#tdT').value, mottagare: opt.aud || 'mottagaren'}), {
                    title: 'Förbättra text',
                    objs: opt.objs || []
                  });
                  return false;
                }
              }
            ]
          : []),
        {label: 'Stäng', pri: 1}
      ]
    });
  };
  C.textDialog = textDialog;
  Object.assign(PL.act, {
    report: el => {
      ui.state.tab.rep = 'styrgrupp';
      ui.state.repPid = el.dataset.id;
      ui.go('rapporter');
    },
    commWrite: el => {
      const c = PL.get(el.dataset.id);
      const to = PL.all('people')
        .filter(p => (p.pids || []).includes(c.pid) && p.email)
        .map(p => p.email);
      const tpls = st.S.config.reportTpl;
      const aud = tpls[c.audience] ? c.audience : Object.keys(tpls).find(k => new RegExp(k, 'i').test(c.audience)) || 'Användare';
      const txt = (c.message ? `${c.message}\n\n` : '') + C.status(c.pid, aud, 14);
      textDialog(`Kommunikation till ${c.audience}`, txt, {
        channel: c.channel === 'Möte' ? 'E-post' : c.channel,
        subject: `${M.pname(c.pid)}: information`,
        to,
        ai: 1,
        aud: c.audience,
        onDone: () => {
          PL.update(c.id, {last: u.iso(u.today())}, `Kommunicerade till ${c.audience}`);
          M.saved(15, 'Kommunikation skriven');
        }
      });
    },
    impactMsg: el => {
      const n = st.S.notices.find(x => x.id === el.dataset.id);
      const ppl = (n.people || []).map(PL.get).filter(Boolean);
      const o = PL.get(n.ref);
      textDialog(
        'Informera berörda',
        `Planeringen har ändrats för "${M.titleOf(o)}"${n.pid ? ` i ${M.pname(n.pid)}` : ''}.\n\n${n.text.replace(/\. Informera berörda\./, '.')}\n\nHör av dig om det påverkar dig.`,
        {
          subject: `Ändrad planering: ${M.titleOf(o)}`,
          to: ppl.map(p => p.email).filter(Boolean),
          onDone: () => {
            st.commit(
              'Informerade om ändring',
              () => {
                n.done = true;
              },
              {silent: true}
            );
            M.saved(10, 'Påverkade intressenter informerade');
          }
        }
      );
    },
    repCopy: () => {
      const t = $('#repOut').innerText;
      ui.copy(
        t,
        'Rapport kopierad',
        (ui.state.tab.rep || 'status') === 'styrgrupp' ? C.wordDoc('Styrgruppsunderlag', $('#repOut').innerHTML) : C.toHtml(t)
      );
      M.saved(30, 'Statusrapport genererad');
      ui.goal('rapport');
    },
    repMail: () => {
      const pid = ui.state.repPid || '';
      const to = PL.all('people')
        .filter(p => (!pid || (p.pids || []).includes(pid)) && p.email && p.interest === 'h')
        .map(p => p.email);
      textDialog('Statusrapport', $('#repOut').innerText, {
        subject: `Status vecka ${u.wk(u.today())}${pid ? `: ${M.pname(pid)}` : ''}`,
        to,
        ai: 1,
        aud: ui.state.tab.repAud || 'Styrgrupp',
        objs: pid ? [PL.get(pid)] : []
      });
      M.saved(30, 'Statusrapport genererad');
    },
    repWord: () => {
      const tab = ui.state.tab.rep || 'status';
      const html = tab === 'styrgrupp' ? $('#repOut').innerHTML : C.toHtml($('#repOut').innerText);
      ui.saveFile(
        `PoLaris-${tab}-v${u.wk(u.today())}.doc`,
        C.wordDoc(tab === 'styrgrupp' ? `Styrgruppsunderlag vecka ${u.wk(u.today())}` : `Statusrapport vecka ${u.wk(u.today())}`, html),
        'application/msword'
      );
      M.saved(20, 'Word-dokument skapat');
    },
    repPrint: () => {
      try {
        window.print();
      } catch (e) {
        ui.toast('Utskrift stöds inte här. Spara som Word i stället.');
      }
    },
    repAi: () => {
      const pid = ui.state.repPid || '';
      PL.ai.run('status', () => ({data: C.current(), mottagare: st.S.local.rep.aud || 'Styrgrupp'}), {
        title: 'Statusrapport med AI',
        objs: pid ? [PL.get(pid)] : []
      });
    },
    absGen: () => {
      $('#repOut').textContent = C.absence($('#abF').value, $('#abT').value, $('#abS').value);
    },
    diariumExport: () => {
      const ds = PL.all('decisions');
      const notes = PL.all('notes').filter(n => n.doc === 'Upprättad handling');
      const rows = [
        ...ds.map(d => ({
          typ: 'Beslut',
          datum: d.date,
          rubrik: d.text,
          projekt: M.pname(d.pid),
          av: d.by,
          underlag: d.basis,
          status: d.doc,
          sekretess: d.secret ? 'Ja' : 'Nej',
          klass: d.cls
        })),
        ...notes.map(n => ({
          typ: 'Anteckning',
          datum: n.created,
          rubrik: n.title,
          projekt: M.pname(n.pid),
          av: st.S.settings.me,
          underlag: n.text,
          status: n.doc,
          sekretess: n.secret ? 'Ja' : 'Nej',
          klass: n.cls
        }))
      ];
      const secret = rows.filter(r => r.sekretess === 'Ja').length;
      ui.dialog({
        title: 'Exportera till diarium',
        body: `<p>${rows.length} poster: beslut och upprättade handlingar. ${secret ? `<span class="warnc">${secret} är sekretessmarkerade och märks i filen.</span>` : ''}</p>
          <p class="small mut">CSV kan läsas in i de flesta diarie- och ärendesystem. Word-filen kan sparas som PDF/A från Word för långtidsbevarande.</p>`,
        buttons: [
          {label: 'Avbryt'},
          {
            label: 'Spara CSV',
            act: () => {
              ui.saveFile(
                `diarium-${u.iso(u.today())}.csv`,
                u.csvMake(rows, [
                  ['typ', 'Typ'],
                  ['datum', 'Datum'],
                  ['rubrik', 'Rubrik'],
                  ['projekt', 'Projekt'],
                  ['av', 'Beslutsfattare'],
                  ['underlag', 'Underlag'],
                  ['status', 'Handlingsstatus'],
                  ['sekretess', 'Sekretess'],
                  ['klass', 'Klassning']
                ]),
                'text/csv'
              );
              return false;
            }
          },
          {
            label: 'Spara Word',
            pri: 1,
            act: () => {
              ui.saveFile(
                `diarium-${u.iso(u.today())}.doc`,
                C.wordDoc(
                  `Beslut och handlingar ${u.iso(u.today())}`,
                  `<table>
                    <thead>
                    <tr>
                    <th>Datum</th>
                    <th>Typ</th>
                    <th>Rubrik</th>
                    <th>Projekt</th>
                    <th>Beslutsfattare</th>
                    <th>Underlag</th>
                    <th>Status</th>
                    <th>Sekretess</th></tr></thead>
                    <tbody>${rows
                      .map(
                        r => `<tr>
                          <td>${esc(r.datum)}</td>
                          <td>${esc(r.typ)}</td>
                          <td>${esc(r.rubrik)}</td>
                          <td>${esc(r.projekt)}</td>
                          <td>${esc(r.av)}</td>
                          <td>${esc(r.underlag)}</td>
                          <td>${esc(r.status)}</td>
                          <td>${esc(r.sekretess)}</td></tr>`
                      )
                      .join('')}</tbody></table>`
                ),
                'application/msword'
              );
              return false;
            }
          }
        ]
      });
    }
  });

  const RT = [
    ['status', 'Statusrapport'],
    ['styrgrupp', 'Styrgruppspaket'],
    ['berattelse', 'Veckans berättelse'],
    ['franvaro', 'Frånvaroöverlämning'],
    ['plan', 'Kommunikationsplaner']
  ];
  PL.module({
    id: 'kommunicera',
    name: 'Rapporter och kommunikation',
    level: 'grund',
    views: {
      rapporter: {
        title: 'Rapporter',
        icon: 'report',
        render: () => {
          const R = st.S.local.rep;
          const tab = ui.state.tab.rep || R.tab || 'status',
            pid = ui.state.repPid ?? R.pid ?? '',
            aud = ui.state.tab.repAud || R.aud || 'Styrgrupp',
            days = +(ui.state.tab.repD || R.days || 14);
          st.S.local.rep = {tab, pid, aud, days};
          const head = `<div class="row sp sec">
            <div>
            <h1>Rapporter</h1></div></div>
            <div class="tabs">${RT.map(([k, l]) => `<button class="${k === tab ? 'on' : ''}" data-a="tab" data-k="rep" data-v="${k}">${l}</button>`).join('')}</div>`;
          const pSel = `<label>Projekt
            <select data-ch="repP"><option value="">Alla aktiva</option>${PL.all('projects')
              .map(p => `<option value="${p.id}"${pid === p.id ? ' selected' : ''}>${esc(p.name)}</option>`)
              .join('')}</select></label>`;
          const sens =
            tab === 'styrgrupp' ? M.sensitiveIn(C.steering(pid)) : tab === 'status' ? M.sensitiveIn(C.status(pid, aud, days)) : [];
          const safe = ui.state.tab.repSafe === '1';
          const make = f => (safe ? M.withoutSensitive('', f).value : f());
          const note = sens.length
            ? `<div class="infobox noprint">${safe ? `${u.n(sens.length, 'känslig uppgift är utelämnad', 'känsliga uppgifter är utelämnade')}. ` : `Rapporten innehåller ${u.n(sens.length, 'uppgift som är klassad som känslig', 'uppgifter som är klassade som känsliga')}. `}<button class="sm" data-a="tab" data-k="repSafe" data-v="${safe ? '' : '1'}">${safe ? 'Ta med' : 'Utelämna'}</button></div>`
            : '';
          const btns = `${note}
            <div class="row noprint" style="margin:12px 0"><button class="pri" data-a="repCopy">Kopiera (med formatering)</button><button data-a="repMail">E-post eller Teams</button><button data-a="repWord">Spara som Word</button><button data-a="repPrint">Skriv ut / PDF</button><button data-a="repAi">Förbättra med AI</button></div>`;
          if (tab === 'status')
            return `${head}
              <div class="panel form noprint">${pSel}<label>Mottagare
              <select data-ch="repA">${Object.keys(st.S.config.reportTpl)
                .map(a => `<option${a === aud ? ' selected' : ''}>${esc(a)}</option>`)
                .join('')}</select></label><label>Period
              <select data-ch="repD">${[7, 14, 30].map(d => `<option value="${d}"${d === days ? ' selected' : ''}>Senaste ${d} dagarna</option>`).join('')}</select></label></div>${btns}<pre class="out" id="repOut" tabindex="0">${esc(make(() => C.status(pid, aud, days)))}</pre>`;
          if (tab === 'styrgrupp')
            return `${head}<div class="panel form noprint">${pSel}</div>${btns}<div id="repOut">${make(() => C.steering(pid))}</div>`;
          if (tab === 'berattelse') return `${head + btns}<pre class="out" id="repOut" tabindex="0">${esc(C.story())}</pre>`;
          if (tab === 'franvaro')
            return `${head}
              <div class="panel form noprint"><label>Från<input type="date" id="abF" value="${u.nextWorkday(u.plus(1))}"></label><label>Till<input type="date" id="abT" value="${u.plus(14)}"></label><label>Ersättare<input id="abS"></label><label>&nbsp;<button data-a="absGen">Skapa överlämning</button></label></div>${btns}<pre class="out" id="repOut" tabindex="0">${esc(C.absence(u.nextWorkday(u.plus(1)), u.plus(14), ''))}</pre>
              <p class="small mut">Kör även checklistan "Inför frånvaro" under Inställningar → Checklistor.</p>`;
          return (
            head +
            PL.all('projects')
              .filter(p => p.status === 'Aktivt')
              .map(p => `<h2 style="margin-top:12px"><a href="#projekt-${p.id}">${esc(p.name)}</a></h2>${C.planHtml(p.id)}`)
              .join('')
          );
        }
      }
    },
    acts: {
      repP: el => {
        ui.state.repPid = el.value;
        ui.render();
      },
      repA: el => {
        ui.state.tab.repAud = el.value;
        ui.render();
      },
      repD: el => {
        ui.state.tab.repD = el.value;
        ui.render();
      }
    },
    widgets: {
      comms: {
        title: 'Kommunikation att göra',
        render: () =>
          PL.all('comms')
            .filter(c => c.freq && (!c.last || u.daysBetween(c.last, u.iso(u.today())) >= c.freq))
            .map(
              c =>
                `<div class="item"><span class="mut">${icon('mail', 16)}</span><span>${esc(c.audience)} <span class="small mut">${esc(M.pname(c.pid))}</span></span><button class="sm" data-a="commWrite" data-id="${c.id}">Skriv</button></div>`
            )
            .join('')
      }
    },
    cmds: [
      {
        name: 'Statusrapport',
        key: 'G R',
        run: () => {
          ui.state.tab.rep = 'status';
          ui.go('rapporter');
        }
      },
      {
        name: 'Styrgruppspaket',
        run: () => {
          ui.state.tab.rep = 'styrgrupp';
          ui.go('rapporter');
        }
      },
      {
        name: 'Frånvaroöverlämning',
        run: () => {
          ui.state.tab.rep = 'franvaro';
          ui.go('rapporter');
        }
      },
      {
        name: 'Veckans berättelse',
        run: () => {
          ui.state.tab.rep = 'berattelse';
          ui.go('rapporter');
        }
      },
      {name: 'Exportera till diarium', run: () => PL.act.diariumExport()}
    ]
  });
})();

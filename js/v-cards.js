/* Flera rader: ett kort per rad, eller ett enda kort med all text. Samma ruta vid inklistring, delning, knappen i fältet och Dela upp. */
(function () {
  'use strict';
  const {u, st, model: M, ui} = PL;
  const {$, esc} = u;
  const MAX = 500,
    TITLE = 90;

  /* ---------- Text till rader ---------- */
  /* Punkter, streck, rutor och numrering från Word, Teams, OneNote och e-post. "-5 grader" och "10.30 möte" lämnas orörda. */
  const LEAD = /^\s*(?:(?:[•·‣▪●○◦☐□*]|[-–—](?!\d)|\[ ?\]|o(?=\t)|\d{1,3}[.)](?=\s))\s*)+/;
  const clean = x => x.replace(LEAD, '').trim();
  const lines = s => String(s).split(/\r?\n/).map(clean).filter(Boolean);
  /* Ett kort: första raden blir rubrik och resten text. Är raden lång, eller en hälsning i ett mejl,
     blir första meningen en kort rubrik och hela texten sparas på kortet. */
  const HELLO = /^(hej(san)?|hallå|god ?(morgon|dag|kväll)|hi|hello|dear)\b.{0,40}$/i,
    SUBJECT = /^(ämne|subject):\s*/i;
  const firstSentence = s => ui.cutText(s.split(/(?<=[.!?])\s/)[0], TITLE);
  const asOne = s => {
    const all = String(s).replace(/\r/g, '').split('\n'),
      i = all.findIndex(x => x.trim()),
      rows = lines(s);
    if (i < 0) return {title: '', note: ''};
    const subject = rows.slice(0, 6).find(x => SUBJECT.test(x)),
      head = subject ? subject.replace(SUBJECT, '') : HELLO.test(rows[0]) && rows[1] ? rows[1] : '';
    if (head || rows[0].length > TITLE) return {title: firstSentence(head || rows[0]), note: String(s).trim(), whole: true};
    return {
      title: rows[0],
      note: all
        .slice(i + 1)
        .join('\n')
        .replace(/^(?:[ \t]*\n)+/, '')
        .trimEnd()
    };
  };
  /* Gissar bara vad som är förvalt: en lista blir flera kort, löpande text blir ett */
  const guess = s => {
    const rows = s.split('\n').filter(x => x.trim()),
      share = f => rows.filter(f).length / rows.length;
    if (share(x => LEAD.test(x)) >= 0.5) return 'many';
    const mail = /^\s*(hej\b|god ?morgon|(från|from|till|to|ämne|subject|skickat|sent):)/i.test(rows[0]);
    return mail || share(x => x.length > 100 || (x.length > 45 && /[.!?]\s*$/.test(x))) > 0.34 ? 'one' : 'many';
  };
  PL.cards = {lines, asOne, guess, isMany: s => lines(s).length > 1};

  /* ---------- Skapa i ett enda ångra-steg ---------- */
  const make = (items, {pid, base, always, from}) =>
    st.commit(
      from ? `Delade upp ${from.title}` : `Skapade ${u.n(items.length, 'kort', 'kort')}`,
      () => {
        const made = items
          .map(x => PL.capture.add(x.title, {note: x.note, pid, base, always, except: from && from.id}))
          .filter(x => x.kind === 'task' || x.kind === 'meeting');
        if (from && made.length) PL.remove(from.id);
        return made;
      },
      {silent: true}
    );

  /* ---------- Rutan ---------- */
  const open = ({text = '', mode, pid = '', from, keep} = {}) => {
    let card = null; // {title, note, whole} när texten visas som ett kort
    let how = mode || (PL.cards.isMany(text) ? guess(text) : 'many');
    const project = pid || (ui.state.view === 'projekt' ? ui.state.id : '');
    const items = () =>
      how === 'one' ? [{title: $('#cdT').value.trim(), note: $('#cdX').value.trim()}] : lines($('#cdX').value).map(title => ({title}));
    const twins = list => {
      const seen = new Set();
      return list.filter(x => {
        const key = PL.guard.norm(x.title),
          hit = seen.has(key) || PL.guard.twinTask(x.title, from && from.id);
        seen.add(key);
        return hit;
      }).length;
    };
    const fill = () => {
      const one = how === 'one';
      if (one) card = card || asOne(text);
      $('#cdT').closest('label').hidden = !one;
      $('#cdT').value = one ? card.title : '';
      $('#cdX').value = one ? card.note : text;
      $('#cdX').placeholder = one
        ? 'All text som ska finnas på kortet'
        : 'Ring leverantören på torsdag\nBoka styrgrupp\nBeställ passerkort';
    };
    let shown = '';
    const show = () => {
      const many = how === 'many' ? lines($('#cdX').value) : lines(text),
        list = items().filter(x => x.title),
        parsed = list.slice(0, MAX).map(x => M.parseCapture(x.title).r),
        double = twins(list),
        meetings = parsed.filter(r => r.meeting).length,
        dated = parsed.filter(r => r.due && !r.meeting).length,
        fixes = [...new Map(parsed.flatMap(r => r.ask.filter(a => a.to)).map(a => [a.from, a])).values()].slice(0, 3);
      $('#cdN').textContent = many.length > 1 ? `${many.length} kort` : 'Flera kort';
      $('#cdS').innerHTML = [
        meetings ? `${u.n(meetings, 'blir ett möte', 'blir möten')}` : '',
        dated ? `${dated} med datum` : '',
        list.length > MAX ? `<span class="late">Högst ${MAX} åt gången</span>` : ''
      ]
        .filter(Boolean)
        .join(' · ');
      const chips = fixes
        .map(
          a => `<button type="button" class="chip fix" data-from="${esc(a.from)}" data-to="${esc(a.to)}">Menade du ${esc(a.name)}?</button>`
        )
        .join('');
      if (shown !== chips) $('#cdF').innerHTML = shown = chips; // annars byts knappen ut medan man trycker på den
      $('#cdD').hidden = !double;
      $('#cdD span').textContent = `Hoppa över ${double} som redan finns`;
      const skip = double && $('#cdD input').checked ? double : 0,
        n = list.length - skip;
      $('#dlgF .pri').textContent = n > 0 ? `Skapa ${n} kort` : 'Skapa';
    };
    /* Den fullständiga texten är alltid densamma, så att man kan byta fram och tillbaka utan att något försvinner */
    const remember = () => {
      if (how === 'many') {
        text = $('#cdX').value;
        card = null;
        return;
      }
      card = {...card, title: $('#cdT').value, note: $('#cdX').value};
      text = card.whole ? card.note : `${card.title}\n${card.note}`;
    };
    const save = () => {
      const list = items().filter(x => x.title);
      if (!list.length) {
        ui.toast('Skriv något först');
        (how === 'one' ? $('#cdT') : $('#cdX')).focus();
        return false;
      }
      if (list.length > MAX) {
        ui.toast(`Högst ${MAX} kort åt gången`);
        return false;
      }
      const to = $('#cdP').value,
        base = from ? {due: from.due, owner: from.owner, requester: from.requester} : {},
        made = make(list, {pid: to, base, from, always: !$('#cdD input').checked});
      if (!made.length) {
        ui.toast('Allt finns redan');
        return false;
      }
      const place = to ? `i ${M.pname(to)}` : 'i inkorgen',
        one = made.length === 1 ? made[0] : null;
      ui.toast(from ? `Delat i ${made.length} kort` : one ? `Kort ${place}: ${M.titleOf(one.o)}` : `${made.length} kort ${place}`, {
        ms: 9000,
        undo: true,
        actions: [
          one && one.kind === 'task'
            ? {label: 'Öppna', a: 'edit', data: {id: one.o.id}}
            : to
              ? {label: 'Visa', a: 'go', data: {v: 'projekt', id: to}}
              : {label: 'Sortera', a: 'go', data: {v: 'inkorg'}}
        ]
      });
      if (!keep) {
        $('#capIn').value = '';
        $('#capIn').dispatchEvent(new Event('input'));
      }
    };
    ui.dialog({
      title: from ? 'Dela upp kortet' : 'Flera rader',
      body: `<div class="seg" role="radiogroup" aria-label="Vad ska texten bli?"${from ? ' hidden' : ''}>${[
        ['many', 'Flera kort', 'Ett per rad', 'cdN'],
        ['one', '1 kort', 'All text tillsammans', '']
      ]
        .map(
          ([v, b, s, id]) =>
            `<label><input type="radio" name="cdM" value="${v}"${v === how ? ' checked' : ''}><span><b${id ? ` id="${id}"` : ''}>${b}</b> <small>${s}</small></span></label>`
        )
        .join('')}</div>
        <div class="cards"><label>Rubrik<input id="cdT" autocomplete="off"></label>
        <label>Text<textarea id="cdX" class="grow" data-pnr="1"></textarea></label>
        <div id="cdF" class="row"></div>
        <label>Lägg i<select id="cdP"><option value="">Inkorgen</option>${M.opts
          .proj()
          .filter(([v]) => v)
          .map(([v, l]) => `<option value="${esc(v)}"${v === project ? ' selected' : ''}>${esc(l)}</option>`)
          .join('')}</select></label>
        <label id="cdD" class="row check" hidden><input type="checkbox" checked><span></span></label>
        <p id="cdS" class="small mut" aria-live="polite"></p></div>`,
      buttons: [{label: 'Avbryt'}, {label: 'Skapa', pri: 1, act: save}],
      onOpen: root => {
        fill();
        show();
        ui.pnrCheck(root);
        const later = u.debounce(() => $('#cdS') && show(), 120);
        root.addEventListener('input', e => {
          if (!e.target.matches('#cdT,#cdX')) return;
          remember();
          later();
          ui.pnrCheck(root);
        });
        root.addEventListener('change', e => {
          if (e.target.name === 'cdM') {
            how = e.target.value;
            fill();
          }
          show();
        });
        $('#cdF').addEventListener('click', e => {
          const b = e.target.closest('button');
          if (!b) return;
          const swap = x => x.split(b.dataset.from).join(b.dataset.to);
          text = swap(text);
          if (card) card = {...card, title: swap(card.title), note: swap(card.note)};
          fill();
          show();
          $('#dlgF .pri').focus();
        });
      }
    });
    if (text)
      $('#dlgF .pri').focus(); // Enter räcker när förslaget stämmer
    else $('#cdX').focus();
  };

  /* ---------- Vägar in ---------- */
  const joined = (f, add) => f.value.slice(0, f.selectionStart) + add + f.value.slice(f.selectionEnd);
  $('#capIn').addEventListener('paste', e => {
    const text = (e.clipboardData && e.clipboardData.getData('text')) || '';
    if (!PL.cards.isMany(text)) return;
    e.preventDefault();
    open({text: joined(e.target, text)});
  });
  /* Tangentbordet på Android klistrar in som vanlig text, utan paste-händelse */
  $('#capIn').addEventListener('beforeinput', e => {
    if (e.inputType === 'insertFromPaste' || !e.data || !PL.cards.isMany(e.data)) return;
    e.preventDefault();
    open({text: joined(e.target, e.data)});
  });
  /* I ett formulär har man redan valt ett kort: första raden blir rubrik och resten text */
  ui.pasteOne = (title, note) =>
    title.addEventListener('paste', e => {
      const text = (e.clipboardData && e.clipboardData.getData('text')) || '';
      if (!PL.cards.isMany(text)) return;
      e.preventDefault();
      const x = asOne(joined(title, text));
      title.value = x.title;
      note.value = [note.value.trim(), x.note].filter(Boolean).join('\n\n');
      [title, note].forEach(f => f.dispatchEvent(new Event('input', {bubbles: true})));
    });
  /* Text som redan ligger på ett kort: rubriken räknas inte två gånger när den bara är början av texten */
  const wholeText = t => {
    const start = t.title.replace(/…$/, '').trim();
    return (t.note || '').includes(start) ? t.note : `${t.title}\n${t.note || ''}`;
  };
  Object.assign(PL.act, {
    cards: el => open({text: (el && el.dataset && el.dataset.text) || $('#capIn').value.trim()}),
    cardsOpen: open,
    cardSplit: el => {
      const t = PL.get(el.dataset.id);
      open({text: wholeText(t), mode: 'many', pid: t.pid, from: t, keep: true});
    },
    textMore: el => {
      const box = el.previousElementSibling,
        all = box.classList.toggle('all');
      el.textContent = all ? 'Visa mindre' : 'Visa allt';
      el.setAttribute('aria-expanded', all);
    }
  });
  /* Texten på ett kort, avkortad när den är lång */
  ui.cardText = t => {
    if (!t.note) return '';
    const long = t.note.length > 420 || t.note.split('\n').length > 6;
    return `<div class="cardtext">${ui.linkify(t.note)}</div>${long ? '<button class="lnk small" data-a="textMore" aria-expanded="false">Visa allt</button>' : ''}`;
  };
})();

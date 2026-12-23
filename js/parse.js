/* PoLaris tolk: förstår vardagssvenska i snabbinmatningen och gissar typ och projekt. */
(function () {
  'use strict';
  const {u} = PL;
  const M = PL.model;

  /* ---------- Gissa typ och projekt ---------- */
  const TYPE_WORDS = [
    ['möte|avstämning|workshop|träff|styrgrupp|genomgång|lunch', 'Möte'],
    ['beslut|godkänn|välj', 'Beslut'],
    ['ändring|rfc|brandvägg|konfigurera|uppgradera|patch', 'Ändring'],
    ['incident|fel(?!anmäl|sök)|störning|larm|ligger nere', 'Incident'],
    ['ring|maila|mejla|svara|skicka|informera|kommunicera|påminn|återkoppla', 'Kommunikation'],
    ['leverera|leverans|driftsätt|lansera|lansering|rapport|underlag|utkast', 'Leverans'],
    ['utbild|introducera', 'Utbildning'],
    ['be om|beställ|begär|fråga', 'Begäran']
  ].map(([words, type]) => [u.wordStart(words), type]);
  M.inferType = title => {
    const hit = TYPE_WORDS.find(([re]) => re.test(title));
    return hit ? hit[1] : '';
  };

  const STOP = new Set([
    'och',
    'att',
    'det',
    'som',
    'för',
    'med',
    'till',
    'från',
    'inte',
    'eller',
    'om',
    'på',
    'av',
    'den',
    'ett',
    'en',
    'är',
    'kan',
    'ska',
    'vid',
    'alla',
    'nya',
    'ny',
    'nytt'
  ]);
  const tokens = s =>
    String(s || '')
      .toLowerCase()
      .split(/[^a-zåäö0-9]+/)
      .filter(w => w.length >= 4 && !STOP.has(w));
  M.inferProject = title => {
    const words = tokens(title),
      score = {};
    if (!words.length) return '';
    const add = (pid, n) => (score[pid] = (score[pid] || 0) + n);
    PL.all('projects')
      .filter(p => p.status !== 'Avslutat')
      .forEach(p => {
        const own = tokens(`${p.name} ${p.goal || ''}`);
        words.forEach(w => {
          if (own.some(x => x.startsWith(w.slice(0, 5)) || w.startsWith(x.slice(0, 5)))) add(p.id, 3);
        });
      });
    PL.all('tasks')
      .filter(t => t.pid && t.status !== 'inbox')
      .slice(-400)
      .forEach(t => {
        const own = tokens(t.title);
        words.forEach(w => {
          if (own.includes(w)) add(t.pid, 1);
        });
      });
    const [best, second] = Object.entries(score).sort((a, b) => b[1] - a[1]);
    return best && best[1] >= 3 && (!second || best[1] > second[1]) ? best[0] : '';
  };
  M.findProj = q => {
    q = q.toLowerCase();
    const ps = PL.all('projects');
    return (
      ps.find(p => p.name.toLowerCase().startsWith(q)) ||
      ps.find(p =>
        p.name
          .toLowerCase()
          .split(/[\s-]+/)
          .some(x => x.startsWith(q))
      )
    );
  };
  M.findPerson = q => {
    q = q.toLowerCase();
    const ps = PL.all('people');
    return (
      ps.find(p => p.name.toLowerCase().startsWith(q)) ||
      ps.find(p =>
        p.name
          .toLowerCase()
          .split(/\s+/)
          .some(x => x.startsWith(q))
      )
    );
  };

  /* ---------- Datum ---------- */
  const WEEKDAYS = {sön: 0, mån: 1, tis: 2, ons: 3, tor: 4, fre: 5, lör: 6};
  const WD = '(sön|mån|tis|ons|tors?|fre|lör)(?:dag(?:en)?)?',
    MONTHS = ['jan', 'feb', 'mar', 'apr', 'maj', 'jun', 'jul', 'aug', 'sep', 'okt', 'nov', 'dec'];
  const NUMBERS = {en: 1, ett: 1, två: 2, tre: 3, fyra: 4, fem: 5, sex: 6};
  const BEFORE = '(?:(?:senast|innan|före|till|på|den|nu)\\s+){0,2}'; // "på torsdag", "senast den 5 jan"
  const count = s => NUMBERS[s.toLowerCase()] || +s;
  const comingDate = (m, d) => {
    const t = u.today(),
      y = t.getFullYear();
    if (m < 1 || m > 12 || d < 1 || d > new Date(y + 1, m, 0).getDate()) return '';
    const at = yr => `${yr}-${u.pad(m)}-${u.pad(d)}`;
    return at(y) < u.iso(t) ? at(y + 1) : at(y);
  };
  const comingWeekday = name => u.plus((WEEKDAYS[name.slice(0, 3).toLowerCase()] - u.today().getDay() + 7) % 7 || 7);
  const inWeek = (monday, name) => u.plus((WEEKDAYS[name.slice(0, 3).toLowerCase()] + 6) % 7, monday);
  const thisFriday = () => {
    const fri = u.prevWorkday(u.plus(4, u.monday()));
    return fri < u.iso(u.today()) ? u.iso(u.today()) : fri;
  };
  const monthEnd = () => {
    const t = u.today();
    return u.prevWorkday(u.iso(new Date(t.getFullYear(), t.getMonth() + 1, 0)));
  };
  const weekFriday = n => {
    let mon = u.monday();
    for (let i = 0; i < 54 && u.wk(mon) !== n; i++) mon = u.plus(7, mon);
    return u.plus(4, mon);
  };
  const DATES = [
    // [mönster, träff → datum eller '' om det inte var ett datum]
    ['i ?dag|i ?kväll', () => u.iso(u.today())],
    ['(?:i )?övermorgon', () => u.plus(2)],
    ['i ?morgon|i ?morrn', () => u.plus(1)],
    ['(?:i )?nästa vecka', () => u.plus(11, u.monday())],
    ['i slutet av veckan|(?:den här|denna) veckan?', thisFriday],
    ['i slutet av månaden|(?:vid )?månadsskiftet', monthEnd],
    [`nästa ${WD}`, m => inWeek(u.plus(7, u.monday()), m[1])],
    [
      'om (\\d+|en|ett|två|tre|fyra|fem|sex) (dag|dagar|vecka|veckor|månad|månader)',
      m => (/^mån/i.test(m[2]) ? u.plusMonths(count(m[1]), u.iso(u.today())) : u.plus(count(m[1]) * (/^veck/i.test(m[2]) ? 7 : 1)))
    ],
    [
      '(\\d{4}-\\d{2}-\\d{2})',
      m => {
        const d = u.pd(m[1]);
        return u.iso(d) === m[1] ? m[1] : '';
      }
    ],
    [
      `(\\d{1,2})(?::?[ea])? (${MONTHS.join('|')})[a-zå]*\\.?(?: (20\\d\\d))?`,
      m => {
        const mo = MONTHS.indexOf(m[2].toLowerCase()) + 1;
        return m[3] ? `${m[3]}-${u.pad(mo)}-${u.pad(+m[1])}` : comingDate(mo, +m[1]);
      }
    ],
    ['(\\d{1,2})/(\\d{1,2})(?! av\\s)', m => (m[1] === '24' && m[2] === '7' ? '' : comingDate(+m[2], +m[1]))],
    ['v(?:ecka)?\\.? ?(\\d{1,2})', m => (+m[1] >= 1 && +m[1] <= 53 ? weekFriday(+m[1]) : '')],
    ['\\+(\\d{1,3})', m => u.plus(+m[1])],
    [WD, m => comingWeekday(m[1])]
  ].map(([src, f]) => [new RegExp(`\\s${BEFORE}(?:${src})(?=\\s)`, 'i'), f]);

  /* ---------- Snabbinmatning: "Avstämning @Maria fre 10:00 #Passer" ---------- */
  M.parseCapture = input => {
    const r = {
        title: '',
        pid: '',
        owner: '',
        ownerId: '',
        people: [],
        requester: '',
        value: 0,
        effort: 0,
        due: '',
        type: '',
        wait: false,
        time: '',
        dur: 0,
        ask: [] // namn vi inte känner igen, med förslag när det liknar något
      },
      tags = [];
    let str = ` ${input.replace(/\s+/g, ' ')} `;
    const take = (re, f) => {
      const m = str.match(re);
      if (!m) return false;
      const v = f(m);
      if (v === false) return false;
      str = str.replace(m[0], ' ');
      if (!/\s$/.test(str)) str += ' ';
      return true;
    };
    const isMeeting = () => M.inferType(input) === 'Möte' || r.type === 'Möte';
    const clock = (h, m) => `${u.pad(+h)}:${m || '00'}`;

    /* Tid. "12.30" utan "kl" räknas bara i möten, annars kan det vara ett versionsnummer. */
    const H = '([01]?\\d|2[0-3])',
      MI = '[:.]([0-5]\\d)';
    take(new RegExp(`\\s(kl\\.? ?)?${H}(?:${MI})? ?[-–] ?${H}(?:${MI})?(?=\\s)`, 'i'), m => {
      const a = +m[2] + (+m[3] || 0) / 60,
        b = +m[4] + (+m[5] || 0) / 60;
      if (b <= a || !(m[1] || m[3] || m[5] || a >= 6) || !isMeeting()) return false;
      r.time = clock(m[2], m[3]);
      r.dur = Math.round((b - a) * 4) / 4;
    });
    if (!r.time)
      take(new RegExp(`\\s(kl\\.? ?)?${H}(?:([:.])([0-5]\\d))?(?=\\s)`, 'i'), m => {
        if (!m[1] && !(m[3] === ':' || (m[3] === '.' && isMeeting()))) return false;
        r.time = clock(m[2], m[4]);
      });

    /* Insats: "2h", "30 min", "2-4h" */
    const hours = s => parseFloat(s.replace(',', '.')),
      N = '(\\d+(?:[.,]\\d+)?)';
    if (
      take(new RegExp(`\\s${N} ?[-–] ?${N} ?(?:h|tim(?:mar|me)?)(?=\\s)`, 'i'), m => {
        const a = hours(m[1]),
          b = hours(m[2]);
        r.eo = Math.min(a, b);
        r.ep = Math.max(a, b);
        r.effort = Math.round(((a + b) / 2) * 4) / 4;
      })
    )
      tags.push(`Insats ${u.num(r.eo, 2)}–${u.num(r.ep, 2)} h`);
    else if (
      take(new RegExp(`\\s${N} ?(?:h|tim(?:mar|me)?)(?=\\s)`, 'i'), m => {
        r.effort = hours(m[1]);
      }) ||
      take(/\s(\d+) ?min(?:uter)?(?=\s)/i, m => {
        r.effort = Math.max(0.25, Math.round(+m[1] / 15) / 4);
      })
    )
      tags.push(`Insats ${u.hrs(r.effort)}`);

    DATES.some(([re, f]) =>
      take(re, m => {
        const d = f(m);
        if (!d) return false;
        r.due = d;
      })
    );

    const words = str.trim().split(/\s+/).filter(Boolean),
      hasPerson = words.some(w => /^@./.test(w)),
      title = [];
    const unknown = (from, coll) => {
      const o = M.similar(from.slice(1), coll);
      if (o)
        r.ask.push({
          from,
          to: from[0] + o.name.split(/[\s-]+/).find(x => (coll === 'people' ? M.findPerson(x) : M.findProj(x)) === o),
          name: o.name
        });
      else if (coll === 'projects') r.ask.push({from});
    };
    words.forEach((w, i) => {
      const lw = w.toLowerCase(),
        rest = w.slice(1).replace(/[,.;:]+$/, '');
      if (w[0] === '#' && rest) {
        const p = M.findProj(rest);
        if (p) {
          r.pid = p.id;
          return;
        }
        if (/^\p{L}/u.test(rest)) unknown(w[0] + rest, 'projects');
      }
      if (w[0] === '@' && rest) {
        const p = M.findPerson(rest);
        if (p) r.people.push(p.id);
        else if (isMeeting()) {
          title.push(rest);
          return;
        }
        if (!p) unknown(w[0] + rest, 'people');
        if (!r.owner) {
          r.owner = p ? p.name : rest;
          r.ownerId = p ? p.id : '';
        }
        return;
      }
      if (/^åt:./.test(lw)) {
        const p = M.findPerson(w.slice(3));
        if (p) {
          r.requester = p.id;
          return;
        }
      }
      if (/^!([1-5]|hög|låg)$/.test(lw)) {
        r.value = lw === '!hög' ? 5 : lw === '!låg' ? 1 : +w[1];
        return;
      }
      if (lw === 'väntar' && (hasPerson || i === words.length - 1 || i === 0)) {
        r.wait = true;
        if (/^på$/i.test(words[i + 1]) && /^@/.test(words[i + 2] || '')) words[i + 1] = '';
        return;
      }
      if (w[0] === '/' && rest) {
        const type = PL.st.S.config.types.find(x => x.toLowerCase().startsWith(lw.slice(1)));
        if (type) {
          r.type = type;
          return;
        }
      }
      if (words[i]) title.push(w);
    });
    r.title = title
      .join(' ')
      .replace(/\s+([,.;:!?])/g, '$1')
      .replace(/^[,;:\s]+|[,;:\s]+$/g, '');

    if (!r.type && r.title) {
      r.type = M.inferType(r.title);
      r.typeGuess = !!r.type;
    }
    if (!r.pid && r.title) {
      r.pid = M.inferProject(r.title);
      r.pidGuess = !!r.pid;
    }
    if (r.wait && r.owner) {
      r.waitOn = r.owner;
      r.owner = '';
    }
    r.meeting = !!r.time && r.type === 'Möte' && !r.wait;
    if (r.meeting) {
      r.dur = r.dur || r.effort || 1;
      r.type = 'Möte';
    } else if (r.time && r.title) r.title += ` kl ${r.time}`;

    const guess = g => (g ? ' (gissat)' : '');
    if (r.meeting) tags.unshift(`Möte ${r.due ? u.fmtL(r.due) : 'idag'} kl ${r.time}`);
    else if (r.due) tags.unshift(r.due === u.iso(u.today()) ? 'Idag' : u.fmtL(r.due));
    if (r.pid) tags.push(M.pname(r.pid) + guess(r.pidGuess));
    if (r.people.length || r.owner || r.waitOn)
      tags.push(
        (r.wait ? 'Väntar på ' : '@') + (r.people.length ? r.people.map(M.pername).join(', ') : `${r.owner || r.waitOn} (ny person)`)
      );
    else if (r.wait) tags.push('Väntar på annan');
    if (r.requester) tags.push(`Lovat till ${M.pername(r.requester)}`);
    if (r.value) tags.push(`Nytta ${r.value}`);
    if (r.type && !r.meeting) tags.push(r.type + guess(r.typeGuess));
    return {r, tags};
  };
})();

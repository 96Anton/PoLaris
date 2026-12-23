/* PoLaris integritet: personnummer, avidentifiering, klassning som styr vad som lämnar appen, och radering av personer. */
(function () {
  'use strict';
  const {u, st} = PL;
  const M = PL.model;

  /* ---------- Personnummer (även samordningsnummer) ---------- */
  const luhn = s => {
    let sum = 0;
    for (let i = 0; i < s.length; i++) {
      let n = +s[i];
      if (i % 2 === 0) {
        n *= 2;
        if (n > 9) n -= 9;
      }
      sum += n;
    }
    return sum % 10 === 0;
  };
  M.findPnr = txt => {
    const out = [];
    String(txt || '').replace(/\b(?:19|20)?(\d{6})[-+ ]?(\d{4})\b/g, (m, a, b) => {
      if (luhn(a + b)) out.push(m);
      return m;
    });
    return out;
  };

  /* ---------- Avidentifiering inför AI ----------
   Täcker hela namn, för- och efternamn och genitiv ("Marias"), även namn som bara finns som ansvarig på en aktivitet. */
  const GROUP = /(gruppen|enheten|avdelningen|förvaltningen|styrelsen|teamet|driften|\b(ab|hb|kb|as|oy|gmbh|inc|ltd))$/i;
  const isPersonName = n => /^\p{Lu}/u.test(n) && !GROUP.test(n) && n.split(/\s+/).length <= 4;
  M.knownNames = () => {
    const names = new Set(PL.all('people').map(p => p.name));
    names.add(st.S.settings.me);
    PL.all('tasks').forEach(t => {
      names.add(t.owner);
      names.add(t.waitOn);
    });
    PL.all('decisions').forEach(d => names.add(d.by));
    PL.all('risks').forEach(r => names.add(r.owner));
    PL.all('projects').forEach(p => names.add(p.owner));
    return [...names].filter(n => n && n !== 'Du' && isPersonName(n)).sort((a, b) => b.length - a.length);
  };
  M.anonymize = txt => {
    const map = {};
    let out = String(txt),
      n = 0;
    const swap = (form, name, flags) => {
      const re = new RegExp(`(?<![\\p{L}\\p{N}])${u.reEsc(form)}(s?)(?![\\p{L}\\p{N}])`, flags);
      if (!re.test(out)) return;
      const tag = Object.keys(map).find(k => map[k] === name) || `Person${++n}`;
      map[tag] = name;
      re.lastIndex = 0;
      out = out.replace(re, (m, s) => tag + s);
    };
    out = out.replace(/[\w.+-]+@[\w-]+\.[\w.]*\w/g, m => {
      const tag = `Epost${++n}`;
      map[tag] = m;
      return tag;
    });
    out = out.replace(/\b(?:19|20)?\d{6}[-+ ]?\d{4}\b/g, '[personnummer borttaget]');
    out = out.replace(/(?<![\d-])(?:\+\d{2}[ -]?|0)\d{1,3}[ -]?\d{2,3}(?:[ -]?\d{2,3}){1,2}(?![\d-])/g, m => {
      const tag = `Telefon${++n}`;
      map[tag] = m;
      return tag;
    });
    const names = M.knownNames();
    names.forEach(x => swap(x, x, 'giu'));
    names.forEach(x =>
      x
        .split(/\s+/)
        .filter(p => p.length > 1 && /^\p{Lu}/u.test(p))
        .forEach(p => swap(p, x, 'gu'))
    );
    return {text: out, map};
  };
  M.deanonymize = (txt, map) => {
    let out = String(txt);
    Object.entries(map)
      .sort((a, b) => b[0].length - a[0].length)
      .forEach(([k, v]) => (out = out.replace(new RegExp(`${k}(?!\\d)`, 'g'), () => v)));
    return out;
  };

  /* ---------- Klassning: vad får lämna appen? ----------
   Sekretessmarkerat lämnar aldrig appen. Känsligt får bara gå till en lokal modell. Ett känsligt projekt gör allt i det känsligt. */
  M.isSensitive = (o, provider = '') => {
    if (!o) return false;
    if (o.secret) return true;
    if (provider === 'ollama') return false;
    if (o.cls === 'Känslig') return true;
    return [o.pid, ...(o.pids || [])]
      .filter(Boolean)
      .map(PL.get)
      .some(p => p && p.cls === 'Känslig');
  };
  M.aiAllowed = (objs, provider) => {
    const hit = objs.filter(o => M.isSensitive(o, provider));
    return hit.length ? {ok: false, block: hit} : {ok: true, block: []};
  };
  /* Kör fn som om allt känsligt inte fanns. Används när underlag till AI och exporter skrivs. */
  M.withoutSensitive = (provider, fn) => {
    const S = st.S,
      keep = {};
    let left = 0;
    const hidden = new Set(PL.COLLS.flatMap(c => S[c].filter(o => M.isSensitive(o, provider)).map(o => o.id)));
    PL.COLLS.forEach(c => {
      keep[c] = S[c];
      const ok = S[c].filter(o => !hidden.has(o.id) && !hidden.has(o.ref));
      left += S[c].length - ok.length;
      S[c] = ok;
    });
    st.reindex();
    try {
      return {value: fn(), left};
    } finally {
      Object.assign(S, keep);
      st.reindex();
    }
  };
  /* Sista kontrollen: finns rubriken på något känsligt i texten som ska skickas? */
  M.sensitiveIn = (text, provider) => {
    const low = String(text).toLowerCase();
    return PL.COLLS.flatMap(c => PL.all(c)).filter(o => {
      const t = M.titleOf(o).toLowerCase();
      return t.length > 3 && low.includes(t) && M.isSensitive(o, provider);
    });
  };

  /* ---------- Radera en person helt (GDPR) ----------
   Namnet tas bort ur alla texter, egna fält, historiken och mätvärden. Förnamnet lämnas om någon annan heter likadant. */
  M.erasePerson = (S, person) => {
    const [first] = person.name.split(/\s+/),
      others = S.people.filter(p => p.id !== person.id).map(p => p.name.split(/\s+/)[0]);
    const forms = [person.name, ...(first.length > 1 && !others.includes(first) ? [first] : []), ...(person.email ? [person.email] : [])];
    const re = new RegExp(`(?<![\\p{L}\\p{N}])(?:${forms.map(u.reEsc).join('|')})s?(?![\\p{L}\\p{N}])`, 'giu');
    S.people = S.people.filter(p => p.id !== person.id);
    M.unlink(S, person.id);
    S.intents = S.intents.filter(i => i.person !== person.id);
    const scrub = o =>
      Object.keys(o).forEach(k => {
        const v = o[k];
        if (typeof v === 'string') {
          if (k !== 'id') o[k] = v.replace(re, '[borttagen]');
        } else if (v && typeof v === 'object') scrub(v);
      });
    [...PL.COLLS, 'history', 'ailog', 'feedback'].forEach(c => scrub(S[c]));
  };
})();

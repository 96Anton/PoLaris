/* System: inställningar, utseende, moduler, arbetsytor och profiler, modeller och mallar, egna fält, regler, data, säkerhet, diagnostik, meny. */
(function () {
  'use strict';
  const {u, st, model: M, ui, icon} = PL;
  const {$, $$, esc} = u;
  const set = (k, v, label, render = true) =>
    st.commit(
      label || 'Ändrade inställning',
      S => {
        const p = k.split('.');
        let o = S.settings;
        while (p.length > 1) o = o[p.shift()];
        o[p[0]] = v;
      },
      {silent: true, norender: !render}
    );
  const lines = s =>
    String(s || '')
      .split('\n')
      .map(x => x.trim())
      .filter(Boolean);
  const pipe = s => s.split('|').map(x => x.trim());

  /* Tal i inställningarna: hålls inom rimliga gränser och det gamla värdet kommer tillbaka om det inte går att tolka */
  const inRange = el => {
    const v = u.parseNum(el.value),
      [lo, hi] = [+el.dataset.min, +el.dataset.max];
    if (v === '' || Number.isNaN(v)) {
      ui.toast('Skriv ett tal');
      ui.render();
      return null;
    }
    if (v < lo || v > hi) ui.toast(`Välj mellan ${lo} och ${hi}`);
    return (el.value = u.numText(u.clamp(v, lo, hi))) && u.clamp(v, lo, hi);
  };
  Object.assign(PL.act, {
    setS: el => {
      const v = el.type === 'checkbox' ? el.checked : el.dataset.num ? inRange(el) : el.type === 'range' ? +el.value : el.value;
      if (v === null) return;
      if (el.dataset.k === 'holidays') u.useHolidays = v;
      set(el.dataset.k, v, `Inställning: ${el.dataset.k}`, el.dataset.r !== '0');
      if (/theme|density|big|motion/.test(el.dataset.k)) ui.applyLook();
      if (el.dataset.out) $(el.dataset.out).textContent = el.value;
    },
    fastMin: el => {
      const v = inRange(el);
      if (v !== null) set('fastBlock', v / 60, 'Snabbspårsblock');
    },
    pinToggle: el => {
      const now = st.S.settings.pins || ui.PINS;
      set('pins', el.checked ? [...now, el.dataset.k] : now.filter(x => x !== el.dataset.k), 'Meny');
    },
    modToggle: el =>
      st.commit(`Modul ${el.dataset.m}${el.checked ? ' på' : ' av'}`, S => (S.settings.modules[el.dataset.m] = el.checked), {
        silent: true
      }),
    wsNew: async () => {
      const n = await ui.prompt('Ny arbetsyta', 'Namn', '');
      if (!n) return;
      st.commit(`Ny arbetsyta ${n}`, S => {
        const id = u.uid();
        S.config.workspaces.push({id, name: n, widgets: ['plan', 'reminders']});
        S.settings.ws = id;
      });
      ui.editWs = true;
      ui.go('hem');
    },
    wsRen: async el => {
      const w = st.S.config.workspaces.find(x => x.id === el.dataset.id);
      const n = await ui.prompt('Byt namn', 'Namn', w.name);
      if (n) st.commit('Bytte namn på arbetsyta', () => (w.name = n));
    },
    wsRm: async el => {
      if (st.S.config.workspaces.length < 2) {
        ui.toast('Minst en arbetsyta behövs');
        return;
      }
      if (!(await ui.confirm('Ta bort arbetsytan?', 'Ta bort', true))) return;
      st.commit('Tog bort arbetsyta', S => {
        S.config.workspaces = S.config.workspaces.filter(x => x.id !== el.dataset.id);
        S.settings.ws = S.config.workspaces[0].id;
      });
    },
    profApply: el => {
      const p = st.S.config.profiles.find(x => x.id === el.dataset.id);
      st.commit(`Profil: ${p.name}`, S => {
        let ws = S.config.workspaces.find(w => w.id === `prof-${p.id}`);
        if (!ws) {
          ws = {id: `prof-${p.id}`, name: p.name, widgets: []};
          S.config.workspaces.push(ws);
        }
        ws.widgets = [...p.widgets];
        S.settings.ws = ws.id;
        if (p.density) S.settings.density = p.density;
      });
      ui.applyLook();
      ui.go('hem');
      ui.toast(`Profil ${p.name} aktiv`);
    },
    profSave: async () => {
      const n = await ui.prompt('Spara som profil', 'Namn på profilen', '');
      if (!n) return;
      const ws = st.S.config.workspaces.find(w => w.id === st.S.settings.ws);
      st.commit(`Sparade profil ${n}`, S =>
        S.config.profiles.push({id: u.uid(), name: n, widgets: [...ws.widgets], density: S.settings.density})
      );
    },
    profRm: el => st.commit('Tog bort profil', S => (S.config.profiles = S.config.profiles.filter(x => x.id !== el.dataset.id))),
    modelEdit: el => {
      const S = st.S;
      const m = S.config.models.find(x => x.id === el.dataset.id) || {
        id: u.uid(),
        name: '',
        phases: [{name: 'Fas 1', checks: [], tasks: []}]
      };
      const isNew = !S.config.models.includes(m);
      ui.dialog({
        title: 'Projektmodell',
        wide: 1,
        body: `<label>Namn<input id="mdN" value="${esc(m.name)}"></label>
          <p class="small mut">En fas per block. Kontroller: en per rad. Aktiviteter som skapas när fasen startar: Titel | Typ | timmar | dagar från start.</p>
          <div id="mdP">${m.phases.map((p, i) => phaseBlock(p, i)).join('')}</div><button class="sm" id="mdAdd">+ Fas</button>`,
        onOpen: r => {
          $('#mdAdd', r).onclick = () =>
            $('#mdP', r).insertAdjacentHTML('beforeend', phaseBlock({name: '', checks: [], tasks: []}, $$('.mdPh', r).length));
        },
        buttons: [
          ...(!isNew
            ? [
                {
                  label: 'Ta bort',
                  danger: 1,
                  left: 1,
                  act: () => {
                    if (PL.all('projects').some(p => p.model === m.id)) {
                      ui.toast('Modellen används av projekt');
                      return false;
                    }
                    st.commit('Tog bort modell', S2 => (S2.config.models = S2.config.models.filter(x => x !== m)));
                  }
                }
              ]
            : []),
          {label: 'Avbryt'},
          {
            label: 'Spara',
            pri: 1,
            act: () => {
              const phases = $$('.mdPh')
                .map(b => ({
                  name: $('.pN', b).value.trim(),
                  checks: lines($('.pC', b).value),
                  tasks: lines($('.pT', b).value).map(l => {
                    const [title, type, effort, offset] = pipe(l);
                    return {title, type: type || 'Aktivitet', effort: +effort || 1, offset: +offset || 7};
                  })
                }))
                .filter(p => p.name);
              if (!phases.length) return false;
              st.commit('Sparade modell', S2 => {
                m.name = $('#mdN').value.trim() || 'Modell';
                m.phases = phases;
                if (isNew) S2.config.models.push(m);
              });
            }
          }
        ]
      });
    },
    tplEdit: el => {
      const S = st.S;
      const t = S.config.templates.find(x => x.id === el.dataset.id) || {
        id: u.uid(),
        name: '',
        model: 'pps',
        deliverables: [],
        tasks: [],
        comms: []
      };
      const isNew = !S.config.templates.includes(t);
      ui.dialog({
        title: 'Projektmall',
        wide: 1,
        body: `<div class="form"><label>Namn<input id="tpN" value="${esc(t.name)}"></label><label>Modell
          <select id="tpM">${S.config.models.map(m => `<option value="${m.id}"${m.id === t.model ? ' selected' : ''}>${esc(m.name)}</option>`).join('')}</select></label><label class="full">Leveranser: Titel | dagar från start | F om den påverkar förvaltningen
          <textarea id="tpD">${esc(t.deliverables.map(d => [d.title, d.offset, d.mgmt ? 'F' : ''].join(' | ')).join('\n'))}</textarea></label><label class="full">Aktiviteter: Titel | Typ | timmar | dagar från start
          <textarea id="tpT">${esc(t.tasks.map(x => [x.title, x.type, x.effort, x.offset].join(' | ')).join('\n'))}</textarea></label><label class="full">Kommunikationsplan: Målgrupp | Budskap | Kanal | var x:e dag
          <textarea id="tpC">${esc((t.comms || []).map(c => [c.audience, c.message, c.channel, c.freq].join(' | ')).join('\n'))}</textarea></label></div>`,
        buttons: [
          ...(!isNew
            ? [
                {
                  label: 'Ta bort',
                  danger: 1,
                  left: 1,
                  act: () => st.commit('Tog bort mall', S2 => (S2.config.templates = S2.config.templates.filter(x => x !== t)))
                }
              ]
            : []),
          {label: 'Avbryt'},
          {
            label: 'Spara',
            pri: 1,
            act: () =>
              st.commit('Sparade mall', S2 => {
                t.name = $('#tpN').value.trim() || 'Mall';
                t.model = $('#tpM').value;
                t.deliverables = lines($('#tpD').value).map(l => {
                  const [title, off, f] = pipe(l);
                  return {title, offset: +off || 30, mgmt: /f/i.test(f || '')};
                });
                t.tasks = lines($('#tpT').value).map(l => {
                  const [title, type, effort, offset] = pipe(l);
                  return {title, type: type || 'Aktivitet', effort: +effort || 1, offset: +offset || 7};
                });
                t.comms = lines($('#tpC').value).map(l => {
                  const [audience, message, channel, freq] = pipe(l);
                  return {audience, message, channel: channel || 'E-post', freq: +freq || 14};
                });
                if (isNew) S2.config.templates.push(t);
              })
          }
        ]
      });
    },
    clEdit: el => {
      const c = st.S.config.checklists[el.dataset.id];
      ui.dialog({
        title: c.name,
        body: `<label>Punkter, en per rad<textarea id="clT" style="min-height:220px">${esc(c.items.join('\n'))}</textarea></label>`,
        buttons: [
          {label: 'Avbryt'},
          {label: 'Spara', pri: 1, act: () => st.commit('Sparade checklista', () => (c.items = lines($('#clT').value)))}
        ]
      });
    },
    clRun: el => {
      const key = el.dataset.id;
      const c = st.S.config.checklists[key];
      ui.dialog({
        title: c.name,
        body: `<div class="chk">${c.items.map(i => `<label><input type="checkbox">${esc(i)}</label>`).join('')}</div>`,
        buttons: [{label: 'Klar', pri: 1}]
      });
    },
    labelSet: el =>
      st.commit(
        'Statusnamn',
        S => {
          S.config.labels[el.dataset.k] = el.value.trim() || undefined;
        },
        {silent: true}
      ),
    typesSave: () => st.commit('Sparade aktivitetstyper', S => (S.config.types = lines($('#tyT').value))),
    fieldAdd: () => {
      const tk = $('#cfT').value,
        l = $('#cfL').value.trim(),
        t = $('#cfK').value;
      if (!l) return;
      st.commit(`Nytt fält ${l}`, S => {
        (S.config.fields[tk] = S.config.fields[tk] || []).push({
          k: `cf_${u.uid()}`,
          l,
          t,
          o: t === 'sel' ? lines($('#cfO').value) : undefined
        });
      });
    },
    fieldRm: el => {
      const [tk, k] = el.dataset.id.split('|');
      st.commit('Tog bort fält', S => (S.config.fields[tk] = S.config.fields[tk].filter(f => f.k !== k)));
    },
    ruleAdd: () =>
      st.commit('Ny regel', S =>
        S.config.rules.push({
          id: u.uid(),
          on: 'tasks',
          field: 'status',
          to: 'done',
          act: 'task',
          title: 'Följ upp {title}',
          offset: 3,
          active: true
        })
      ),
    ruleSet: el => {
      const [id, k] = el.dataset.id.split('|');
      st.commit(
        'Ändrade regel',
        S => {
          const r = S.config.rules.find(x => x.id === id);
          r[k] = el.type === 'checkbox' ? el.checked : k === 'offset' ? +el.value : el.value;
        },
        {silent: true, norender: el.tagName === 'INPUT' && el.type !== 'checkbox'}
      );
    },
    ruleRm: el => st.commit('Tog bort regel', S => (S.config.rules = S.config.rules.filter(x => x.id !== el.dataset.id))),
    cfgExport: () => {
      const c = u.clone(st.S.config);
      ui.saveFile('polaris-konfiguration.json', JSON.stringify({plappConfig: 1, config: c}, null, 2), 'application/json');
    },
    cfgImport: async () => {
      const f = await ui.pickFile('.json');
      if (!f) return;
      try {
        const j = JSON.parse(f.text);
        if (j.plappBackup) {
          ui.toast('Det är en säkerhetskopia. Öppna den under Inställningar → Data.', {ms: 7000});
          return;
        }
        if (!j.plappConfig) throw new Error('fel filtyp');
        PL.cleanIds(j.config);
        if (
          !(await ui.confirm(
            'Ersätta modeller, mallar, regler, fält, checklistor, arbetsytor och profiler med innehållet i filen? Din data påverkas inte.',
            'Ersätt'
          ))
        )
          return;
        st.commit('Importerade konfiguration', S => {
          S.config = j.config;
          M.ensure(S);
        });
        ui.toast('Konfiguration importerad', {undo: true});
      } catch (e) {
        ui.toast('Filen är ingen PoLaris-konfiguration');
      }
    },
    /* Data */
    backup: async () => {
      let out,
        name = `polaris-backup-${u.iso(u.today())}`;
      if (st.encrypted()) {
        const pass = await ui.askPass('Krypterad säkerhetskopia', 'Lösenfras för filen', {
          repeat: true,
          note: 'Du behöver den för att öppna filen. Den kan vara samma som appens.'
        });
        if (!pass) return;
        const salt = PL.crypto.salt(),
          iter = PL.crypto.ITER;
        out = JSON.stringify({
          plappBackup: 2,
          enc: true,
          salt,
          iter,
          sealed: await PL.crypto.seal(await PL.crypto.key(pass, salt, iter), JSON.stringify(st.S))
        });
        name += '-krypterad';
      } else out = JSON.stringify({plappBackup: 2, enc: false, data: st.S});
      if (await ui.saveFile(`${name}.json`, out, 'application/json')) set('lastBackup', u.now(), 'Säkerhetskopia');
    },
    backupCopy: async () => {
      if (
        st.encrypted() &&
        !(await ui.confirm('Texten blir okrypterad. Den som får tag på den kan läsa allt. Kopiera ändå?', 'Kopiera okrypterat', true))
      )
        return;
      if (
        await ui.copy(
          JSON.stringify({plappBackup: 2, enc: false, data: st.S}),
          'Kopierad utan kryptering. Klistra in i en fil på en säker plats.'
        )
      )
        set('lastBackup', u.now(), 'Säkerhetskopia');
    },
    restore: async () => {
      const b = await readBackup();
      if (!b) return;
      if (
        !(await ui.confirm(
          `Ersätta all data i appen med säkerhetskopian ${b.name}? Du kan ångra tills du stänger appen.`,
          'Återställ',
          true
        ))
      )
        return;
      await replaceAll(b.data, 'Återställde säkerhetskopia');
      ui.toast('Återställd', {undo: true});
    },
    /* Vid första starten eller när den sparade datan inte går att läsa */
    restoreFresh: async () => {
      const b = await readBackup();
      if (!b) return;
      if (st.locked && !(await ui.confirmWord('Det som finns låst på enheten ersätts av kopian och går inte att få tillbaka.', 'ERSÄTT')))
        return;
      try {
        await st.adopt(b.data);
      } catch (e) {
        ui.toast(e.message, {ms: 8000});
        return;
      }
      st.S.settings.onboarded = true;
      if (b.pass) await st.setPass(b.pass, 'Krypterad med säkerhetskopians lösenfras');
      PL.bus.emit('unlocked');
      st.touch();
      ui.applyLook();
      ui.go('hem');
      ui.render();
      ui.toast(
        b.pass
          ? 'Välkommen tillbaka. Samma lösenfras låser nu upp appen på den här enheten.'
          : 'Välkommen tillbaka. Din data är återställd.',
        {ms: 8000}
      );
    },
    snapRestore: async el => {
      const day = el.dataset.id;
      if (
        !(await ui.confirm(
          `Gå tillbaka till hur allt såg ut ${day.length > 10 ? `${u.fmtL(day.slice(0, 10))} klockan${day.slice(10, 16)}` : `i början av ${u.fmtL(day)}`}? Du kan ångra tills du stänger appen.`,
          'Gå tillbaka',
          true
        ))
      )
        return;
      const s = await st.readSnapshot(day);
      if (!s) {
        ui.toast('Punkten finns inte längre');
        return;
      }
      await replaceAll(s, `Gick tillbaka till ${day}`);
      ui.toast(`Återställd till ${u.fmtL(day.slice(0, 10))}`, {undo: true});
    },
    persist: async () => {
      const ok = await navigator.storage.persist();
      ui.toast(
        ok
          ? 'Webbläsaren rensar inte datan på egen hand'
          : 'Webbläsaren sa nej. Installera appen eller lägg till den som bokmärke och försök igen.',
        {ms: 6000}
      );
      ui.render();
    },
    clearAll: async () => {
      if (!(await ui.confirmWord('All data och alla återställningspunkter tas bort. Inställningar och mallar behålls.', 'RENSA'))) return;
      st.commit(
        'Rensade all data',
        S => {
          PL.COLLS.forEach(c => (S[c] = []));
          S.sample = false;
          S.history = [];
          S.snaps = {};
          S.ailog = [];
          S.feedback = [];
        },
        {full: true}
      );
      await st.dropSnapshots();
      ui.toast('Rensat. Välkommen på riktigt!', {undo: true});
    },
    selftest: async () => {
      await PL.loadTests();
      const out = [];
      for (const t of PL.tests) {
        const t0 = performance.now();
        try {
          await t.fn();
          out.push([t.name, true, '', performance.now() - t0]);
        } catch (e) {
          out.push([t.name, false, e.message, performance.now() - t0]);
        }
      }
      ui.state.testOut = out;
      ui.render();
      return out;
    },
    /* Till exempel när appen ska kontrolleras i en ny webbläsare: kör testerna och skicka resultatet */
    testCopy: () => {
      const out = ui.state.testOut || [],
        bad = out.filter(x => !x[1]);
      ui.copy(
        [
          `PoLaris ${PL.VERSION} i ${browserName()}`,
          `${out.length - bad.length} av ${out.length} tester godkända`,
          ...bad.map(x => `Fel: ${x[0]}: ${x[2]}`),
          ...support().map(([n, ok]) => `${ok ? 'Ja' : 'Nej'}: ${n}`)
        ].join('\n'),
        'Resultatet är kopierat'
      );
    },
    integrity: () => {
      const issues = [];
      const S = st.S;
      const ids = new Set(PL.COLLS.flatMap(c => S[c].map(o => o.id)));
      const dup = PL.COLLS.flatMap(c => S[c].map(o => o.id)).length - ids.size;
      if (dup) issues.push(`${dup} dubbla id`);
      S.tasks.forEach(t => {
        if (t.pid && !ids.has(t.pid)) issues.push(`Aktivitet "${t.title}" pekar på saknat projekt`);
        (t.deps || []).forEach(d => {
          if (!ids.has(d)) issues.push(`Aktivitet "${t.title}" beror på saknad aktivitet`);
        });
      });
      ui.dialog({
        title: 'Integritetskontroll',
        body: issues.length
          ? `<div class="warnbox">${issues.length} problem</div>${issues
              .slice(0, 50)
              .map(i => `<div class="small">• ${esc(i)}</div>`)
              .join('')}
            <p class="small mut">Klicka Laga för att ta bort trasiga kopplingar.</p>`
          : `<p class="okc">Databasen är hel. ${ids.size} objekt kontrollerade.</p>`,
        buttons: [
          ...(issues.length
            ? [
                {
                  label: 'Laga',
                  pri: 1,
                  act: () =>
                    st.commit('Lagade databasen', S2 =>
                      S2.tasks.forEach(t => {
                        if (t.pid && !ids.has(t.pid)) t.pid = '';
                        t.deps = (t.deps || []).filter(d => ids.has(d));
                      })
                    )
                }
              ]
            : []),
          {label: 'Stäng'}
        ]
      });
      return issues;
    },
    feedback: () => {
      const v = (PL.views[ui.state.view] || {}).title || ui.state.view;
      ui.dialog({
        title: 'Det här var krångligt',
        body: `<p class="small mut">Vad försökte du göra i vyn "${esc(v)}"? Sparas bara lokalt. Du kan exportera all feedback under Diagnostik.</p>
          <textarea id="fbT"></textarea>`,
        buttons: [
          {label: 'Avbryt'},
          {
            label: 'Spara',
            pri: 1,
            act: () => {
              const t = $('#fbT').value.trim();
              if (!t) return false;
              st.commit('Feedback', S => S.feedback.unshift({ts: u.now(), view: ui.state.view, text: t}), {silent: true, norender: true});
              ui.toast('Tack! Sparat lokalt.');
            }
          }
        ]
      });
    },
    fbExport: () =>
      ui.copy(st.S.feedback.map(f => `${u.fmtTs(f.ts)} [${f.view}] ${f.text}`).join('\n') || 'Ingen feedback', 'Feedback kopierad'),
    fbClear: () => st.commit('Rensade feedback', S => (S.feedback = []))
  });
  const phaseBlock = (p, i) =>
    `<fieldset class="panel mdPh" style="margin:0 0 8px">
      <legend>Fas ${i + 1}</legend><label>Namn<input class="pN" value="${esc(p.name)}"></label><label>Grindkontroller
      <textarea class="pC">${esc(p.checks.join('\n'))}</textarea></label><label>Aktiviteter vid start
      <textarea class="pT">${esc((p.tasks || []).map(t => [t.title, t.type, t.effort, t.offset].join(' | ')).join('\n'))}</textarea></label></fieldset>`;
  /* Läser en säkerhetskopia från fil. Returnerar {name, data, pass} eller null. */
  const readBackup = async () => {
    const f = await ui.pickFile('.json,application/json');
    if (!f) return null;
    let j;
    try {
      j = JSON.parse(f.text);
    } catch (e) {
      ui.toast('Filen kunde inte läsas');
      return null;
    }
    if (j && j.plappConfig) {
      ui.toast('Det är en konfigurationsfil. Öppna den under Inställningar → Arbetsytor och profiler.', {ms: 7000});
      return null;
    }
    if (!j || typeof j !== 'object') j = {};
    let data = j.data || (j.projects ? j : null),
      pass = '';
    if (j.enc) {
      pass = await ui.askPass('Lås upp säkerhetskopian', 'Lösenfras för filen');
      if (!pass) return null;
      try {
        data = JSON.parse(await PL.crypto.open(await PL.crypto.key(pass, j.salt, j.iter || PL.crypto.OLD_ITER), j.sealed));
      } catch (e) {
        ui.toast('Fel lösenfras');
        return null;
      }
    }
    if (!data || !Array.isArray(data.tasks)) {
      ui.toast('Det finns ingen PoLaris-data i filen');
      return null;
    }
    return {name: f.name, data: PL.cleanIds(data), pass};
  };
  const replaceAll = async (data, label) => {
    await st.keepPoint(); // går att gå tillbaka även efter att appen stängts
    st.commit(
      label,
      S => {
        const s = M.ensure(PL.migrate(data).s);
        Object.keys(S).forEach(k => delete S[k]);
        Object.assign(S, s);
      },
      {full: true}
    );
    ui.applyLook();
  };

  PL.act.lvlUp = () => set('level', 'avancerad', 'Avancerade funktioner på');
  PL.act.lvlNo = () => set('hiddenSuggest.level', true, 'Dolde förslag');

  const sel = (k, opts, v) =>
    `<select data-ch="setS" data-k="${k}">${opts.map(([a, b]) => `<option value="${a}"${String(a) === String(v) ? ' selected' : ''}>${esc(b)}</option>`).join('')}</select>`;
  const STABS = [
    ['allmant', 'Allmänt'],
    ['utseende', 'Utseende'],
    ['moduler', 'Moduler'],
    ['ytor', 'Arbetsytor och profiler'],
    ['modeller', 'Modeller och mallar'],
    ['falt', 'Fält, typer och checklistor'],
    ['regler', 'Regler']
  ];
  const settingsView = () => {
    const S = st.S,
      s = S.settings;
    const tab = ui.state.tab.set || 'allmant';
    const T = {
      allmant: () =>
        `<section class="panel form"><label>Ditt namn<input data-ch="setS" data-k="me" value="${esc(s.me)}"></label><label>Fokustid per dag (h)<input inputmode="decimal" data-min="1" data-max="12" data-num="1" data-ch="setS" data-k="cap" value="${u.numText(s.cap)}"></label><label>Buffert (% av dagen)<input inputmode="decimal" data-min="0" data-max="50" data-num="1" data-ch="setS" data-k="buffer" value="${s.buffer}"></label><label>Gräns för pågående samtidigt<input inputmode="decimal" data-min="1" data-max="20" data-num="1" data-ch="setS" data-k="wip" value="${s.wip}"></label><label>Påminn när bollen legat hos annan i (dagar)<input inputmode="decimal" data-min="1" data-max="30" data-num="1" data-ch="setS" data-k="waitDays" value="${s.waitDays}"></label><label>Påminn om säkerhetskopia efter (dagar)<input inputmode="decimal" data-min="1" data-max="60" data-num="1" data-ch="setS" data-k="backupDays" value="${s.backupDays}"></label><label>Snabbspårsblock per dag (minuter)<input inputmode="decimal" data-min="0" data-max="180" data-num="1" data-ch="fastMin" value="${Math.round((s.fastBlock || 0.5) * 60)}"></label>${['akut', 'idag', 'planera', 'delegera', 'snabb'].map(k => `<label>Omvärdera ${{akut: 'Akut', idag: 'Idag', planera: 'Planera', delegera: 'Delegera', snabb: 'Snabbspår'}[k]} efter (arbetsdagar)<input inputmode="decimal" data-min="1" data-max="60" data-num="1" data-ch="setS" data-k="review.${k}" value="${(s.review || {})[k]}"></label>`).join('')}<label>Startvy${sel(
          'start',
          ui.NAV.flatMap(g => g[1])
            .filter(ui.visible)
            .map(k => [k, PL.views[k].title]),
          s.start
        )}</label><label class="row" style="color:var(--ink)"><input type="checkbox" data-ch="setS" data-k="calibrate"${s.calibrate !== false ? ' checked' : ''}>Fråga hur lång tid saker tog och kalibrera planeringen</label><label class="row" style="color:var(--ink)"><input type="checkbox" data-ch="setS" data-k="hold"${s.hold !== false ? ' checked' : ''}>Lägg nya uppgifter i magasinet när veckan är full</label><label class="row" style="color:var(--ink)"><input type="checkbox" data-ch="setS" data-k="holidays"${s.holidays !== false ? ' checked' : ''}>Svenska helgdagar och aftnar är lediga i planeringen</label><label class="row" style="color:var(--ink)"><input type="checkbox" data-ch="setS" data-k="captureDirect"${s.captureDirect ? ' checked' : ''}>Snabbinmatning med #projekt eller datum går direkt till aktiviteter</label></section>
          <section class="panel">
          <h2>Prioritering</h2>
          <p class="small mut">Hur mycket varje faktor väger när PoLaris rangordnar dina aktiviteter.</p>${[
            ['value', 'Nytta/effekt'],
            ['urgency', 'Brådska'],
            ['quick', 'Snabba vinster'],
            ['block', 'Andra väntar på den']
          ]
            .map(
              ([k, l]) =>
                `<label style="display:block;margin:10px 0">${l}: <b id="wv${k}">${s.w[k]}</b><input type="range" min="0" max="5" data-ch="setS" data-k="w.${k}" data-out="#wv${k}" data-r="0" value="${s.w[k]}"></label>`
            )
            .join('')}</section>`,
      utseende: () =>
        `<section class="panel form"><label>Tema${sel(
          'theme',
          [
            ['dark', 'Mörkt (standard)'],
            ['light', 'Ljust'],
            ['auto', 'Följ systemet'],
            ['hc', 'Hög kontrast']
          ],
          s.theme
        )}</label><label>Täthet${sel(
          'density',
          [
            ['air', 'Luftigt'],
            ['std', 'Standard'],
            ['compact', 'Kompakt']
          ],
          s.density
        )}</label><label class="row" style="color:var(--ink)"><input type="checkbox" data-ch="setS" data-k="big"${s.big ? ' checked' : ''}>Större text</label><label class="row" style="color:var(--ink)"><input type="checkbox" data-ch="setS" data-k="motion"${s.motion !== false ? ' checked' : ''}>Animationer</label><label class="row" style="color:var(--ink)"><input type="checkbox" data-ch="setS" data-k="side"${s.side ? ' checked' : ''}>Sidopanel med påminnelser på stora skärmar</label><label>Funktionsnivå${sel(
          'level',
          [
            ['grund', 'Grund – det viktigaste'],
            ['avancerad', 'Avancerad – allt']
          ],
          s.level
        )}</label></section>
        <section class="panel">
          <h2>Visa direkt i menyn</h2>
          <p class="small mut">Resten ligger under Fler.</p>
          <div class="chk pins">${ui.NAV.flatMap(g => g[1])
            .filter(ui.visible)
            .map(
              k =>
                `<label><input type="checkbox" data-ch="pinToggle" data-k="${k}"${(s.pins || ui.PINS).includes(k) ? ' checked' : ''}${k === 'hem' ? ' disabled' : ''}>${esc(PL.views[k].title)}</label>`
            )
            .join('')}</div></section>`,
      moduler: () =>
        `<section class="panel">
          <p class="small mut">Slå av det du inte använder. Säkerhet, lagring och inställningar kan inte stängas av.</p>${Object.values(
            PL.mods
          )
            .filter(m => !['start', 'system'].includes(m.id))
            .map(m => {
              const last = S.metrics.used[m.id];
              return `<div class="item"><input type="checkbox" data-ch="modToggle" data-m="${m.id}"${s.modules[m.id] !== false ? ' checked' : ''} aria-label="${esc(m.name)}"><span><b>${esc(m.name)}</b>${m.level === 'avancerad' ? ' <span class="chip">avancerad</span>' : ''}</span><span class="small mut">${last ? `använd ${u.rel(last)}` : 'aldrig använd'}</span></div>`;
            })
            .join('')}</section>`,
      ytor: () =>
        `<div class="g2">
          <section class="panel">
          <div class="row sp">
          <h2>Arbetsytor</h2><button class="sm" data-a="wsNew">+ Ny</button></div>${S.config.workspaces.map(w => `<div class="item"><span>${w.id === s.ws ? `<span class="okc">${icon('check', 16)}<span class="sr">Används nu</span></span>` : ''}</span><span>${esc(w.name)} <span class="small mut">${w.widgets.length} widgets</span></span><span class="row nw"><button class="sm" data-a="wsRen" data-id="${w.id}">Byt namn</button><button class="sm danger" data-a="wsRm" data-id="${w.id}" aria-label="Ta bort">${icon('close', 14)}</button></span></div>`).join('')}
          <p class="small mut">Anpassa widgets med knappen Anpassa på Hem: dra och släpp eller använd pilarna.</p></section>
          <section class="panel">
          <div class="row sp">
          <h2>Profiler</h2><button class="sm" data-a="profSave">Spara nuvarande</button></div>${S.config.profiles.map(p => `<div class="item"><span></span><span>${esc(p.name)}</span><span class="row nw"><button class="sm pri" data-a="profApply" data-id="${p.id}">Använd</button><button class="sm danger" data-a="profRm" data-id="${p.id}" aria-label="Ta bort">${icon('close', 14)}</button></span></div>`).join('')}</section></div>
          <section class="panel">
          <h2>Dela konfiguration med kollegor</h2>
          <p class="small mut">Modeller, mallar, regler, fält, checklistor, arbetsytor och profiler. Ingen data följer med.</p>
          <div class="row"><button data-a="cfgExport">Exportera konfiguration</button><button data-a="cfgImport">Importera konfiguration</button></div></section>`,
      modeller: () =>
        `<div class="g2">
          <section class="panel">
          <div class="row sp">
          <h2>Projektmodeller</h2><button class="sm" data-a="modelEdit" data-id="">+ Ny</button></div>${S.config.models.map(m => `<div class="item"><span></span><button class="t" data-a="modelEdit" data-id="${m.id}">${esc(m.name)}</button><span></span><span class="meta">${m.phases.map(p => esc(p.name)).join(' → ')}</span></div>`).join('')}</section>
          <section class="panel">
          <div class="row sp">
          <h2>Projektmallar</h2><button class="sm" data-a="tplEdit" data-id="">+ Ny</button></div>${S.config.templates.map(t => `<div class="item"><span></span><button class="t" data-a="tplEdit" data-id="${t.id}">${esc(t.name)}</button><span></span><span class="meta">${u.n(t.deliverables.length, 'leverans', 'leveranser')} · ${u.n(t.tasks.length, 'aktivitet', 'aktiviteter')}</span></div>`).join('')}</section></div>
          <section class="panel">
          <h2>Rapportmallar per mottagare</h2>${Object.entries(S.config.reportTpl)
            .map(([k, v]) => `<div class="small"><b>${esc(k)}:</b> ${esc(v.tone)} · ${v.sections.join(', ')}</div>`)
            .join('')}</section>`,
      falt: () => {
        const types = Object.entries(M.T).map(([k, t]) => [k, t.label]);
        return `<div class="g2">
          <section class="panel">
          <h2>Egna fält</h2>${Object.entries(S.config.fields)
            .flatMap(([tk, fs]) =>
              fs.map(
                f =>
                  `<div class="item"><span></span><span>${esc(M.T[tk].label)}: <b>${esc(f.l)}</b> <span class="small mut">${esc(f.t)}</span></span><button class="sm danger" data-a="fieldRm" data-id="${tk}|${f.k}" aria-label="Ta bort">${icon('close', 14)}</button></div>`
              )
            )
            .join('')}
          <div class="form" style="margin-top:10px"><label>Objekttyp
          <select id="cfT">${types.map(([k, l]) => `<option value="${k}">${esc(l)}</option>`).join('')}</select></label><label>Fältnamn<input id="cfL"></label><label>Sort
          <select id="cfK"><option value="text">Text</option><option value="num">Tal</option><option value="date">Datum</option><option value="bool">Ja/nej</option><option value="sel">Val</option><option value="area">Lång text</option></select></label><label>Val (en per rad, för Sort = Val)
          <textarea id="cfO" style="min-height:60px"></textarea></label></div><button class="sm" data-a="fieldAdd" style="margin-top:8px">+ Lägg till fält</button></section>
          <section class="panel">
          <h2>Namn på statusar</h2>
          <div class="form">${M.TSTAT.map(([k, l]) => `<label>${esc(l)}<input data-ch="labelSet" data-k="${k}" value="${esc(M.slabel(k))}"></label>`).join('')}</div></section>
          <section class="panel">
          <h2>Aktivitetstyper</h2>
          <textarea id="tyT">${esc(S.config.types.join('\n'))}</textarea><button class="sm" data-a="typesSave" style="margin-top:8px">Spara</button></section></div>
          <section class="panel">
          <h2>Checklistor för kritiska moment</h2>${Object.entries(S.config.checklists)
            .map(
              ([k, c]) =>
                `<div class="item"><span></span><span>${esc(c.name)} <span class="small mut">${c.items.length} punkter</span></span><span class="row nw"><button class="sm" data-a="clRun" data-id="${k}">Kör</button><button class="sm" data-a="clEdit" data-id="${k}">Redigera</button></span></div>`
            )
            .join('')}</section>`;
      },
      regler: () => {
        const colls = [
          ['tasks', 'Aktivitet'],
          ['changes', 'Ändring'],
          ['deliverables', 'Leverans'],
          ['projects', 'Projekt']
        ];
        return `<section class="panel">
          <div class="row sp">
          <h2>Regler utan kod</h2><button class="sm" data-a="ruleAdd">+ Ny regel</button></div>
          <p class="small mut">När ett fält får ett visst värde skapas en aktivitet automatiskt. {title} eller {name} ersätts med objektets namn.</p>${S.config.rules
            .map(
              r => `<div class="panel" style="margin-top:8px">
                <div class="row"><input type="checkbox" data-ch="ruleSet" data-id="${r.id}|active"${r.active ? ' checked' : ''} aria-label="Aktiv"><span>När</span>
                <select data-ch="ruleSet" data-id="${r.id}|on">${colls.map(([a, b]) => `<option value="${a}"${a === r.on ? ' selected' : ''}>${b}</option>`).join('')}</select><input data-ch="ruleSet" data-id="${r.id}|field" value="${esc(r.field)}" style="width:110px" aria-label="Fält"><span>blir</span><input data-ch="ruleSet" data-id="${r.id}|to" value="${esc(r.to)}" style="width:130px" aria-label="Värde"><span>skapa aktivitet</span><input data-ch="ruleSet" data-id="${r.id}|title" value="${esc(r.title)}" style="flex:2;min-width:200px" aria-label="Titel"><span>om</span><input type="number" data-ch="ruleSet" data-id="${r.id}|offset" value="${r.offset || 1}" style="width:70px" aria-label="Arbetsdagar"><span>arbetsdagar</span><button class="sm danger" data-a="ruleRm" data-id="${r.id}" aria-label="Ta bort regel">${icon('close', 14)}</button></div></div>`
            )
            .join('')}
          <p class="small mut" style="margin-top:8px">Fält: status (aktivitet: todo, doing, wait, done; ändring: Godkänd, Genomförd; leverans: Levererad), phase för projekt.</p></section>`;
      }
    };
    return `<h1 class="sec">Inställningar</h1>
      <div class="tabs">${STABS.map(([k, l]) => `<button class="${k === tab ? 'on' : ''}" data-a="tab" data-k="set" data-v="${k}">${l}</button>`).join('')}</div>${T[tab]()}`;
  };
  let snapDays = [],
    persisted = null;
  const dataInfo = async () => {
    const days = await st.snapshots(),
      p = navigator.storage && navigator.storage.persisted ? await navigator.storage.persisted() : null;
    if (String(days) !== String(snapDays) || p !== persisted) {
      snapDays = days;
      persisted = p;
      if (ui.state.view === 'data') ui.render();
    }
  };
  const dataView = () => {
    const S = st.S,
      auto = PL.autoBackup,
      lb = S.settings.lastBackup;
    const n = PL.COLLS.reduce((a, c) => a + S[c].length, 0);
    const size = new Blob([JSON.stringify(S)]).size;
    return `<h1 class="sec">Data</h1>
      <div class="g2">
      <section class="panel">
      <h2>Säkerhetskopia</h2>
      <p>${lb ? `Senast ${u.fmtTs(lb)}` : '<span class="warnc">Ingen säkerhetskopia gjord ännu.</span>'}</p>
      <div class="row"><button class="pri" data-a="backup">Spara säkerhetskopia</button><button data-a="restore">Återställ från fil</button><button class="ghost" data-a="backupCopy">Kopiera som text</button></div>${
        auto.can()
          ? `<h3 style="margin-top:16px">Automatiskt</h3>${
              auto.handle
                ? `<p class="${auto.state === 'on' ? 'okc' : 'warnc'}">${auto.state === 'on' ? `${esc(auto.name)} hålls uppdaterad.` : `${esc(auto.name)} är pausad.`}${auto.last ? ` Senast ${u.fmtTs(auto.last)}.` : ''}</p><div class="row">${auto.state === 'on' ? '' : '<button class="pri" data-a="autoResume">Fortsätt</button>'}<button data-a="autoOff">Sluta</button></div>`
                : `<p class="small mut">Välj en fil en gång, till exempel i din hemkatalog. PoLaris håller den uppdaterad.${st.encrypted() ? '' : ' Filen blir okrypterad tills du har en lösenfras.'}</p><button data-a="autoPick">Välj fil</button>`
            }`
          : ''
      }</section>
      <section class="panel">
      <h2>Innehåll</h2>
      <p>${n} objekt, ${u.num(size / 1024)} kB. Lagring: ${{idb: 'IndexedDB i webbläsaren', ls: 'localStorage (reserv)', mem: '<span class="late">bara minnet, sparas inte</span>'}[PL.db.mode()]}.</p>
      <p class="small mut">Schema v${S.schema}. All data finns bara på den här enheten.</p>${persisted === false ? '<p class="small warnc">Webbläsaren kan rensa datan om enheten får ont om plats.</p>' : persisted ? '<p class="small okc">Webbläsaren rensar inte datan på egen hand.</p>' : ''}
      <div class="row">${persisted === false ? '<button data-a="persist">Skydda mot rensning</button>' : ''}<button data-a="excelExport">Aktiviteter till Excel</button><button data-a="diariumExport">Till diarium</button></div></section>
      <section class="panel">
      <h2>Återställningspunkter</h2>
      <p class="small mut">Skapas varje dag och innan du ersätter all data. De ligger på den här enheten och ersätter inte en säkerhetskopia.</p>${snapDays.map(d => `<div class="item"><span></span><span>${u.fmtL(d.slice(0, 10))}${esc(d.slice(10, 16))}</span><button class="sm" data-a="snapRestore" data-id="${d}">Gå tillbaka hit</button></div>`).join('') || ui.empty('Inga ännu.')}</section>
      <section class="panel">
      <h2>Flytta till en annan enhet eller adress</h2>
      <p class="small mut">Datan följer inte med när du byter webbläsare, dator eller adress. Spara en säkerhetskopia här, öppna PoLaris på det nya stället och välj ”Jag har en säkerhetskopia” på startsidan.</p></section>
      <section class="panel">
      <h2>Börja om</h2>
      <div class="row"><button class="danger" data-a="clearAll">Rensa all data</button></div></section></div>`;
  };
  const secView = () => {
    const enc = st.encrypted(),
      S = st.S;
    return `<h1 class="sec">Säkerhet</h1>
      <div class="g2">
      <section class="panel">
      <h2>Kryptering</h2>${
        enc
          ? `<p class="okc">Datan är krypterad med AES-256-GCM. Nyckeln tas fram ur din lösenfras med PBKDF2 (${u.num(PL.crypto.ITER)} varv) och finns bara i minnet medan appen är upplåst.</p><label>Lås automatiskt efter (minuter utan aktivitet)<input inputmode="decimal" data-min="1" data-max="240" data-num="1" data-ch="setS" data-k="autolock" value="${S.settings.autolock}"></label>
            <div class="row" style="margin-top:8px"><button data-a="lockNow">Lås nu</button><button class="danger" data-a="passOff">Stäng av kryptering</button></div>
            <h3 style="margin-top:14px">Byt lösenfras</h3>`
          : '<p class="warnc">Datan är inte krypterad.</p>'
      }
      <div class="form"><label>Ny lösenfras, minst 10 tecken<input type="password" id="psA" autocomplete="new-password"></label><label>Upprepa<input type="password" id="psB" autocomplete="new-password"></label></div><button class="pri" data-a="passSet" style="margin-top:8px">${enc ? 'Byt lösenfras' : 'Kryptera'}</button>
      <p class="small mut" style="margin-top:8px">Glömd lösenfras går inte att återställa. Gör säkerhetskopior.</p></section>
      <section class="panel">
      <h2>Klassning och sekretess</h2>
      <p class="small">Varje objekt kan klassas som Öppen, Intern eller Känslig, och beslut och anteckningar kan sekretessmarkeras.</p>
      <ul class="small">
      <li>Känsligt skickas bara till en lokal AI-modell.</li>
      <li>Sekretessmarkerat skickas aldrig till AI.</li>
      <li>Känsligt och sekretessmarkerat utelämnas ur Power Automate-exporten.</li>
      <li>Arbetsmaterial skiljs från upprättade handlingar inför diarieföring.</li></ul></section>
      <section class="panel">
      <h2>Anslutningar ut från appen</h2>
      <p class="small mut">PoLaris gör inga anrop ut om du inte själv slår på dem. Säkerhetsregeln i appen tillåter bara dessa mål:</p>
      <ul class="small">
      <li>Microsoft Graph och inloggning: ${S.settings.graph.on ? '<b>på</b>' : 'av'}</li>
      <li>Azure OpenAI: ${S.settings.ai.provider === 'azure' ? '<b>vald</b>' : 'av'}</li>
      <li>Lokal modell (localhost): ${S.settings.ai.provider === 'ollama' ? '<b>vald</b>' : 'av'}</li></ul></section>
      <section class="panel">
      <h2>Hotmodell</h2>
      <table class="stack">
      <thead>
      <tr>
      <th>Hot</th>
      <th>Skydd</th></tr></thead>
      <tbody>${[
        ['Datorn blir stulen', 'Kryptering med lösenfras, autolås, ingen nyckel på disk'],
        ['Delad dator', 'Autolås, lås-knapp, lösenfras krävs vid start'],
        ['Känsligt hamnar hos fel mottagare', 'Känsligt utelämnas ur AI-underlag och exporter, och allt visas innan det skickas'],
        ['Personuppgifter sparas i onödan', 'Rättslig grund, gallring vid avslut, varning för personnummer, registerutdrag'],
        ['Datan försvinner', 'Återställningspunkter, krypterade säkerhetskopior, ångra, och två flikar kan inte skriva över varandra'],
        ['Andra sidor på samma webbadress', 'Kryptering. Sidor som delar adress kan annars läsa varandras lagring'],
        [
          'Skadlig kod i delade filer',
          'Bara appens egna skript får köras, okända anslutningar stoppas, importerade filer tvättas och visas som text'
        ]
      ]
        .map(([a, b]) => `<tr><td data-l="Hot">${a}</td><td data-l="Skydd">${b}</td></tr>`)
        .join('')}</tbody></table></section></div>`;
  };
  const browserName = () => {
    const brand = ((navigator.userAgentData || {}).brands || []).find(b => /Edge|Chrome|Opera|Brave/.test(b.brand)),
      old = navigator.userAgent.match(/(Edg|Firefox|Chrome|Version)\/(\d+)/) || ['', 'okänd webbläsare', ''];
    return brand ? `${brand.brand} ${brand.version}` : `${{Edg: 'Microsoft Edge', Version: 'Safari'}[old[1]] || old[1]} ${old[2]}`;
  };
  const support = () => [
    ['Sparar i IndexedDB', PL.db.mode() === 'idb'],
    ['Kryptering', !!(window.crypto && crypto.subtle)],
    ['Flera flikar samtidigt', 'BroadcastChannel' in window],
    ['Fungerar utan nät', 'serviceWorker' in navigator && location.protocol === 'https:'],
    ['Automatisk säkerhetskopia till fil', PL.autoBackup.can()],
    ['Ljust och mörkt utseende', !!window.CSS && CSS.supports('color', 'light-dark(#fff, #000)')]
  ];
  const diagView = () => {
    const S = st.S,
      pf = S.metrics.perf;
    const g = u.groupBy(S.metrics.goals, x => x.name);
    const out = ui.state.testOut;
    return `<h1 class="sec">Diagnostik</h1>
      <div class="g2">
      <section class="panel">
      <h2>Självtest</h2>
      <p class="small mut">${esc(browserName())}</p><div class="row"><button class="pri" data-a="selftest">Kör självtest</button>${out ? '<button data-a="testCopy">Kopiera resultat</button>' : ''}<button data-a="integrity">Integritetskontroll</button></div>
      <details class="why"><summary>Vad webbläsaren klarar</summary>${support()
        .map(([n, ok]) => `<div class="small ${ok ? 'okc' : 'mut'}">${icon(ok ? 'check' : 'close', 14)} ${n}</div>`)
        .join(
          ''
        )}</details>${out ? `<p style="margin-top:10px"><b>${out.filter(x => x[1]).length} av ${out.length} godkända</b></p>${out.map(([n, ok, e, ms]) => `<div class="small ${ok ? 'okc' : 'late'}">${icon(ok ? 'check' : 'close', 14)} ${esc(n)} <span class="mut">${u.num(ms, 1)} ms</span>${e ? `: ${esc(e)}` : ''}</div>`).join('')}` : ''}</section>
      <section class="panel">
      <h2>Prestanda</h2>
      <p class="small mut">Budget: varje vy ska ritas på under 50 ms.</p>${Object.entries(pf)
        .sort((a, b) => b[1] - a[1])
        .map(([v, ms]) => ui.hbar((PL.views[v] || {}).title || v, ms, 50, `${u.num(ms, 1)} ms`, 1))
        .join('')}
      <p class="small mut">Start: ${u.num(PL.bootMs || 0, 0)} ms (mål under 1 000 ms).</p></section>
      <section class="panel">
      <h2>Användning (bara lokalt)</h2>
      <p class="small mut">Antal klick fram till vanliga mål. Färre är bättre.</p>${
        Object.entries(g)
          .map(
            ([n, list]) =>
              `<div class="small">${esc(n)}: ${u.num(u.median(list.map(x => x.clicks)), 1)} klick i median (${list.length} gånger)</div>`
          )
          .join('') || ui.empty('Inga mätpunkter än.')
      }</section>
      <section class="panel">
      <div class="row sp">
      <h2>Feedback</h2><span class="row"><button class="sm" data-a="fbExport">Kopiera</button><button class="sm" data-a="fbClear">Rensa</button></span></div>${S.feedback.map(f => `<div class="small">${u.fmtTs(f.ts)} · ${esc(f.view)}: ${esc(f.text)}</div>`).join('') || ui.empty('Ingen feedback ännu. Lämna den under Mer eller med Ctrl+K.')}</section></div>
      <section class="panel">
      <h2>Historik</h2>${S.history
        .slice(0, 60)
        .map(h => `<div class="small"><span class="mut">${u.fmtTs(h.ts)}</span> ${esc(h.text)}</div>`)
        .join('')}</section>`;
  };
  const menuView = () =>
    `<h1 class="sec">Mer</h1>${[...ui.NAV, ['Inställningar', ui.SYSTEM]]
      .map(([label, views]) => {
        const vs = views.filter(ui.visible);
        return vs.length
          ? `<section class="menu">
            <h2>${label}</h2>
            <div class="menugrid">${vs.map(v => `<a href="#${v}">${icon(PL.views[v].icon, 22)}<span>${esc(PL.views[v].title)}</span></a>`).join('')}</div></section>`
          : '';
      })
      .join('')}
      <div class="row"><button data-a="undo"${st.canUndo() ? '' : ' disabled'}>${icon('undo', 18)}Ångra</button><button data-a="focusMode">${icon('focus', 18)}Fokusläge</button><button data-a="help">${icon('question', 18)}Hjälp</button><button data-a="feedback">${icon('feedback', 18)}Lämna feedback</button></div>
      <p class="small mut" style="margin-top:14px">PoLaris ${PL.VERSION}</p>`;

  PL.module({
    id: 'system',
    name: 'System',
    level: 'grund',
    views: {
      installningar: {title: 'Inställningar', nav: 'Allmänt', icon: 'settings', render: settingsView},
      data: {title: 'Data', icon: 'data', render: dataView, after: dataInfo},
      sakerhet: {title: 'Säkerhet', icon: 'shield', render: secView},
      diagnostik: {title: 'Diagnostik', icon: 'pulse', render: diagView},
      meny: {title: 'Mer', icon: 'menu', render: menuView}
    },
    cmds: [
      {name: 'Inställningar', key: 'G S', run: () => ui.go('installningar')},
      {name: 'Spara säkerhetskopia', run: () => PL.act.backup()},
      {name: 'Säkerhet och kryptering', run: () => ui.go('sakerhet')},
      {name: 'Lås appen', run: () => PL.act.lockNow(), when: () => st.encrypted()},
      {
        name: 'Kör självtest',
        run: () => {
          ui.go('diagnostik');
          PL.act.selftest();
        }
      },
      {
        name: 'Byt till mörkt tema',
        run: () => {
          set('theme', 'dark');
          ui.applyLook();
        }
      },
      {
        name: 'Byt till ljust tema',
        run: () => {
          set('theme', 'light');
          ui.applyLook();
        }
      },
      {
        name: 'Hög kontrast',
        run: () => {
          set('theme', 'hc');
          ui.applyLook();
        }
      },
      {name: 'Kortkommandon', key: '?', run: () => PL.act.help()},
      {name: 'Lämna feedback', run: () => PL.act.feedback()}
    ]
  });
})();

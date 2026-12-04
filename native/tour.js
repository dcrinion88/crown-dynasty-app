/* SCREEN-TOUR. A test aid, never part of a build that goes to Apple (upload.sh refuses a page that holds it).
   Added to the page only when the workflow is run with "tour" ticked. Inside the app on a simulator it starts a game,
   walks through the main screens, and after each one writes a line to Library/tour/step.txt; the build machine sees the
   line, takes a picture of the simulator's screen and answers in Library/tour/ack.txt, and the tour goes on.
   It runs twice: upright, then (after asking for the device to be turned) sideways. */
(function () {
  const C = window.Capacitor;
  if (!(C && C.isNativePlatform && C.isNativePlatform())) return;
  const sleep = ms => new Promise(r => setTimeout(r, ms));
  const FULL = !window.TOUR_SHORT;   // TOUR=short keeps the main dozen screens of each pass, for a machine where a picture takes a minute
  const call = (plugin, m, o) => { const pl = C.Plugins && C.Plugins[plugin]; return Promise.race([new Promise(res => res(pl && typeof pl[m] === 'function' ? pl[m](o) : C.nativePromise(plugin, m, o))), new Promise((res, rej) => setTimeout(() => rej(new Error(plugin + '.' + m + ' did not answer')), 8000))]); };
  const fs = (m, o) => call('Filesystem', m, Object.assign({ directory: 'LIBRARY' }, o));
  const LS = { get: (k, d) => { try { const v = localStorage.getItem(k); return v == null ? d : v; } catch (e) { return d; } }, set: (k, v) => { try { localStorage.setItem(k, v); } catch (e) { } } };
  // where the tour has got to is kept in a file, not in the page's own storage, which the game's saves can fill
  let pass = 1, n = 0, log = [];
  // (written until it reads back the same: a slow simulator can let one write go unanswered)
  async function keep() {
    const data = JSON.stringify({ pass, n, log });
    for (let i = 0; i < 6; i++) { try { await fs('writeFile', { path: 'tour/state.txt', data, encoding: 'utf8', recursive: true }); const r = await fs('readFile', { path: 'tour/state.txt', encoding: 'utf8' }); if (String(r.data) === data) return true; } catch (e) { note('state file, try ' + (i + 1) + ': ' + e.message); } await sleep(1500); }
    return false;
  }
  const notes = []; const note = s => { notes.push(String(s).slice(0, 300)); try { console.log('[tour] ' + s); } catch (e) { } };
  window.addEventListener('error', e => note('page error: ' + (e.message || e) + ' @' + (e.lineno || '')));
  window.addEventListener('unhandledrejection', e => note('unhandled: ' + ((e.reason && e.reason.message) || e.reason)));
  const q = sel => document.querySelector(sel);
  const shown = el => !!el && (el.offsetParent !== null || getComputedStyle(el).position === 'fixed');
  const tap = sel => { const el = [...document.querySelectorAll(sel)].find(shown); if (!el) { note('nothing to tap: ' + sel); return false; } el.click(); return true; };
  // what sticks out of the screen, if anything (the same measure as tests/tablet.py)
  function measure() {
    const bad = [], vw = innerWidth, vh = innerHeight;
    for (const el of document.querySelectorAll('button, .btn, [data-act], [data-sact], .chip, h1, h2, .dlg, #sheet, #orderBar, #siegeView, #cityView, #tactic, #nav, #top')) {
      if (!shown(el)) continue; const r = el.getBoundingClientRect(); if (r.width < 1 || r.height < 1) continue;
      if (r.right > vw + 1 || r.left < -1) { let p = el.parentElement, scroll = false; while (p) { const o = getComputedStyle(p).overflowX; if ((o === 'auto' || o === 'scroll') && p.scrollWidth > p.clientWidth) { scroll = true; break; } p = p.parentElement; } if (!scroll) bad.push((el.id || el.className || el.tagName).toString().slice(0, 30) + ' ' + Math.round(r.left) + '..' + Math.round(r.right)); }
    }
    if (document.documentElement.scrollWidth > vw) bad.push('page wider than the screen: ' + document.documentElement.scrollWidth);
    for (const id of ['top', 'nav']) { const el = q('#' + id); if (shown(el)) { const r = el.getBoundingClientRect(); if (r.bottom > vh + 1 || r.top < -1) bad.push('#' + id + ' off the screen: ' + Math.round(r.top) + '..' + Math.round(r.bottom) + ' of ' + vh); } }
    return bad.slice(0, 8);
  }
  function insets() { const d = document.createElement('div'); d.style.cssText = 'position:fixed;visibility:hidden;padding:env(safe-area-inset-top) env(safe-area-inset-right) env(safe-area-inset-bottom) env(safe-area-inset-left)'; document.body.appendChild(d); const s = getComputedStyle(d); const v = [s.paddingTop, s.paddingRight, s.paddingBottom, s.paddingLeft].map(x => Math.round(parseFloat(x) || 0)); d.remove(); return v; }
  // the clock is held for the whole tour: a still screen is one the simulator can keep up with, and no letter arrives over a scene
  const hold = () => { try { if (typeof S !== 'undefined' && S && S.speed) { S.speed = 0; if (typeof updateTop === 'function') updateTop(); } } catch (e) { } };
  // a small number in the corner says which step a picture really shows (a slow simulator can hand over an old frame)
  const tag = document.createElement('div'); tag.style.cssText = 'position:fixed;right:3px;bottom:1px;z-index:99999;font:9px/1 monospace;color:#8a8f98;pointer-events:none';
  async function step(name, extra) {
    hold(); if (!tag.isConnected) document.body.appendChild(tag); tag.textContent = String(n + 1);
    await sleep(1500);
    const info = Object.assign({ n: n + 1, pass, name, w: innerWidth, h: innerHeight, out: name === 'turn' || name === 'done' ? [] : measure(), notes: notes.splice(0) }, extra || {});
    n++; log.push(info); await keep();
    let wrote = false; for (let i = 0; i < 4 && !wrote; i++) { try { await fs('writeFile', { path: 'tour/step.txt', data: JSON.stringify(info), encoding: 'utf8', recursive: true }); wrote = true; } catch (e) { note('step file: ' + e.message); await sleep(1500); } }
    if (!wrote) return;
    // the picture can take a minute on a slow machine: wait up to four minutes for the answer before going on
    for (let i = 0; i < 480; i++) { await sleep(500); try { const r = await fs('readFile', { path: 'tour/ack.txt', encoding: 'utf8' }); if (String(r.data).trim() === String(n)) return; } catch (e) { } }
    note('no answer from the build machine for step ' + n);
  }
  const close = () => { try { closeModal(); closeSheet(); if (svP != null) closeSiege(); if (cvP != null) closeCity(); q('#guide').hidden = true; clearSel(); } catch (e) { note('close: ' + e.message); } };
  async function scene(name, fn) { hold(); close(); try { await fn(); } catch (e) { note(name + ': ' + e.message); } await step(name); }
  // three years of ordinary life, then a war, a siege and a second army (as in tests/crawl.py)
  function warState() {
    modalOpen = false; closeModal(); S.queue = []; const me = ME(); me.gold = 5000; me.mp = 20000;
    for (let y = 0; y < 3; y++) for (let d = 0; d < 360; d++) { dailyTick(); while (S.queue.length) { const it = S.queue.shift(); const def = eventDef(it.key); if (def) { try { const ch = def.choices(it.data); ch[0][2](); } catch (e) { } } } S.pendingBattles = []; if (S.over) break; }
    me.gold = 5000; me.mp = 20000;
    const nb = neighbours(S.player).filter(x => !R(x).rebel && !treaty(S.player, x).ally).sort((a, b) => provsOf(a).length - provsOf(b).length)[0];
    if (nb && !atWar(S.player, nb)) startWar(S.player, nb, 'conquest'); S.queue = [];
    const a = Object.values(S.armies).filter(x => x.o === S.player)[0];
    if (a && nb) {
      a.must = 0; a.units.levy = (a.units.levy || 0) + 1500; a.path = [];
      // the nearest town of theirs first; a town with an enemy army standing in it gives no siege, so try the next
      const towns = provsOf(nb).slice().sort((x, y) => (SITES[y].adj.some(([z, , s]) => !s && S.prov[z].o === S.player) ? 1 : 0) - (SITES[x].adj.some(([z, , s]) => !s && S.prov[z].o === S.player) ? 1 : 0));
      for (const t of towns) { a.loc = t; a.siege = false; checkSiegeStart(a); if (S.prov[t].siege && a.siege) break; }
      if (!(S.prov[a.loc].siege && a.siege)) { a.loc = towns[0]; S.prov[a.loc].siege = newSiege(a.loc, S.player); a.siege = true; note('the siege was set by hand'); }
    }
    const b = newArmy(S.player, me.cap); b.units.spear = 400; b.units.archer = 200; b.must = 0;
    S.queue = []; S.letterQ = []; S.pendingBattles = []; S.speed = 0; modalOpen = false; closeModal(); staticDirty = true;
    return { nb, siegeAt: a ? a.loc : null, army1: a ? a.id : null, army2: b.id };
  }
  function battle() { const loc = ME().cap; const foe = Object.keys(S.realms).find(id => id !== S.player && R(id).alive && !R(id).rebel); const a = newArmy(S.player, loc); a.units = { archer: 600, spear: 900 }; a.must = 0; const e = newArmy(foe, loc); e.units = { spear: 1100, archer: 300 }; e.must = 0; S.queue = []; closeModal(); return openTactic({ loc, A: [a.id], B: [e.id] }); }
  async function turn() {
    await step('turn');   // the build machine turns the simulator when it sees this
    for (let i = 0; i < 32 && innerWidth <= innerHeight; i++) await sleep(250);
    if (innerWidth > innerHeight) return 'the simulator was turned';
    for (const o of ['landscape-primary', 'landscape']) {
      try { await call('ScreenOrientation', 'lock', { orientation: o }); } catch (e) { note('lock ' + o + ': ' + e.message); }
      for (let i = 0; i < 24 && innerWidth <= innerHeight; i++) await sleep(250);
      if (innerWidth > innerHeight) return 'the app asked to be shown sideways (' + o + ')';
    }
    return 'NOT TURNED';
  }
  async function run() {
    LS.set('crownTipsOff', '1');
    try { const r = await fs('readFile', { path: 'tour/state.txt', encoding: 'utf8' }); const st = JSON.parse(String(r.data)); pass = st.pass; n = st.n; log = st.log || []; } catch (e) { }
    for (let i = 0; i < 80 && !q('[data-sact=newGame]') && !q('[data-sact=region]'); i++) await sleep(250);
    await sleep(1500);
    let how = null;
    if (pass === 2) { how = await turn(); note('sideways: ' + how + ', now ' + innerWidth + 'x' + innerHeight); await sleep(1200); }
    await step('title', { ua: navigator.userAgent, dpr: devicePixelRatio, screen: [screen.width, screen.height], insets: insets(), how });
    if (q('[data-sact=newGame]')) { tap('[data-sact=newGame]'); await sleep(400); }
    await step('new game');
    tap('[data-sact=region][data-arg=british]'); tap('[data-sact=trait][data-arg=martial]'); tap('[data-sact=trait][data-arg=steward]'); if (FULL) await step('new game, chosen');
    tap('[data-sact=begin]'); await sleep(900); await step('the first letter');
    for (let i = 0; i < 12 && q('#modal .choice'); i++) { if (i === 1 && FULL) await step('the first council'); tap('#modal .choice'); await sleep(350); }
    await scene('the map', () => { });
    await scene('realm, goals', () => openSheet('realm', 'goals'));
    if (FULL) await scene('realm, research', () => openSheet('realm', 'research'));
    await scene('court', () => openSheet('court'));
    if (FULL) await scene('armies', () => openSheet('army'));
    if (FULL) await scene('diplomacy', () => openSheet('diplo'));
    if (FULL) await scene('rankings', () => openSheet('ranks'));
    await scene('save and settings', () => openSheet('menu'));
    if (FULL) await scene('report a problem', () => openSheet('problems'));
    await scene('a province', () => openSheet('prov', ME().cap));
    if (FULL) await scene('a foreign realm', () => openSheet('realmView', Object.keys(S.realms).find(id => id !== S.player && R(id).alive)));
    await scene('army orders', () => selectArmy(Object.values(S.armies).find(a => a.o === S.player).id));
    await scene('the city', () => openCity(ME().cap));
    if (FULL) await scene('the guide', () => openGuide());
    if (FULL) await scene('the story of the house', () => openSheet('story'));
    let ctx = {}; close(); try { ctx = warState(); } catch (e) { note('war: ' + e.message); }
    if (FULL) await scene('the map at war', () => { });
    if (ctx.siegeAt != null) { await scene('a siege', () => openSiege(ctx.siegeAt)); if (FULL) { await scene('the besieging army', () => selectArmy(ctx.army1)); await scene('a besieged town', () => openSheet('prov', ctx.siegeAt)); } } else note('no siege could be set up');
    if (ctx.nb && FULL) await scene('the enemy realm', () => openSheet('realmView', ctx.nb));
    if (FULL) await scene('realm, goals, year three', () => openSheet('realm', 'goals'));
    await scene('a battle, drawing up', () => battle());
    tap('[data-act=tvBegin]'); await sleep(900); if (FULL) await step('a battle, fighting');
    try { ACT.tvFinish(); } catch (e) { note('finish: ' + e.message); } await sleep(1800); await step('a battle, the result');
    tap('#tPanel button.btn.primary'); await sleep(500); close();
    if (FULL) await step('the map, afterwards');
    if (pass === 1) { pass = 2; if (!(await keep())) { note('the tour could not record that the upright pass is done'); await step('done'); return; } await sleep(300); location.reload(); return; }
    await step('done');
    try { await fs('writeFile', { path: 'tour/log.json', data: JSON.stringify(log), encoding: 'utf8', recursive: true }); } catch (e) { }
    n++; try { await fs('writeFile', { path: 'tour/step.txt', data: JSON.stringify({ n, pass, name: 'end', w: innerWidth, h: innerHeight, out: [], notes: [] }), encoding: 'utf8', recursive: true }); } catch (e) { }
  }
  const go = () => run().catch(e => note('tour stopped: ' + (e && e.stack || e)));
  if (document.readyState === 'complete') setTimeout(go, 800); else window.addEventListener('load', () => setTimeout(go, 800));
})();

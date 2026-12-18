/* MotoMesh site — the unit's screen, rebuilt as a live UI you can swipe and tap.
   Drawn in the unit's own 466 x 466 coordinate space and scaled to fit. */
(() => {
  'use strict';
  const host = document.querySelector('#unitDevice');
  if (!host) return;
  const glass = host.querySelector('.unit-glass');
  const RM = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const $ = (s, r = document) => r.querySelector(s);
  const $$ = (s, r = document) => [...r.querySelectorAll(s)];
  const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
  const SIZE = 466;

  // Three side pages you swipe between, and two panels that slide over any of them:
  // the riders pulled up from the bottom, the settings pulled down from the top.
  const NP = 3;
  const PAGES = [
    { id: 'talk', name: 'Talk', title: 'One button, sized for a glove',
      text: 'Hold to talk, or switch to hands-free and just speak. The screen always shows who has the floor and how many riders are in the mesh.',
      tries: ['Press and hold the big button', 'Switch to Hands-free, then tap to mute', 'Try talking while someone else is speaking'] },
    { id: 'map', name: 'Map', title: 'Navigation with your group on it',
      text: 'A heading-up map with your route, the next turn and every rider in the group. The map is stored on the unit, so it keeps moving with no signal.',
      tries: ['Pick a scene above to see each behaviour on its own', 'Hold the mic to talk without leaving the map', 'Long-press PIN to share a meeting point'] },
    { id: 'group', name: 'Group', title: 'Private or open, your call',
      text: 'Start a private group and let the others scan the code, or drop onto one of eight open channels for a public ride.',
      tries: ['Tap Host to let riders join', 'Pick an open channel with the arrows, then tap Use', 'Tap Join to look for a host'] },
    { id: 'riders', name: 'Riders', title: 'Swipe up: who is out there, and how far',
      text: 'From any screen, swipe up and the rider list slides over it. Each rider shows how their voice reaches you and the straight-line distance from you to them, worked out on your unit. Swipe down to put it away.',
      tries: ['Swipe up on the screen, then down to close', 'Watch the distances change as the group moves', 'Watch the highlight follow whoever is talking'] },
    { id: 'settings', name: 'Settings', title: 'Pull down: the few things worth changing',
      text: 'Like the shade on a phone, settings pull down over whatever you are looking at. Brightness, volume, talk through the unit or your phone, radio power and relay. No nested menus.',
      tries: ['Pull down on the screen, then tap Done', 'Leave Radio power on Auto and the unit uses only what it needs', 'Drag the brightness slider and watch the screen'] },
  ];

  // s = how far along the route a rider is from you, in metres (+ ahead, - behind)
  const RIDERS = [
    { n: 'Priya', via: 'direct', s: -260, w: 0.41, p: 0.3 },
    { n: 'Amit', via: 'direct', s: 640, w: 0.33, p: 1.7 },
    { n: 'Kiran', via: '1 relay', s: -900, w: 0.29, p: 2.9 },
    { n: 'Sam', via: '2 relays', s: 6900, w: 0.24, p: 4.1 },
    { n: 'Dev', via: '1 relay', s: -2100, w: 0.37, p: 5.2 },
    { n: 'Meera', via: 'direct', s: 1150, w: 0.45, p: 0.9 },
  ];
  // Where a rider is right now, relative to you (x = to your right, y = ahead).
  // Everyone is on the same route: ahead of you they follow it round the next turn,
  // behind you they are still on the road you just came down.
  const where = (r, t) => {
    const s = r.s * (1 + 0.12 * Math.sin(t * r.w + r.p)) + 30 * Math.sin(t * r.w * 1.7 + r.p * 2);
    if (s >= 0) return (SCN[M.mode].nav !== false && s > M.dist) ? { x: s - M.dist, y: M.dist } : { x: 0, y: s };
    const b = -s;
    return b <= M.since ? { x: 0, y: -b } : { x: b - M.since, y: -M.since };
  };
  // straight-line distance from you to that rider, however the voice gets there
  const fmt = (m) => m < 1000 ? Math.max(10, Math.round(m / 10) * 10) + ' m' : (m / 1000).toFixed(1) + ' km';
  const clock = () => (RM ? 0 : performance.now() / 1000);

  const S = { page: 0, sheet: null, mode: 'ptt', talking: false, muted: false, talker: null, route: 'unit',
              power: 'auto', relay: true, group: 'private', ch: 1, pick: 1, groupMsg: '', pin: false };

  const ico = {
    bt: '<svg viewBox="0 0 12 18" width="11" height="17"><path d="M2 5l8 8-4 4V1l4 4-8 8" fill="none" stroke="#8e98a3" stroke-width="1.6" stroke-linejoin="round"/></svg>',
    spk: '<svg viewBox="0 0 22 18" width="20" height="16"><path d="M1 6h4l5-5v16l-5-5H1z" fill="currentColor"/><path d="M14 5a6 6 0 010 8M17 2a10 10 0 010 14" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"/></svg>',
    mic: '<svg viewBox="0 0 24 30" width="26" height="32"><rect x="7" y="1" width="10" height="17" rx="5" fill="#fff"/><path d="M3 13a9 9 0 0018 0M12 22v6" fill="none" stroke="#fff" stroke-width="2.4" stroke-linecap="round"/></svg>',
    nav: '<svg viewBox="0 0 24 24" width="22" height="22"><path d="M21 3L3 10.5l7.5 3L13.5 21z" fill="#e5484d"/></svg>',
    turn: '<svg viewBox="0 0 40 44" width="40" height="44"><path d="M8 42V18a4 4 0 014-4h18M22 5l10 9-10 9" fill="none" stroke="#fff" stroke-width="6" stroke-linecap="round" stroke-linejoin="round"/></svg>',
    then: '<svg viewBox="0 0 20 22" width="15" height="17"><path d="M16 21V10a2 2 0 00-2-2H4M9 3L4 8l5 5" fill="none" stroke="#fff" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"/></svg>',
    l: '<svg viewBox="0 0 12 18" width="11" height="17"><path d="M9 2L3 9l6 7" fill="none" stroke="#fff" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"/></svg>',
    r: '<svg viewBox="0 0 12 18" width="11" height="17"><path d="M3 2l6 7-6 7" fill="none" stroke="#fff" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"/></svg>',
  };

  // a random pattern that looks like a pairing code but cannot be scanned
  const fakeQr = () => {
    const n = 21, finder = (x, y) => {
      for (const [ox, oy] of [[0, 0], [n - 7, 0], [0, n - 7]]) {
        const a = x - ox, b = y - oy;
        if (a >= -1 && a <= 7 && b >= -1 && b <= 7) {
          if (a < 0 || a > 6 || b < 0 || b > 6) return 0;
          return (a === 0 || a === 6 || b === 0 || b === 6 || (a > 1 && a < 5 && b > 1 && b < 5)) ? 1 : 0;
        }
      }
      return -1;
    };
    let h = '';
    for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) {
      const f = finder(x, y), on = f < 0 ? Math.random() < 0.48 : f;
      h += `<i${on ? ' class="on"' : ''}></i>`;
    }
    return h;
  };

  glass.innerHTML = `
  <div class="ui" id="ui">
    <div class="ui-track" id="uiTrack">

      <section class="ui-page u-talk" aria-label="Talk screen">
        <div class="u-status"><span class="u-batt"><b></b></span>82% ${ico.bt}</div>
        <h4 class="u-title" data-group-name>Sunday Riders</h4>
        <p class="u-sub">6 riders in the mesh</p>
        <button type="button" class="u-ptt" id="uPtt" aria-label="Talk button"><span id="uPttLabel">HOLD<br>TO TALK</span></button>
        <p class="u-who" id="uWho"></p>
        <div class="u-modes">
          <button type="button" class="u-pill is-on" data-mode="ptt">Push-to-talk</button>
          <button type="button" class="u-pill" data-mode="vox">Hands-free</button>
        </div>
        <p class="u-foot" id="uFoot">radio ok - unit audio</p>
      </section>

      <section class="ui-page u-map" aria-label="Map screen">
        <svg class="u-mapsvg" viewBox="0 0 466 466" aria-hidden="true">
          <rect width="466" height="466" fill="#e7edee"/>
          <g id="uWorld">
            <g id="uZoom" stroke="#fff" stroke-linecap="butt">
              <path stroke-width="13" opacity=".9" d="M-580 -1200V1700M-347 -1200V1700M-114 -1200V1700M118 -1200V1700M350 -1200V1700M583 -1200V1700M816 -1200V1700M1049 -1200V1700"/>
              <g id="uRoads" stroke-width="13"><path d="${Array.from({ length: 19 }, (_, i) => `M-1200 ${-1260 + i * 160}H1700`).join('')}"/></g>
              <path stroke-width="20" d="M233 -1200V1700"/>
            </g>
            <g id="uNav">
              <rect id="uCrossA" x="-1200" width="2900" fill="#cfe6f3"/><rect id="uCrossB" x="-1200" width="2900" fill="#fff"/>
              <path id="uRoute" fill="none" stroke="#1d5fd6" stroke-width="22" stroke-linejoin="round"/>
              <path id="uRoute2" fill="none" stroke="#3b82f6" stroke-width="15" stroke-linejoin="round"/>
            </g>
            <g id="uPinMark" style="display:none"><circle cx="150" cy="250" r="11" fill="#e5484d" stroke="#fff" stroke-width="3"/><circle cx="150" cy="250" r="4" fill="#fff"/></g>
          </g>
          <circle cx="233" cy="336" r="19" fill="#fff"/><circle cx="233" cy="336" r="15" fill="#2563eb"/>
          <path d="M226 340l7-8 7 8" fill="none" stroke="#fff" stroke-width="3.5" stroke-linecap="round" stroke-linejoin="round"/>
        </svg>
        <div id="uMapRiders">${RIDERS.map((r) => `<div class="u-rider${RIDERS.indexOf(r) % 2 ? ' lft' : ''}" data-n="${r.n}"><i></i><span></span></div>`).join('')}</div>
        <div class="u-banner" id="uBanner">${ico.turn}<div><b id="uDist">1.7 km</b><span>Ring Road</span></div></div>
        <div class="u-then" id="uThen">Then ${ico.then}</div>
        <div class="u-talkchip" id="uChip"></div>
        <button type="button" class="u-pin" id="uPin" aria-label="Share a meeting point">${ico.nav}<span>PIN</span></button>
        <button type="button" class="u-mic" id="uMic" aria-label="Hold to talk">${ico.mic}</button>
        <div class="u-eta" id="uEta">12 min - 4.3 km</div>
        <div class="u-call" id="uCall"><p>Incoming call</p><b>Mom</b><div><button type="button" id="uReject">Reject</button><button type="button" id="uAnswer">Answer</button></div></div>
      </section>

      <section class="ui-page u-group" aria-label="Group screen">
        <h4 class="u-title" id="uGroupTitle">Sunday Riders</h4>
        <p class="u-sub" id="uGroupSub">Private group - scan to join</p>
        <div class="u-qr" id="uQr">${fakeQr()}</div>
        <p class="u-openhint" id="uOpenHint">Host to start a private group,<br>or pick an Open Mesh channel.</p>
        <div class="u-modes u-hostjoin">
          <button type="button" class="u-pill" id="uHost">Host</button>
          <button type="button" class="u-pill" id="uJoin">Join</button>
        </div>
        <p class="u-gmsg" id="uGmsg"></p>
        <div class="u-chan">
          <button type="button" class="u-round" id="uChPrev" aria-label="Previous channel">${ico.l}</button>
          <span id="uChLabel">Open 1</span>
          <button type="button" class="u-round" id="uChNext" aria-label="Next channel">${ico.r}</button>
          <button type="button" class="u-pill u-use" id="uUse">Use</button>
        </div>
      </section>

    </div>
    <div class="ui-dots" id="uiDots">${'<i></i>'.repeat(NP)}</div>

    <section class="ui-sheet u-riders" id="uShRiders" aria-label="Riders panel">
      <i class="u-grab"></i>
      <h4 class="u-title u-title-sm">Riders (${RIDERS.length})</h4>
      <div class="u-scroll" id="uRiders">
        ${RIDERS.map((r) => `<div class="u-row" data-n="${r.n}"><i></i><div><b>${r.n}<em>${ico.spk}</em></b><span>${r.via} - <u></u></span></div></div>`).join('')}
      </div>
    </section>

    <section class="ui-sheet u-settings" id="uShSettings" aria-label="Settings panel">
      <h4 class="u-title u-title-sm">Settings</h4>
      <div class="u-scroll u-set" id="uSet">
        <label>Screen brightness<input type="range" class="u-range" id="uBright" min="15" max="100" value="72"></label>
        <label>Speaker volume<input type="range" class="u-range" id="uVol" min="0" max="100" value="82"></label>
        <p>Talk through</p>
        <div class="u-seg" id="uRouteSeg"><button type="button" class="is-on" data-v="unit">Unit</button><button type="button" data-v="phone">Phone</button></div>
        <p>Radio power</p>
        <div class="u-seg u-seg4" id="uPowerSeg"><button type="button" class="is-on" data-v="auto">Auto</button><button type="button" data-v="low">Low</button><button type="button" data-v="mid">Mid</button><button type="button" data-v="high">High</button></div>
        <p class="u-setnote" id="uPowerNote">Auto: the unit turns itself up as riders spread out and down when they are close.</p>
        <p>Relay for other riders</p>
        <button type="button" class="u-toggle is-on" id="uRelay" role="switch" aria-checked="true" aria-label="Relay for other riders"><i></i></button>
        <p class="u-setnote" id="uSetNote">Your unit passes voice along for riders who are out of each other's range.</p>
        <button type="button" class="u-pill u-done" id="uDone">Done</button>
      </div>
      <i class="u-grab"></i>
    </section>

    <div class="ui-toast" id="uiToast"></div>
    <div class="ui-dim" id="uiDim"></div>
  </div>`;

  const ui = $('#ui'), track = $('#uiTrack'), dots = $$('#uiDots i');
  let scale = 1;
  const fit = () => { scale = glass.clientWidth / SIZE; ui.style.transform = `scale(${scale})`; };
  new ResizeObserver(fit).observe(glass); fit();

  /* ── side panel: tabs and text follow the screen ── */
  const ex = { tabs: $('#exTabs'), states: $('#exStates'), title: $('#exTitle'), text: $('#exText'), notes: $('#exNotes'), hint: $('#exHint') };
  PAGES.forEach((p, i) => {
    const b = document.createElement('button');
    b.type = 'button'; b.setAttribute('role', 'tab'); b.id = 'tab-' + p.id;
    b.innerHTML = `<i>${i < NP ? '0' + (i + 1) : i === NP ? '\u2191' : '\u2193'}</i>${p.name}`;
    b.addEventListener('click', () => go(i));
    b.addEventListener('keydown', (e) => {
      const d = e.key === 'ArrowDown' || e.key === 'ArrowRight' ? 1 : e.key === 'ArrowUp' || e.key === 'ArrowLeft' ? -1 : 0;
      if (!d) return;
      e.preventDefault(); go(clamp(view() + d, 0, PAGES.length - 1)); ex.tabs.children[view()].focus();
    });
    ex.tabs.appendChild(b);
  });
  const SCENES = [['live', 'Live ride'], ['cruise', 'Cruising'], ['turn', 'Turn ahead'], ['after', 'After the turn'], ['riders', 'Riders only'], ['call', 'Incoming call']];
  function paintStates() {
    if (!ex.states) return;
    if (S.page !== 1 || S.sheet) { ex.states.innerHTML = '<span class="ex-live"><i></i>Live screen</span>'; return; }
    ex.states.innerHTML = SCENES.map(([k, l]) => `<button type="button" class="chip" data-scene="${k}" aria-pressed="${M.mode === k}">${l}</button>`).join('');
  }
  if (ex.states) ex.states.addEventListener('click', (e) => { const b = e.target.closest('[data-scene]'); if (b) setScene(b.dataset.scene); });

  const view = () => S.sheet === 'riders' ? NP : S.sheet === 'settings' ? NP + 1 : S.page;
  const shRiders = $('#uShRiders'), shSet = $('#uShSettings');
  function go(v, instant) {
    const before = view();
    if (v < NP) { S.page = v; S.sheet = null; } else S.sheet = PAGES[v].id;
    const changed = v !== before;
    track.style.transition = instant || RM ? 'none' : 'transform .3s cubic-bezier(.2,.7,.2,1)';
    track.style.transform = `translateX(${-S.page * SIZE}px)`;
    shRiders.classList.toggle('open', S.sheet === 'riders');
    shSet.classList.toggle('open', S.sheet === 'settings');
    if (S.sheet === 'settings' && changed) $('#uSet').scrollTop = 0;
    dots.forEach((d, i) => d.classList.toggle('on', i === S.page));
    [...ex.tabs.children].forEach((b, i) => { b.setAttribute('aria-selected', i === v); b.tabIndex = i === v ? 0 : -1; });
    if (changed && window.innerWidth <= 1020) {
      const t = ex.tabs.children[v];
      ex.tabs.scrollTo({ left: t.offsetLeft - 20, behavior: RM ? 'auto' : 'smooth' });
    }
    const pg = PAGES[v];
    ex.title.textContent = pg.title;
    ex.text.textContent = pg.text;
    ex.notes.innerHTML = pg.tries.map((n) => `<li>${n}</li>`).join('');
    if (changed) stopTalk();
    paintStates();
    tickMap();
  }

  /* ── one place for every swipe, as on the unit: sideways turns the page, up opens the riders,
        down opens the settings, and the opposite swipe closes whichever panel is open.
        A list being scrolled keeps its own vertical swipes until it reaches its end. ── */
  let drag = null, swiped = false;
  const atEnd = (el, dir) => !el || (dir < 0 ? el.scrollTop <= 2 : el.scrollHeight - el.clientHeight - el.scrollTop <= 2);
  function swipe(dir, list) {            // dir: 'l' | 'r' | 'u' | 'd'
    if (S.sheet === 'settings') { if (dir === 'u' && atEnd(list, 1)) go(S.page); else return false; }
    else if (S.sheet === 'riders') { if (dir === 'd' && atEnd(list, -1)) go(S.page); else return false; }
    else if (dir === 'l') go(clamp(S.page + 1, 0, NP - 1));
    else if (dir === 'r') go(clamp(S.page - 1, 0, NP - 1));
    else if (dir === 'd') go(NP + 1);
    else go(NP);
    return true;
  }
  ui.addEventListener('pointerdown', (e) => {
    if (e.target.closest('input')) return;
    const list = e.target.closest('.u-scroll');
    drag = { x: e.clientX, y: e.clientY, id: e.pointerId, list, top: list ? list.scrollTop : 0,
             atTop: atEnd(list, -1), atBottom: atEnd(list, 1), mouse: e.pointerType === 'mouse' };
  });
  ui.addEventListener('pointermove', (e) => {
    if (!drag) return;
    const dx = (e.clientX - drag.x) / scale, dy = (e.clientY - drag.y) / scale;
    const ax = Math.abs(dx), ay = Math.abs(dy);
    // a finger inside a list scrolls it; only a pull past the end of the list goes on to close the panel
    if (drag.list && !drag.mouse && ay > 6 && ay >= ax) {
      const closing = (S.sheet === 'riders' && dy > 0 && drag.atTop) || (S.sheet === 'settings' && dy < 0 && drag.atBottom);
      if (!closing) { drag.list.scrollTop = drag.top - dy; if (ay > 10) { swiped = true; setTimeout(() => { swiped = false; }, 350); } return; }
    }
    if (Math.max(ax, ay) < 34) return;
    const dir = ax > ay * 1.2 ? (dx < 0 ? 'l' : 'r') : ay > ax * 1.2 ? (dy < 0 ? 'u' : 'd') : null;
    const list = drag.list; drag = null;
    if (!dir) return;
    stopTalk(); cancelPin();
    if (swipe(dir, list)) { swiped = true; setTimeout(() => { swiped = false; }, 350); }
  });
  const endDrag = () => { drag = null; };
  ui.addEventListener('pointerup', endDrag);
  ui.addEventListener('pointercancel', endDrag);
  ui.addEventListener('click', (e) => { if (swiped) { e.stopPropagation(); e.preventDefault(); } }, true);
  ui.addEventListener('dragstart', (e) => e.preventDefault());
  ui.addEventListener('contextmenu', (e) => e.preventDefault());
  // mouse wheel past the end of a list closes its panel, the way a pull does on the unit
  ui.addEventListener('wheel', (e) => {
    if (!S.sheet) return;
    const list = S.sheet === 'riders' ? $('#uRiders') : $('#uSet');
    if ((S.sheet === 'riders' && e.deltaY < -30 && atEnd(list, -1)) || (S.sheet === 'settings' && e.deltaY > 30 && atEnd(list, 1))) { e.preventDefault(); go(S.page); }
  }, { passive: false });

  host.addEventListener('keydown', (e) => {
    if (e.target.closest('input')) return;
    const k = { ArrowRight: 'l', ArrowLeft: 'r', ArrowUp: 'u', ArrowDown: 'd' }[e.key];
    if (k) { e.preventDefault(); swipe(k, null); }
    else if (e.key === 'Escape' && S.sheet) go(S.page);
    else if (e.key === ' ' && e.target === host && S.page === 0 && !S.sheet && !e.repeat) { e.preventDefault(); startTalk(); }
  });
  host.addEventListener('keyup', (e) => { if (e.key === ' ' && e.target === host) stopTalk(); });

  /* ── toast ── */
  const toastEl = $('#uiToast'); let toastT = 0;
  const toast = (m) => { toastEl.textContent = m; toastEl.classList.add('on'); clearTimeout(toastT); toastT = setTimeout(() => toastEl.classList.remove('on'), 2400); };

  /* ── talk ── */
  const ptt = $('#uPtt'), pttLabel = $('#uPttLabel'), who = $('#uWho'), chip = $('#uChip'), mic = $('#uMic');
  function paint() {
    let cls = 'idle', label = 'HOLD<br>TO TALK', w = '', wc = '';
    if (S.talking) { cls = 'tx'; label = 'TALKING'; }
    else if (S.talker) { cls = 'rx'; label = 'LISTENING'; w = `${S.talker} is talking`; wc = 'amber'; }
    else if (S.mode === 'vox') {
      if (S.muted) { cls = 'muted'; label = 'MUTED'; w = 'Tap to unmute'; }
      else { label = 'HANDS-<br>FREE'; w = 'Just speak. Tap to mute'; }
    }
    ptt.className = 'u-ptt ' + cls;
    pttLabel.innerHTML = label;
    who.textContent = S.blocked || w; who.className = 'u-who ' + (S.blocked ? 'amber' : wc);
    host.classList.toggle('is-held', S.talking);
    mic.classList.toggle('tx', S.talking);
    chip.innerHTML = S.talking ? 'You' : S.talker ? `${ico.spk} ${S.talker}` : '';
    chip.className = 'u-talkchip' + (S.talking ? ' on tx' : S.talker ? ' on' : '');
    $$('#uRiders .u-row').forEach((r) => r.classList.toggle('talking', r.dataset.n === S.talker));
  }
  function startTalk() {
    if (S.talker) {                       // one talker at a time: you wait for the floor
      S.blocked = `${S.talker} has the floor`; paint();
      setTimeout(() => { S.blocked = ''; paint(); }, 1400);
      return;
    }
    S.talking = true; paint();
  }
  function stopTalk() { if (S.talking) { S.talking = false; paint(); } }

  ptt.addEventListener('pointerdown', () => { if (S.mode === 'ptt') startTalk(); });
  ptt.addEventListener('pointerup', stopTalk);
  ptt.addEventListener('pointerleave', stopTalk);
  ptt.addEventListener('click', () => { if (S.mode === 'vox') { S.muted = !S.muted; paint(); } });
  mic.addEventListener('pointerdown', startTalk);
  mic.addEventListener('pointerup', stopTalk);
  mic.addEventListener('pointerleave', stopTalk);
  $$('.u-talk .u-pill').forEach((b) => b.addEventListener('click', () => {
    S.mode = b.dataset.mode; S.muted = false;
    $$('.u-talk .u-pill').forEach((x) => x.classList.toggle('is-on', x === b));
    paint();
  }));

  // other riders talk now and then, so the screen behaves like it does on a ride
  let visible = false, beat = 0;
  new IntersectionObserver((e) => { visible = e[0].isIntersecting; tickMap(); }, { threshold: 0.2 }).observe(host);
  const VOICES = ['Priya', 'Amit', 'Kiran', 'Meera'];
  if (!RM) setInterval(() => {
    if (!visible || document.hidden) return;
    beat++;
    const ph = beat % 9;
    if (ph === 4 && !S.talking) { S.talker = VOICES[Math.floor(beat / 9) % VOICES.length]; paint(); }
    else if (ph === 7 && S.talker) { S.talker = null; paint(); }
  }, 1000);

  /* ── map: a small moving world, drawn heading-up like the unit does ── */
  const Z0 = 0.11;                                   // screen pixels per metre when cruising
  const SCN = {
    live: { start: 1700, rot: true }, call: { start: 1700, rot: true },
    cruise: { start: 1700, stop: 1000 }, turn: { start: 450, stop: 12 },
    after: { start: 70, rot: true, until: 1250 }, riders: { nav: false },
  };
  const M = { mode: 'live', dist: 1700, z: Z0, a: 0, odo: 0, since: 9000, phase: 'go', turned: false };
  const world = $('#uWorld'), zoomG = $('#uZoom'), roads = $('#uRoads'), navG = $('#uNav'), crossA = $('#uCrossA'), crossB = $('#uCrossB');
  const route = $('#uRoute'), route2 = $('#uRoute2'), distEl = $('#uDist'), eta = $('#uEta'), banner = $('#uBanner'), thenEl = $('#uThen'), callEl = $('#uCall');
  const dotsEl = $$('#uMapRiders .u-rider').map((el) => ({ el, label: $('span', el), r: RIDERS.find((r) => r.n === el.dataset.n) }));
  const listEl = $$('#uRiders .u-row').map((el) => ({ out: $('u', el), r: RIDERS.find((r) => r.n === el.dataset.n) }));
  let mapRaf = 0, mapLast = 0, textAt = 0;

  function restart() {
    const c = SCN[M.mode];
    M.dist = c.start ?? M.dist; M.phase = 'go'; M.a = 0; M.turned = false; M.since = 9000;
    if (!RM) { world.classList.remove('blink'); void world.getBoundingClientRect(); world.classList.add('blink'); }
  }
  function setScene(k) {
    M.mode = k; restart();
    callEl.classList.toggle('on', k === 'call');
    if (RM) { M.dist = { cruise: 1500, turn: 180, after: 1500 }[k] ?? 900; M.z = k === 'riders' ? 0.08 : k === 'turn' ? 0.3 : Z0; }
    paintStates(); drawMap(0, true); tickMap();
  }
  function stepMap(dt) {
    const c = SCN[M.mode], nav = c.nav !== false;
    if (!nav) M.odo += 30 * dt;
    else if (M.phase === 'go') {
      const v = M.dist < 450 ? 38 : 85;              // time-lapse: slower near the turn so you can watch it
      M.dist -= v * dt; M.odo += v * dt; M.since += v * dt;
      if (c.rot && M.dist <= 0) { M.dist = 0; M.phase = 'rot'; }
      else if (!c.rot && M.dist <= c.stop) restart();
      else if (c.until && M.turned && M.dist <= c.until) restart();
    } else {                                           // taking the turn: the map swings round to the new heading
      M.a += dt * 1.4; M.odo += 18 * dt;
      if (M.a >= Math.PI / 2) { M.a = 0; M.dist = 1700; M.since = 0; M.phase = 'go'; M.turned = true; world.classList.remove('blink'); void world.getBoundingClientRect(); world.classList.add('blink'); }
    }
    const zt = !nav ? 0.08 : M.phase === 'rot' ? 0.34 : M.dist < 450 ? 0.34 - 0.23 * clamp((M.dist - 120) / 330, 0, 1) : Z0;
    M.z += (zt - M.z) * Math.min(1, dt * 2.4);
  }
  function drawMap(dt, force) {
    const nav = SCN[M.mode].nav !== false, k = M.z / Z0;
    world.setAttribute('transform', `rotate(${(-M.a * 180 / Math.PI).toFixed(2)} 233 336)`);
    zoomG.setAttribute('transform', `translate(233 336) scale(${k.toFixed(4)}) translate(-233 -336)`);
    roads.setAttribute('transform', `translate(0 ${((M.odo * Z0) % 160).toFixed(1)})`);
    navG.style.display = nav ? '' : 'none';
    banner.style.display = thenEl.style.display = eta.style.display = nav ? '' : 'none';
    if (nav) {
      const y = 336 - M.dist * M.z, d = `M233 1100V${y.toFixed(1)}H1700`;
      route.setAttribute('d', d); route2.setAttribute('d', d);
      crossA.setAttribute('y', (y - 13 * k).toFixed(1)); crossA.setAttribute('height', (26 * k).toFixed(1));
      crossB.setAttribute('y', (y - 10 * k).toFixed(1)); crossB.setAttribute('height', (20 * k).toFixed(1));
    }
    // riders: same positions the Riders list uses, turned to your heading
    const t = clock(), A = M.a, ca = Math.cos(A), sa = Math.sin(A);
    const text = force || t - textAt > 0.3;
    for (const o of dotsEl) {
      const p = where(o.r, t), rx = p.x * ca - p.y * sa, ry = p.x * sa + p.y * ca;
      let sx = 233 + rx * M.z, sy = 336 - ry * M.z;
      const dx = sx - 233, dy = sy - 233, far = Math.hypot(dx, dy);
      const rim = far > 184;                           // off the screen: park on the rim, pointing the way
      if (rim) { sx = 233 + dx / far * 184; sy = 233 + dy / far * 184; }
      o.el.style.transform = `translate(${sx.toFixed(1)}px, ${sy.toFixed(1)}px)`;
      o.el.classList.toggle('rim', rim);
      o.el.classList.toggle('below', sy < 190 && nav);
      if (text) o.label.textContent = `${o.r.n} ${fmt(Math.hypot(p.x, p.y))}`;
    }
    if (text) {
      textAt = t;
      if (nav) {
        distEl.textContent = M.phase === 'rot' ? 'Now' : M.dist >= 1000 ? (M.dist / 1000).toFixed(1) + ' km' : Math.max(10, Math.round(M.dist / 10) * 10) + ' m';
        eta.textContent = `${Math.ceil(9 + M.dist / 560)} min - ${(2.6 + M.dist / 1000).toFixed(1)} km`;
      }
    }
  }
  function paintList() { const t = clock(); for (const o of listEl) { const p = where(o.r, t); o.out.textContent = fmt(Math.hypot(p.x, p.y)); } }
  function mapLoop(now) {
    mapRaf = 0;
    const dt = Math.min(0.05, (now - mapLast) / 1000); mapLast = now;
    stepMap(dt); drawMap(dt);
    tickMap();
  }
  function tickMap() {
    if (mapRaf || RM || !visible || S.page !== 1) return;
    mapLast = performance.now(); mapRaf = requestAnimationFrame(mapLoop);
  }
  if (RM) M.dist = 900;
  drawMap(0, true); paintList();
  if (!RM) setInterval(() => { if (visible && !document.hidden && (S.page !== 1 || S.sheet)) paintList(); }, 400);
  $('#uAnswer').addEventListener('click', () => { callEl.classList.remove('on'); toast('Call answered on your headset'); if (M.mode === 'call') { M.mode = 'live'; paintStates(); } });
  $('#uReject').addEventListener('click', () => { callEl.classList.remove('on'); toast('Call rejected'); if (M.mode === 'call') { M.mode = 'live'; paintStates(); } });

  const pin = $('#uPin'); let pinT = 0;
  function cancelPin() { clearTimeout(pinT); pinT = 0; pin.classList.remove('hold'); }
  pin.addEventListener('pointerdown', () => {
    pin.classList.add('hold');
    pinT = setTimeout(() => { pinT = -1; pin.classList.remove('hold'); S.pin = true; $('#uPinMark').style.display = ''; toast('Meeting point shared with 6 riders'); }, 650);
  });
  pin.addEventListener('pointerup', () => { if (pinT > 0) { cancelPin(); toast('Hold PIN to share your spot'); } });
  pin.addEventListener('pointerleave', () => { if (pinT > 0) cancelPin(); });

  /* ── group ── */
  const g = { title: $('#uGroupTitle'), sub: $('#uGroupSub'), qr: $('#uQr'), hint: $('#uOpenHint'), msg: $('#uGmsg'), ch: $('#uChLabel') };
  let gT = 0;
  function paintGroup() {
    const open = S.group === 'open';
    g.title.textContent = open ? `Open Mesh ${S.ch}` : 'Sunday Riders';
    g.sub.textContent = open ? `Open Mesh ${S.ch} - anyone on it can join` : 'Private group - scan to join';
    g.qr.style.display = open ? 'none' : '';
    g.hint.style.display = open ? '' : 'none';
    g.ch.textContent = `Open ${S.pick}`;
    g.msg.textContent = S.groupMsg;
    $$('[data-group-name]').forEach((e) => { e.textContent = open ? `Open Mesh ${S.ch}` : 'Sunday Riders'; });
  }
  const gmsg = (a, b, then) => { clearTimeout(gT); S.groupMsg = a; paintGroup(); gT = setTimeout(() => { if (then) then(); S.groupMsg = b; paintGroup(); gT = setTimeout(() => { S.groupMsg = ''; paintGroup(); }, 2600); }, 2400); };
  $('#uHost').addEventListener('click', () => {
    if (S.group === 'open') { S.group = 'private'; g.qr.innerHTML = fakeQr(); }
    gmsg('Hosting - riders can join now', 'Dev joined the group');
  });
  $('#uJoin').addEventListener('click', () => gmsg('Looking for a host...', 'Joined Sunday Riders', () => { S.group = 'private'; }));
  $('#uChPrev').addEventListener('click', () => { S.pick = (S.pick + 6) % 8 + 1; paintGroup(); });
  $('#uChNext').addEventListener('click', () => { S.pick = S.pick % 8 + 1; paintGroup(); });
  $('#uUse').addEventListener('click', () => { clearTimeout(gT); S.group = 'open'; S.ch = S.pick; S.groupMsg = ''; paintGroup(); toast(`Switched to Open Mesh ${S.ch}`); });
  paintGroup();

  /* ── settings ── */
  const dim = $('#uiDim'), foot = $('#uFoot');
  const fill = (el) => el.style.setProperty('--p', ((el.value - el.min) / (el.max - el.min) * 100) + '%');
  const bright = $('#uBright'), vol = $('#uVol');
  bright.addEventListener('input', () => { fill(bright); dim.style.opacity = (1 - bright.value / 100) * 0.82; });
  vol.addEventListener('input', () => fill(vol));
  fill(bright); fill(vol); dim.style.opacity = (1 - bright.value / 100) * 0.82;
  const seg = (id, fn) => $$(id + ' button').forEach((b) => b.addEventListener('click', () => {
    $$(id + ' button').forEach((x) => x.classList.toggle('is-on', x === b)); fn(b.dataset.v);
  }));
  seg('#uRouteSeg', (v) => { S.route = v; foot.textContent = `radio ok - ${v} audio`; toast(v === 'phone' ? 'Talking through your phone and headset' : 'Talking through the unit'); });
  seg('#uPowerSeg', (v) => {
    S.power = v;
    $('#uPowerNote').textContent = v === 'auto' ? 'Auto: the unit turns itself up as riders spread out and down when they are close.' : `Fixed at ${v}. Auto usually reaches further on less battery.`;
  });
  $('#uDone').addEventListener('click', () => go(S.page));
  const relay = $('#uRelay');
  relay.addEventListener('click', () => {
    S.relay = !S.relay; relay.classList.toggle('is-on', S.relay); relay.setAttribute('aria-checked', S.relay);
    $('#uSetNote').textContent = S.relay ? 'Your unit passes voice along for riders who are out of each other’s range.' : 'Your unit only talks and listens. Other riders will not be relayed through you.';
  });

  if (ex.hint) ex.hint.textContent = 'Swipe sideways for screens, up for riders, down for settings.';

  // first-time visitors: a hand swipes the screen, then holds the talk button, until someone touches it
  const G = window.MMGhost && !RM ? window.MMGhost(host) : null;
  let touchedUI = false, cue = 0, cueTalk = false, cueT = [];
  const later = (fn, ms) => cueT.push(setTimeout(fn, ms));
  ui.addEventListener('pointerdown', () => {
    touchedUI = true; host.classList.remove('nudge');
    cueT.forEach(clearTimeout); cueT = [];
    if (G) G.hide();
    if (cueTalk) { cueTalk = false; stopTalk(); }
  }, true);
  host.addEventListener('animationend', (e) => { if (['nudge', 'peekup', 'peekdown'].includes(e.animationName)) host.classList.remove('nudge', 'peek-up', 'peek-down'); });
  if (G) setInterval(() => {
    if (!visible || touchedUI || S.page !== 0 || S.sheet || document.hidden || S.talking) return;
    const c = cue++ % 4;
    if (c === 0) {                                          // swipe towards the next screen
      G.to(ui, 0.74, 0.3);
      later(() => { G.press(true); G.to(ui, 0.44, 0.3); host.classList.add('nudge'); }, 500);
      later(() => { G.press(false); }, 1500);
      later(() => G.hide(), 1900);
    } else if (c === 1) {                                   // press and hold the talk button
      G.to(ptt, 0.5, 0.62);
      later(() => { G.press(true); if (!S.talker && S.mode === 'ptt') { cueTalk = true; startTalk(); } }, 850);
      later(() => { G.press(false); if (cueTalk) { cueTalk = false; stopTalk(); } }, 2500);
      later(() => G.hide(), 2900);
    } else if (c === 2) {                                   // pull the riders up a little
      G.to(ui, 0.5, 0.8);
      later(() => { G.press(true); G.to(ui, 0.5, 0.52); host.classList.add('peek-up'); }, 500);
      later(() => { G.press(false); }, 1500);
      later(() => G.hide(), 1900);
    } else {                                                // pull the settings down a little
      G.to(ui, 0.5, 0.16);
      later(() => { G.press(true); G.to(ui, 0.5, 0.44); host.classList.add('peek-down'); }, 500);
      later(() => { G.press(false); }, 1500);
      later(() => G.hide(), 1900);
    }
  }, 4600);
  paint();
  go(0, true);
})();

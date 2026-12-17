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

  const PAGES = [
    { id: 'talk', name: 'Talk', title: 'One button, sized for a glove',
      text: 'Hold to talk, or switch to hands-free and just speak. The screen always shows who has the floor and how many riders are in the mesh.',
      tries: ['Press and hold the big button', 'Switch to Hands-free, then tap to mute', 'Try talking while someone else is speaking'] },
    { id: 'map', name: 'Map', title: 'Navigation with your group on it',
      text: 'A heading-up map with your route, the next turn and every rider in the group. The map is stored on the unit, so it keeps moving with no signal.',
      tries: ['Hold the mic to talk without leaving the map', 'Long-press PIN to share a meeting point', 'Watch the turn banner count down'] },
    { id: 'riders', name: 'Riders', title: 'Who is out there, and how far',
      text: 'Everyone in the mesh in one list: whether you reach them directly or through other riders, how far away they are, and who is talking right now.',
      tries: ['Scroll the list', 'Watch the highlight follow whoever is talking'] },
    { id: 'group', name: 'Group', title: 'Private or open, your call',
      text: 'Start a private group and let the others scan the code, or drop onto one of eight open channels for a public ride.',
      tries: ['Tap Host to let riders join', 'Pick an open channel with the arrows, then tap Use', 'Tap Join to look for a host'] },
    { id: 'settings', name: 'Settings', title: 'The few things worth changing',
      text: 'Brightness, volume, whether you talk through the unit or your phone, and whether your unit relays for others. No nested menus.',
      tries: ['Drag the brightness slider and watch the screen', 'Switch Talk through to Phone, then swipe back to Talk', 'Scroll down for the relay switch'] },
  ];

  const RIDERS = [
    { n: 'Priya', via: 'direct', d: '260 m' }, { n: 'Amit', via: 'direct', d: '1.0 km' },
    { n: 'Kiran', via: '1 relay', d: '1.0 km' }, { n: 'Sam', via: '2 relays', d: '7.4 km' },
    { n: 'Dev', via: '1 relay', d: '2.2 km' }, { n: 'Meera', via: 'direct', d: '640 m' },
  ];

  const S = { page: 0, mode: 'ptt', talking: false, muted: false, talker: null, route: 'unit',
              power: 0, relay: true, group: 'private', ch: 1, pick: 1, groupMsg: '', pin: false };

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
          <g stroke="#fff" stroke-width="13" stroke-linecap="butt">
            <path d="M118 0V466M350 0V466" opacity=".9"/>
            <g id="uRoads"><path d="M0 -140H466M0 20H466M0 180H466M0 340H466M0 500H466"/></g>
            <path d="M233 0V466" stroke-width="20"/>
          </g>
          <g id="uCross"><rect x="0" y="-13" width="466" height="26" fill="#cfe6f3"/><rect x="0" y="-10" width="466" height="20" fill="#fff"/></g>
          <path id="uRoute" d="M233 466V200H480" fill="none" stroke="#1d5fd6" stroke-width="22" stroke-linejoin="round"/>
          <path id="uRoute2" d="M233 466V200H480" fill="none" stroke="#3b82f6" stroke-width="15" stroke-linejoin="round"/>
          <g id="uPinMark" style="display:none"><circle cx="150" cy="250" r="11" fill="#e5484d" stroke="#fff" stroke-width="3"/><circle cx="150" cy="250" r="4" fill="#fff"/></g>
          <circle cx="233" cy="336" r="19" fill="#fff"/><circle cx="233" cy="336" r="15" fill="#2563eb"/>
          <path d="M226 340l7-8 7 8" fill="none" stroke="#fff" stroke-width="3.5" stroke-linecap="round" stroke-linejoin="round"/>
        </svg>
        <div class="u-rider" style="left:398px;top:182px"><i></i><span>Amit 750 m</span></div>
        <div class="u-rider" style="left:120px;top:206px"><i></i><span>Kiran 1.1 km</span></div>
        <div class="u-rider" style="left:384px;top:330px"><i></i><span>Sam 7.7 km</span></div>
        <div class="u-banner">${ico.turn}<div><b id="uDist">1.7 km</b><span>Ring Road</span></div></div>
        <div class="u-then">Then ${ico.then}</div>
        <div class="u-talkchip" id="uChip"></div>
        <button type="button" class="u-pin" id="uPin" aria-label="Share a meeting point">${ico.nav}<span>PIN</span></button>
        <button type="button" class="u-mic" id="uMic" aria-label="Hold to talk">${ico.mic}</button>
        <div class="u-eta" id="uEta">12 min - 4.3 km</div>
      </section>

      <section class="ui-page u-riders" aria-label="Riders screen">
        <h4 class="u-title u-title-sm">Riders (${RIDERS.length})</h4>
        <div class="u-scroll" id="uRiders">
          ${RIDERS.map((r) => `<div class="u-row" data-n="${r.n}"><i></i><div><b>${r.n}<em>${ico.spk}</em></b><span>${r.via} - ${r.d}</span></div></div>`).join('')}
        </div>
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

      <section class="ui-page u-settings" aria-label="Settings screen">
        <h4 class="u-title u-title-sm">Settings</h4>
        <div class="u-scroll u-set" id="uSet">
          <label>Screen brightness<input type="range" class="u-range" id="uBright" min="15" max="100" value="72"></label>
          <label>Speaker volume<input type="range" class="u-range" id="uVol" min="0" max="100" value="82"></label>
          <p>Talk through</p>
          <div class="u-seg" id="uRouteSeg"><button type="button" class="is-on" data-v="unit">Unit</button><button type="button" data-v="phone">Phone</button></div>
          <p>Radio power</p>
          <div class="u-seg u-seg4" id="uPowerSeg"><button type="button" class="is-on" data-v="0">Low</button><button type="button" data-v="1">Mid</button><button type="button" data-v="2">High</button><button type="button" data-v="3">Max</button></div>
          <p>Relay for other riders</p>
          <button type="button" class="u-toggle is-on" id="uRelay" role="switch" aria-checked="true" aria-label="Relay for other riders"><i></i></button>
          <p class="u-setnote" id="uSetNote">Your unit passes voice along for riders who are out of each other's range.</p>
        </div>
      </section>

    </div>
    <div class="ui-dots" id="uiDots">${PAGES.map(() => '<i></i>').join('')}</div>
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
    b.innerHTML = `<i>0${i + 1}</i>${p.name}`;
    b.addEventListener('click', () => go(i));
    b.addEventListener('keydown', (e) => {
      const d = e.key === 'ArrowDown' || e.key === 'ArrowRight' ? 1 : e.key === 'ArrowUp' || e.key === 'ArrowLeft' ? -1 : 0;
      if (!d) return;
      e.preventDefault(); go(clamp(S.page + d, 0, PAGES.length - 1)); ex.tabs.children[S.page].focus();
    });
    ex.tabs.appendChild(b);
  });
  if (ex.states) ex.states.innerHTML = '<span class="ex-live"><i></i>Live screen</span>';

  function go(p, instant) {
    const changed = p !== S.page;
    S.page = p;
    track.style.transition = instant || RM ? 'none' : 'transform .34s cubic-bezier(.2,.7,.2,1)';
    track.style.transform = `translateX(${-p * SIZE}px)`;
    dots.forEach((d, i) => d.classList.toggle('on', i === p));
    [...ex.tabs.children].forEach((b, i) => { b.setAttribute('aria-selected', i === p); b.tabIndex = i === p ? 0 : -1; });
    if (changed && window.innerWidth <= 1020) {
      const t = ex.tabs.children[p];
      ex.tabs.scrollTo({ left: t.offsetLeft - 20, behavior: RM ? 'auto' : 'smooth' });
    }
    const pg = PAGES[p];
    ex.title.textContent = pg.title;
    ex.text.textContent = pg.text;
    ex.notes.innerHTML = pg.tries.map((n) => `<li>${n}</li>`).join('');
    if (changed) stopTalk();
    tickMap();
  }

  /* ── swipe between screens, following the finger ── */
  let drag = null, swiped = false;
  ui.addEventListener('pointerdown', (e) => {
    if (e.target.closest('input')) return;
    drag = { x: e.clientX, y: e.clientY, on: false, t: performance.now(), id: e.pointerId };
  });
  ui.addEventListener('pointermove', (e) => {
    if (!drag) return;
    const dx = e.clientX - drag.x, dy = e.clientY - drag.y;
    if (!drag.on) {
      if (Math.abs(dx) > 10 && Math.abs(dx) > Math.abs(dy) * 1.2) {
        drag.on = true; stopTalk(); cancelPin();
        try { ui.setPointerCapture(drag.id); } catch (_) {}
        track.style.transition = 'none';
        host.classList.add('is-drag');
      } else if (Math.abs(dy) > 16) { drag = null; return; }
      else return;
    }
    let off = dx / scale;
    if ((S.page === 0 && off > 0) || (S.page === PAGES.length - 1 && off < 0)) off *= 0.3;   // rubber band at the ends
    track.style.transform = `translateX(${-S.page * SIZE + off}px)`;
  });
  const endDrag = (e) => {
    const d = drag; drag = null;
    host.classList.remove('is-drag');
    if (!d || !d.on) return;
    const off = (e.clientX - d.x) / scale, v = off / Math.max(1, performance.now() - d.t);
    let p = S.page;
    if (off < -110 || v < -0.45) p++; else if (off > 110 || v > 0.45) p--;
    swiped = true; setTimeout(() => { swiped = false; }, 60);
    go(clamp(p, 0, PAGES.length - 1));
  };
  ui.addEventListener('pointerup', endDrag);
  ui.addEventListener('pointercancel', endDrag);
  ui.addEventListener('click', (e) => { if (swiped) { e.stopPropagation(); e.preventDefault(); } }, true);
  ui.addEventListener('dragstart', (e) => e.preventDefault());
  ui.addEventListener('contextmenu', (e) => e.preventDefault());

  host.addEventListener('keydown', (e) => {
    if (e.target.closest('input')) return;
    if (e.key === 'ArrowRight') { e.preventDefault(); go(clamp(S.page + 1, 0, PAGES.length - 1)); }
    else if (e.key === 'ArrowLeft') { e.preventDefault(); go(clamp(S.page - 1, 0, PAGES.length - 1)); }
    else if (e.key === ' ' && e.target === host && S.page === 0 && !e.repeat) { e.preventDefault(); startTalk(); }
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

  /* ── map ── */
  const roads = $('#uRoads'), cross = $('#uCross'), route = $('#uRoute'), route2 = $('#uRoute2'), distEl = $('#uDist'), eta = $('#uEta');
  let mapRaf = 0, dist = 1700, mapLast = 0;
  function drawMap() {
    const y = 336 - dist * 0.11;                                  // where the turn is on screen
    const d = `M233 480V${y.toFixed(1)}H480`;
    route.setAttribute('d', d); route2.setAttribute('d', d);
    cross.setAttribute('transform', `translate(0 ${y.toFixed(1)})`);
    roads.setAttribute('transform', `translate(0 ${((1700 - dist) * 0.11 % 160).toFixed(1)})`);
    distEl.textContent = dist >= 1000 ? (dist / 1000).toFixed(1) + ' km' : Math.max(10, Math.round(dist / 10) * 10) + ' m';
    eta.textContent = `${Math.ceil(9 + dist / 560)} min - ${(2.6 + dist / 1000).toFixed(1)} km`;
  }
  function mapLoop(now) {
    mapRaf = 0;
    const dt = Math.min(0.05, (now - mapLast) / 1000); mapLast = now;
    dist -= dt * (dist < 320 ? 45 : 85);
    if (dist <= 0) dist = 1700;
    drawMap();
    tickMap();
  }
  function tickMap() {
    if (mapRaf || RM || !visible || S.page !== 1) return;
    mapLast = performance.now(); mapRaf = requestAnimationFrame(mapLoop);
  }
  if (RM) dist = 280;
  drawMap();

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
  seg('#uPowerSeg', (v) => { S.power = +v; });
  const relay = $('#uRelay');
  relay.addEventListener('click', () => {
    S.relay = !S.relay; relay.classList.toggle('is-on', S.relay); relay.setAttribute('aria-checked', S.relay);
    $('#uSetNote').textContent = S.relay ? 'Your unit passes voice along for riders who are out of each other’s range.' : 'Your unit only talks and listens. Other riders will not be relayed through you.';
  });

  if (ex.hint) ex.hint.textContent = 'This is the unit’s screen. Swipe it, tap it, try it.';
  paint();
  go(0, true);
})();

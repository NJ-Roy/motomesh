/* MotoMesh — app page. One shared state drives a phone mock-up and a unit mock-up,
   so a change on either side shows up on the other. Demo only: nothing is sent anywhere. */
(() => {
  'use strict';
  const $ = (s, r = document) => r.querySelector(s);
  const $$ = (s, r = document) => [...r.querySelectorAll(s)];
  const phone = $('#phone'), mu = $('#mu');
  if (!phone || !mu) return;
  const RM = matchMedia('(prefers-reduced-motion: reduce)').matches;

  const S = { tab: 'ride', dest: null, nav: false, shared: false, handsfree: false, talking: false,
              music: true, calls: true, dark: true, miles: false, relay: true, power: 'Auto' };
  const RIDERS = [['Priya', 0.3, 'Strong'], ['Amit', 0.8, 'Good'], ['Kiran', 1.4, 'Weak']];
  const dist = (km) => S.miles ? (km * 0.621).toFixed(1) + ' mi' : km.toFixed(1) + ' km';
  const short = (m) => S.miles ? Math.round(m * 1.094 / 10) * 10 + ' yd' : m + ' m';

  const wire = $('#wire'), log = $('#syncLog'), toastEl = $('#muToast');
  let toastT = 0;
  const toast = (m) => { toastEl.textContent = m; toastEl.classList.add('on'); clearTimeout(toastT); toastT = setTimeout(() => toastEl.classList.remove('on'), 2600); };
  const flash = (el) => { if (!el) return; el.classList.remove('flash'); void el.offsetWidth; el.classList.add('flash'); };
  // from: 'phone' | 'unit'. Sends the dot down the wire, names what happened, and marks what changed on the far side
  const sync = (from, what, target) => {
    wire.classList.remove('to-unit', 'to-phone'); void wire.offsetWidth;
    wire.classList.add(from === 'phone' ? 'to-unit' : 'to-phone');
    log.innerHTML = (from === 'phone' ? 'Phone <b>→</b> unit: ' : 'Unit <b>→</b> phone: ') + what;
    setTimeout(() => flash(target), RM ? 0 : 520);
  };

  const sw = (k) => $(`[data-set="${k}"]`, phone);
  function render() {
    $$('.ph-tab', phone).forEach((t) => { t.hidden = t.dataset.tab !== S.tab; });
    $$('.ph-tabs button', phone).forEach((b) => b.setAttribute('aria-selected', b.dataset.go === S.tab));
    ['handsfree', 'music', 'calls', 'dark', 'miles', 'relay'].forEach((k) => sw(k).setAttribute('aria-checked', S[k]));

    // ride
    const map = $('#phMap');
    map.classList.toggle('routed', !!S.dest);
    map.classList.toggle('light', !S.dark);
    $$('#phPlaces button').forEach((b) => b.setAttribute('aria-pressed', !!S.dest && b.dataset.place === S.dest.place));
    $('#phRouteCard').hidden = !S.dest;
    if (S.dest) {
      $('#phDest').textContent = S.dest.place;
      $('#phEta').textContent = `${S.dest.min} min · ${dist(S.dest.km)}`;
      const st = $('#phStart'); st.textContent = S.nav ? 'Stop' : 'Start'; st.className = 'ph-btn ' + (S.nav ? 'stop' : 'go');
      $('#phShare').textContent = S.shared ? 'Stop sharing' : 'Share with group';
    }
    // talk
    $('#phRiders').innerHTML = RIDERS.map(([n, km, sig]) =>
      `<li><i>${n[0]}</i><span>${n}<small>${dist(km)} away</small></span><em class="${sig === 'Weak' ? 'weak' : ''}">${sig} signal</em></li>`).join('');
    const pp = $('#phPtt'), up = $('#muPtt');
    const cls = S.talking ? 'tx' : S.handsfree ? 'hf' : '';
    pp.className = 'ph-ptt ' + cls; up.className = 'mu-ptt ' + cls;
    pp.textContent = S.talking ? 'Talking' : S.handsfree ? 'Speak and it sends' : 'Hold to talk';
    up.innerHTML = S.talking ? 'TALKING' : S.handsfree ? 'HANDS-<br>FREE' : 'HOLD<br>TO TALK';
    // unit
    mu.classList.toggle('nav', S.nav);
    mu.classList.toggle('light', !S.dark);
    $('#muBanner').hidden = !S.nav;
    $('#muTurn').textContent = `${short(300)} · Turn right`;
    $('#muHf').setAttribute('aria-pressed', S.handsfree);
    $('#muRelay').setAttribute('aria-pressed', S.relay);
    $('#muMusic').classList.toggle('off', !S.music);
    $$('#phPower button').forEach((b) => b.setAttribute('aria-pressed', b.dataset.p === S.power));
    $('#muPower').textContent = 'power ' + S.power.toLowerCase();
  }

  /* phone → unit */
  $$('.ph-tabs button', phone).forEach((b) => b.addEventListener('click', () => { S.tab = b.dataset.go; render(); }));
  $('#phPlaces').addEventListener('click', (e) => {
    const b = e.target.closest('button'); if (!b) return;
    S.dest = { place: b.dataset.place, min: +b.dataset.min, km: +b.dataset.km }; S.nav = false; S.shared = false;
    render(); log.textContent = `Route to ${S.dest.place} is ready. Press Start to put it on the unit.`;
  });
  $('#phStart').addEventListener('click', () => {
    S.nav = !S.nav; render();
    sync('phone', S.nav ? `route to ${S.dest.place}, with turn-by-turn` : 'navigation stopped', S.nav ? $('#muBanner') : $('#muGroup'));
  });
  $('#phShare').addEventListener('click', () => {
    S.shared = !S.shared; render();
    if (S.shared) toast(`Route to ${S.dest.place} shared with 6 riders`);
    sync('phone', S.shared ? 'route shared with the whole group' : 'route sharing stopped', toastEl);
  });
  const LABEL = { handsfree: 'hands-free', music: 'music on the unit', calls: 'incoming calls', dark: 'dark map', miles: 'miles', relay: 'relay for the group' };
  const TARGET = { handsfree: '#muHf', music: '#muMusic', calls: '#muPhone', dark: '#miniUnit', miles: '#miniUnit', relay: '#muRelay' };
  $$('[data-set]', phone).forEach((b) => b.addEventListener('click', () => {
    const k = b.dataset.set; S[k] = !S[k];
    if (k === 'handsfree') S.talking = false;
    render();
    sync('phone', `${LABEL[k]} ${S[k] ? 'on' : 'off'}`, $(TARGET[k]));
  }));
  $('#phPower').addEventListener('click', (e) => {
    const b = e.target.closest('button'); if (!b) return;
    S.power = b.dataset.p; render();
    sync('phone', S.power === 'Auto' ? 'radio power back on automatic' : `radio power fixed at ${S.power.toLowerCase()}`, $('#muPower'));
  });
  $('#phCompose').addEventListener('submit', (e) => {
    e.preventDefault();
    const inp = $('#phText'), m = inp.value.trim(); if (!m) return;
    const li = document.createElement('li'); li.className = 'me'; li.textContent = m;
    const list = $('#phMsgs'); list.appendChild(li); while (list.children.length > 3) list.firstChild.remove();
    inp.value = ''; toast('You: ' + m);
    sync('phone', 'message shown on every unit', toastEl);
  });
  $('#phTestCall').addEventListener('click', () => {
    if (!S.calls) { log.textContent = 'Incoming calls are switched off for the unit. Turn them on above.'; return; }
    $('#muCall').hidden = false; sync('phone', 'incoming call from Priya', $('#miniUnit'));
  });

  // hold to talk, from either side
  const hold = (el, from) => {
    const down = (e) => { if (S.handsfree) return; e.preventDefault(); S.talking = true; render(); sync(from, 'you are talking to the group', from === 'phone' ? $('#muPtt') : $('#phLink')); };
    const up = () => { if (S.talking) { S.talking = false; render(); } };
    el.addEventListener('pointerdown', down);
    ['pointerup', 'pointerleave', 'pointercancel'].forEach((ev) => el.addEventListener(ev, up));
    el.addEventListener('keydown', (e) => { if ((e.key === ' ' || e.key === 'Enter') && !e.repeat) down(e); });
    el.addEventListener('keyup', up);
  };
  hold($('#phPtt'), 'phone'); hold($('#muPtt'), 'unit');

  /* unit → phone */
  $('#muHf').addEventListener('click', () => {
    S.handsfree = !S.handsfree; S.talking = false; S.tab = 'talk'; render();
    sync('unit', `hands-free ${S.handsfree ? 'on' : 'off'}`, sw('handsfree'));
  });
  $('#muRelay').addEventListener('click', () => {
    S.relay = !S.relay; S.tab = 'settings'; render();
    sync('unit', `relay for the group ${S.relay ? 'on' : 'off'}`, sw('relay'));
  });
  const endCall = (how) => { $('#muCall').hidden = true; sync('unit', `call ${how} from the handlebar`, $('#phLink')); };
  $('#muAnswer').addEventListener('click', () => endCall('answered'));
  $('#muReject').addEventListener('click', () => endCall('rejected'));

  render();

  // a hand walks through it once, until a real person takes over
  if (window.MMDemoTaps) {
    const q = (s) => $(s);
    window.MMDemoTaps($('.sync'), [
      { el: q('#phPlaces button'), fx: 0.6 }, { el: q('#phStart'), fx: 0.6 },
      { el: q('[data-go="talk"]'), fx: 0.55, fy: 0.4 }, { el: sw('handsfree'), fx: 0.6 },
      { el: q('#muRelay'), fx: 0.6 }, { el: sw('dark'), fx: 0.6 },
      { el: q('#muRelay'), fx: 0.6 }, { el: sw('dark'), fx: 0.6 },
      { el: q('[data-go="talk"]'), fx: 0.55, fy: 0.4 }, { el: sw('handsfree'), fx: 0.6 },
      { el: q('[data-go="ride"]'), fx: 0.55, fy: 0.4 }, { el: q('#phStart'), fx: 0.6 },
    ], { every: 3000, passes: 2 });
  }
})();

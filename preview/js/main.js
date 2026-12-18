/* MotoMesh site — interactions. No dependencies. */
(() => {
  'use strict';
  document.documentElement.classList.add('js');

  const RM = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const $ = (s, r = document) => r.querySelector(s);
  const $$ = (s, r = document) => [...r.querySelectorAll(s)];
  const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
  const lerp = (a, b, t) => a + (b - a) * t;

  const C = {
    road: '#1d1e1a', roadEdge: '#2a2b26', dash: '#3d3e37',
    chalk: '#ece8df', mute: '#8d897d', signal: '#ff4f12', go: '#35c97a',
  };
  const NAMES = ['You', 'Priya', 'Amit', 'Sam', 'Kiran', 'Dev', 'Meera', 'Arjun'];
  const MAX_RELAYS = 4;

  /* ── ghost hand: performs a gesture on a real control so nobody has to be told it is live ── */
  const HAND_D = 'M10 15V5.5a2.5 2.5 0 0 1 5 0V14l6.6 1.3a3 3 0 0 1 2.4 3.3l-.9 7.4A6 6 0 0 1 17.2 31h-3.4a6 6 0 0 1-4.7-2.3L3.6 21.6a2.2 2.2 0 0 1 3.3-2.9L10 21.5z';
  const HAND = typeof Path2D === 'function' ? new Path2D(HAND_D) : null;
  function ghost(box) {
    const el = document.createElement('span');
    el.className = 'ghost'; el.setAttribute('aria-hidden', 'true');
    el.innerHTML = `<i></i><svg viewBox="0 0 28 34"><path d="${HAND_D}"/></svg>`;
    box.appendChild(el);
    const api = {
      el,
      at(x, y) { el.style.translate = `${x}px ${y}px`; el.classList.add('on'); },
      to(target, fx = 0.5, fy = 0.6) {                    // fingertip to a point inside target
        const b = box.getBoundingClientRect(), r = target.getBoundingClientRect();
        api.at(r.left - b.left + r.width * fx, r.top - b.top + r.height * fy);
      },
      press(on) { el.classList.toggle('down', !!on); },
      tap() { el.classList.add('down'); setTimeout(() => el.classList.remove('down'), 420); },
      hide() { el.classList.remove('on', 'down'); },
    };
    return api;
  }
  // taps through a control's options while it is on screen, until a real person uses it
  function demoTaps(box, steps, { every = 3200, passes = 1, watch = box } = {}) {
    if (RM || !('IntersectionObserver' in window)) return;
    const h = ghost(box);
    let i = 0, vis = false, done = false;
    const stop = () => { if (done) return; done = true; clearInterval(timer); h.hide(); };
    ['pointerdown', 'keydown'].forEach((ev) => watch.addEventListener(ev, (e) => { if (e.isTrusted) stop(); }, true));
    new IntersectionObserver((e) => { vis = e[0].isIntersecting; }, { threshold: 0.6 }).observe(box);
    const timer = setInterval(() => {
      if (done || !vis || document.hidden) return;
      if (i >= steps.length * passes) { stop(); return; }
      const s = steps[i++ % steps.length];
      h.to(s.el, s.fx ?? 0.78, s.fy ?? 0.68);
      setTimeout(() => { if (!done) { h.tap(); s.el.click(); } }, 850);
      setTimeout(() => { if (!done && i >= steps.length * passes) stop(); }, 2000);
    }, every);
  }
  window.MMGhost = ghost; window.MMDemoTaps = demoTaps;

  /* ────────────────────────────────────────────────────────────
     Mesh: riders on a road, links, relay tree, voice pulses.
     Used twice: ambient in the hero, interactive in Fig. 01.
     ──────────────────────────────────────────────────────────── */
  class Mesh {
    constructor(canvas, o = {}) {
      this.c = canvas;
      this.g = canvas.getContext('2d');
      this.o = o;
      this.n = o.count || 8;
      this.spread = this.spreadT = o.spread ?? 0.46;
      this.nodes = NAMES.slice(0, this.n).map((name, i) => ({
        name, i, on: true, ox: 0, oy: 0, tx: 0, ty: 0, x: 0, y: 0,
        depth: -1, parent: -1, relay: false, reached: false, fade: 1,
      }));
      this.W = this.H = 0;
      this.drag = null;
      this.hover = -1;
      this.visible = false;
      this.raf = 0;
      this.last = 0;
      this.sig = '';
      this.timers = [];

      new ResizeObserver(() => { this.resize(); this.frame(performance.now(), true); }).observe(canvas);
      new IntersectionObserver((e) => {
        this.visible = e[0].isIntersecting;
        if (this.visible) this.kick();
      }, { threshold: 0.02 }).observe(canvas);
      if (o.interactive) this.bind();
      this.resize();
      this.frame(performance.now(), true);
    }

    resize() {
      const r = this.c.getBoundingClientRect();
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      this.W = Math.max(1, r.width);
      this.H = Math.max(1, r.height);
      this.c.width = Math.round(this.W * dpr);
      this.c.height = Math.round(this.H * dpr);
      this.g.setTransform(dpr, 0, 0, dpr, 0, 0);
      this.pad = this.W * (this.o.interactive ? 0.08 : 0.04);
      this.Wp = this.W - 2 * this.pad;
      this.x0 = this.pad;
      this.midF = 0.5;
      if (this.o.auto) {
        // hero: keep the ride clear of the headline. Right half on wide screens, a band above it on phones
        const wide = this.W > 900;
        this.x0 = this.W * (wide ? 0.47 : 0.05);
        this.Wp = this.W * (wide ? 0.49 : 0.9);
        this.midF = wide ? 0.4 : 0.15;
      }
      this.R = this.Wp * 0.215;
    }

    path(s) {
      const amp = Math.min(this.H, this.Wp * 0.5);
      const mid = this.H * this.midF;
      return {
        x: this.x0 + s * this.Wp,
        y: mid + Math.sin(s * Math.PI * 2.1 + 0.5) * amp * 0.2 + Math.sin(s * Math.PI * 5.3 + 1) * amp * 0.045,
      };
    }

    kick() {
      if (this.raf) return;
      this.last = performance.now();
      const loop = (now) => {
        this.raf = 0;
        if (!this.visible) return;
        this.frame(now, false);
        if (!RM || this.drag || this.moving) this.raf = requestAnimationFrame(loop);
      };
      this.raf = requestAnimationFrame(loop);
    }

    frame(now, still) {
      const dt = still ? 0 : Math.min(0.05, (now - this.last) / 1000);
      this.last = now;
      const t = RM ? 0 : now / 1000;
      this.step(t, dt, still);
      this.solve();
      this.draw(t);
      this.report();
    }

    step(t, dt, still) {
      const k = still || RM ? 1 : Math.min(1, dt * 3.2);
      if (this.o.auto && !RM) {
        this.spreadT = 0.5 + 0.26 * Math.sin(t * 0.21);
        const tail = this.nodes[this.n - 1];
        const ph = (t % 26) / 26;                         // tail drifts off and comes back
        tail.ty = ph > 0.55 && ph < 0.8 ? -this.H * 0.2 : 0;
        tail.tx = ph > 0.55 && ph < 0.8 ? -this.Wp * 0.1 : 0;
      }
      if (this.o.interactive && !this.touched && !RM && !still && HAND) this.demo(dt);
      this.spread = lerp(this.spread, this.spreadT, k);
      let moving = Math.abs(this.spread - this.spreadT) > 0.002;
      for (const p of this.nodes) {
        p.ox = lerp(p.ox, p.tx, k);
        p.oy = lerp(p.oy, p.ty, k);
        if (Math.abs(p.ox - p.tx) + Math.abs(p.oy - p.ty) > 0.5) moving = true;
        const wob = RM ? 0 : 0.008 * Math.sin(t * 0.6 + p.i * 1.9);
        const s = 0.5 + (0.5 - p.i / (this.n - 1)) * this.spread * 0.9 + wob;
        const q = this.path(clamp(s, 0, 1));
        p.x = clamp(q.x + p.ox, 14, this.W - 14);
        p.y = clamp(q.y + p.oy, 50, this.H - 46);
        const f = p.on ? 1 : 0.35;
        p.fade = lerp(p.fade, f, k);
      }
      this.moving = moving;
    }

    /* until someone touches the diagram, a hand shows the moves: drag the tail away and back,
       switch a rider off and on, then (via onDemo) stretch the group with the slider */
    demo(dt) {
      this.demoT = (this.demoT || 0) + dt;
      const T = this.demoT % 17, N = this.nodes, tail = N[this.n - 1], mid = N[2];
      if (T < 1 || this.demoDir === undefined) this.demoDir = this.path(0.5 - 0.45 * this.spread).y > this.H / 2 ? -1 : 1;
      const pull = T > 1.2 && T < 3.6;
      tail.tx = pull ? -this.Wp * 0.04 : 0;
      tail.ty = pull ? this.demoDir * this.H * 0.4 : 0;
      mid.on = !(T > 7.2 && T < 9.2);
      let tgt = null, down = false, snap = false;
      if (T < 6.2) { tgt = tail; down = T > 1 && T < 5.6; snap = down; }
      else if (T < 10.2) { tgt = mid; down = (T > 7.2 && T < 7.6) || (T > 9.2 && T < 9.6); }
      this.hdown = down;
      if (tgt) {
        if (this.hx === undefined || this.ha < 0.03) { this.hx = tgt.x + 46; this.hy = tgt.y + 58; }
        const k = snap ? Math.min(1, dt * 14) : Math.min(1, dt * 4.5);
        this.hx = lerp(this.hx, tgt.x, k); this.hy = lerp(this.hy, tgt.y, k);
      }
      this.ha = lerp(this.ha || 0, tgt ? 1 : 0, Math.min(1, dt * 6));
      if (this.o.onDemo) this.o.onDemo(T, this);
    }
    endDemo(held) {
      if (this.touched) return;
      this.touched = true;
      const N = this.nodes, tail = N[this.n - 1];
      N[2].on = true;
      if (held === tail.i) { tail.tx = tail.ox; tail.ty = tail.oy; } else { tail.tx = 0; tail.ty = 0; }
      if (this.o.onDemoEnd) this.o.onDemoEnd();
    }

    solve() {
      const N = this.nodes, R2 = this.R * this.R;
      for (const p of N) { p.depth = -1; p.parent = -1; p.relay = false; p.reached = false; }
      N[0].depth = 0; N[0].reached = true;
      const q = [0];
      while (q.length) {
        const a = N[q.shift()];
        if (a.depth > MAX_RELAYS) continue;               // illustration only: reach runs out eventually
        // nearest-first keeps the picture tidy
        const next = N.filter((b) => b.on && b.depth < 0 && (a.x - b.x) ** 2 + (a.y - b.y) ** 2 <= R2);
        for (const b of next) { b.depth = a.depth + 1; b.parent = a.i; b.reached = true; q.push(b.i); }
      }
      // a rider only counts as a relay if someone further out depends on it
      for (const p of N) if (p.reached && p.parent > 0) N[p.parent].relay = true;
      // prune relays whose children could all hear an earlier-depth relay — keeps the set small
      for (const p of N) {
        if (!p.reached || p.depth < 2) continue;
        let best = N[p.parent], bd = Infinity;
        for (const c of N) {
          if (!c.reached || c.depth !== p.depth - 1) continue;
          const d = (c.x - p.x) ** 2 + (c.y - p.y) ** 2;
          if (d <= R2 && c.relay && d < bd) { bd = d; best = c; }
        }
        p.parent = best.i;
      }
      for (const p of N) p.relay = false;
      for (const p of N) if (p.reached && p.parent > 0) N[p.parent].relay = true;
    }

    report() {
      if (!this.o.onState) return;
      const N = this.nodes, others = N.slice(1);
      const on = others.filter((p) => p.on);
      const reached = on.filter((p) => p.reached);
      const relays = N.filter((p) => p.relay);
      const maxRelays = reached.reduce((m, p) => Math.max(m, p.depth - 1), 0);
      const st = {
        total: on.length, reached: reached.length,
        relays: relays.map((p) => p.name), maxRelays,
        tier: maxRelays <= 1 ? 'Full' : maxRelays === 2 ? 'Balanced' : 'Reach',
        lost: on.filter((p) => !p.reached).map((p) => p.name),
        off: others.filter((p) => !p.on).map((p) => p.name),
      };
      const sig = JSON.stringify(st);
      if (sig !== this.sig) { this.sig = sig; this.o.onState(st); }
    }

    draw(t) {
      const g = this.g, N = this.nodes, W = this.W, H = this.H, live = !!this.o.interactive;
      g.clearRect(0, 0, W, H);

      // road
      g.lineCap = 'round'; g.lineJoin = 'round';
      const trace = () => {
        g.beginPath();
        const a = live ? -0.12 : -1.3, b = live ? 1.12 : 1.3, n = live ? 80 : 200;
        for (let i = 0; i <= n; i++) {
          const s = a + (i / n) * (b - a), q = this.path(s);
          i ? g.lineTo(q.x, q.y) : g.moveTo(q.x, q.y);
        }
      };
      const rw = clamp(W * 0.034, 18, 40);
      trace(); g.strokeStyle = C.roadEdge; g.lineWidth = rw + 3; g.stroke();
      trace(); g.strokeStyle = C.road; g.lineWidth = rw; g.stroke();
      trace(); g.strokeStyle = C.dash; g.lineWidth = 1.5; g.setLineDash([10, 14]);
      g.lineDashOffset = RM ? 0 : -t * 22; g.stroke(); g.setLineDash([]);

      // your radio range
      const you = N[0];
      g.beginPath(); g.arc(you.x, you.y, this.R, 0, Math.PI * 2);
      g.strokeStyle = 'rgba(255,79,18,.22)'; g.lineWidth = 1; g.setLineDash([3, 6]); g.stroke(); g.setLineDash([]);
      if (this.hover > 0 && N[this.hover].on) {
        const h = N[this.hover];
        g.beginPath(); g.arc(h.x, h.y, this.R, 0, Math.PI * 2);
        g.strokeStyle = 'rgba(236,232,223,.16)'; g.setLineDash([3, 6]); g.stroke(); g.setLineDash([]);
      }

      // all links in range (faint), then the route the voice takes
      const R2 = this.R * this.R;
      g.lineWidth = 1; g.strokeStyle = 'rgba(236,232,223,.09)';
      for (let i = 0; i < N.length; i++) for (let j = i + 1; j < N.length; j++) {
        const a = N[i], b = N[j];
        if (!a.on || !b.on || !a.reached || !b.reached) continue;
        if ((a.x - b.x) ** 2 + (a.y - b.y) ** 2 > R2) continue;
        g.beginPath(); g.moveTo(a.x, a.y); g.lineTo(b.x, b.y); g.stroke();
      }
      g.lineWidth = 1.6; g.strokeStyle = 'rgba(255,79,18,.75)';
      for (const p of N) {
        if (!p.reached || p.parent < 0) continue;
        const a = N[p.parent];
        g.beginPath(); g.moveTo(a.x, a.y); g.lineTo(p.x, p.y); g.stroke();
      }

      // voice pulses travelling hop by hop
      const P = 1.9, hop = 0.2, tau = t % P;
      if (!RM) {
        for (const p of N) {
          if (!p.reached || p.parent < 0) continue;
          const f = (tau - (p.depth - 1) * hop) / hop;
          if (f < 0 || f > 1) continue;
          const a = N[p.parent];
          g.beginPath(); g.arc(lerp(a.x, p.x, f), lerp(a.y, p.y, f), 3.2, 0, Math.PI * 2);
          g.fillStyle = C.chalk; g.fill();
        }
      }

      // riders
      const r0 = live ? 8 : 6;
      g.textAlign = 'center'; g.textBaseline = 'top';
      for (const p of N) {
        g.globalAlpha = p.fade;
        const isYou = p.i === 0;
        if (!RM && p.reached) {                              // ring when the voice arrives
          const f = (tau - p.depth * hop) / 0.55;
          if (f > 0 && f < 1) {
            g.beginPath(); g.arc(p.x, p.y, r0 + 3 + f * 16, 0, Math.PI * 2);
            g.strokeStyle = isYou || p.relay ? `rgba(255,79,18,${0.7 * (1 - f)})` : `rgba(53,201,122,${0.6 * (1 - f)})`;
            g.lineWidth = 1.5; g.stroke();
          }
        }
        if (p.relay) {
          g.beginPath(); g.arc(p.x, p.y, r0 + 4.5, 0, Math.PI * 2);
          g.strokeStyle = C.signal; g.lineWidth = 1.6; g.stroke();
        }
        g.beginPath(); g.arc(p.x, p.y, isYou ? r0 + 2 : r0, 0, Math.PI * 2);
        if (!p.on) {
          g.strokeStyle = C.mute; g.lineWidth = 1.5; g.stroke();
          g.beginPath(); g.moveTo(p.x - 4, p.y - 4); g.lineTo(p.x + 4, p.y + 4);
          g.moveTo(p.x + 4, p.y - 4); g.lineTo(p.x - 4, p.y + 4); g.stroke();
        } else if (!p.reached) {
          g.fillStyle = '#131411'; g.fill(); g.strokeStyle = C.mute; g.lineWidth = 1.5; g.stroke();
        } else {
          g.fillStyle = isYou ? C.signal : C.go; g.fill();
        }
        if (live) {
          g.font = '600 13px Archivo, system-ui, sans-serif';
          g.fillStyle = p.on && p.reached ? C.chalk : C.mute;
          // labels alternate above / below the road so neighbours never collide
          const up = p.i % 2 === 1, two = !isYou && W > 600;
          const ny = up ? p.y - r0 - (two ? 38 : 24) : p.y + r0 + 9;
          g.fillText(p.name, p.x, ny);
          if (two) {
            g.font = '11px "IBM Plex Mono", ui-monospace, monospace';
            g.fillStyle = C.mute;
            const lab = !p.on ? 'off' : !p.reached ? 'no link' : p.depth === 1 ? 'direct' : `${p.depth - 1} relay${p.depth > 2 ? 's' : ''}`;
            g.fillText(lab, p.x, ny + 16);
          }
        }
        g.globalAlpha = 1;
      }

      // the demo hand (see demo()); with reduced motion, a still ring marks a rider to grab instead
      if (live && !this.touched && !RM && HAND && this.ha > 0.02) {
        g.save();
        g.globalAlpha = this.ha;
        g.translate(this.hx, this.hy);
        if (this.hdown) {
          g.beginPath(); g.arc(0, 0, 17, 0, Math.PI * 2);
          g.strokeStyle = 'rgba(255,79,18,.9)'; g.lineWidth = 2; g.stroke();
        } else g.translate(4, 7);
        const sc = this.hdown ? 1.08 : 1.22;
        g.scale(sc, sc); g.translate(-12.5, -3);
        g.shadowColor = 'rgba(0,0,0,.5)'; g.shadowBlur = 8; g.shadowOffsetY = 3;
        g.fillStyle = '#f6f3ec'; g.fill(HAND);
        g.shadowColor = 'transparent';
        g.strokeStyle = '#131411'; g.lineWidth = 1.6; g.lineJoin = 'round'; g.stroke(HAND);
        g.restore();
      } else if (live && !this.touched && RM) {
        const p = N[N.length - 1];
        g.beginPath(); g.arc(p.x, p.y, 22, 0, Math.PI * 2);
        g.strokeStyle = 'rgba(236,232,223,.7)'; g.lineWidth = 2; g.setLineDash([5, 5]); g.stroke(); g.setLineDash([]);
      }
    }

    /* interaction */
    hit(x, y, reach = 30) {
      let best = -1, bd = reach * reach;
      for (const p of this.nodes) {
        const d = (p.x - x) ** 2 + (p.y - y) ** 2;
        if (d < bd) { bd = d; best = p.i; }
      }
      return best;
    }
    pos(e) { const r = this.c.getBoundingClientRect(); return { x: e.clientX - r.left, y: e.clientY - r.top }; }

    bind() {
      const c = this.c;
      c.addEventListener('pointerdown', (e) => {
        const m = this.pos(e), i = this.hit(m.x, m.y, e.pointerType === 'touch' ? 42 : 30);
        if (i < 0) return;
        this.endDemo(i);
        this.drag = { i, x: m.x, y: m.y, moved: false, id: e.pointerId };
        try { c.setPointerCapture(e.pointerId); } catch (_) {}
        c.style.cursor = 'grabbing';
        this.kick();
      });
      c.addEventListener('pointermove', (e) => {
        const m = this.pos(e);
        if (!this.drag) {
          const h = this.hit(m.x, m.y);
          if (h !== this.hover) { this.hover = h; c.style.cursor = h >= 0 ? 'grab' : 'default'; if (RM) this.frame(performance.now(), true); }
          return;
        }
        const d = this.drag, p = this.nodes[d.i];
        const dx = m.x - d.x, dy = m.y - d.y;
        if (!d.moved && Math.hypot(dx, dy) < 6) return;
        if (!d.moved) { d.moved = true; this.o.onTouch && this.o.onTouch(); }
        p.ox = p.tx = p.tx + dx; p.oy = p.ty = p.ty + dy;
        d.x = m.x; d.y = m.y;
        if (RM) this.frame(performance.now(), true);
      });
      const end = (e) => {
        const d = this.drag;
        if (!d) return;
        this.drag = null;
        c.style.cursor = 'grab';
        if (!d.moved && e.type === 'pointerup' && d.i > 0) {
          this.nodes[d.i].on = !this.nodes[d.i].on;
          this.o.onTouch && this.o.onTouch();
        }
        this.frame(performance.now(), true);
        this.kick();
      };
      // touch: claim the gesture only when it starts on a rider, so the page still scrolls from anywhere else
      c.addEventListener('touchstart', (e) => {
        const t = e.touches[0], r = c.getBoundingClientRect();
        if (e.touches.length === 1 && this.hit(t.clientX - r.left, t.clientY - r.top, 42) >= 0) e.preventDefault();
      }, { passive: false });
      c.addEventListener('pointerup', end);
      c.addEventListener('pointercancel', end);
      c.addEventListener('pointerleave', () => { if (!this.drag) { this.hover = -1; } });
    }

    clearTimers() { this.timers.forEach(clearTimeout); this.timers = []; }
    setSpread(v) { this.spreadT = v; this.settle(); }
    settle() {
      this.moving = true;
      if (RM || !this.visible) this.frame(performance.now(), true);   // off screen: jump straight to the result
      else this.kick();
    }
    dropRelay() {
      const N = this.nodes;
      // pick the rider the most others depend on; fall back to the middle of the pack
      const kids = (p) => N.filter((c) => c.reached && c.parent === p.i).length;
      const midI = (this.n - 1) / 2;
      const cand = N.filter((p) => p.i > 0 && p.on).sort((a, b) => kids(b) - kids(a) || Math.abs(a.i - midI) - Math.abs(b.i - midI))[0];
      if (cand) cand.on = false;
      this.settle();
      return cand ? cand.name : null;
    }
    detour() {
      const tail = this.nodes[this.n - 1];
      tail.on = true;
      tail.tx = -this.Wp * 0.04; tail.ty = (tail.y > this.H / 2 ? -1 : 1) * this.H * 0.42;
      this.settle();
      this.timers.push(setTimeout(() => { tail.tx = 0; tail.ty = 0; this.settle(); }, RM ? 2200 : 4200));
    }
    reset(spread) {
      this.clearTimers();
      for (const p of this.nodes) { p.on = true; p.tx = p.ty = 0; }
      this.spreadT = spread;
      this.settle();
    }
  }

  /* hero: ambient */
  const heroC = $('#heroMesh');
  if (heroC) new Mesh(heroC, { auto: true, count: 8, spread: 0.5 });

  /* Fig. 01: interactive */
  const playC = $('#playMesh');
  if (playC) {
    const el = { reached: $('#roReached'), relays: $('#roRelays'), voice: $('#roVoice'), msg: $('#roMsg'), hint: $('#playHint'), spread: $('#spread'), out: $('#spreadOut') };
    const list = (a) => a.length < 2 ? a.join('') : a.slice(0, -1).join(', ') + ' and ' + a[a.length - 1];
    const ro = $('.readout'), sg = RM ? null : ghost(el.spread.parentElement);
    if (sg) { sg.el.classList.add('live'); if (ro) ro.setAttribute('aria-live', 'off'); }   // quiet for screen readers while the demo plays
    const syncSpread = () => { el.out.textContent = ((el.spread.value / 100) * 7).toFixed(1) + ' km'; };
    const mesh = new Mesh(playC, {
      interactive: true, spread: el.spread.value / 100,
      count: playC.getBoundingClientRect().width < 560 ? 6 : 8,   // fewer riders on a phone so labels stay readable
      onTouch: () => el.hint.classList.add('is-gone'),
      onDemo: (T, m) => {                                   // the hand drags the real slider for a moment
        if (!sg) return;
        if (T > 10.6 && T < 16) {
          const u = clamp((T - 11.4) / 4, 0, 1), sn = Math.sin(u * Math.PI * 2);
          const v = Math.round(46 + (sn > 0 ? 42 : 24) * sn);
          if (+el.spread.value !== v) { el.spread.value = v; m.spreadT = v / 100; syncSpread(); }
          const w = el.spread.getBoundingClientRect().width;
          sg.to(el.spread, (10 + ((v - 20) / 80) * (w - 20)) / w, 0.55);
          sg.press(u > 0 && u < 1);
        } else sg.hide();
      },
      onDemoEnd: () => { if (sg) sg.hide(); if (ro) ro.setAttribute('aria-live', 'polite'); },
      onState: (s) => {
        el.reached.textContent = `${s.reached} of ${s.total}`;
        el.reached.classList.toggle('is-warn', s.reached < s.total);
        el.relays.textContent = s.relays.length;
        el.voice.textContent = s.reached ? s.tier : '—';
        let m;
        if (!s.total) m = 'Every other unit is switched off. Tap a rider to bring them back.';
        else if (!s.reached) m = 'Nobody is in radio range of you. Close the gap and they rejoin by themselves.';
        else if (s.lost.length) {
          m = `${list(s.lost)} ${s.lost.length > 1 ? 'are' : 'is'} out of reach for now. ` +
              (s.maxRelays >= MAX_RELAYS ? 'The group is strung out too far, so the tail hears you again once it closes up.' : 'They rejoin on their own as soon as any unit can hear them.');
        } else if (!s.relays.length) m = 'Everyone hears you directly. Full voice quality, no relays needed.';
        else m = `${list(s.relays)} ${s.relays.length > 1 ? 'are' : 'is'} carrying your voice further down the road.` + (s.tier !== 'Full' ? ` Voice has stepped down to ${s.tier} quality to keep it in real time.` : '');
        if (s.off.length && s.reached) m = `${list(s.off)} ${s.off.length > 1 ? 'are' : 'is'} switched off. ` + m;
        el.msg.textContent = m;
      },
    });
    el.spread.addEventListener('input', () => { mesh.endDemo(); mesh.setSpread(el.spread.value / 100); syncSpread(); el.hint.classList.add('is-gone'); });
    syncSpread();
    $('#actDrop').addEventListener('click', () => { mesh.endDemo(); mesh.dropRelay(); el.hint.classList.add('is-gone'); });
    $('#actDetour').addEventListener('click', () => { mesh.endDemo(); mesh.detour(); el.hint.classList.add('is-gone'); });
    $('#actReset').addEventListener('click', () => { mesh.endDemo(); el.spread.value = 46; syncSpread(); mesh.reset(0.46); });
  }

  /* ────────────────────────────────────────────────────────────
     Fig. 03: wind-noise illustration
     ──────────────────────────────────────────────────────────── */
  const wc = $('#windCanvas'), ns = $('#nsSwitch');
  if (wc && ns) {
    const g = wc.getContext('2d');
    let W = 0, H = 0, on = true, amt = 0.05, vis = false, raf = 0, last = 0;
    const size = () => {
      const r = wc.getBoundingClientRect(), dpr = Math.min(window.devicePixelRatio || 1, 2);
      W = r.width; H = r.height;
      wc.width = Math.round(W * dpr); wc.height = Math.round(H * dpr);
      g.setTransform(dpr, 0, 0, dpr, 0, 0);
    };
    const hash = (a, b) => { const x = Math.sin(a * 127.1 + b * 311.7) * 43758.5453; return x - Math.floor(x); };
    const speech = (p) => {
      const env = Math.max(0, 0.3 + Math.sin(p * 0.55) * 0.5 + Math.sin(p * 0.21 + 1.3) * 0.4);
      return Math.min(1, env) * (0.55 + 0.45 * Math.abs(Math.sin(p * 3.7) * Math.cos(p * 1.9)));
    };
    const draw = (t) => {
      g.clearRect(0, 0, W, H);
      const step = W < 500 ? 6 : 7, n = Math.floor(W / step), mid = H / 2;
      const tick = Math.floor(t * 14);
      for (let i = 0; i < n; i++) {
        const p = t * 2.2 + i * 0.16;
        const v = speech(p);
        const gust = 0.45 + 0.55 * Math.abs(Math.sin(t * 0.7 + i * 0.05));
        const nz = (0.25 + 0.75 * hash(i, tick)) * gust * amt;
        const x = i * step + 1, w = step - 3;
        const hn = Math.max(1, (v * 0.55 + nz * 0.6) * (H * 0.46));
        const hv = Math.max(1, v * 0.82 * (H * 0.46));
        if (amt > 0.07) { g.fillStyle = `rgba(160,156,143,${0.25 + 0.5 * Math.min(1, amt)})`; g.fillRect(x, mid - hn, w, hn * 2); }
        g.fillStyle = v > 0.04 ? C.signal : 'rgba(236,232,223,.25)';
        g.fillRect(x, mid - hv, w, hv * 2);
      }
    };
    const loop = (now) => {
      raf = 0;
      const dt = Math.min(0.05, (now - last) / 1000); last = now;
      const target = on ? 0.05 : 1;
      amt = RM ? target : lerp(amt, target, Math.min(1, dt * 3.5));
      draw(RM ? 2.4 : now / 1000);
      if (vis && !RM) raf = requestAnimationFrame(loop);
    };
    const kick = () => { if (!raf) { last = performance.now(); raf = requestAnimationFrame(loop); } };
    new ResizeObserver(() => { size(); kick(); }).observe(wc);
    new IntersectionObserver((e) => { vis = e[0].isIntersecting; if (vis) kick(); }).observe(wc);
    ns.addEventListener('click', () => {
      on = !on;
      ns.setAttribute('aria-checked', on);
      $('#nsState').textContent = on ? 'on' : 'off';
      kick();
    });
    size();
    demoTaps(ns.parentElement, [{ el: ns, fx: 0.12, fy: 0.6 }], { passes: 4, every: 3400, watch: ns });
  }

  /* ── Fits your setup: headset picker and role picker ── */
  const picker = (optsId, chainId, textId, data) => {
    const opts = $(optsId), chain = $(chainId), text = $(textId);
    if (!opts || !chain || !text) return;
    const draw = (k) => {
      const d = data[k];
      // '~' before a name means the hop to it goes over the air; '*' marks the highlighted box
      chain.innerHTML = d.chain.map((n, i) => {
        const air = n.startsWith('~'), name = n.replace(/^~/, ''), hot = name.startsWith('*');
        return (i ? `<i${air ? ' class="air"' : ''}></i>` : '') + `<span${hot ? ' class="hot"' : ''}>${name.replace(/^\*/, '')}</span>`;
      }).join('');
      text.textContent = d.text;
      $$('.opt', opts).forEach((b) => b.setAttribute('aria-pressed', b.dataset.k === k));
    };
    opts.addEventListener('click', (e) => { const b = e.target.closest('.opt'); if (b) draw(b.dataset.k); });
    const all = $$('.opt', opts), at = all.findIndex((b) => b.getAttribute('aria-pressed') === 'true');
    demoTaps(opts, all.map((_, i) => ({ el: all[(at + 1 + i) % all.length] })), { every: 3600 });
  };
  picker('#gearOpts', '#gearChain', '#gearText', {
    intercom: { chain: ['Helmet intercom', 'Phone', '*Unit', '~Group'], text: 'Leave it paired to your phone the way it is now. The MotoMesh app brings the group’s voice in alongside your music and navigation.' },
    earbuds: { chain: ['Earbuds', 'Phone', '*Unit', '~Group'], text: 'Any Bluetooth earbuds will do. It is the same pairing you already use for calls and music, so there is nothing new to set up in the helmet.' },
    wired: { chain: ['Wired earphones', 'Phone', '*Unit', '~Group'], text: 'Plugged straight into your phone? That works too. The app handles the rest.' },
    none: { chain: ['*Unit mic + speaker', '~Group'], text: 'No headset and no phone required. The unit has its own microphones and speaker, so you can mount it, switch it on and talk.' },
  });
  picker('#roleOpts', '#roleChain', '#roleText', {
    rider: { chain: ['*Rider', '~Other riders', '~Backup car'], text: 'On the handlebar. Talk to the group, follow the route and see every rider on the map, with your own headset or the unit’s speaker.' },
    car: { chain: ['Riders', '~*Backup car', '~Support crew'], text: 'On the dashboard. The driver hears the whole group, can talk to any rider and sees where everyone is on the map, without touching a phone.' },
    crew: { chain: ['Riders', '~Backup car', '~*Support crew'], text: 'In a hand or a jacket pocket. Mechanics, marshals and medics carry the same unit and are part of the same conversation as the riders.' },
  });

  /* ── Fig. 04: private / open ── */
  const segP = $('#segPrivate'), segO = $('#segOpen'), pairImg = $('#pairImg');
  if (segP && segO && pairImg) {
    const set = (open) => {
      segP.setAttribute('aria-selected', !open); segO.setAttribute('aria-selected', open);
      segP.tabIndex = open ? -1 : 0; segO.tabIndex = open ? 0 : -1;
      $('#panePrivate').hidden = open; $('#paneOpen').hidden = !open;
      $('#paneOpen').classList.add('is-in');
      pairImg.classList.add('is-out');
      setTimeout(() => {
        pairImg.src = `assets/screens/${open ? 'group-open' : 'group-private'}.webp`;
        pairImg.alt = open ? 'Group screen on an Open Mesh channel with channel picker' : 'Group screen showing a private group QR code with Host and Join buttons';
        pairImg.classList.remove('is-out');
      }, RM ? 0 : 170);
      $('#pairCap').textContent = open ? 'Group screen, open mesh' : 'Group screen, private group';
    };
    segP.addEventListener('click', () => set(false));
    demoTaps(segP.parentElement, [{ el: segO }, { el: segP }], { passes: 2, every: 3800 });
    segO.addEventListener('click', () => set(true));
    [segP, segO].forEach((b) => b.addEventListener('keydown', (e) => {
      if (e.key !== 'ArrowLeft' && e.key !== 'ArrowRight') return;
      e.preventDefault();
      const open = b === segP; set(open); (open ? segO : segP).focus();
    }));
  }

  /* ── scroll: reveals, counters, nav state, odometer ── */
  const reveals = $$('.reveal');
  if ('IntersectionObserver' in window && !RM) {
    const io = new IntersectionObserver((es) => {
      es.forEach((e) => {
        if (!e.isIntersecting) return;
        // stagger siblings that arrive together
        const sibs = [...e.target.parentElement.children].filter((c) => c.classList.contains('reveal') && !c.classList.contains('is-in'));
        e.target.style.setProperty('--d', Math.max(0, sibs.indexOf(e.target)) * 80 + 'ms');
        e.target.classList.add('is-in');
        io.unobserve(e.target);
      });
    }, { rootMargin: '0px 0px -8% 0px', threshold: 0.08 });
    reveals.forEach((r) => io.observe(r));
  } else reveals.forEach((r) => r.classList.add('is-in'));

  const counters = $$('[data-count]');
  const runCount = (el) => {
    const to = +el.dataset.count;
    if (RM) { el.textContent = to; return; }
    const t0 = performance.now(), dur = 1100;
    const tick = (now) => {
      const f = Math.min(1, (now - t0) / dur), e = 1 - Math.pow(1 - f, 3);
      el.textContent = Math.round(to * e);
      if (f < 1) requestAnimationFrame(tick);
    };
    requestAnimationFrame(tick);
  };
  if ('IntersectionObserver' in window) {
    const co = new IntersectionObserver((es) => es.forEach((e) => { if (e.isIntersecting) { runCount(e.target); co.unobserve(e.target); } }), { threshold: 0.6 });
    counters.forEach((c) => co.observe(c));
  } else counters.forEach((c) => { c.textContent = c.dataset.count; });

  const nav = $('#nav'), odo = $('#odo');
  const links = $$('.nav-links a');
  const secs = links.map((a) => { const h = a.getAttribute('href'); return h.length > 1 && h[0] === '#' ? $(h) : null; });   // links to other pages are not sections
  let ticking = false;
  const onScroll = () => {
    ticking = false;
    const y = window.scrollY, max = document.documentElement.scrollHeight - window.innerHeight;
    nav.classList.toggle('is-stuck', y > 40);
    if (odo) odo.textContent = (clamp(y / Math.max(1, max), 0, 1) * 5.6).toFixed(1);
    let here = -1;
    secs.forEach((s, i) => { if (s && s.getBoundingClientRect().top < window.innerHeight * 0.4) here = i; });
    const foot = $('#status');
    if (foot && foot.getBoundingClientRect().top < window.innerHeight * 0.4) here = -1;
    links.forEach((a, i) => { if (!a.hasAttribute('aria-current')) a.classList.toggle('is-here', i === here); });
  };
  addEventListener('scroll', () => { if (!ticking) { ticking = true; requestAnimationFrame(onScroll); } }, { passive: true });
  onScroll();

  /* ── notify form: opens the visitor's mail app (no backend yet) ── */
  const form = $('#notifyForm');
  if (form) {
    form.addEventListener('submit', (e) => {
      e.preventDefault();
      const input = $('#email'), msg = $('#formMsg');
      const v = input.value.trim();
      if (!/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(v)) {
        msg.textContent = 'That email doesn’t look right. Check it and try again.';
        input.setAttribute('aria-invalid', 'true'); input.focus();
        return;
      }
      input.removeAttribute('aria-invalid');
      const to = form.dataset.contact;
      const body = encodeURIComponent(`Please tell me when MotoMesh is available.\n\nMy email: ${v}`);
      window.location.href = `mailto:${to}?subject=${encodeURIComponent('MotoMesh: tell me when')}&body=${body}`;
      msg.textContent = 'Your mail app should open with the message ready. Press send and you’re on the list.';
    });
  }

  const yr = $('#year');
  if (yr) yr.textContent = new Date().getFullYear();
})();

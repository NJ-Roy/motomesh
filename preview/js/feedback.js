/* Preview only. A short feedback form that the visitor sends back themselves, through
   WhatsApp or email, to whoever shared the link with them. Nothing is posted anywhere by this page. */
(() => {
  'use strict';
  const KEY = 'motomesh-preview-feedback';
  const Q = [
    { k: 'does', type: 'text', q: 'In your own words, what does this product do?' },
    { k: 'want', type: 'pick', q: 'Would you want one?', o: ['Yes', 'Maybe', 'No'] },
    { k: 'clear', type: 'pick', q: 'How clear was the site?', o: ['Very clear', 'Mostly', 'Confusing'] },
    { k: 'confusing', type: 'text', q: 'Anything confusing, broken or missing?' },
    { k: 'best', type: 'text', q: 'What did you like most?' },
  ];
  const el = (tag, cls, html) => { const e = document.createElement(tag); if (cls) e.className = cls; if (html != null) e.innerHTML = html; return e; };

  const btn = el('button', 'fb-btn', '<small>Preview</small>Give feedback'); btn.type = 'button';
  const note = el('div', 'fb-note', 'You are looking at a preview that is not public yet. Have a look around, then tell us what you think.');
  const back = el('div', 'fb-back');
  const panel = el('aside', 'fb'); panel.setAttribute('role', 'dialog'); panel.setAttribute('aria-modal', 'true'); panel.setAttribute('aria-label', 'Feedback');
  panel.innerHTML = `
    <button type="button" class="fb-x" aria-label="Close">×</button>
    <h2>Tell us what you think</h2>
    <p>Two minutes. Be blunt, it helps more than being kind.</p>
    <form novalidate>
      <label class="q" for="fb-who">Your name <span style="font-weight:400;color:var(--mute)">(optional)</span></label>
      <input type="text" id="fb-who" name="who" autocomplete="name">
      ${Q.map((x) => x.type === 'text'
        ? `<label class="q" for="fb-${x.k}">${x.q}</label><textarea id="fb-${x.k}" name="${x.k}"></textarea>`
        : `<fieldset><legend>${x.q}</legend><div class="fb-opts">${x.o.map((o) => `<label><input type="radio" name="${x.k}" value="${o}"><span>${o}</span></label>`).join('')}</div></fieldset>`).join('')}
      <div class="fb-send">
        <button type="button" class="wa" data-via="wa">Send on WhatsApp</button>
        <button type="button" data-via="mail">Send by email</button>
        <button type="button" class="plain" data-via="copy">Copy my answers</button>
      </div>
      <p class="fb-msg" role="status"></p>
      <p class="fb-small">Your answers stay in this browser until you send them. WhatsApp and email open with the text filled in; pick the person who sent you this link.</p>
    </form>`;
  document.body.append(btn, note, back, panel);
  const form = panel.querySelector('form'), msg = panel.querySelector('.fb-msg');

  // keep a draft, so moving between the two pages does not lose what was typed
  const read = () => Object.fromEntries(new FormData(form).entries());
  const save = () => { try { localStorage.setItem(KEY, JSON.stringify(read())); } catch (_) {} };
  try {
    const d = JSON.parse(localStorage.getItem(KEY) || '{}');
    for (const [k, v] of Object.entries(d)) {
      const f = form.elements[k];
      if (!f) continue;
      if (f instanceof RadioNodeList) f.value = v; else f.value = v;
    }
  } catch (_) {}
  form.addEventListener('input', save);

  let lastFocus = null;
  const open = (on) => {
    panel.classList.toggle('on', on); back.classList.toggle('on', on); note.classList.remove('on');
    if (on) { lastFocus = document.activeElement; panel.querySelector('#fb-who').focus(); }
    else if (lastFocus) lastFocus.focus();
  };
  btn.addEventListener('click', () => open(true));
  back.addEventListener('click', () => open(false));
  panel.querySelector('.fb-x').addEventListener('click', () => open(false));
  document.addEventListener('keydown', (e) => { if (e.key === 'Escape' && panel.classList.contains('on')) open(false); });

  const compose = () => {
    const d = read();
    const lines = ['MotoMesh preview feedback' + (d.who ? ` from ${d.who.trim()}` : '')];
    for (const x of Q) if (d[x.k] && d[x.k].trim()) lines.push('', x.q, d[x.k].trim());
    lines.push('', `(${window.innerWidth < 760 ? 'phone' : 'computer'}, ${document.title.includes('app') ? 'app page' : 'home page'})`);
    return lines.join('\n');
  };
  panel.querySelector('.fb-send').addEventListener('click', async (e) => {
    const b = e.target.closest('button'); if (!b) return;
    const d = read();
    if (!Q.some((x) => d[x.k] && d[x.k].trim())) { msg.textContent = 'Answer at least one question first.'; return; }
    const text = compose();
    if (b.dataset.via === 'wa') { window.open('https://wa.me/?text=' + encodeURIComponent(text), '_blank', 'noopener'); msg.textContent = 'WhatsApp opened. Pick the person who sent you the link.'; }
    else if (b.dataset.via === 'mail') { location.href = 'mailto:?subject=' + encodeURIComponent('MotoMesh preview feedback') + '&body=' + encodeURIComponent(text); msg.textContent = 'Your mail app should open with the answers filled in.'; }
    else {
      try { await navigator.clipboard.writeText(text); msg.textContent = 'Copied. Paste it into any chat or email.'; }
      catch (_) { msg.textContent = 'Could not copy. Use WhatsApp or email instead.'; }
    }
  });

  // one gentle nudge on the first visit
  let seen = false;
  try { seen = !!sessionStorage.getItem(KEY + '-seen'); sessionStorage.setItem(KEY + '-seen', '1'); } catch (_) {}
  if (!seen) { setTimeout(() => note.classList.add('on'), 1800); setTimeout(() => note.classList.remove('on'), 9500); }
})();

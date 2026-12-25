/* Shared helpers: safe HTML, dates, form fields, dialogs */
'use strict';
const $ = (s, r = document) => r.querySelector(s);
const $$ = (s, r = document) => [...r.querySelectorAll(s)];

/* ---------- Safe HTML: every value put into html`` is escaped ---------- */
class Raw { constructor(s) { this.s = s; } toString() { return this.s; } }
const esc = v => String(v).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const htmlVal = v => v == null || v === false || v === true ? '' : v instanceof Raw ? v.s : Array.isArray(v) ? v.map(htmlVal).join('') : esc(v);
const html = (st, ...v) => new Raw(st.reduce((a, s, i) => a + s + (i < v.length ? htmlVal(v[i]) : ''), ''));
const setHTML = (el, h) => { if (el) { el.innerHTML = htmlVal(h); Lang.apply(el); } return el; };

/* ---------- Dates (always the computer's local date) ---------- */
const MON = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
const p2 = n => String(n).padStart(2, '0');
const ymd = (d = new Date()) => `${d.getFullYear()}-${p2(d.getMonth() + 1)}-${p2(d.getDate())}`;
const fromYmd = s => { const [y, m, d] = s.split('-').map(Number); return new Date(y, m - 1, d); };
const addDays = (s, n) => { const d = fromYmd(s); d.setDate(d.getDate() + n); return ymd(d); };
const nowISO = () => new Date().toISOString();
const fmtDate = s => {
  if (!s) return '';
  const d = s.length === 10 ? fromYmd(s) : new Date(s);
  return isNaN(d) ? '' : `${p2(d.getDate())} ${MON[d.getMonth()]} ${d.getFullYear()}`;
};
const fmtTime = s => {
  if (!s) return '';
  let h, m;
  if (/^\d\d:\d\d$/.test(s)) [h, m] = s.split(':').map(Number);
  else { const d = new Date(s); h = d.getHours(); m = d.getMinutes(); }
  return `${h % 12 || 12}:${p2(m)} ${h < 12 ? 'AM' : 'PM'}`;
};
const fmtDT = s => s ? `${fmtDate(s)}, ${fmtTime(s)}` : '';
const ageText = (dob, on) => {
  if (!dob) return '';
  const a = fromYmd(dob), b = on ? fromYmd(on.slice(0, 10)) : new Date();
  let m = (b.getFullYear() - a.getFullYear()) * 12 + b.getMonth() - a.getMonth();
  if (b.getDate() < a.getDate()) m--;
  if (m < 1) return `${Math.max(0, Math.round((b - a) / 864e5))} days`;
  const y = Math.floor(m / 12), r = m % 12;
  return [y && `${y} yr`, r && `${r} mo`].filter(Boolean).join(' ');
};

/* ---------- Text ---------- */
const money = n => '₹' + Number(n || 0).toLocaleString('en-IN');
const digits = s => String(s || '').replace(/\D/g, '');
const mobile10 = s => { const d = digits(s); return d.length === 12 && d.startsWith('91') ? d.slice(2) : d.length === 11 && d[0] === '0' ? d.slice(1) : d; };
const uid = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 10);
const words = s => String(s || '').toLowerCase().split(/[^\p{L}\p{M}\p{N}]+/u).filter(Boolean);
const clean = o => JSON.parse(JSON.stringify(o));      // drops undefined, which Firestore rejects
const by = (k, dir = 1) => (a, b) => (a[k] < b[k] ? -1 : a[k] > b[k] ? 1 : 0) * dir;
const countBy = (arr, f) => {
  const m = new Map();
  arr.forEach(x => { const k = f(x); if (k) m.set(k, (m.get(k) || 0) + 1); });
  return [...m].sort((a, b) => b[1] - a[1]);
};

/* ---------- Icons ---------- */
const ICONS = {
  home: 'M4 11l8-7 8 7v9h-5v-6H9v6H4z', plus: 'M12 5v14M5 12h14',
  search: 'M11 4a7 7 0 100 14 7 7 0 000-14zM16 16l5 5', steth: 'M6 3v6a4 4 0 008 0V3M10 13v3a5 5 0 0010 0v-3M20 9a2 2 0 110 4 2 2 0 010-4z',
  cal: 'M4 6h16v14H4zM4 10h16M8 3v4M16 3v4', chart: 'M4 20h16M7 16v-5M12 16V6M17 16v-8',
  users: 'M9 11a4 4 0 100-8 4 4 0 000 8zM2 21c0-4 3-7 7-7s7 3 7 7M16 4a4 4 0 010 7M18 14c2.500 1 4 4 4 7',
  gear: 'M12 9a3 3 0 100 6 3 3 0 000-6zM12 2v4M12 18v4M2 12h4M18 12h4M5 5l3 3M16 16l3 3M19 5l-3 3M8 16l-3 3',
  log: 'M6 3h9l4 4v14H6zM9 11h7M9 15h7', out: 'M14 4H5v16h9M10 12h11M17 8l4 4-4 4', menu: 'M4 7h16M4 12h16M4 17h16',
  print: 'M7 9V3h10v6M7 17H4V9h16v8h-3M7 14h10v7H7z', down: 'M12 4v11M7 11l5 5 5-5M5 20h14', x: 'M6 6l12 12M18 6L6 18',
  globe: 'M12 3a9 9 0 100 18 9 9 0 000-18zM3 12h18M12 3c3 3 3 15 0 18M12 3c-3 3-3 15 0 18',
  phone: 'M5 4h4l2 5-2.500 1.500a11 11 0 005 5L15 13l5 2v4a1 1 0 01-1 1A15 15 0 014 5a1 1 0 011-1z', clip: 'M8 12l6-6a3 3 0 014 4l-8 8a5 5 0 01-7-7l8-8'
};
const icon = n => new Raw(`<svg class="ic" viewBox="0 0 24 24" aria-hidden="true"><path d="${ICONS[n]}"/></svg>`);

/* ---------- Form fields ---------- */
const SPECIES = ['Dog', 'Cat', 'Cow', 'Buffalo', 'Goat', 'Sheep', 'Horse', 'Poultry', 'Other'];
const opt = (list, val, blank) => html`${blank != null && html`<option value="">${blank}</option>`}${list.map(o => {
  const [v, t] = Array.isArray(o) ? o : [o, o];
  return html`<option value="${v}" ${new Raw(String(v) === String(val ?? '') ? 'selected' : '')}>${t}</option>`;
})}`;
/* f({n:name, l:label, t:type, v:value, req, opts, blank, hint, cls, attrs}) */
const f = o => {
  const id = 'f_' + o.n + (o.k || ''), v = o.v ?? '';
  const common = new Raw(`id="${id}" name="${o.n}" ${o.req ? 'data-req="1" aria-required="true"' : ''} ${o.attrs || ''}`);
  const input = o.t === 'select' ? html`<select ${common}>${opt(o.opts, v, o.blank)}</select>`
    : o.t === 'area' ? html`<textarea ${common} rows="${o.rows || 2}">${v}</textarea>`
      : html`<input ${common} type="${o.t || 'text'}" value="${v}">`;
  return html`<div class="field ${o.cls || ''}"><label for="${id}">${o.l}${o.req && html`<span class="req"> *</span>`}</label>${input}${o.hint && html`<small>${o.hint}</small>`}<em class="err" hidden></em></div>`;
};
const formData = el => {
  const d = {};
  $$('[name]', el).forEach(i => {
    if (i.type === 'file' || i.closest('[data-skip]')) return;
    d[i.name] = i.type === 'checkbox' ? i.checked : i.type === 'radio' ? (i.checked ? i.value : d[i.name] ?? '') : i.value.trim();
  });
  return d;
};
/* Shows messages next to the wrong fields. extra: {fieldName: message} */
const validate = (el, extra = {}) => {
  let first = null;
  $$('.field', el).forEach(w => {
    const i = $('input,select,textarea', w), e = $('.err', w);
    if (!i || !e || w.closest('[data-skip]')) return;
    const msg = (i.dataset.req && !i.value.trim() && 'This is required')
      || extra[i.name] || (i.validity && !i.validity.valid && i.validationMessage) || '';
    e.textContent = Lang.t(msg); e.hidden = !msg; w.classList.toggle('bad', !!msg);
    if (msg && !first) first = i;
  });
  if (first) {
    const det = first.closest('details'); if (det) det.open = true;
    first.focus({ preventScroll: true }); first.scrollIntoView({ block: 'center' });
    toast('Please check the fields marked in red.', 'bad');
  }
  return !first;
};

document.addEventListener('input', e => { const w = e.target.closest('.field.bad'); if (w) { w.classList.remove('bad'); $('.err', w).hidden = true; } });

/* ---------- Messages and dialogs ---------- */
const toast = (msg, kind = 'ok') => {
  const t = document.createElement('div');
  t.className = 'toast ' + kind; t.textContent = Lang.t(msg);
  $('#toast-root').append(t);
  setTimeout(() => t.remove(), kind === 'bad' ? 7000 : 4000);
};
const closeModal = () => { const r = $('#modal-root'); r._done?.(null); r._done = null; r.innerHTML = ''; r._back?.focus?.(); };
const openModal = (title, body, { wide } = {}) => {
  const r = $('#modal-root');
  r._done?.(null); r._done = null; r._back = document.activeElement;
  setHTML(r, html`<div class="scrim"><div class="modal ${wide ? 'wide' : ''}" role="dialog" aria-modal="true" aria-label="${title}">
    <header><h2>${title}</h2><button class="icon-btn" data-act="closeModal" aria-label="Close">${icon('x')}</button></header>
    <div class="modal-body">${body}</div></div></div>`);
  ($('.modal-body input,.modal-body select,.modal-body textarea', r) || $('.modal-body button', r))?.focus();
  return $('.modal', r);
};
/* Returns true/false, or the typed reason when askReason is set */
const confirmBox = (title, text, { ok = 'Yes, continue', cancel = 'Cancel', danger, askReason } = {}) => new Promise(res => {
  const m = openModal(title, html`<p>${text}</p>${askReason && f({ n: 'reason', l: askReason, req: 1, t: 'area' })}
    <div class="actions"><button class="btn" data-x="0">${cancel}</button><button class="btn ${danger ? 'danger' : 'primary'}" data-x="1">${ok}</button></div>`);
  $('#modal-root')._done = () => res(false);
  m.addEventListener('click', e => {
    const b = e.target.closest('[data-x]'); if (!b) return;
    let out = b.dataset.x === '1';
    if (out && askReason) { if (!validate(m)) return; out = $('[name=reason]', m).value.trim(); }
    $('#modal-root')._done = null; closeModal(); res(out);
  });
});
document.addEventListener('keydown', e => {
  const m = $('#modal-root .modal'); if (!m) return;
  if (e.key === 'Escape') return closeModal();
  if (e.key === 'Tab') {      // keep keyboard focus inside the dialog
    const all = $$('button,input,select,textarea,a[href]', m).filter(x => !x.disabled && x.offsetParent);
    if (e.shiftKey && document.activeElement === all[0]) { e.preventDefault(); all.at(-1).focus(); }
    else if (!e.shiftKey && document.activeElement === all.at(-1)) { e.preventDefault(); all[0].focus(); }
  }
});

/* ---------- Files ---------- */
const readDataURL = blob => new Promise((ok, no) => { const r = new FileReader(); r.onload = () => ok(r.result); r.onerror = no; r.readAsDataURL(blob); });
/* Shrinks a photo in the browser before saving */
const shrinkImage = async (file, max = 900, type = 'image/jpeg') => {
  const img = new Image(); const u = URL.createObjectURL(file);
  try { img.src = u; await img.decode(); } catch { throw new Error('That file could not be opened as a photo. Please use a JPG or PNG.'); }
  finally { setTimeout(() => URL.revokeObjectURL(u), 1000); }
  const s = Math.min(1, max / Math.max(img.naturalWidth, img.naturalHeight));
  const c = document.createElement('canvas');
  c.width = Math.max(1, Math.round(img.naturalWidth * s)); c.height = Math.max(1, Math.round(img.naturalHeight * s));
  c.getContext('2d').drawImage(img, 0, 0, c.width, c.height);
  return new Promise(r => c.toBlob(r, type, .82));
};
const saveBlob = (blob, name) => {
  const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = name;
  document.body.append(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(a.href), 10000);
};

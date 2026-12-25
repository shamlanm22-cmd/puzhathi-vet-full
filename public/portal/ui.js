/* Shared by the public, official and super admin screens */
export const $ = (s, r = document) => r.querySelector(s), $$ = (s, r = document) => [...r.querySelectorAll(s)];
class Raw { constructor(s) { this.s = s; } }
const esc = v => String(v).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const val = v => v == null || v === false || v === true ? '' : v instanceof Raw ? v.s : Array.isArray(v) ? v.map(val).join('') : esc(v);
/* Everything put into html`` is escaped, so typed text can never become code */
export const html = (st, ...v) => new Raw(st.reduce((a, s, i) => a + s + (i < v.length ? val(v[i]) : ''), ''));
export const raw = s => new Raw(s), put = (el, h) => { if (el) el.innerHTML = val(h); return el; };
const store = { get(k) { try { return localStorage.getItem(k); } catch { return null; } }, set(k, v) { try { localStorage.setItem(k, v); } catch { } } };
export let lang = store.get('vet-lang') === 'en' ? 'en' : 'ml'; document.documentElement.lang = lang;
export const L = (en, ml) => lang === 'ml' ? ml : en;                       // Malayalam is the first language
export const setLang = l => { store.set('vet-lang', l); location.reload(); };
const root = document.documentElement; root.dataset.theme = store.get('pzv-theme') || root.dataset.theme || 'dark';
export const flipTheme = () => { root.dataset.theme = root.dataset.theme === 'dark' ? 'light' : 'dark'; store.set('pzv-theme', root.dataset.theme); };

/* ---------- Dates, always Indian time ---------- */
const TZ = 'Asia/Kolkata', part = (d, o) => new Intl.DateTimeFormat('en-GB', { timeZone: TZ, ...o }).format(new Date(d));
export const day = s => s ? s.split('-').reverse().join('-') : '–';
export const time = t => { if (!t) return ''; const [h, m] = t.split(':').map(Number); return `${h % 12 || 12}:${String(m).padStart(2, '0')} ${h < 12 ? 'AM' : 'PM'}`; };
export const when = s => s ? part(s, { day: '2-digit', month: '2-digit', year: 'numeric' }).replace(/\//g, '-') + ', ' + time(part(s, { hour: '2-digit', minute: '2-digit', hour12: false })) : '–';
export const today = () => new Date(Date.now() + 19800e3).toISOString().slice(0, 10);
export const weekday = d => [['Sun', 'ഞായർ'], ['Mon', 'തിങ്കൾ'], ['Tue', 'ചൊവ്വ'], ['Wed', 'ബുധൻ'], ['Thu', 'വ്യാഴം'], ['Fri', 'വെള്ളി'], ['Sat', 'ശനി']][typeof d === 'number' ? d : new Date(d + 'T00:00Z').getUTCDay()][lang === 'ml' ? 1 : 0];
export const size = n => n > 1e9 ? (n / 1e9).toFixed(1) + ' GB' : n > 1e6 ? (n / 1e6).toFixed(1) + ' MB' : Math.max(1, Math.round(n / 1e3)) + ' KB';

/* ---------- Words used in many places ---------- */
export const CAT = { dog: ['Dog', 'നായ'], cat: ['Cat', 'പൂച്ച'], cow: ['Cow', 'പശു'], goat: ['Goat', 'ആട്'], sheep: ['Sheep', 'ചെമ്മരിയാട്'], calf: ['Calf', 'കന്നുകുട്ടി'], buffalo: ['Buffalo', 'എരുമ'], other: ['Other', 'മറ്റുള്ളവ'] };
export const TYPE = { consultation: ['Consultation', 'പരിശോധന'], vaccination: ['Vaccination', 'വാക്സിനേഷൻ'], follow_up: ['Follow-up', 'തുടർപരിശോധന'], deworming: ['Deworming', 'വിരമരുന്ന്'], wound: ['Wound treatment', 'മുറിവ് ചികിത്സ'], other: ['Other', 'മറ്റുള്ളവ'] };
export const SEX = { male: ['Male', 'ആൺ'], female: ['Female', 'പെൺ'], unknown: ['Not known', 'അറിയില്ല'] };
export const PRI = { normal: ['Normal', 'സാധാരണം'], high: ['High', 'ഉയർന്നത്'], urgent: ['Urgent', 'അടിയന്തരം'] };
export const ST = { SUBMITTED: ['Submitted', 'സമർപ്പിച്ചു'], UNDER_REVIEW: ['Under review', 'പരിശോധനയിൽ'], SAVED: ['Saved', 'സേവ് ചെയ്തു'], CONFIRMED: ['Confirmed', 'ഉറപ്പിച്ചു'], FORWARDED: ['Forwarded', 'കൈമാറി'], COMPLETED: ['Completed', 'പൂർത്തിയായി'], CANCELLED: ['Cancelled', 'റദ്ദാക്കി'], REJECTED: ['Rejected', 'നിരസിച്ചു'] };
export const w = (map, k) => map[k] ? L(...map[k]) : k || '–', opts = map => Object.entries(map).map(([k, v]) => [k, L(...v)]);
const ICON = { SUBMITTED: 'M12 3v10m-4-4 4 4 4-4M5 17h14', UNDER_REVIEW: 'M11 4a7 7 0 100 14 7 7 0 000-14zM16 16l5 5', SAVED: 'M6 4h11l3 3v13H6zM9 4v5h6', CONFIRMED: 'M5 12l5 5 9-10', FORWARDED: 'M4 12h15m-6-6 6 6-6 6', COMPLETED: 'M3 12l4 5 8-10M12 16l1 1 8-10', CANCELLED: 'M6 6l12 12M18 6 6 18', REJECTED: 'M12 3a9 9 0 100 18 9 9 0 000-18zM6 6l12 12' };
export const chip = s => html`<span class="chip s-${s}"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="${ICON[s]}"/></svg>${w(ST, s)}</span>`;
export const pubStatus = s => s === 'SUBMITTED' || s === 'SAVED' || s === 'UNDER_REVIEW' ? L('Pending verification', 'സ്ഥിരീകരണം കാത്തിരിക്കുന്നു') : w(ST, s);
export const icon = d => html`<svg class="ic" viewBox="0 0 24 24" aria-hidden="true"><path d="${d}"/></svg>`;

/* ---------- Server ---------- */
let csrf = ''; export const setCsrf = c => { csrf = c; };
/* the anti-bot puzzle: a few hundred thousand SHA-256 sums, about a second */
const K = new Uint32Array(64), H0 = new Uint32Array(8); { let n = 2, i = 0; const f = x => (x - Math.floor(x)) * 4294967296 | 0; while (i < 64) { if ([...Array(n).keys()].slice(2).every(d => n % d)) { if (i < 8) H0[i] = f(n ** .5); K[i++] = f(Math.cbrt(n)); } n++; } }
function sha0(str) { // first 32 bits of SHA-256 of a short ASCII text
  const l = str.length, n = (l + 9 + 63 >> 6) * 16, m = new Uint32Array(n); for (let i = 0; i < l; i++) m[i >> 2] |= str.charCodeAt(i) << 24 - (i % 4) * 8; m[l >> 2] |= 128 << 24 - (l % 4) * 8; m[n - 1] = l * 8;
  const h = H0.slice(), W = new Uint32Array(64), r = (x, c) => x >>> c | x << 32 - c;
  for (let o = 0; o < n; o += 16) { for (let i = 0; i < 64; i++) { if (i < 16) W[i] = m[o + i]; else { const a = W[i - 15], b = W[i - 2]; W[i] = W[i - 16] + (r(a, 7) ^ r(a, 18) ^ a >>> 3) + W[i - 7] + (r(b, 17) ^ r(b, 19) ^ b >>> 10); } } let [a, b, c, d, e, f, g, k] = h;
    for (let i = 0; i < 64; i++) { const t = k + (r(e, 6) ^ r(e, 11) ^ r(e, 25)) + (e & f ^ ~e & g) + K[i] + W[i] | 0, u = (r(a, 2) ^ r(a, 13) ^ r(a, 22)) + (a & b ^ a & c ^ b & c) | 0; k = g; g = f; f = e; e = d + t | 0; d = c; c = b; b = a; a = t + u | 0; } h[0] += a; h[1] += b; h[2] += c; h[3] += d; h[4] += e; h[5] += f; h[6] += g; h[7] += k; } return h[0];
}
async function puzzle() { const p = await (await fetch('/api/puzzle')).json(); for (let n = 0; ; n++) { if (sha0(p.challenge + ':' + n) >>> 32 - p.bits === 0) return { challenge: p.challenge, nonce: n }; if (n % 4000 === 3999) await new Promise(r => setTimeout(r)); } }
export class ApiError extends Error { constructor(s, d) { super(L(d.en || 'No connection to the server.', d.ml || 'സെർവറുമായി ബന്ധമില്ല.')); this.status = s; this.code = d.error; this.field = d.field; this.wait = d.retryAfter; } }
export const portal = { realm: 'public', onLogin: null, reauth: null };
export async function api(method, url, body, o = {}) {
  let r; try { r = await fetch('/api' + url, { method, credentials: 'same-origin', headers: { ...(method !== 'GET' ? { 'Content-Type': 'application/json' } : {}), 'X-CSRF-Token': csrf }, body: method === 'GET' ? undefined : JSON.stringify(body || {}) }); } catch { throw new ApiError(0, {}); }
  if (r.ok && o.blob) return r.blob(); const d = await r.json().catch(() => ({})); if (r.ok) { if (d.csrf) csrf = d.csrf; return d; }
  if (r.status === 428 && !o.solved) return api(method, url, { ...body, pow: await puzzle() }, { ...o, solved: true });
  if (d.error === 'REAUTH' && portal.reauth && !o.again) { if (await portal.reauth()) return api(method, url, body, { ...o, again: true }); throw new ApiError(0, { en: 'Cancelled.', ml: 'റദ്ദാക്കി.' }); }
  if (r.status === 401 && d.error === 'LOGIN' && portal.onLogin && !o.quiet) portal.onLogin(); const e = new ApiError(r.status, d); if (e.wait > 60) e.message += ' ' + L(`(about ${Math.ceil(e.wait / 60)} minutes)`, `(ഏകദേശം ${Math.ceil(e.wait / 60)} മിനിറ്റ്)`); throw e;
}
export const get = (u, o) => api('GET', u, null, o), post = (u, b, o) => api('POST', u, b, o), putA = (u, b) => api('PUT', u, b), del = u => api('DELETE', u);

/* ---------- Forms ---------- */
let fid = 0;
export const field = o => { // {n, l, t, v, req, opts, hint, cls, a}
  const id = 'f' + ++fid, v = o.v ?? '', at = raw(`id="${id}" name="${esc(o.n)}" ${o.req ? 'required' : ''} ${o.a || ''} ${o.hint ? `aria-describedby="${id}h"` : ''}`);
  if (o.t === 'check') return html`<label class="chk ${o.cls || ''}"><input type="checkbox" ${at} ${raw(v ? 'checked' : '')}><span>${o.l}</span></label>`;
  const i = o.t === 'select' ? html`<select ${at}>${o.blank !== undefined && html`<option value="">${o.blank}</option>`}${o.opts.map(([k, t]) => html`<option value="${k}" ${raw(String(k) === String(v) ? 'selected' : '')}>${t}</option>`)}</select>` : o.t === 'area' ? html`<textarea ${at} rows="${o.rows || 3}">${v}</textarea>` : o.t === 'password' ? html`<span class="pw"><input type="password" ${at}><button type="button" data-peek>${L('Show', 'കാണുക')}</button></span>` : html`<input type="${o.t || 'text'}" ${at} value="${v}">`;
  return html`<div class="fd ${o.cls || ''}"><label for="${id}">${o.l}${o.req && html`<b class="req" aria-hidden="true"> *</b>`}</label>${i}${o.hint && html`<small id="${id}h">${o.hint}</small>`}</div>`;
};
export const values = f => Object.fromEntries($$('[name]', f).filter(i => !i.disabled && (i.type !== 'radio' || i.checked)).map(i => [i.name, i.type === 'checkbox' ? i.checked : i.value.trim()]));
const mark = (i, msg) => { const wrap = i.closest('.fd,.chk') || i.parentElement; $('.err', wrap)?.remove(); i.toggleAttribute('aria-invalid', !!msg); if (msg) { i.setAttribute('aria-invalid', 'true'); const e = document.createElement('em'); e.className = 'err'; e.textContent = msg; wrap.append(e); } };
export function form(el, send) { // checks required fields, sends once, shows the server's message beside the right field
  el.noValidate = true; el.addEventListener('input', e => mark(e.target, '')); el.addEventListener('submit', async e => {
    e.preventDefault(); if (el.dataset.busy) return; const btn = e.submitter || $('[type=submit]', el); let first = null; $('.formerr', el)?.remove();
    $$('[name]', el).forEach(i => { const m = i.disabled ? '' : i.required && (i.type === 'checkbox' ? !i.checked : !i.value.trim()) ? L('This is required', 'ഇത് നിർബന്ധമാണ്') : i.validity.valid || i.type === 'password' ? '' : i.validity.valueMissing ? L('This is required', 'ഇത് നിർബന്ധമാണ്') : i.validationMessage; mark(i, m); if (m && !first) first = i; }); if (first) { first.focus(); return; }
    el.dataset.busy = 1; if (btn) { btn.disabled = true; btn.classList.add('busy'); }
    try { await send(values(el), btn); } catch (x) { const i = x.field && $(`[name="${CSS.escape(x.field)}"]`, el); if (i) { mark(i, x.message); i.focus(); } else { const p = document.createElement('p'); p.className = 'formerr note bad'; p.setAttribute('role', 'alert'); p.textContent = x.message; (btn?.closest('.row') || el).before === undefined ? el.append(p) : (btn?.closest('.row') || el.lastElementChild).before(p); p.scrollIntoView({ block: 'nearest' }); } if (!(x instanceof ApiError)) console.error(x); }
    finally { delete el.dataset.busy; if (btn) { btn.disabled = false; btn.classList.remove('busy'); } }
  });
}
document.addEventListener('click', e => { const b = e.target.closest('[data-peek]'); if (b) { const i = b.previousElementSibling, on = i.type === 'password'; i.type = on ? 'text' : 'password'; b.textContent = on ? L('Hide', 'മറയ്ക്കുക') : L('Show', 'കാണുക'); } if (e.target.closest('[data-lang]')) setLang(lang === 'ml' ? 'en' : 'ml'); if (e.target.closest('[data-theme-btn]')) flipTheme(); if (e.target.closest('[data-menu]')) { const o = document.body.classList.toggle('menu'); $('[data-menu]').setAttribute('aria-expanded', o); } else if (e.target.closest('.side a') || (document.body.classList.contains('menu') && !e.target.closest('.side'))) document.body.classList.remove('menu'); });
export const toast = (m, bad) => { let t = $('#toast'); if (!t) { t = document.createElement('div'); t.id = 'toast'; t.setAttribute('role', 'status'); document.body.append(t); } const p = document.createElement('p'); p.className = bad ? 'bad' : ''; p.textContent = m; t.append(p); setTimeout(() => p.remove(), bad ? 7000 : 4000); };
export const guard = fn => async (...a) => { try { return await fn(...a); } catch (e) { toast(e.message, true); if (!(e instanceof ApiError)) console.error(e); } };
export function modal(title, body, { wide } = {}) { const d = document.createElement('dialog'); d.className = wide ? 'wide' : ''; put(d, html`<div class="dh"><h2>${title}</h2><button type="button" class="x" aria-label="${L('Close', 'അടയ്ക്കുക')}">×</button></div><div class="db">${body}</div>`); document.body.append(d); d.addEventListener('close', () => d.remove()); d.addEventListener('click', e => { if (e.target.closest('.x,[data-close]')) d.close(); }); d.showModal(); return d; }
export const ask = (title, text, ok, { danger, reason } = {}) => new Promise(res => { let out = false; const d = modal(title, html`<form><p>${text}</p>${reason && field({ n: 'reason', l: reason, t: 'area', req: 1, a: 'maxlength="300"' })}<div class="row end"><button type="button" class="btn" data-close>${L('Go back', 'തിരികെ')}</button><button class="btn ${danger ? 'red' : 'main'}">${ok}</button></div></form>`); d.addEventListener('close', () => res(out)); form($('form', d), async v => { out = reason ? v.reason : true; d.close(); }); });
portal.reauth = () => new Promise(res => { let ok = false; const d = modal(L('Please confirm it is you', 'ഇത് നിങ്ങളാണെന്ന് ഉറപ്പാക്കുക'), html`<form><p>${L('This is a sensitive action. Enter your password and the code from your authenticator app.', 'ഇത് പ്രധാനപ്പെട്ട പ്രവൃത്തിയാണ്. പാസ്‌വേഡും ഓതന്റിക്കേറ്റർ ആപ്പിലെ കോഡും നൽകുക.')}</p>${field({ n: 'password', l: L('Password', 'പാസ്‌വേഡ്'), t: 'password', req: 1, a: 'autocomplete="current-password"' })}${field({ n: 'code', l: L('Authenticator code', 'ഓതന്റിക്കേറ്റർ കോഡ്'), a: 'inputmode="numeric" autocomplete="one-time-code"' })}<div class="row end"><button type="button" class="btn" data-close>${L('Cancel', 'റദ്ദാക്കുക')}</button><button class="btn main">${L('Confirm', 'ഉറപ്പാക്കുക')}</button></div></form>`); d.addEventListener('close', () => res(ok)); form($('form', d), async v => { await post(`/${portal.realm}/reauth`, v); ok = true; d.close(); }); });
export const table = (cols, rows, none) => rows.length ? html`<div class="tw"><table><thead><tr>${cols.map(c => html`<th scope="col">${c}</th>`)}</tr></thead><tbody>${rows.map(r => html`<tr>${r.map((c, i) => html`<td data-l="${cols[i]}">${c === '' || c == null ? '–' : c}</td>`)}</tr>`)}</tbody></table></div>` : html`<p class="none">${none || L('Nothing here yet.', 'ഇവിടെ ഒന്നുമില്ല.')}</p>`;
export const facts = l => html`<dl class="facts">${l.filter(x => x && x[1] !== '' && x[1] != null).map(([k, v, c]) => html`<div class="${c || ''}"><dt>${k}</dt><dd>${v}</dd></div>`)}</dl>`;
export const save = (blob, name) => { const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = name; document.body.append(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(a.href), 2e4); };
export const MARK = html`<svg class="mark" viewBox="0 0 64 64" aria-hidden="true"><path d="M8 29a6 8 0 1012 0 6 8 0 10-12 0zM19.500 15.500a6 8.500 0 1012 0 6 8.500 0 10-12 0zM32.500 15.500a6 8.500 0 1012 0 6 8.500 0 10-12 0zM44 29a6 8 0 1012 0 6 8 0 10-12 0z"/><path fill-rule="evenodd" d="M32 28c-10 0-18.500 10-18.500 18.500 0 5.500 4 8 8.500 8 3.700 0 6-1.800 10-1.800s6.300 1.800 10 1.800c4.500 0 8.500-2.500 8.500-8C50.500 38 42 28 32 28zm-2.500 6h5v4.500H39v5h-4.500V48h-5v-4.500H25v-5h4.500z"/></svg>`;
export const brand = (sub, href = '/') => html`<a class="brand" href="${href}">${MARK}<span><b>${L('Puzhathi Veterinary Clinic', 'പുഴാതി വെറ്ററിനറി ക്ലിനിക്')}</b><small>${sub}</small></span></a>`;
export const tools = () => html`<button type="button" class="btn sm" data-lang lang="${lang === 'ml' ? 'en' : 'ml'}">${lang === 'ml' ? 'English' : 'മലയാളം'}</button><button type="button" class="btn sm sq" data-theme-btn aria-label="${L('Dark or light screen', 'ഇരുണ്ട / വെളുത്ത സ്ക്രീൻ')}">${icon('M12 4a8 8 0 108 8 6 6 0 01-8-8z')}</button>`;
export const notesList = l => l.length ? html`<ul class="notes">${l.map(n => html`<li class="${n.read ? '' : 'new'}"><p>${L(n.en, n.ml)}</p><small>${when(n.at)}</small></li>`)}</ul>` : html`<p class="none">${L('No notifications yet.', 'അറിയിപ്പുകളില്ല.')}</p>`;

/* ---------- Printing and PDF ---------- */
export function sheet(title, sub, body, land) { return html`<header class="ph">${MARK}<div><h1>പുഴാതി വെറ്ററിനറി ക്ലിനിക്</h1><h1>Puzhathi Veterinary Clinic</h1></div><p>${L('Printed', 'പ്രിന്റ് ചെയ്തത്')}: ${when(new Date())}</p></header><h2>${title}</h2><p class="keep">${sub}</p>${body}`; }
export async function printSheet(content, name, land) { let p = $('#print'); if (!p) { p = document.createElement('div'); p.id = 'print'; document.body.append(p); } p.className = land ? 'land' : ''; put(p, content); await document.fonts.ready; const t = document.title; document.title = name; window.print(); document.title = t; }
const load = s => new Promise((ok, no) => { if ($(`script[src="${s}"]`)) return ok(); const e = document.createElement('script'); e.src = s; e.onload = ok; e.onerror = no; document.head.append(e); });
export async function pdf(content, name, land) {
  await load('/portal/html2canvas.min.js'); await load('/portal/jspdf.umd.min.js'); const [W, H] = land ? [1123, 794] : [794, 1123], M = 34, el = document.createElement('article'); el.className = 'sheet off'; el.style.width = W + 'px'; put(el, content); document.body.append(el);
  try {
    await document.fonts.ready; const box = el.getBoundingClientRect(), IND = /[\u0900-\u0DFF]/, tw = document.createTreeWalker(el, NodeFilter.SHOW_TEXT), nodes = [], ink = []; while (tw.nextNode()) if (IND.test(tw.currentNode.data)) nodes.push(tw.currentNode);
    const sp = nodes.flatMap(n => { const out = []; n.replaceWith(...n.data.split(/(\s+)/).filter(Boolean).map(x => { if (!IND.test(x)) return x; const s = document.createElement('span'); s.className = 'w'; s.textContent = x; s.append(document.createElement('i')); out.push(s); return s; })); return out; });
    sp.forEach(s => { const r = s.getBoundingClientRect(), c = getComputedStyle(s); ink.push({ t: s.textContent, x: r.left - box.left, w: r.width, y: s.lastChild.getBoundingClientRect().bottom - box.top, font: `${c.fontWeight} ${c.fontSize} ${c.fontFamily}`, color: c.color }); }); sp.forEach(s => { s.style.color = 'transparent'; });
    const total = el.scrollHeight, cuts = $$('tr,.keep,h2', el).map(x => x.getBoundingClientRect().bottom - box.top).sort((a, b) => a - b), pages = []; let y = 0; const room = H - 2 * M - 14;
    while (y < total - 2) { let e = Math.min(total, y + room); if (e < total) { const k = cuts.filter(c => c > y + 40 && c <= e); if (k.length) e = k.at(-1); } pages.push([y, e - y]); y = e; }
    const doc = new window.jspdf.jsPDF({ unit: 'px', format: [W, H], orientation: land ? 'l' : 'p', hotfixes: ['px_scaling'], compress: true });
    for (let i = 0; i < pages.length; i++) { const [py, phh] = pages[i], c = await window.html2canvas(el, { scale: 2, y: py, height: phh, width: W, windowWidth: 1300, backgroundColor: '#fff', logging: false }), g = c.getContext('2d'); g.setTransform(2, 0, 0, 2, 0, 0); g.textBaseline = 'alphabetic'; ink.forEach(k => { if (k.y > py && k.y <= py + phh) { g.font = k.font; g.fillStyle = k.color; g.fillText(k.t, k.x, k.y - py, k.w + 1); } }); if (i) doc.addPage([W, H], land ? 'l' : 'p'); doc.addImage(c.toDataURL('image/jpeg', .9), 'JPEG', 0, M, W, phh); doc.setFontSize(9).setTextColor(90).text(`${i + 1} / ${pages.length}`, W - 36, H - 16, { align: 'right' }); }
    save(doc.output('blob'), name + '.pdf');
  } finally { el.remove(); }
}

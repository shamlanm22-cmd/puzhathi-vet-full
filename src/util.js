import { createHash, createHmac, createCipheriv, createDecipheriv, randomBytes, timingSafeEqual } from 'node:crypto';
import { cfg } from './config.js';
export class AppError extends Error { constructor(status, code, en, ml, extra) { super(en); Object.assign(this, { status, code, en, ml, extra }); } }
export const bad = (en, ml, field) => new AppError(400, 'INVALID', en, ml, field && { field });
export const forbidden = () => new AppError(403, 'FORBIDDEN', 'You do not have permission for this.', 'ഇതിന് നിങ്ങൾക്ക് അനുമതിയില്ല.');
export const notFound = () => new AppError(404, 'NOT_FOUND', 'Not found.', 'കണ്ടെത്തിയില്ല.');
export const conflict = (en, ml, code = 'CONFLICT') => new AppError(409, code, en, ml);
export const token = (n = 32) => randomBytes(n).toString('base64url');
export const sha = s => createHash('sha256').update(s).digest('hex');
export const mac = (label, s) => createHmac('sha256', cfg.appKey).update(label + ':' + s).digest('hex');
export const same = (a, b) => { const x = Buffer.from(String(a)), y = Buffer.from(String(b)); return x.length === y.length && timingSafeEqual(x, y); };
const sub = l => createHmac('sha256', cfg.appKey).update('enc:' + l).digest();
export const seal = (label, s) => { const iv = randomBytes(12), c = createCipheriv('aes-256-gcm', sub(label), iv), d = Buffer.concat([c.update(s, 'utf8'), c.final()]); return Buffer.concat([iv, c.getAuthTag(), d]).toString('base64'); };
export const unseal = (label, s) => { const b = Buffer.from(s, 'base64'), d = createDecipheriv('aes-256-gcm', sub(label), b.subarray(0, 12)); d.setAuthTag(b.subarray(12, 28)); return Buffer.concat([d.update(b.subarray(28)), d.final()]).toString('utf8'); };
/* ---- Indian Standard Time ---- */
const IST = 5.5 * 3600e3;
export const istNow = () => { const d = new Date(Date.now() + IST).toISOString(); return { day: d.slice(0, 10), time: d.slice(11, 16), dow: new Date(d.slice(0, 10) + 'T00:00:00Z').getUTCDay(), year: +d.slice(0, 4) }; };
export const addDays = (day, n) => new Date(Date.parse(day + 'T00:00:00Z') + n * 864e5).toISOString().slice(0, 10);
export const dow = day => new Date(day + 'T00:00:00Z').getUTCDay();
export const istMs = (day, time) => Date.parse(`${day}T${time}:00+05:30`);
/* ---- Input checking. Everything from a browser passes through these. ---- */
const clean = s => s.normalize('NFC').replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F\u200E\u200F\u202A-\u202E\u2066-\u2069]/g, '').trim();
const REQ = f => bad(`Please fill in: ${f}`, 'ഈ വിവരം നൽകുക.', f);
export const V = {
  obj(b) { if (!b || typeof b !== 'object' || Array.isArray(b)) throw bad('Bad request.', 'തെറ്റായ അപേക്ഷ.'); return b; },
  text(b, f, max, { req = true } = {}) { const v = b[f]; if (v == null || v === '') { if (req) throw REQ(f); return ''; } if (typeof v !== 'string') throw bad('Bad value.', 'തെറ്റായ വിവരം.', f); const s = clean(v); if (req && !s) throw REQ(f); if (s.length > max) throw bad(`Too long (at most ${max} letters).`, `വളരെ നീളം കൂടുതലാണ് (പരമാവധി ${max}).`, f); return s; },
  one(b, f, list) { if (!list.includes(b[f])) throw b[f] ? bad('Choose one of the options.', 'ലിസ്റ്റിൽ നിന്ന് തിരഞ്ഞെടുക്കുക.', f) : REQ(f); return b[f]; },
  int(b, f, min, max, def) { const v = b[f] === '' || b[f] == null ? def : Number(b[f]); if (v == null) throw REQ(f); if (!Number.isInteger(v) || v < min || v > max) throw bad(`Enter a number from ${min} to ${max}.`, `${min} മുതൽ ${max} വരെയുള്ള സംഖ്യ നൽകുക.`, f); return v; },
  bool: (b, f) => b[f] === true,
  mobile(b, f, req = true) { if (!b[f]) { if (req) throw REQ(f); return ''; } let d = String(b[f]).replace(/\D/g, ''); if (d.length === 12 && d.startsWith('91')) d = d.slice(2); if (d.length === 11 && d[0] === '0') d = d.slice(1); if (!/^[6-9]\d{9}$/.test(d)) throw bad('Enter a 10-digit mobile number.', '10 അക്ക മൊബൈൽ നമ്പർ നൽകുക.', f); return d; },
  email(b, f, req) { const s = V.text(b, f, 120, { req }); if (s && !/^[^\s@<>"',;:]+@[^\s@<>"',;:]+\.[^\s@<>"',;:]{2,}$/.test(s)) throw bad('Enter a valid email address.', 'ശരിയായ ഇമെയിൽ നൽകുക.', f); return s; },
  username(b, f = 'username') { const s = V.text(b, f, 30).toLowerCase(); if (!/^[a-z][a-z0-9._]{3,29}$/.test(s)) throw bad('Use 4 to 30 letters or numbers, starting with a letter.', 'ഇംഗ്ലീഷ് അക്ഷരത്തിൽ തുടങ്ങി 4 മുതൽ 30 വരെ അക്ഷരങ്ങളോ അക്കങ്ങളോ ഉപയോഗിക്കുക.', f); return s; },
  day(b, f, req = true) { const s = b[f]; if (!s) { if (req) throw REQ(f); return null; } if (typeof s !== 'string' || !/^\d{4}-\d\d-\d\d$/.test(s) || !realDay(s)) throw bad('Enter a valid date.', 'ശരിയായ തീയതി നൽകുക.', f); return s; },
  time(b, f) { const s = b[f]; if (typeof s !== 'string' || !/^([01]\d|2[0-3]):[0-5]\d$/.test(s)) throw bad('Enter a valid time.', 'ശരിയായ സമയം നൽകുക.', f); return s; },
  uuid(s) { if (typeof s !== 'string' || !/^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/.test(s)) throw notFound(); return s; }
};
function realDay(s) { const t = Date.parse(s + 'T00:00:00Z'); return !isNaN(t) && new Date(t).toISOString().slice(0, 10) === s; }

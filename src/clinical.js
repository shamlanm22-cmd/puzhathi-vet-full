/* Server side of the treatment records system (/app). The same protections the screens show are enforced here. */
import { one, rows, q, tx } from './db.js';
import { AppError, bad, conflict, forbidden, notFound, V } from './util.js';
import { audit } from './audit.js';
import { openBooking } from './bookings.js';
const COLS = ['patients', 'visits', 'appointments', 'addenda', 'reports', 'settings', 'counters', 'audit'], KEY = /^[A-Za-z][A-Za-z0-9]{0,30}$/, ID = /^[A-Za-z0-9_-]{1,64}$/;
export const roleOf = p => p.has('clinical.admin') ? 'admin' : p.has('clinical.consult') ? 'doctor' : p.has('clinical.register') ? 'receptionist' : null;
const asUser = (u, role) => ({ id: u.id, name: u.full_name, role, regNo: u.registration_no, active: true, email: '' });
export const need = r => { const role = roleOf(r.perms); if (!role) throw forbidden(); return role; };
export const me = r => asUser(r.user, need(r));
export async function doctors() { // people who can sign a prescription
  const l = await rows(`SELECT s.*, EXISTS (SELECT 1 FROM role_permissions WHERE role_id = s.role_id AND permission_id = 'clinical.admin') adm FROM staff_users s WHERE s.status = 'active' AND s.role_id <> 'super_admin'
    AND (EXISTS (SELECT 1 FROM role_permissions WHERE role_id = s.role_id AND permission_id = 'clinical.consult') OR EXISTS (SELECT 1 FROM user_permissions WHERE staff_id = s.id AND permission_id = 'clinical.consult' AND granted))`);
  return l.map(u => asUser(u, 'doctor'));
}
const OPS = { '==': '=', '>=': '>=', '<=': '<=' };
export async function query(r, col, { where = [], order, limit } = {}) {
  const role = need(r); if (col === 'users') return doctors(); if (!COLS.includes(col) || (col === 'audit' && role !== 'admin')) throw forbidden();
  const args = [col], w = ['collection = $1']; if (!Array.isArray(where) || where.length > 5) throw bad('Bad request.', 'തെറ്റായ അപേക്ഷ.');
  for (const [k, op, v] of where) {
    if (!KEY.test(k)) throw bad('Bad request.', 'തെറ്റായ അപേക്ഷ.');
    if (op === 'array-contains') { args.push(JSON.stringify({ [k]: [String(v)] })); w.push(`data @> $${args.length}::jsonb`); }
    else if (op === 'in') { args.push(v.map(String)); w.push(`data->>'${k}' = ANY($${args.length})`); }
    else if (OPS[op]) { if (typeof v === 'boolean') { args.push(JSON.stringify({ [k]: v })); w.push(`data @> $${args.length}::jsonb`); } else { args.push(String(v)); w.push(`data->>'${k}' ${OPS[op]} $${args.length}`); } } else throw bad('Bad request.', 'തെറ്റായ അപേക്ഷ.');
  }
  if (order && !KEY.test(order[0])) throw bad('Bad request.', 'തെറ്റായ അപേക്ഷ.');
  return (await rows(`SELECT id, data FROM clinical_documents WHERE ${w.join(' AND ')} ${order ? `ORDER BY data->>'${order[0]}' ${order[1] === 'desc' ? 'DESC' : 'ASC'}` : ''} LIMIT ${Math.min(+limit || 5000, 5000) | 0}`, args)).map(x => ({ ...x.data, id: x.id }));
}
const CAT = { dog: 'Dog', cat: 'Cat', cow: 'Cow', calf: 'Cow', goat: 'Goat', sheep: 'Sheep', buffalo: 'Buffalo' };
export async function get(r, col, id) {
  need(r); if (col === 'users') return id === r.user.id ? me(r) : (await doctors()).find(d => d.id === id) || null;
  if (col === 'requests') { const a = await openBooking(r, id); return { id: a.reference, status: a.opNo ? 'arrived' : a.status === 'CONFIRMED' ? 'confirmed' : 'declined', name: a.animalName, species: CAT[a.category] || a.species || 'Other', breed: a.breed, sex: { male: 'Male', female: 'Female' }[a.sex] || '', ageY: a.ageYears, ageM: a.ageMonths, why: a.reason, owner: a.applicant, mobile: a.mobile, place: [a.address, a.locality].filter(Boolean).join(', '), pid: '' }; }
  if (!COLS.includes(col) || col === 'audit' || !ID.test(id)) throw notFound(); const d = await one('SELECT data FROM clinical_documents WHERE collection = $1 AND id = $2', [col, id]); return d ? { ...d.data, id } : null;
}
const diff = (a, b) => [...new Set([...Object.keys(a), ...Object.keys(b)])].filter(k => JSON.stringify(a[k]) !== JSON.stringify(b[k])), only = (d, l) => d.every(k => l.includes(k)), any = (d, l) => d.some(k => l.includes(k));
/* expect: the counter values the browser used, so two desks can never issue the same number */
export async function commit(r, body) {
  const role = need(r), adm = role === 'admin', doc = adm || role === 'doctor' || r.perms.has('clinical.consult'), desk = adm || r.perms.has('clinical.register'), { ops, expect = {} } = V.obj(body); if (!Array.isArray(ops) || !ops.length || ops.length > 60) throw bad('Bad request.', 'തെറ്റായ അപേക്ഷ.');
  await tx(async c => {
    for (const k of Object.keys(expect).sort()) { await c.query("INSERT INTO clinical_documents (collection, id, data) VALUES ('counters', $1, '{\"n\":0}') ON CONFLICT DO NOTHING", [k]); const x = await one("SELECT data FROM clinical_documents WHERE collection = 'counters' AND id = $1 FOR UPDATE", [k], c); if ((x.data.n || 0) !== expect[k]) throw conflict('Please try again.', 'വീണ്ടും ശ്രമിക്കുക.', 'RETRY'); }
    for (const o of ops) {
      if (!o || !ID.test(o.id || '') || typeof o.data !== 'object' || !['set', 'update', 'inc'].includes(o.t)) throw bad('Bad request.', 'തെറ്റായ അപേക്ഷ.'); if (JSON.stringify(o.data).length > 700e3) throw bad('This record is too large.', 'രേഖ വളരെ വലുതാണ്.');
      if (o.col === 'audit') { await audit(c, r.who, 'Treatment records: ' + String(o.data.action).slice(0, 60), o.data.target, ''); await c.query('INSERT INTO clinical_documents (collection, id, data) VALUES ($1,$2,$3)', ['audit', o.id, { at: new Date().toISOString(), by: r.user.id, byName: r.user.full_name, role, action: String(o.data.action).slice(0, 80), target: String(o.data.target).slice(0, 80), detail: String(o.data.detail || '').slice(0, 1000) }]); continue; }
      if (o.col === 'requestStatus') continue;
      if (o.col === 'requests') { if (!desk || o.data.status !== 'arrived') throw forbidden(); const a = await openBooking(r, o.id, c, true); if (a.status !== 'CONFIRMED' || a.opNo) throw conflict('This booking is not waiting to arrive.', 'ഈ ബുക്കിങ് എത്താൻ കാത്തിരിക്കുന്നതല്ല.'); await c.query('UPDATE op_appointments SET clinical_op_no = $2, updated_at = now() WHERE id = $1', [a.id, String(o.data.doneOp || '').slice(0, 30)]); continue; }
      if (!COLS.includes(o.col)) throw forbidden();
      const cur = (await one('SELECT data FROM clinical_documents WHERE collection = $1 AND id = $2 FOR UPDATE', [o.col, o.id], c))?.data; if (o.t === 'update' && !cur) throw notFound();
      let next = o.t === 'set' ? o.data : { ...cur, ...o.data }; if (o.t === 'inc') { if (o.col !== 'counters' || o.id !== 'totals') throw forbidden(); next = { ...cur }; for (const k in o.data) { if (!KEY.test(k) || Math.abs(+o.data[k]) !== 1) throw forbidden(); next[k] = (next[k] || 0) + +o.data[k]; } }
      const ch = diff(cur || {}, next), open = ['waiting', 'progress'].includes(cur?.status); let ok = false;
      if (o.col === 'patients') ok = cur ? !any(ch, ['id', 'regOpNo', 'regAt']) && (!ch.includes('archived') || adm) : desk && next.id === o.id && next.archived === false && 'patients' in expect;
      else if (o.col === 'visits') ok = cur ? (doc && open && ['waiting', 'progress', 'completed'].includes(next.status) && !any(ch, ['id', 'opNo', 'patientId', 'date', 'at', 'token', 'createdBy'])) || (desk && open && next.status === 'cancelled' && only(ch, ['status', 'cancelReason'])) || (desk && only(ch, ['fee', 'paid', 'payMode'])) : desk && next.opNo === o.id && next.status === 'waiting';
      else if (o.col === 'addenda' || o.col === 'reports') { ok = !cur && (o.col === 'reports' || doc); next = { ...next, byId: r.user.id, by: r.user.full_name, at: new Date().toISOString() }; }
      else if (o.col === 'appointments') ok = !cur || !ch.includes('patientId'); else if (o.col === 'settings') ok = adm;
      else if (o.col === 'counters') ok = o.id === 'totals' ? o.t === 'inc' : desk && o.id in expect && next.n === expect[o.id] + 1;
      if (!ok) throw new AppError(409, 'NOT_ALLOWED', 'This change is not allowed. The consultation may already be completed.', 'ഈ മാറ്റം അനുവദനീയമല്ല. പരിശോധന പൂർത്തിയായിരിക്കാം.');
      await c.query('INSERT INTO clinical_documents (collection, id, data) VALUES ($1,$2,$3) ON CONFLICT (collection, id) DO UPDATE SET data = excluded.data, updated_at = clock_timestamp()', [o.col, o.id, next]);
    }
  });
}
export const revisions = async r => { need(r); return Object.fromEntries((await rows("SELECT collection c, max(updated_at) t, count(*) n FROM clinical_documents WHERE collection <> 'audit' GROUP BY 1")).map(x => [x.c, x.t.toISOString() + x.n])); };
const SNIFF = [['image/jpeg', b => b[0] === 255 && b[1] === 216], ['image/png', b => b.subarray(0, 4).toString('latin1') === '\x89PNG'], ['image/webp', b => b.subarray(8, 12).toString() === 'WEBP'], ['application/pdf', b => b.subarray(0, 5).toString() === '%PDF-']];
export async function saveFile(r, buf, name) { need(r); const t = Buffer.isBuffer(buf) && SNIFF.find(([, f]) => f(buf)); if (!t) throw bad('Only JPG, PNG, WebP or PDF files can be added.', 'JPG, PNG, WebP, PDF ഫയലുകൾ മാത്രം ചേർക്കാം.'); return { doc: (await one('INSERT INTO clinical_files (name, type, content, created_by) VALUES ($1,$2,$3,$4) RETURNING id', [name.slice(0, 120), t[0], buf, r.user.id])).id, name: name.slice(0, 120), type: t[0] }; }
export const readFile = async (r, id) => { need(r); const f = await one('SELECT * FROM clinical_files WHERE id = $1', [V.uuid(id)]); if (!f) throw notFound(); return f; };

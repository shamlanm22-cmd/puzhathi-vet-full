import { createHash } from 'node:crypto';
import { tx, lock, one, rows } from './db.js';
const seal = r => createHash('sha256').update([r.prev_hash, r.at, r.user_id, r.user_name, r.user_role, r.action, r.record, r.result, r.detail, r.ip].map(x => JSON.stringify(String(x))).join('|')).digest('hex');
/* Every entry carries the seal of the previous one, so a changed or missing row shows up in verifyAudit(). */
export async function audit(c, who, action, record = '', detail = '', result = 'success') {
  const run = async c => {
    await lock(c, 'audit-chain'); const prev = await one('SELECT hash FROM audit_logs ORDER BY id DESC LIMIT 1', [], c);
    const r = { at: new Date().toISOString(), user_id: who?.id || '-', user_name: who?.name || 'System', user_role: who?.role || 'system', action, record: String(record).slice(0, 120), result, detail: String(detail).slice(0, 500), ip: who?.ip || '', prev_hash: prev?.hash || '0' };
    await c.query('INSERT INTO audit_logs (at,user_id,user_name,user_role,action,record,result,detail,ip,prev_hash,hash) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11)', [r.at, r.user_id, r.user_name, r.user_role, r.action, r.record, r.result, r.detail, r.ip, r.prev_hash, seal(r)]);
  };
  return c ? run(c) : tx(run);
}
export async function verifyAudit() {
  let last = 0, prev = '0', n = 0;
  for (; ;) {
    const l = await rows('SELECT * FROM audit_logs WHERE id > $1 ORDER BY id LIMIT 2000', [last]); if (!l.length) return { ok: true, checked: n };
    for (const r of l) { if (r.prev_hash !== prev || seal({ ...r, at: r.at.toISOString() }) !== r.hash) return { ok: false, checked: n, brokenAt: r.id }; prev = r.hash; last = r.id; n++; }
  }
}
export const logError = (area, e) => { console.error(area + ':', e?.message || e); return one('INSERT INTO system_errors (area, message) VALUES ($1,$2) RETURNING id', [area, String(e?.code || e?.message || e).replace(/:\/\/[^@\s]+@/g, '://***@').slice(0, 300)]).catch(() => { }); };

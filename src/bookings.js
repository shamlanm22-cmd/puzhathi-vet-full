/* Booking rules shared by the public and official sides */
import { one, rows, tx, setting } from './db.js';
import { V, bad, conflict, forbidden, notFound, istNow, istMs } from './util.js';
import { takeSeat } from './slots.js';
import { audit } from './audit.js';
import { notify, notifyStaff } from './notify.js';
export const CATS = ['dog', 'cat', 'cow', 'goat', 'sheep', 'calf', 'buffalo', 'other'], TYPES = ['consultation', 'vaccination', 'follow_up', 'deworming', 'wound', 'other'];
export const OPEN = ['SUBMITTED', 'UNDER_REVIEW', 'SAVED', 'FORWARDED'];
export function readBooking(b, { staff } = {}) {
  const r = {
    applicant: V.text(b, 'applicant', 80), altMobile: V.mobile(b, 'altMobile', false), address: V.text(b, 'address', 300), locality: V.text(b, 'locality', 80),
    animalName: V.text(b, 'animalName', 60), category: V.one(b, 'category', CATS), species: V.text(b, 'species', 60, { req: b.category === 'other' }), breed: V.text(b, 'breed', 60, { req: false }), sex: V.one(b, 'sex', ['male', 'female', 'unknown']),
    ageYears: V.int(b, 'ageYears', 0, 80, 0), ageMonths: V.int(b, 'ageMonths', 0, 11, 0), count: V.int(b, 'count', 1, 500, 1), reason: V.text(b, 'reason', 500), remarks: V.text(b, 'remarks', 500, { req: false }),
    type: V.one(b, 'type', TYPES), day: V.day(b, 'day'), time: V.time(b, 'time')
  };
  if (!r.ageYears && !r.ageMonths && b.ageYears !== 0 && b.ageYears !== '0' && b.ageMonths !== 0 && b.ageMonths !== '0') throw bad('Enter the age.', 'പ്രായം നൽകുക.', 'ageYears');
  if (staff) r.mobile = V.mobile(b, 'mobile'); if (b.consent !== true) throw bad('Please give your consent to continue.', 'തുടരാൻ സമ്മതം നൽകുക.', 'consent'); return r;
}
export const history = (c, id, action, from, to, who, detail = {}) => c.query('INSERT INTO appointment_status_history (appointment_id, action, from_status, to_status, actor_type, actor_id, actor_name, actor_code, detail) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9)', [id, action, from, to, who.type, who.uid || null, who.name, who.code || '', detail]);
export const nd = a => ({ ref: a.reference, day: a.day, time: a.start_at });
export async function createBooking(b, { user, staff, who }) {
  return tx(async c => {
    if (user) {
      await c.query('SELECT 1 FROM public_users WHERE id = $1 FOR UPDATE', [user.id]);
      const s = await setting('hospital_settings', 'booking', c), n = (await one("SELECT count(*) n FROM op_appointments WHERE public_user_id = $1 AND status IN ('SUBMITTED','UNDER_REVIEW','SAVED','FORWARDED','CONFIRMED') AND day >= $2", [user.id, istNow().day], c)).n;
      if (n >= s.maxActivePerUser) throw conflict(`You already have ${n} active bookings.`, `നിങ്ങൾക്ക് ഇപ്പോൾ ${n} ബുക്കിങ്ങുകൾ ഉണ്ട്.`, 'TOO_MANY_BOOKINGS');
      if (await one("SELECT 1 FROM op_appointments a JOIN animals n ON n.id = a.animal_id WHERE a.public_user_id = $1 AND a.day = $2 AND lower(n.name) = lower($3) AND n.category = $4 AND a.status NOT IN ('CANCELLED','REJECTED')", [user.id, b.day, b.animalName, b.category], c)) throw conflict('This animal already has a booking on this day.', 'ഈ ദിവസം ഈ മൃഗത്തിന് നേരത്തെ ബുക്കിങ് ഉണ്ട്.', 'DUPLICATE');
    }
    const seat = await takeSeat(c, b.day, b.time, { staff: !!staff });
    const an = await one('INSERT INTO animals (public_user_id, name, category, species, breed, sex, age_years, age_months) VALUES ($1,$2,$3,$4,$5,$6,$7,$8) RETURNING id', [user?.id || null, b.animalName, b.category, b.species, b.breed, b.sex, b.ageYears, b.ageMonths], c);
    const y = istNow().year, n = (await one('INSERT INTO reference_counters (name, n) VALUES ($1, 1) ON CONFLICT (name) DO UPDATE SET n = reference_counters.n + 1 RETURNING n', ['op-' + y], c)).n, ref = `PZV-OP-${y}-${String(n).padStart(5, '0')}`;
    const a = await one(`INSERT INTO op_appointments (reference, public_user_id, source, applicant_name, mobile, alt_mobile, address, locality, animal_id, animal_count, reason, remarks, appointment_type, slot_id, seat_no, day, start_at, consent_at)
      VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15,$16,$17,now()) RETURNING *`, [ref, user?.id || null, user ? 'public' : 'staff', b.applicant, user ? user.mobile : b.mobile, b.altMobile, b.address, b.locality, an.id, b.count, b.reason, b.remarks, b.type, seat.slotId, seat.seat, b.day, b.time], c);
    await history(c, a.id, 'submit', null, 'SUBMITTED', user ? { type: 'public', uid: user.id, name: b.applicant } : { type: 'staff', uid: staff.id, name: staff.full_name, code: staff.staff_code });
    if (user) { await c.query('DELETE FROM appointment_drafts WHERE public_user_id = $1', [user.id]); await notify(c, 'public', user.id, 'received', nd(a)); }
    await notifyStaff(c, ['booking.view_all'], 'new_booking', nd(a)); await audit(c, who, 'Booking submitted', ref, `${b.day} ${b.time}`); return a;
  });
}
/* What the applicant may see. Officer names, remarks and assignment are never included. */
const PUB = `a.reference, a.status, a.day, a.start_at AS time, a.appointment_type AS type, a.applicant_name AS applicant, a.mobile, a.alt_mobile AS "altMobile", a.address, a.locality, a.animal_count AS count, a.reason, a.remarks, a.public_reason AS "publicReason", a.submitted_at AS "submittedAt", a.confirmed_at AS "confirmedAt", a.updated_at AS "updatedAt",
  n.name AS "animalName", n.category, n.species, n.breed, n.sex, n.age_years AS "ageYears", n.age_months AS "ageMonths"`;
const canCancel = (a, h) => [...OPEN, 'CONFIRMED'].includes(a.status) && istMs(a.day, a.time) - Date.now() > h * 3600e3;
export async function myBookings(userId, ref) {
  const h = (await setting('hospital_settings', 'booking')).cancelHours;
  const l = await rows(`SELECT ${PUB} FROM op_appointments a JOIN animals n ON n.id = a.animal_id WHERE a.public_user_id = $1 ${ref ? 'AND a.reference = $2' : ''} ORDER BY a.day DESC, a.start_at DESC LIMIT 200`, ref ? [userId, ref] : [userId]);
  return l.map(a => ({ ...a, canCancel: canCancel(a, h) }));
}
export const cancelMine = (user, ref, reason, who) => tx(async c => {
  const a = await one('SELECT *, start_at AS time FROM op_appointments WHERE reference = $1 AND public_user_id = $2 FOR UPDATE', [ref, user.id], c); if (!a) throw notFound();
  const h = (await setting('hospital_settings', 'booking', c)).cancelHours; if (!canCancel(a, h)) throw conflict('This booking can no longer be cancelled online. Please call the clinic.', 'ഈ ബുക്കിങ് ഇനി ഓൺലൈനായി റദ്ദാക്കാനാവില്ല. ക്ലിനിക്കിലേക്ക് വിളിക്കുക.');
  await c.query("UPDATE op_appointments SET status = 'CANCELLED', public_reason = $2, version = version + 1, updated_at = now() WHERE id = $1", [a.id, reason]);
  await history(c, a.id, 'cancel', a.status, 'CANCELLED', { type: 'public', uid: user.id, name: a.applicant_name }, { reason }); await notify(c, 'public', user.id, 'cancelled', nd(a));
  if (a.assigned_to) await notify(c, 'staff', a.assigned_to, 'cancelled', nd(a)); await audit(c, who, 'Booking cancelled', ref, 'by applicant');
});

/* ---------- Official side ---------- */
/* Which records this officer may see, as an SQL condition */
export function scope(r, args) {
  if (r.perms.has('booking.view_all')) return 'TRUE';
  if (!r.perms.has('booking.view_assigned') && !r.perms.has('booking.create')) throw forbidden();
  args.push(r.user.id, r.user.department); const i = args.length;
  return `(a.assigned_to = $${i - 1} OR (a.assigned_to IS NULL AND a.assigned_department <> '' AND a.assigned_department = $${i}) OR EXISTS (SELECT 1 FROM appointment_status_history x WHERE x.appointment_id = a.id AND x.actor_type = 'staff' AND x.actor_id = $${i - 1}))`;
}
const FROM = 'op_appointments a JOIN animals n ON n.id = a.animal_id LEFT JOIN staff_users s ON s.id = a.assigned_to LEFT JOIN staff_users k ON k.id = a.confirmed_by';
export const OFF = `a.id, a.version, a.priority, a.source, a.clinical_op_no AS "opNo", a.assigned_to AS "assignedId", s.full_name AS "assignedTo", a.assigned_department AS "assignedDepartment", k.full_name AS "confirmedBy", ${PUB}`;
export { FROM };
export async function listBookings(r, f) {
  const args = [], w = [scope(r, args)], add = (sql, v) => { args.push(v); w.push(sql.replaceAll('?', '$' + args.length)); };
  const list = String(f.status || '').split(',').filter(Boolean); if (list.length) add('a.status = ANY(?)', list);
  if (f.day) add('a.day = ?', V.day(f, 'day')); if (f.from) add('a.day >= ?', V.day(f, 'from')); if (f.to) add('a.day <= ?', V.day(f, 'to'));
  if (f.submitted) add("(a.submitted_at AT TIME ZONE 'Asia/Kolkata')::date = ?", V.day(f, 'submitted')); if (f.category) add('n.category = ?', V.one(f, 'category', CATS));
  if (f.officer) add('a.assigned_to = ?', V.uuid(f.officer)); if (f.mine === '1') { args.push(r.user.id, r.user.department); w.push(`(a.assigned_to = $${args.length - 1} OR (a.assigned_to IS NULL AND a.assigned_department <> '' AND a.assigned_department = $${args.length}))`); }
  if (f.forwarded === '1') w.push('EXISTS (SELECT 1 FROM appointment_forwarding_history fh WHERE fh.appointment_id = a.id)');
  const s = String(f.q || '').trim().slice(0, 80); if (s) add("(a.reference ILIKE ? OR a.applicant_name ILIKE ? OR a.mobile LIKE ? OR n.name ILIKE ?)", '%' + s.replace(/[\\%_]/g, '\\$&') + '%');
  const order = { recent: 'a.submitted_at DESC', day: 'a.day, a.start_at, a.seat_no', history: 'a.day DESC, a.start_at DESC' }[f.sort] || "array_position(ARRAY['urgent','high','normal'], a.priority), a.submitted_at", page = Math.min(1e4, Math.max(0, +f.page || 0)) | 0, size = Math.min(+f.size || 50, 100) | 0;
  const n = (await one(`SELECT count(*) n FROM ${FROM} WHERE ${w.join(' AND ')}`, args)).n;
  return { total: n, page, size, items: await rows(`SELECT ${OFF} FROM ${FROM} WHERE ${w.join(' AND ')} ORDER BY ${order} LIMIT ${size} OFFSET ${page * size}`, args) };
}
export async function openBooking(r, ref, c, lockIt) {
  const args = [String(ref)], sc = scope(r, args), a = await one(`SELECT ${OFF}, a.public_user_id AS "userId" FROM ${FROM} WHERE a.reference = $1 AND ${sc} ${lockIt ? 'FOR UPDATE OF a' : ''}`, args, c); if (!a) throw notFound(); return a;
}
export async function bookingDetails(r, ref) {
  const a = await openBooking(r, ref);
  const [hist, fwd, rem] = await Promise.all([rows('SELECT at, action, from_status, to_status, actor_type, actor_name, actor_code, detail FROM appointment_status_history WHERE appointment_id = $1 ORDER BY at', [a.id]),
    rows('SELECT f.at, f.priority, f.remarks, f.to_department, x.full_name from_name, x.staff_code from_code, y.full_name to_name, y.staff_code to_code FROM appointment_forwarding_history f JOIN staff_users x ON x.id = f.from_staff LEFT JOIN staff_users y ON y.id = f.to_staff WHERE f.appointment_id = $1 ORDER BY f.at', [a.id]),
    r.perms.has('remarks.view') ? rows('SELECT at, officer_name, officer_code, related_action, remarks FROM appointment_internal_remarks WHERE appointment_id = $1 ORDER BY at', [a.id]) : null]);
  if (!r.perms.has('remarks.view')) fwd.forEach(f => { f.remarks = ''; });
  delete a.userId; return { booking: a, history: hist, forwarding: fwd, remarks: rem, can: actionsFor(r, a) };
}
const RULES = { // action: [permission, states it is allowed in]
  review: ['booking.save', ['SUBMITTED', 'SAVED', 'FORWARDED']], save: ['booking.save', [...OPEN, 'CONFIRMED']], confirm: ['booking.confirm', OPEN], forward: ['booking.forward', [...OPEN, 'CONFIRMED']],
  reject: ['booking.reject', OPEN], cancel: ['booking.cancel', [...OPEN, 'CONFIRMED']], complete: ['booking.complete', ['CONFIRMED']], remark: ['remarks.add', null]
};
export const actionsFor = (r, a) => Object.keys(RULES).filter(k => r.perms.has(RULES[k][0]) && (!RULES[k][1] || RULES[k][1].includes(a.status)));
export async function act(r, ref, action, b) {
  const rule = RULES[action]; if (!rule || !r.perms.has(rule[0])) throw forbidden();
  const me = r.user, who = { type: 'staff', uid: me.id, name: me.full_name, code: me.staff_code }, remark = V.text(b, 'remark', 1000, { req: action === 'remark' }); if (remark && !r.perms.has('remarks.add')) throw forbidden();
  await tx(async c => {
    const a = await openBooking(r, ref, c, true);
    if (Number(b.version) !== a.version) throw conflict('Someone else has just changed this booking. It has been opened again with the latest details.', 'മറ്റൊരാൾ ഈ ബുക്കിങ് ഇപ്പോൾ മാറ്റി. പുതിയ വിവരങ്ങൾ വീണ്ടും തുറന്നു.', 'CHANGED');
    if (rule[1] && !rule[1].includes(a.status)) throw conflict('This is not possible at the present stage of the booking.', 'ബുക്കിങ്ങിന്റെ ഇപ്പോഴത്തെ ഘട്ടത്തിൽ ഇത് സാധ്യമല്ല.', 'BAD_STATE');
    let to = a.status, detail = {}; const set = (sql, args) => c.query(`UPDATE op_appointments a SET ${sql}, version = version + 1, updated_at = now() WHERE a.id = $1`, [a.id, ...args]);
    const info = { reference: a.reference, day: a.day, start_at: a.time }, tell = kind => a.userId && notify(c, 'public', a.userId, kind, nd(info));
    const move = async () => { // changes date or time when asked, keeping seat rules
      if (!b.day && !b.time) return; const day = V.day(b, 'day'), time = V.time(b, 'time'); if (day === a.day && time === a.time) return;
      const s = await takeSeat(c, day, time, { staff: true, exclude: a.id }); await c.query('UPDATE op_appointments SET slot_id = $2, seat_no = $3, day = $4, start_at = $5 WHERE id = $1', [a.id, s.slotId, s.seat, day, time]);
      Object.assign(detail, { fromSlot: a.day + ' ' + a.time, toSlot: day + ' ' + time }); info.day = day; info.start_at = time;
    };
    if (action === 'review') { to = 'UNDER_REVIEW'; await set('status = $2', [to]); }
    else if (action === 'save') {
      await move(); to = a.status === 'CONFIRMED' ? 'CONFIRMED' : 'SAVED'; const f = {};
      const E = { applicant: ['applicant_name', 80], address: ['address', 300], locality: ['locality', 80], reason: ['reason', 500] }; for (const k in E) if (b[k] !== undefined) { const v = V.text(b, k, E[k][1]); if (v !== a[k]) { f[k] = E[k][0]; detail[k] = [a[k], v]; await c.query(`UPDATE op_appointments SET ${E[k][0]} = $2 WHERE id = $1`, [a.id, v]); } }
      if (b.priority) { const p = V.one(b, 'priority', ['normal', 'high', 'urgent']); if (p !== a.priority) { detail.priority = [a.priority, p]; await c.query('UPDATE op_appointments SET priority = $2 WHERE id = $1', [a.id, p]); } }
      await set('status = $2', [to]); if (detail.toSlot) await tell('changed');
    }
    else if (action === 'confirm') { await move(); to = 'CONFIRMED'; await set('status = $2, confirmed_by = $3, confirmed_at = now()', [to, me.id]); await tell('confirmed'); }
    else if (action === 'forward') {
      const remarks = V.text(b, 'forwardRemarks', 1000), priority = V.one(b, 'priority', ['normal', 'high', 'urgent']), dep = V.text(b, 'toDepartment', 80, { req: false }); let st = null;
      if (b.toStaff) { st = await one("SELECT * FROM staff_users WHERE id = $1 AND status = 'active' AND role_id <> 'super_admin'", [V.uuid(b.toStaff)], c); if (!st) throw bad('Choose an active officer.', 'സജീവമായ ഉദ്യോഗസ്ഥനെ തിരഞ്ഞെടുക്കുക.', 'toStaff'); if (st.id === me.id) throw bad('Choose another officer.', 'മറ്റൊരു ഉദ്യോഗസ്ഥനെ തിരഞ്ഞെടുക്കുക.', 'toStaff'); }
      if (!st && !dep) throw bad('Choose an officer or a department.', 'ഉദ്യോഗസ്ഥനെയോ വകുപ്പോ തിരഞ്ഞെടുക്കുക.', 'toStaff');
      to = a.status === 'CONFIRMED' ? 'CONFIRMED' : 'FORWARDED'; await c.query('INSERT INTO appointment_forwarding_history (appointment_id, from_staff, to_staff, to_department, priority, remarks) VALUES ($1,$2,$3,$4,$5,$6)', [a.id, me.id, st?.id || null, st?.department || dep, priority, remarks]);
      await set('status = $2, assigned_to = $3, assigned_department = $4, priority = $5', [to, st?.id || null, st?.department || dep, priority]); detail = { to: st ? `${st.full_name} (${st.staff_code})` : dep, priority };
      if (st) await notify(c, 'staff', st.id, 'assigned', nd(info)); else for (const x of await rows("SELECT id FROM staff_users WHERE department = $1 AND status = 'active' AND id <> $2", [dep, me.id], c)) await notify(c, 'staff', x.id, 'assigned', nd(info));
      if (to === 'FORWARDED') await tell('forwarded');
    }
    else if (action === 'reject' || action === 'cancel') { const reason = V.text(b, 'reason', 300); to = action === 'reject' ? 'REJECTED' : 'CANCELLED'; detail = { reason }; await set('status = $2, public_reason = $3', [to, reason]); await tell(to.toLowerCase()); }
    else if (action === 'complete') { to = 'COMPLETED'; await set('status = $2', [to]); await tell('completed'); }
    if (remark) await c.query('INSERT INTO appointment_internal_remarks (appointment_id, staff_id, officer_name, officer_code, related_action, remarks) VALUES ($1,$2,$3,$4,$5,$6)', [a.id, me.id, me.full_name, me.staff_code, action, remark]);
    if (action !== 'remark') await history(c, a.id, action, a.status, to, who, detail);
    await audit(c, r.who, { review: 'Booking opened for review', save: 'Booking saved', confirm: 'Booking confirmed', forward: 'Booking forwarded', reject: 'Booking rejected', cancel: 'Booking cancelled', complete: 'Booking completed', remark: 'Internal remark added' }[action], ref, action === 'forward' ? detail.to : detail.toSlot || '');
  });
  return bookingDetails(r, ref).catch(() => ({ gone: true })); // after forwarding, the record may no longer be this officer's
}
export async function dashboard(r) {
  const args = [istNow().day], sc = scope(r, args), t = "(a.submitted_at AT TIME ZONE 'Asia/Kolkata')::date = $1";
  const [cards, officers] = await Promise.all([one(`SELECT count(*) FILTER (WHERE a.day = $1 AND a.status NOT IN ('CANCELLED','REJECTED')) today, count(*) FILTER (WHERE a.status = 'SUBMITTED') "new", count(*) FILTER (WHERE a.status IN ('SUBMITTED','UNDER_REVIEW','SAVED','FORWARDED')) pending,
    count(*) FILTER (WHERE a.status = 'CONFIRMED') confirmed, count(*) FILTER (WHERE a.status = 'FORWARDED') forwarded, count(*) FILTER (WHERE a.status = 'COMPLETED') completed, count(*) FILTER (WHERE a.status = 'CANCELLED') cancelled, count(*) FILTER (WHERE a.status = 'REJECTED') rejected, count(*) FILTER (WHERE ${t}) received FROM op_appointments a WHERE ${sc}`, args),
    rows(`SELECT coalesce(s.full_name, nullif(a.assigned_department,''), '') officer, count(*) n FROM op_appointments a LEFT JOIN staff_users s ON s.id = a.assigned_to WHERE a.status IN ('SUBMITTED','UNDER_REVIEW','SAVED','FORWARDED') AND $1::date IS NOT NULL AND ${sc} GROUP BY 1 ORDER BY 2 DESC LIMIT 20`, args)]);
  return { cards, officers };
}

/* OP days, time slots and safe seat allocation. All dates and times are Indian Standard Time. */
import { one, rows, lock, setting } from './db.js';
import { istNow, istMs, addDays, dow, conflict, bad } from './util.js';
const mins = t => +t.slice(0, 2) * 60 + +t.slice(3, 5), hhmm = m => String(m / 60 | 0).padStart(2, '0') + ':' + String(m % 60).padStart(2, '0');
export const FREE = "('CANCELLED','REJECTED')";
const plan = (s, day, holiday, special) => {
  if (holiday?.kind === 'disabled') return null;
  if (special) return { open: special.open_time, close: special.close_time, max: special.max_per_day, note: special };
  if (holiday || !s.workingDays.includes(dow(day))) return null;
  return { open: s.open, close: s.close, max: s.maxPerDay };
};
const timesOf = (p, step) => { const l = []; for (let m = mins(p.open); m + step <= mins(p.close); m += step) l.push(hhmm(m)); return l; };
export async function calendar({ staff } = {}) {
  const s = await setting('hospital_settings', 'booking'), now = istNow(), last = addDays(now.day, s.advanceDays), open = staff || (s.publicOpen && !s.suspended);
  const [hol, spe, used] = await Promise.all([rows('SELECT * FROM holidays WHERE day BETWEEN $1 AND $2', [now.day, last]), rows('SELECT * FROM special_sessions WHERE day BETWEEN $1 AND $2', [now.day, last]),
    rows(`SELECT day, start_at, count(*) n FROM op_appointments WHERE day BETWEEN $1 AND $2 AND status NOT IN ${FREE} GROUP BY 1,2`, [now.day, last])]);
  const days = []; const notice = staff ? 0 : s.minNoticeHours * 3600e3;
  for (let i = 0; i <= s.advanceDays; i++) {
    const day = addDays(now.day, i), h = hol.find(x => x.day === day), sp = spe.find(x => x.day === day), p = plan(s, day, h, sp), u = used.filter(x => x.day === day), total = u.reduce((a, x) => a + x.n, 0);
    if (!p) { days.push({ day, closed: h ? 'holiday' : 'weekly', reasonEn: h?.reason_en || '', reasonMl: h?.reason_ml || '', slots: [] }); continue; }
    const slots = timesOf(p, s.slotMinutes).map(t => ({ time: t, left: Math.max(0, Math.min(s.maxPerSlot - (u.find(x => x.start_at === t)?.n || 0), p.max - total)), past: istMs(day, t) - Date.now() < notice })).map(x => ({ time: x.time, left: x.past ? 0 : x.left }));
    days.push({ day, closed: '', full: !slots.some(x => x.left > 0), noteEn: p.note?.note_en || '', noteMl: p.note?.note_ml || '', slots });
  }
  return { open, suspended: s.suspended, messageEn: s.suspendMessageEn, messageMl: s.suspendMessageMl, cancelHours: s.cancelHours, days };
}
/* Must run inside a transaction. The day is locked, so two people can never get the same seat. */
export async function takeSeat(c, day, time, { staff, exclude } = {}) {
  await lock(c, 'op-day:' + day);
  const s = await setting('hospital_settings', 'booking', c), now = istNow();
  if (!staff && (!s.publicOpen || s.suspended)) throw conflict('Online booking is closed at present.', 'ഓൺലൈൻ ബുക്കിങ് ഇപ്പോൾ ലഭ്യമല്ല.', 'BOOKING_CLOSED');
  if (day < now.day || day > addDays(now.day, s.advanceDays)) throw bad('This date is outside the booking period.', 'ഈ തീയതി ബുക്കിങ് കാലയളവിന് പുറത്താണ്.', 'day');
  const p = plan(s, day, await one('SELECT * FROM holidays WHERE day = $1', [day], c), await one('SELECT * FROM special_sessions WHERE day = $1', [day], c));
  if (!p) throw conflict('There is no OP on this day. Please choose another date.', 'ഈ ദിവസം ഒ.പി. ഇല്ല. മറ്റൊരു തീയതി തിരഞ്ഞെടുക്കുക.', 'DAY_CLOSED');
  if (!timesOf(p, s.slotMinutes).includes(time)) throw bad('Please choose one of the listed times.', 'ലിസ്റ്റിലുള്ള സമയം തിരഞ്ഞെടുക്കുക.', 'time');
  if (istMs(day, time) - Date.now() < (staff ? 0 : s.minNoticeHours * 3600e3)) throw conflict('This time can no longer be booked. Please choose a later one.', 'ഈ സമയം ഇനി ബുക്ക് ചെയ്യാനാവില്ല. പിന്നീടുള്ള സമയം തിരഞ്ഞെടുക്കുക.', 'SLOT_PAST');
  const full = conflict('This time has just been filled. Please choose another.', 'ഈ സമയം നിറഞ്ഞുകഴിഞ്ഞു. മറ്റൊന്ന് തിരഞ്ഞെടുക്കുക.', 'SLOT_FULL');
  const total = (await one(`SELECT count(*) n FROM op_appointments WHERE day = $1 AND status NOT IN ${FREE} AND id IS DISTINCT FROM $2`, [day, exclude || null], c)).n; if (total >= p.max) throw full;
  const slot = await one('INSERT INTO appointment_slots (day, start_at, capacity) VALUES ($1,$2,$3) ON CONFLICT (day, start_at) DO UPDATE SET capacity = excluded.capacity RETURNING *', [day, time, s.maxPerSlot], c);
  const taken = new Set((await rows(`SELECT seat_no FROM op_appointments WHERE slot_id = $1 AND status NOT IN ${FREE} AND id IS DISTINCT FROM $2`, [slot.id, exclude || null], c)).map(x => x.seat_no));
  if (taken.size >= slot.capacity) throw full; let seat = 1; while (taken.has(seat)) seat++;
  return { slotId: slot.id, seat };
}

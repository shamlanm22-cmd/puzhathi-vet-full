/* Appointments and follow-ups */
'use strict';
const APPT = ['Follow-up', 'Consultation', 'Vaccination', 'Surgery', 'Dressing', 'Other'];
const apptRow = a => {
  const t = ymd(), missed = a.status === 'scheduled' && a.date < t;
  return html`<li class="q-row"><div class="stub day"><small>${MON[+a.date.slice(5, 7) - 1]}</small><b>${+a.date.slice(8)}</b></div>
    <div class="q-main"><a href="#/patient/${a.patientId}"><b>${a.snap.name}</b></a> <span class="muted">${a.snap.species}, ${a.snap.owner}</span><div>${a.type}${a.reason && ': ' + a.reason}</div>
      <div class="muted">${fmtDate(a.date)}${a.time && ', ' + fmtTime(a.time)} · ${a.doctorName || 'Any doctor'} · <a href="tel:+91${a.snap.mobile}">${icon('phone')} ${a.snap.mobile}</a></div></div>
    <div class="q-side">${missed ? html`<span class="pill em">Missed</span>` : a.status === 'completed' ? html`<span class="pill done">Attended</span>` : a.status === 'cancelled' && html`<span class="pill off">Cancelled</span>`}
      ${a.status === 'scheduled' && html`${App.can('register') && html`<button class="btn small primary" data-act="newVisit" data-arg="${a.patientId}">Arrived</button>`}<button class="btn small" data-act="moveAppt" data-arg="${a.id}">Change</button>`}</div></li>`;
};
App.pages.appointments = function (box) {
  const t = ymd(), tabs = [['today', 'Today'], ['next', 'Upcoming'], ['missed', 'Missed'], ['done', 'Attended, last 30 days']]; let tab = 'today', sch = [], done = [];
  setHTML(box, html`<div class="page-head"><h1>Appointments and follow-ups</h1><p>To make a new one, <a href="#/patients">open the patient</a> and press “Schedule appointment”.</p></div><div class="tabs" role="tablist">${tabs.map(([k, l]) => html`<button role="tab" data-tab="${k}">${l} <span></span></button>`)}</div><section class="card"><ul class="q" id="ap"></ul></section>`);
  const draw = () => {
    const g = { today: sch.filter(a => a.date === t), next: sch.filter(a => a.date > t), missed: sch.filter(a => a.date < t).reverse(), done };
    $$('[data-tab]', box).forEach(b => { b.setAttribute('aria-selected', b.dataset.tab === tab); $('span', b).textContent = g[b.dataset.tab].length || ''; });
    setHTML($('#ap', box), g[tab].length ? g[tab].map(apptRow) : empty({ today: 'No appointments today.', next: 'No upcoming appointments.', missed: 'No missed appointments.', done: 'No attended appointments in the last 30 days.' }[tab]));
  };
  $('.tabs', box).addEventListener('click', e => { const b = e.target.closest('[data-tab]'); if (b) { tab = b.dataset.tab; draw(); } });
  const key = a => a.date + (a.time || '99');
  this.sub(Store.watch('appointments', [['status', '==', 'scheduled']], l => { sch = l.sort((a, b) => key(a) < key(b) ? -1 : 1); draw(); }));
  this.sub(Store.watch('appointments', [['date', '>=', addDays(t, -30)]], l => { done = l.filter(a => a.status === 'completed').sort(by('date', -1)); draw(); }));
};
const apptForm = (a, submit, arg) => html`<form data-submit="${submit}" data-arg="${arg}" novalidate><div class="grid">${f({ n: 'date', l: 'Date', t: 'date', v: a.date, req: 1, attrs: `min="${ymd()}"` })}${f({ n: 'time', l: 'Time', t: 'time', v: a.time })}${f({ n: 'type', l: 'Type', t: 'select', opts: APPT, v: a.type })}${App.doctorField(a.doctorId, 'Any doctor')}${f({ n: 'reason', l: 'Reason', v: a.reason, cls: 'span' })}</div>
  <div class="actions">${a.id && html`<button type="button" class="btn danger-text" data-act="cancelAppt" data-arg="${a.id}">Cancel appointment</button>`}<button type="button" class="btn" data-act="closeModal">Close</button><button class="btn primary" type="submit">Save appointment</button></div></form>`;
const readAppt = form => { const d = formData(form); return { ...d, doctorName: App.staff.find(u => u.id === d.doctorId)?.name || '' }; };
Object.assign(App.actions, {
  async newAppt(pid) { const p = await Store.get('patients', pid); openModal('Appointment for ' + p.name, apptForm({ type: 'Follow-up', date: addDays(ymd(), 7) }, 'saveAppt', pid), { wide: true }); },
  async saveAppt(pid, b, form) {
    if (!validate(form)) return; const p = await Store.get('patients', pid), d = readAppt(form);
    await Store.commit([{ t: 'set', col: 'appointments', id: uid(), data: { ...d, patientId: pid, sample: p.sample, snap: snapOf(p), status: 'scheduled', fromOp: '', createdAt: nowISO() } }, App.audit('Scheduled appointment', pid, `${d.type} on ${fmtDate(d.date)}`)]);
    closeModal(); toast('Appointment saved for ' + fmtDate(d.date) + '.');
  },
  async moveAppt(id) { const a = await Store.get('appointments', id); openModal('Change appointment for ' + a.snap.name, apptForm(a, 'updateAppt', id), { wide: true }); },
  async updateAppt(id, b, form) {
    if (!validate(form)) return; const a = await Store.get('appointments', id), d = readAppt(form);
    await Store.commit([{ t: 'update', col: 'appointments', id, data: d }, App.audit('Changed appointment', a.patientId, `${fmtDate(a.date)} → ${fmtDate(d.date)}`)]);
    closeModal(); toast('Appointment saved for ' + fmtDate(d.date) + '.');
  },
  async cancelAppt(id) {
    const a = await Store.get('appointments', id);
    if (!await confirmBox('Cancel this appointment?', `${a.snap.name}, ${a.type} on ${fmtDate(a.date)}.`, { ok: 'Cancel appointment', cancel: 'Keep it', danger: true })) return;
    await Store.commit([{ t: 'update', col: 'appointments', id, data: { status: 'cancelled' } }, App.audit('Cancelled appointment', a.patientId, `${a.type} on ${fmtDate(a.date)}`)]); toast('Appointment cancelled.');
  }
});

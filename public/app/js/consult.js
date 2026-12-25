/* Consultation queue and the doctor's consultation page */
'use strict';
const ROUTES = ['Oral (PO)', 'Intramuscular (IM)', 'Intravenous (IV)', 'Subcutaneous (SC)', 'Topical', 'Eye drops', 'Ear drops', 'Intramammary', 'Intrauterine', 'In drinking water', 'In feed', 'Rectal', 'Inhalation'];
const FREQ = ['Once a day (OD)', 'Twice a day (BD)', 'Three times a day (TDS)', 'Four times a day (QID)', 'Every other day', 'Once a week', 'Twice a week', 'Once only', 'When needed (SOS)'];
const DRUGCAT = ['Antibiotic', 'Pain relief / NSAID', 'Dewormer', 'Antiparasitic', 'Antifungal', 'Steroid', 'Antihistamine', 'Digestive', 'Supplement', 'Fluid / electrolyte', 'Hormone', 'Vaccine', 'Skin / topical', 'Eye / ear', 'Other'];

App.pages.queue = function (box) {
  setHTML(box, html`<div class="page-head"><h1>Consultations</h1><p>Emergencies come first, then by time of arrival.</p></div><section class="card"><header><h2>Pending <span id="q-n"></span></h2></header><ul class="q" id="q-wait"></ul></section><section class="card"><header><h2>Completed today</h2></header><ul class="q" id="q-done"></ul></section>`);
  this.sub(Store.watch('visits', [['status', 'in', ['waiting', 'progress']]], l => { $('#q-n', box).textContent = l.length ? `(${l.length})` : ''; setHTML($('#q-wait', box), l.length ? queueSort(l).map(visitRow) : empty('Nobody is waiting.')); }));
  this.sub(Store.watch('visits', [['date', '==', ymd()]], l => { l = l.filter(v => v.status === 'completed').sort(by('at', -1)); setHTML($('#q-done', box), l.length ? l.map(visitRow) : empty('No consultations have been completed today.')); }));
};

let rxN = 0;
const rxRow = (m = {}) => { const k = '_' + (++rxN); return html`<fieldset class="rx" data-skip><legend>Medicine <button type="button" class="btn small danger-text" data-act="removeRx">Remove</button></legend><div class="grid">
  ${f({ n: 'name', k, l: 'Medicine name', v: m.name, attrs: 'list="dl-med"' })}${f({ n: 'category', k, l: 'Drug category', t: 'select', opts: DRUGCAT, v: m.category, blank: 'Choose' })}${f({ n: 'dosage', k, l: 'Dosage', v: m.dosage })}
  ${f({ n: 'route', k, l: 'Route', v: m.route, attrs: 'list="dl-route"' })}${f({ n: 'frequency', k, l: 'Frequency', v: m.frequency, attrs: 'list="dl-freq"' })}${f({ n: 'duration', k, l: 'Duration', v: m.duration })}${f({ n: 'quantity', k, l: 'Quantity', v: m.quantity })}
  ${f({ n: 'start', k, l: 'Treatment start date', t: 'date', v: m.start || ymd() })}${f({ n: 'instructions', k, l: 'Instructions', v: m.instructions, cls: 'span' })}</div></fieldset>`; };
const tickList = (names, val = {}, group) => html`<div class="ticks">${Object.entries(names).map(([k, n]) => { const on = val?.[k] != null && val[k] !== false; return html`<div class="tick" data-group="${group}" data-key="${k}"><label class="check"><input type="checkbox" ${new Raw(on ? 'checked' : '')}> ${n}</label><input type="text" aria-label="Details of ${n}" placeholder="Details" value="${on && val[k] !== true ? val[k] : ''}" ${new Raw(on && k !== 'vaccination' ? '' : 'hidden')}></div>`; })}</div>`;

App.pages.consult = async function (box, op) {
  const v = await Store.get('visits', op);
  if (!v || !['waiting', 'progress'].includes(v.status)) return setHTML(box, html`<h1>${v ? 'This consultation is closed' : 'OP record not found'}</h1><p>${v ? html`<a href="#/patient/${v.patientId}">Open the patient's history</a> to read it or add a note.` : html`<a href="#/queue">Back to consultations</a>`}</p>`);
  const [p, past] = await Promise.all([Store.get('patients', v.patientId), Store.query('visits', [['patientId', '==', v.patientId]])]);
  const e = v.exam || {}, d = v.dx || {}, vc = v.vacc || {}, prev = past.filter(x => x.id !== op && x.status === 'completed').sort(by('at', -1));
  setHTML(box, html`<div class="c-head"><div><h1>${p.name}</h1><p>${v.snap.species}${v.snap.breed && ', ' + v.snap.breed} · ${p.sex} · ${ageText(p.dob)}${p.weight && ` · ${p.weight} kg`} · ${p.owner} · <b>${op}</b></p></div>${v.emergency && html`<span class="pill em">Emergency</span>`}${p.allergies && html`<p class="alert"><b>Allergies:</b> ${p.allergies}</p>`}
      <nav class="jump" aria-label="Sections">${[['exam', 'Examination'], ['dx', 'Diagnosis'], ['rx', 'Treatment'], ['proc', 'Procedures'], ['inv', 'Investigation'], ['fu', 'Advice and follow-up']].map(([a, t]) => html`<button type="button" data-act="jump" data-arg="s-${a}">${t}</button>`)}</nav></div>
    <datalist id="dl-med">${(App.clinic.medicines || []).map(m => html`<option value="${m}">`)}</datalist><datalist id="dl-route">${ROUTES.map(m => html`<option value="${m}">`)}</datalist><datalist id="dl-freq">${FREQ.map(m => html`<option value="${m}">`)}</datalist>
    <div class="c-cols"><form class="form" id="cform" novalidate>
      <section class="card" id="s-exam"><h2>Clinical examination</h2><div class="grid">
        ${f({ n: 'complaint', l: 'Chief complaint', t: 'area', v: v.complaint, req: 1, cls: 'span' })}${f({ n: 'hpi', l: 'History of present illness', t: 'area', v: e.hpi, cls: 'span' })}
        ${f({ n: 'general', l: 'General condition', t: 'select', opts: ['Alert', 'Dull', 'Depressed', 'Recumbent', 'Unconscious'], v: e.general, blank: 'Choose' })}
        ${f({ n: 'temp', l: 'Temperature (°C)', t: 'number', v: e.temp, attrs: 'min="25" max="46" step="0.1" inputmode="decimal"' })}${f({ n: 'pulse', l: 'Pulse rate (per minute)', t: 'number', v: e.pulse, attrs: 'min="0" max="600" inputmode="numeric"' })}${f({ n: 'resp', l: 'Respiratory rate (per minute)', t: 'number', v: e.resp, attrs: 'min="0" max="300" inputmode="numeric"' })}
        ${f({ n: 'weight', l: 'Weight today (kg)', t: 'number', v: v.snap.weight, attrs: 'min="0.01" max="2000" step="any" inputmode="decimal"' })}
        ${f({ n: 'mucous', l: 'Mucous membrane', t: 'select', opts: ['Pink', 'Pale', 'Congested', 'Yellow (icteric)', 'Blue (cyanotic)'], v: e.mucous, blank: 'Choose' })}${f({ n: 'crt', l: 'Capillary refill time', t: 'select', opts: ['Less than 2 seconds', '2 to 3 seconds', 'More than 3 seconds'], v: e.crt, blank: 'Choose' })}
        ${f({ n: 'hydration', l: 'Hydration status', t: 'select', opts: ['Normal', 'Mild dehydration', 'Moderate dehydration', 'Severe dehydration'], v: e.hydration, blank: 'Choose' })}${f({ n: 'bcs', l: 'Body condition score', t: 'select', opts: ['1', '1.5', '2', '2.5', '3', '3.5', '4', '4.5', '5'].map(x => x + ' / 5'), v: e.bcs, blank: 'Choose' })}
        ${f({ n: 'findings', l: 'Other clinical findings', t: 'area', v: e.findings, cls: 'span', rows: 3 })}</div></section>
      <section class="card" id="s-dx"><h2>Diagnosis</h2><div class="grid">${f({ n: 'primary', l: 'Primary diagnosis', v: d.primary, req: 1, hint: 'For a check-up, write "Healthy"' })}${f({ n: 'secondary', l: 'Secondary diagnosis', v: d.secondary })}${f({ n: 'differential', l: 'Differential diagnosis', v: d.differential })}${f({ n: 'provisional', l: 'Provisional diagnosis', v: d.provisional })}${f({ n: 'final', l: 'Final diagnosis', v: d.final })}</div></section>
      <section class="card" id="s-rx"><h2>Treatment</h2><div id="rx-list">${(v.rx || []).map(rxRow)}</div><button type="button" class="btn" data-act="addRx">${icon('plus')} Add medicine</button></section>
      <section class="card" id="s-proc"><h2>Procedures</h2>${tickList(PROC, v.proc, 'proc')}<div class="grid" id="vacc" data-skip>${f({ n: 'vname', l: 'Vaccine name', v: vc.name })}${f({ n: 'vbatch', l: 'Batch number', v: vc.batch })}${f({ n: 'vnext', l: 'Next dose due', t: 'date', v: vc.next, attrs: `min="${addDays(ymd(), 1)}"` })}</div></section>
      <section class="card" id="s-inv"><h2>Investigation</h2><p class="muted">Tick what is needed. Add the report file later from the patient's history.</p>${tickList(INV, v.inv, 'inv')}</section>
      <section class="card" id="s-fu"><h2>Advice and follow-up</h2><div class="grid">${f({ n: 'advice', l: 'Special instructions / follow-up advice', t: 'area', v: v.advice, cls: 'span' })}${f({ n: 'diet', l: 'Dietary advice', t: 'area', v: v.diet, cls: 'span' })}${f({ n: 'notes', l: "Doctor's notes (not printed)", t: 'area', v: v.notes, cls: 'span' })}${f({ n: 'followUp', l: 'Follow-up date', t: 'date', v: v.followUp, attrs: `min="${addDays(ymd(), 1)}"`, hint: 'An appointment is made for you' })}</div></section>
      <div class="sticky-actions"><button type="button" class="btn" data-act="saveDraft" data-arg="${op}">Save for now</button><button type="button" class="btn primary" data-act="completeVisit" data-arg="${op}">Complete consultation</button></div></form>
    <aside class="card past"><h2>Earlier visits</h2>${prev.length ? prev.slice(0, 5).map(x => html`<details><summary><b>${fmtDate(x.date)}</b> ${x.dx?.final || x.dx?.primary}</summary><p>${x.exam?.findings}</p>${x.rx?.length > 0 && html`<ul>${x.rx.map(m => html`<li>${m.name}, ${m.dosage}, ${m.frequency}, ${m.duration}</li>`)}</ul>`}${x.notes && html`<p><b>Notes:</b> ${x.notes}</p>`}</details>`) : html`<p class="muted">This is the first consultation.</p>`}${p.history && html`<h3>Previous history</h3><p class="pre">${p.history}</p>`}</aside></div>`);
  const form = $('#cform', box), vx = () => { $('#vacc', box).hidden = !$('[data-key=vaccination] input[type=checkbox]', box).checked; }; vx();
  form.addEventListener('input', () => { App.dirty = true; });
  form.addEventListener('change', x => { const t = x.target.closest('.tick'); if (t && x.target.type === 'checkbox') { const i = $('input[type=text]', t); i.hidden = !x.target.checked || t.dataset.key === 'vaccination'; if (x.target.checked && t.dataset.key !== 'vaccination') i.focus(); vx(); } });
  form.addEventListener('submit', x => x.preventDefault());
};
/* Reads the whole consultation form */
function readConsult(form) {
  const d = formData(form), pick = (...k) => Object.fromEntries(k.map(x => [x, d[x] ?? ''])), num = x => x === '' ? '' : +x;
  const ticks = g => Object.fromEntries($$(`.tick[data-group=${g}]`, form).filter(t => $('input[type=checkbox]', t).checked).map(t => [t.dataset.key, $('input[type=text]', t).value.trim() || true]));
  const rx = $$('.rx', form).map(r => Object.fromEntries($$('[name]', r).map(i => [i.name, i.value.trim()]))).filter(r => r.name || r.dosage || r.instructions);
  const val = n => $(`[name=${n}]`, form).value.trim(), proc = ticks('proc');
  return {
    complaint: d.complaint, weight: num(d.weight), rx, proc, inv: ticks('inv'), vacc: proc.vaccination ? { name: val('vname'), batch: val('vbatch'), next: val('vnext') } : null,
    exam: { ...pick('hpi', 'general', 'mucous', 'crt', 'hydration', 'bcs', 'findings'), temp: num(d.temp), pulse: num(d.pulse), resp: num(d.resp) },
    dx: pick('primary', 'secondary', 'differential', 'provisional', 'final'), ...pick('advice', 'diet', 'notes', 'followUp')
  };
}
async function saveConsult(op, status) {
  const form = $('#cform'), r = readConsult(form), v = await Store.get('visits', op), { weight, ...data } = r, me = App.user, asDoc = me.role === 'doctor' || me.regNo;
  data.snap = { ...v.snap, weight: weight || v.snap.weight }; data.status = status;
  if (asDoc) Object.assign(data, { doctorId: me.id, doctorName: me.name, doctorReg: me.regNo || '' });
  const ops = [{ t: 'update', col: 'visits', id: op, data }];
  if (weight) ops.push({ t: 'update', col: 'patients', id: v.patientId, data: { weight, updatedAt: nowISO(), updatedBy: me.name } });
  if (status === 'completed') {
    Object.assign(data, { completedAt: nowISO(), completedBy: me.name });
    const appt = (date, type, reason) => ops.push({ t: 'set', col: 'appointments', id: uid(), data: { patientId: v.patientId, sample: v.sample, snap: data.snap, date, time: '', type, reason, doctorId: data.doctorId || v.doctorId, doctorName: data.doctorName || v.doctorName, status: 'scheduled', fromOp: op, createdAt: nowISO() } });
    if (data.followUp) appt(data.followUp, 'Follow-up', data.dx.final || data.dx.primary);
    if (data.vacc?.next) appt(data.vacc.next, 'Vaccination', data.vacc.name);
    ops.push({ t: 'inc', col: 'counters', id: 'totals', data: { consults: 1 } }, App.audit('Completed consultation', op, `${data.dx.final || data.dx.primary}`));
  } else ops.push(App.audit('Saved consultation draft', op));
  await Store.commit(ops); App.dirty = false; return { ...v, ...data };
}
Object.assign(App.actions, {
  jump(id) { $('#' + id).scrollIntoView({ behavior: matchMedia('(prefers-reduced-motion:reduce)').matches ? 'auto' : 'smooth' }); },
  addRx() { const d = document.createElement('div'); setHTML(d, rxRow()); const r = d.firstElementChild; $('#rx-list').append(r); $('[name=name]', r).focus(); App.dirty = true; },
  async removeRx(_, b) { const r = b.closest('.rx'), n = $('[name=name]', r).value; if (!n || await confirmBox('Remove this medicine?', n + ' will be taken off this prescription.', { ok: 'Remove', danger: true })) { r.remove(); App.dirty = true; } },
  async saveDraft(op) {
    if ($$('#cform input').some(i => !i.validity.valid)) return void validate($('#cform'), {});
    await saveConsult(op, 'progress'); toast('Saved. You can finish this later.');
  },
  async completeVisit(op) {
    const form = $('#cform'); if (!validate(form)) return;
    const need = (r, n, msg) => { const i = $(`[name=${n}]`, r), w = i.closest('.field'), e = $('.err', w), bad = !i.value.trim(); e.textContent = bad ? Lang.t(msg) : ''; e.hidden = !bad; w.classList.toggle('bad', bad); return bad ? i : null; };
    const miss = [...$$('.rx', form).flatMap(r => $$('[name]', r).some(i => i.value && i.name !== 'start') ? [need(r, 'name', 'This is required'), need(r, 'dosage', 'This is required'), need(r, 'route', 'This is required'), need(r, 'frequency', 'This is required'), need(r, 'duration', 'This is required')] : []), !$('#vacc').hidden && need($('#vacc'), 'vname', 'Write the vaccine name')].filter(Boolean);
    if (miss.length) { miss[0].focus(); toast('Please check the fields marked in red.', 'bad'); return; }
    if (!await confirmBox('Complete this consultation?', 'The record becomes permanent. Later corrections are added as notes, so the original always stays.', { ok: 'Complete consultation', cancel: 'Go back' })) return;
    const v = await saveConsult(op, 'completed');
    location.hash = '#/patient/' + v.patientId; toast('Consultation completed.');
    setTimeout(() => openModal('Consultation completed', html`<p>${v.snap.name}, ${op}${v.followUp && html`. Follow-up on <b>${fmtDate(v.followUp)}</b>`}</p><div class="actions"><button class="btn primary" data-act="printRx" data-arg="${op}">${icon('print')} Print prescription</button><button class="btn" data-act="pdfRx" data-arg="${op}">${icon('down')} Download PDF</button><button class="btn" data-act="go" data-arg="#/queue">Next patient</button></div>`), 150);
  }
});

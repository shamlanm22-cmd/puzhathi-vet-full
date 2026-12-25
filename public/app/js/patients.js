/* Registration, search, patient page and medical history */
'use strict';
const VACC = ['Up to date', 'Partly vaccinated', 'Not vaccinated', 'Not known'];
const PAY = ['Cash', 'UPI', 'Card', 'Other'];

const patientFields = (p = {}) => html`
  <fieldset><legend>Animal</legend><div class="grid">
    ${f({ n: 'name', l: 'Animal name', v: p.name, req: 1, attrs: 'maxlength="60"' })}
    ${f({ n: 'species', l: 'Animal category', t: 'select', opts: SPECIES, v: p.species, blank: 'Choose', req: 1 })}
    ${f({ n: 'speciesOther', l: 'Which animal?', v: p.speciesOther, cls: 'other-sp' })}
    ${f({ n: 'breed', l: 'Breed', v: p.breed, attrs: 'maxlength="60"' })}
    ${f({ n: 'sex', l: 'Sex', t: 'select', opts: ['Male', 'Female'], v: p.sex, blank: 'Choose', req: 1 })}
    ${f({ n: 'dob', l: 'Date of birth', t: 'date', v: p.dobApprox ? '' : p.dob, attrs: `max="${ymd()}"`, hint: 'If not known, fill in the age' })}
    <div class="field pair"><label for="f_ageY">Age</label><div><input id="f_ageY" name="ageY" type="number" min="0" max="80" inputmode="numeric" value="${ageParts(p)[0]}" aria-label="Years"><span>years</span><input name="ageM" type="number" min="0" max="11" inputmode="numeric" value="${ageParts(p)[1]}" aria-label="Months"><span>months</span></div><em class="err" hidden></em></div>
    ${f({ n: 'colour', l: 'Colour', v: p.colour })}
    ${f({ n: 'weight', l: 'Weight (kg)', t: 'number', v: p.weight, attrs: 'min="0.01" max="2000" step="any" inputmode="decimal"' })}
    ${f({ n: 'microchip', l: 'Identification / microchip number', v: p.microchip, attrs: 'maxlength="40"' })}
  </div></fieldset>
  <fieldset><legend>Owner</legend><div class="grid">
    ${f({ n: 'owner', l: 'Owner name', v: p.owner, req: 1, attrs: 'maxlength="80"' })}
    ${f({ n: 'mobile', l: 'Mobile number', t: 'tel', v: p.mobile, req: 1, attrs: 'inputmode="tel"', hint: '10 digits' })}
    ${f({ n: 'altMobile', l: 'Alternative contact number', t: 'tel', v: p.altMobile, attrs: 'inputmode="tel"' })}
    ${f({ n: 'address', l: 'Owner address', t: 'area', v: p.address, req: 1, cls: 'span' })}
  </div><div id="dup-note"></div></fieldset>
  <fieldset><legend>Health background</legend><div class="grid">
    ${f({ n: 'vaccStatus', l: 'Vaccination status', t: 'select', opts: VACC, v: p.vaccStatus || 'Not known' })}
    ${f({ n: 'allergies', l: 'Allergies', v: p.allergies, hint: 'Leave empty if none are known' })}
    <div class="field"><label for="f_photo">Photograph of animal</label><input id="f_photo" name="photo" type="file" accept="image/*"><em class="err" hidden></em></div>
    ${f({ n: 'history', l: 'Previous medical history', t: 'area', v: p.history, cls: 'span' })}
  </div></fieldset>`;
function ageParts(p) {
  if (!p.dob || !p.dobApprox) return ['', ''];
  const a = fromYmd(p.dob), b = new Date(); const m = Math.max(0, (b.getFullYear() - a.getFullYear()) * 12 + b.getMonth() - a.getMonth());
  return [Math.floor(m / 12), m % 12];
}
const visitFields = (v = {}) => html`<div class="grid">
    ${f({ n: 'complaint', k: 'v', l: 'Chief complaint', t: 'area', v: v.complaint, req: 1, cls: 'span' })}
    ${App.doctorField(v.doctorId, 'Any available doctor')}
    ${f({ n: 'fee', l: 'Consultation fee (₹)', t: 'number', v: v.fee ?? App.clinic.fee ?? '', attrs: 'min="0" step="1" inputmode="numeric"' })}
    ${f({ n: 'payMode', l: 'Payment', t: 'select', opts: PAY.map(p => [p, 'Paid – ' + p]), blank: 'Not paid yet' })}
    <label class="check em"><input type="checkbox" name="emergency"> Emergency – see first</label>
  </div>`;
const bindSpecies = box => {
  const s = $('[name=species]', box), o = $('.other-sp', box), go = () => { const on = s.value === 'Other'; o.hidden = !on; $('input', o).dataset.req = on ? '1' : ''; };
  s.addEventListener('change', go); go();
};
/* Turns the form into a patient record, checking each value */
function readPatient(form) {
  const d = formData(form), bad = {}, m = mobile10(d.mobile), alt = d.altMobile ? mobile10(d.altMobile) : '';
  if (d.mobile && !/^[6-9]\d{9}$/.test(m)) bad.mobile = 'Enter a 10-digit mobile number';
  if (alt && !/^\d{8,11}$/.test(alt)) bad.altMobile = 'Enter a valid contact number';
  if (d.dob && d.dob > ymd()) bad.dob = 'Date of birth cannot be in the future';
  if (!d.dob && d.ageY === '' && d.ageM === '') bad.dob = 'Enter the date of birth or the age';
  if (!validate(form, bad)) return null;
  let dob = d.dob, approx = false;
  if (!dob) { const b = new Date(); b.setMonth(b.getMonth() - (+d.ageY || 0) * 12 - (+d.ageM || 0), 1); dob = ymd(b); approx = true; }
  return {
    name: d.name, species: d.species, speciesOther: d.species === 'Other' ? d.speciesOther : '', breed: d.breed, sex: d.sex, dob, dobApprox: approx, colour: d.colour,
    weight: d.weight === '' ? '' : +d.weight, microchip: d.microchip.toUpperCase(), owner: d.owner, address: d.address, mobile: m, altMobile: alt, history: d.history, vaccStatus: d.vaccStatus, allergies: d.allergies
  };
}
const readVisit = d => ({ complaint: d.complaint, doctorId: d.doctorId, emergency: !!d.emergency, fee: +d.fee || 0, payMode: d.payMode, paid: !!d.payMode });

async function findDuplicates(p, exceptId) {
  const [a, b] = await Promise.all([p.mobile ? Store.query('patients', [['mobile', '==', p.mobile]]) : [], p.microchip ? Store.query('patients', [['microchip', '==', p.microchip]]) : []]);
  const chip = new Set(b.map(x => x.id));
  return [...new Map([...b, ...a].map(x => [x.id, { ...x, chip: chip.has(x.id) }])).values()].filter(x => x.id !== exceptId && !x.archived);
}
const dupList = (l, visitBtn) => html`<ul class="dups">${l.map(x => html`<li><div><b>${x.name}</b> · ${x.species}${x.breed && ', ' + x.breed} · ${x.owner}<br><span class="muted">${x.id} · ${x.mobile}${x.microchip && ' · ' + x.microchip}</span>${x.chip && html` <span class="pill em">Same microchip</span>`}</div>
  <div class="actions"><a class="btn small" target="_blank" rel="noopener" href="#/patient/${x.id}">Open</a>${visitBtn && html`<button type="button" class="btn small primary" data-act="newVisit" data-arg="${x.id}">New visit for ${x.name}</button>`}</div></li>`)}</ul>`;

/* Issues the next OP number (and Patient ID for a new animal) in one all-or-nothing step */
async function issueVisit(patient, visit, { isNew, apptId, requestId } = {}) {
  const at = new Date(), date = ymd(at), key = 'op-' + date.replace(/-/g, ''), doc = App.staff.find(u => u.id === visit.doctorId); let out;
  await Store.tx(isNew ? ['patients', key] : [key], n => {
    const p = { ...patient }, token = n[key] + 1, opNo = `OP-${key.slice(3)}-${String(token).padStart(3, '0')}`, who = App.user.name;
    if (isNew) Object.assign(p, { id: 'VET-' + String(n.patients + 1).padStart(6, '0'), regOpNo: opNo, regAt: at.toISOString(), archived: false });
    if (visit.weight) p.weight = visit.weight;
    const v = {
      id: opNo, opNo, token, patientId: p.id, date, at: at.toISOString(), snap: snapOf(p), complaint: visit.complaint, emergency: visit.emergency,
      doctorId: visit.doctorId || '', doctorName: doc?.name || '', doctorReg: doc?.regNo || '', fee: visit.fee, paid: visit.paid, payMode: visit.payMode, status: 'waiting', createdBy: who, cancelReason: '', sample: p.sample
    };
    out = { p, v };
    const ops = [{ t: 'set', col: 'counters', id: key, data: { n: token } }, { t: 'set', col: 'visits', id: opNo, data: v }];
    if (isNew) ops.push({ t: 'set', col: 'counters', id: 'patients', data: { n: n.patients + 1 } }, { t: 'inc', col: 'counters', id: 'totals', data: { patients: 1 } },
      { t: 'set', col: 'patients', id: p.id, data: { ...p, lastVisit: date, search: searchTokens(p), updatedAt: at.toISOString(), updatedBy: who } }, App.audit('Registered patient', p.id, `${p.name} – ${p.owner}`));
    else ops.push({ t: 'update', col: 'patients', id: p.id, data: { lastVisit: date, weight: p.weight || '', updatedAt: at.toISOString(), updatedBy: who } });
    if (requestId) ops.push(...requestOps(requestId, { status: 'arrived', doneOp: opNo }));
    if (apptId) ops.push({ t: 'update', col: 'appointments', id: apptId, data: { status: 'completed', doneOp: opNo } });
    ops.push(App.audit('Created OP ticket', opNo, `${p.name} (${p.id})`));
    return ops;
  });
  return out;
}
const savedBox = (v, isNew) => openModal(isNew ? 'Registration saved' : 'New visit saved', html`<div class="saved">${opStub(v)}<div><b class="xl">${v.opNo}</b><p>${v.snap.name} · Patient ID ${v.patientId}</p></div></div>
  <div class="actions"><button class="btn primary" data-act="printTicket" data-arg="${v.opNo}">${icon('print')} Print OP ticket</button><button class="btn" data-act="pdfTicket" data-arg="${v.opNo}">${icon('down')} Download PDF</button><a class="btn" href="#/patient/${v.patientId}" data-act="closeModal">Open patient</a></div>`);

App.pages.register = async function (box, rid) {
  const rq = rid && await Store.get('requests', rid), pre = rq && ['new', 'confirmed'].includes(rq.status) ? requestPatient(rq) : null;
  setHTML(box, html`<div class="page-head"><h1>New registration</h1><p>For an animal coming to the clinic for the first time. <a href="#/patients">Search first</a> if it has been here before.</p></div>
    ${pre && html`<p class="warn-box">Filled in from online booking ${rq.id}. Please check the details with the owner.</p>`}<form class="card form" data-submit="saveRegistration" data-arg="${pre ? rq.id : ''}" novalidate>
      <div class="auto-ids"><div><span>Patient ID</span><b>Given when you save</b></div><div><span>OP number</span><b>Given when you save</b></div><div><span>Date and time</span><b>${fmtDT(nowISO())}</b></div></div>
      ${patientFields(pre || {})}<fieldset><legend>Today's visit</legend>${visitFields({ complaint: rq?.why })}</fieldset>
      <div class="sticky-actions"><button class="btn" type="submit" value="save">Save only</button><button class="btn primary" type="submit" value="print" id="save-print">${icon('print')} Save and print OP ticket</button></div></form>`);
  const form = $('form', box); bindSpecies(form); form.addEventListener('input', () => { App.dirty = true; });
  form.addEventListener('submit', e => { form.dataset.mode = e.submitter?.value || 'print'; }, true);
  const check = async () => {
    const m = mobile10($('[name=mobile]', form).value), c = $('[name=microchip]', form).value.trim().toUpperCase();
    const l = (m.length === 10 || c) ? await findDuplicates({ mobile: m.length === 10 ? m : '', microchip: c }) : [];
    setHTML($('#dup-note', form), l.length ? html`<div class="warn-box" role="alert"><b>Already registered with this ${l.some(x => x.chip) ? 'microchip or mobile' : 'mobile'} number</b><p>If one of these is the same animal, add a new visit instead of registering again.</p>${dupList(l, true)}</div>` : '');
  };
  ['mobile', 'microchip'].forEach(n => $(`[name=${n}]`, form).addEventListener('change', () => check().catch(console.warn)));
  if (pre) check().catch(console.warn);
};
Object.assign(App.actions, {
  async saveRegistration(rid, b, form) {
    const p = readPatient(form); if (!p) return;
    const v = readVisit(formData(form)), print = form.dataset.mode !== 'save';
    const dup = await findDuplicates(p);
    if (dup.length && !await new Promise(res => {
      const m = openModal('Is this the same animal?', html`<p>These patients have the same mobile or microchip number.</p>${dupList(dup, true)}<div class="actions"><button class="btn" data-act="closeModal">Go back</button><button class="btn primary" id="dup-ok">Different animal, register it</button></div>`, { wide: true });
      $('#modal-root')._done = () => res(false);
      $('#dup-ok', m).onclick = () => { $('#modal-root')._done = null; closeModal(); res(true); };
    })) return;
    const file = $('[name=photo]', form).files[0]; p.photo = null;
    if (file) try { p.photo = await Store.putFile(await shrinkImage(file), 'photo.jpg'); } catch (e) { toast('The photo was not saved: ' + friendlyError(e) + ' You can add it later.', 'bad'); }
    const r = await issueVisit(p, v, { isNew: true, requestId: rid });
    App.dirty = false; location.hash = '#/patient/' + r.p.id;
    toast(`Registered. OP number ${r.v.opNo}`);
    setTimeout(() => { savedBox(r.v, true); if (print) Sheets.print(Sheets.ticket(r.v), r.v.opNo + ' OP ticket'); }, 150);
  },
  async newVisit(arg, b) {
    const [pid, rid] = arg.split('|'), rq = rid && await Store.get('requests', rid);
    const p = await Store.get('patients', pid); if (!p) return;
    const [appts, open] = await Promise.all([Store.query('appointments', [['patientId', '==', pid]]), Store.query('visits', [['patientId', '==', pid]])]);
    const due = appts.filter(a => a.status === 'scheduled' && a.date <= addDays(ymd(), 7)).sort(by('date')), pend = open.filter(v => ['waiting', 'progress'].includes(v.status));
    const m = openModal('New visit for ' + p.name, html`${pend.length > 0 && html`<div class="warn-box"><b>${p.name} already has an open OP ticket (${pend[0].opNo}).</b> Create another only if this is a separate visit.</div>`}
      <form data-submit="saveVisit" data-arg="${arg}" novalidate>${visitFields({ complaint: rq?.why || (due[0]?.reason && `${due[0].type}: ${due[0].reason}`), doctorId: due[0]?.doctorId })}
      <div class="grid">${f({ n: 'weight', k: 'v', l: "Today's weight (kg)", t: 'number', v: p.weight, attrs: 'min="0.01" max="2000" step="any" inputmode="decimal"' })}
      ${due.length > 0 && f({ n: 'apptId', l: 'For which appointment?', t: 'select', opts: due.map(a => [a.id, `${a.type}, ${fmtDate(a.date)}`]), v: due[0].id, blank: 'Not for an appointment' })}</div>
      <div class="actions"><button type="button" class="btn" data-act="closeModal">Cancel</button><button class="btn primary" type="submit">${icon('print')} Save and print OP ticket</button></div></form>`, { wide: true });
  },
  async saveVisit(arg, b, form) {
    const [pid, rid] = arg.split('|');
    if (!validate(form)) return;
    const d = formData(form), p = await Store.get('patients', pid);
    const r = await issueVisit(p, { ...readVisit(d), weight: +d.weight || 0 }, { apptId: d.apptId, requestId: rid });
    App.dirty = false; location.hash = '#/patient/' + pid;
    toast(`Visit created. OP number ${r.v.opNo}`);
    setTimeout(() => { savedBox(r.v); Sheets.print(Sheets.ticket(r.v), r.v.opNo + ' OP ticket'); }, 150);
  }
});

/* ---------- Search ---------- */
async function searchPatients(q) {
  q = q.trim(); const link = q.match(/#\/patient\/([\w-]+)/); if (link) q = link[1];      // a QR scanner types the whole link
  if (/^op-/i.test(q)) { const v = await Store.get('visits', q.toUpperCase()); if (!v) return []; const p = await Store.get('patients', v.patientId); return p ? [p] : []; }
  let toks;
  if (/^vet-/i.test(q)) toks = [q.toLowerCase()];
  else if (/^[\d\s+()-]+$/.test(q)) toks = [mobile10(q)];
  else toks = words(q);
  toks = toks.filter(Boolean); if (!toks.length) return [];
  const chip = q.toLowerCase().replace(/[^a-z0-9]/g, '');
  const main = [...toks].sort((a, b) => b.length - a.length)[0];
  let r = (await Store.query('patients', [['search', 'array-contains', main]], { limit: 60 })).filter(p => toks.every(t => p.search.includes(t)));
  if (!r.length && chip.length >= 4) r = await Store.query('patients', [['search', 'array-contains', chip]], { limit: 60 });
  return r;
}
App.pages.patients = async function (box, q = '') {
  setHTML(box, html`<div class="page-head"><h1>Search patients</h1><p>Use an OP number, patient ID, animal name, owner name, mobile or microchip number.</p></div>
    <form class="big-search" id="ps" role="search"><label class="sr" for="q-main">Search patients</label>${icon('search')}<input id="q-main" type="search" value="${q}" placeholder="Start typing" autocomplete="off"></form><h2 class="list-title" id="ps-title"></h2><div id="ps-out"></div>`);
  const inp = $('#q-main', box); let n = 0, timer;
  const go = async () => {
    const me = ++n, s = inp.value.trim();
    try {
      const l = (s ? await searchPatients(s) : await Store.query('patients', [], { order: ['updatedAt', 'desc'], limit: 30 })).filter(p => !p.archived);
      if (me !== n) return;
      $('#ps-title', box).textContent = Lang.t(s ? `${l.length} found` : 'Recently updated');
      setHTML($('#ps-out', box), l.length ? html`<div class="plist">${l.map(p => html`<a class="pcard" href="#/patient/${p.id}"><span class="avatar" aria-hidden="true">${p.name.slice(0, 1)}</span><span><b>${p.name}</b> <span class="muted">${p.species === 'Other' ? p.speciesOther : p.species}${p.breed && ', ' + p.breed}</span><br>${p.owner} · ${p.mobile}<br><span class="muted">${p.id}${p.lastVisit && ' · Last visit ' + fmtDate(p.lastVisit)}</span></span></a>`)}</div>`
        : empty(s ? html`No patient matches “${s}”. Check the spelling, or try the mobile number.` : 'No patients are registered yet.'));
    } catch (e) { setHTML($('#ps-out', box), empty(friendlyError(e))); }
  };
  inp.addEventListener('input', () => { clearTimeout(timer); timer = setTimeout(go, 250); });
  $('#ps', box).addEventListener('submit', e => { e.preventDefault(); go(); });
  if (innerWidth > 800) inp.focus();
  go();
};

/* ---------- Patient page and timeline ---------- */
App.pages.patient = function (box, pid) {
  setHTML(box, html`<div id="p-top"></div><div id="p-next"></div><h2 class="list-title">Medical history</h2><ol class="timeline" id="p-line"></ol>`);
  const S = { p: undefined, visits: null, notes: [], reports: [], appts: [] };
  const top = async () => {
    const p = S.p; if (p === undefined) return;
    if (!p) return setHTML(box, html`<h1>Patient not found</h1><p>No patient has the ID ${pid}. <a href="#/patients">Search patients</a></p>`);
    setHTML($('#p-top', box), html`<section class="card patient ${p.archived ? 'gone' : ''}"><div class="photo" id="p-photo"><span>${p.name.slice(0, 1)}</span></div>
      <div class="p-info"><h1>${p.name}</h1><p>${p.species === 'Other' ? p.speciesOther : p.species}${p.breed && ', ' + p.breed} · ${p.sex} · ${p.dobApprox && 'about '}${ageText(p.dob)}${p.weight && ` · ${p.weight} kg`}</p>
        ${p.archived && html`<p class="warn-box">This patient has been removed from the active list.</p>`}${p.allergies && html`<p class="alert"><b>Allergies:</b> ${p.allergies}</p>`}
        <dl class="facts"><div><dt>Patient ID</dt><dd>${p.id}</dd></div><div><dt>Owner</dt><dd>${p.owner}</dd></div><div><dt>Mobile</dt><dd><a href="tel:+91${p.mobile}">${p.mobile}</a>${p.altMobile && html`, <a href="tel:${p.altMobile}">${p.altMobile}</a>`}</dd></div><div><dt>Address</dt><dd>${p.address}</dd></div>
          <div><dt>Colour</dt><dd>${p.colour || '–'}</dd></div><div><dt>Microchip / ID</dt><dd>${p.microchip || '–'}</dd></div><div><dt>Vaccination</dt><dd>${p.vaccStatus}</dd></div><div><dt>Registered</dt><dd>${fmtDate(p.regAt)}</dd></div>${p.history && html`<div class="span"><dt>Previous history</dt><dd class="pre">${p.history}</dd></div>`}</dl>
        ${!p.archived && html`<div class="actions left">${App.can('register') && html`<button class="btn primary" data-act="newVisit" data-arg="${p.id}">${icon('plus')} New visit</button>`}
          <button class="btn" data-act="newAppt" data-arg="${p.id}">${icon('cal')} Schedule appointment</button><button class="btn" data-act="editPatient" data-arg="${p.id}">Edit details</button>${App.can('admin') && html`<button class="btn danger-text" data-act="archivePatient" data-arg="${p.id}">Remove</button>`}</div>`}
      </div></section>`);
    if (p.photo) { const u = await Store.fileUrl(p.photo), e = $('#p-photo', box); if (u && e) setHTML(e, html`<img src="${u}" alt="Photograph of ${p.name}">`); }
  };
  const line = () => {
    const up = S.appts.filter(a => a.status === 'scheduled').sort(by('date'));
    setHTML($('#p-next', box), up.length > 0 && html`<section class="card"><header><h2>Upcoming</h2></header><ul class="q">${up.map(apptRow)}</ul></section>`);
    if (!S.visits) return;
    const l = [...S.visits].sort(by('at', -1));
    const openIds = new Set($$('#p-line details[open]', box).map(d => d.dataset.id)), drawn = $('#p-line', box).children.length > 0;
    setHTML($('#p-line', box), l.length ? l.map((v, i) => visitCard(v, S, drawn ? openIds.has(v.id) : i < 2)) : html`<li>${empty('No visits yet.')}</li>`);
  };
  this.sub(Store.watchDoc('patients', pid, p => { S.p = p; top(); }));
  this.sub(Store.watch('visits', [['patientId', '==', pid]], x => { S.visits = x; line(); }));
  this.sub(Store.watch('addenda', [['patientId', '==', pid]], x => { S.notes = x; line(); }));
  this.sub(Store.watch('reports', [['patientId', '==', pid]], x => { S.reports = x; line(); }));
  this.sub(Store.watch('appointments', [['patientId', '==', pid]], x => { S.appts = x; line(); }));
};
const PROC = { injection: 'Injection', dressing: 'Dressing', surgery: 'Surgery', vaccination: 'Vaccination', fluid: 'Fluid therapy', other: 'Other procedures' };
const INV = { blood: 'Blood test', urine: 'Urine test', stool: 'Stool test', xray: 'X-ray', ultrasound: 'Ultrasound', lab: 'Other laboratory investigations' };
const listOf = (o, names) => Object.entries(names).filter(([k]) => o?.[k] != null && o[k] !== false).map(([k, n]) => n + (o[k] && o[k] !== true ? ': ' + o[k] : ''));
const rxTable = rx => html`<div class="table-wrap"><table class="tbl"><thead><tr><th>Medicine</th><th>Dosage</th><th>Route</th><th>Frequency</th><th>Duration</th><th>Instructions</th></tr></thead><tbody>${rx.map(m => html`<tr><td data-l="Medicine"><b>${m.name}</b>${m.category && html`<br><span class="muted">${m.category}</span>`}</td><td data-l="Dosage">${m.dosage}</td><td data-l="Route">${m.route}</td><td data-l="Frequency">${m.frequency}</td><td data-l="Duration">${m.duration}</td><td data-l="Instructions">${m.instructions || '–'}</td></tr>`)}</tbody></table></div>`;
function visitCard(v, S, open) {
  const e = v.exam || {}, d = v.dx || {}, done = v.status === 'completed', active = ['waiting', 'progress'].includes(v.status);
  const notes = S.notes.filter(n => n.visitId === v.id).sort(by('at')), reps = S.reports.filter(r => r.visitId === v.id).sort(by('at'));
  const row = (k, x) => x && x.length !== 0 && html`<div><dt>${k}</dt><dd class="pre">${Array.isArray(x) ? x.join('\n') : x}</dd></div>`;
  return html`<li class="${v.status}"><details data-id="${v.id}" ${new Raw(open ? 'open' : '')}><summary><span class="t-date">${fmtDate(v.date)}<small>${fmtTime(v.at)}</small></span><span class="t-head"><b>${d.final || d.primary || v.complaint}</b><small>${v.opNo} · ${v.doctorName || 'No doctor chosen'}</small></span>${v.emergency && html`<span class="pill em">Emergency</span>`}${pill(v.status)}</summary>
    <div class="t-body"><dl class="facts wide">${row('Symptoms', v.complaint)}${row('History of illness', e.hpi)}${row('Clinical findings', Sheets.vitals(e).map(([a, b]) => `${a}: ${b}`))}
      ${row('Diagnosis', [d.primary && 'Primary: ' + d.primary, d.secondary && 'Secondary: ' + d.secondary, d.differential && 'Differential: ' + d.differential, d.provisional && 'Provisional: ' + d.provisional, d.final && 'Final: ' + d.final].filter(Boolean))}
      ${row('Treatment given', listOf(v.proc, PROC))}${v.vacc && row('Vaccine', `${v.vacc.name}${v.vacc.batch && ', batch ' + v.vacc.batch}${v.vacc.next && ', next due ' + fmtDate(v.vacc.next)}`)}${row('Investigations', listOf(v.inv, INV))}
      ${row("Doctor's notes", v.notes)}${row('Diet', v.diet)}${row('Follow-up advice', [v.advice, v.followUp && 'Next visit: ' + fmtDate(v.followUp)].filter(Boolean))}${row('Reason cancelled', v.cancelReason)}</dl>
      ${v.rx?.length > 0 && html`<h3>Prescribed medicines</h3>${rxTable(v.rx)}`}
      ${reps.length > 0 && html`<h3>Investigation reports</h3><ul class="files">${reps.map(r => html`<li><button class="btn small" data-act="openReport" data-arg="${r.id}">${icon('clip')} ${r.title}</button> <span class="muted">${fmtDT(r.at)}, ${r.by}</span>${r.result && html`<p class="pre">${r.result}</p>`}</li>`)}</ul>`}
      ${notes.length > 0 && html`<h3>Notes added later</h3><ul class="notes">${notes.map(n => html`<li><p class="pre">${n.text}</p><span class="muted">${n.by}, ${fmtDT(n.at)}</span></li>`)}</ul>`}
      ${v.status !== 'cancelled' && html`<p class="fee">Fee ${money(v.fee)} · ${v.paid ? 'Paid, ' + v.payMode : 'Not paid'}${App.can('fee') && html` <button class="btn small" data-act="editFee" data-arg="${v.id}">Change</button>`}</p>`}
      <div class="actions left">${active && App.can('consult') && html`<a class="btn primary" href="#/consult/${v.id}">${v.status === 'progress' ? 'Continue consultation' : 'Start consultation'}</a>`}
        ${done && html`<button class="btn" data-act="printRx" data-arg="${v.id}">${icon('print')} Print prescription</button><button class="btn" data-act="pdfRx" data-arg="${v.id}">${icon('down')} Prescription PDF</button>`}
        ${v.status !== 'cancelled' && html`<button class="btn" data-act="printTicket" data-arg="${v.id}">${icon('print')} Print OP ticket</button><button class="btn" data-act="pdfTicket" data-arg="${v.id}">${icon('down')} Ticket PDF</button><button class="btn" data-act="addReport" data-arg="${v.id}">${icon('clip')} Add report</button>`}
        ${done && App.can('consult') && html`<button class="btn" data-act="addNote" data-arg="${v.id}">Add note</button>`}${active && App.can('register') && html`<button class="btn danger-text" data-act="cancelVisit" data-arg="${v.id}">Cancel visit</button>`}</div></div></details></li>`;
}
Object.assign(App.actions, {
  async editPatient(pid) {
    const p = await Store.get('patients', pid);
    const m = openModal('Edit details of ' + p.name, html`<form data-submit="savePatient" data-arg="${pid}" class="form" novalidate>${patientFields(p)}<div class="actions"><button type="button" class="btn" data-act="closeModal">Cancel</button><button class="btn primary" type="submit">Save changes</button></div></form>`, { wide: true });
    bindSpecies(m);
  },
  async savePatient(pid, b, form) {
    const n = readPatient(form); if (!n) return;
    const old = await Store.get('patients', pid), file = $('[name=photo]', form).files[0];
    if (old.dobApprox && n.dobApprox) { const [y, m] = ageParts(old), d = formData(form); if (+d.ageY === y && (+d.ageM || 0) === m) n.dob = old.dob; }
    // same dialog, so the typed values stay if the person goes back
    if (n.mobile !== old.mobile || n.microchip !== old.microchip) {
      const l = await findDuplicates(n, pid), sig = l.map(x => x.id).join();
      if (l.length && form.dataset.ok !== sig) { form.dataset.ok = sig; setHTML($('#dup-note', form), html`<div class="warn-box" role="alert"><b>Another patient has the same number.</b><p>Press Save changes again if this is correct.</p>${dupList(l)}</div>`); $('#dup-note', form).scrollIntoView({ block: 'center' }); return; }
    }
    if (file) n.photo = await Store.putFile(await shrinkImage(file), 'photo.jpg');
    const diff = Object.keys(n).filter(k => k !== 'photo' && String(n[k] ?? '') !== String(old[k] ?? '')).map(k => `${k}: "${old[k] ?? ''}" → "${n[k]}"`);
    if (file) diff.push('photo changed');
    if (diff.length) await Store.commit([{ t: 'update', col: 'patients', id: pid, data: { ...n, search: searchTokens({ ...old, ...n }), updatedAt: nowISO(), updatedBy: App.user.name } }, App.audit('Edited patient', pid, diff.join('; '))]);
    closeModal(); toast(diff.length ? 'Changes saved.' : 'Nothing was changed.');
  },
  async archivePatient(pid) {
    const p = await Store.get('patients', pid);
    const why = await confirmBox(`Remove ${p.name}?`, `${p.name} (${pid}) will no longer appear in searches. The medical history is kept, and you can bring the patient back from the Audit log page.`, { ok: 'Remove patient', danger: true, askReason: 'Reason' });
    if (!why) return;
    await Store.commit([{ t: 'update', col: 'patients', id: pid, data: { archived: true, updatedAt: nowISO(), updatedBy: App.user.name } }, { t: 'inc', col: 'counters', id: 'totals', data: { patients: -1 } }, App.audit('Removed patient', pid, `${p.name}. Reason: ${why}`)]);
    toast('Patient removed.'); location.hash = '#/patients';
  },
  async cancelVisit(op) {
    const why = await confirmBox('Cancel this visit?', `OP number ${op} will stay in the history, marked as cancelled.`, { ok: 'Cancel visit', cancel: 'Keep visit', danger: true, askReason: 'Reason' });
    if (why) { await Store.commit([{ t: 'update', col: 'visits', id: op, data: { status: 'cancelled', cancelReason: why } }, App.audit('Cancelled visit', op, why)]); toast('Visit cancelled.'); }
  },
  async editFee(op) {
    const v = await Store.get('visits', op);
    openModal('Fee for ' + op, html`<form data-submit="saveFee" data-arg="${op}" novalidate>${f({ n: 'fee', k: '2', l: 'Fee (₹)', t: 'number', v: v.fee, req: 1, attrs: 'min="0" step="1"' })}${f({ n: 'payMode', k: '2', l: 'Payment', t: 'select', opts: PAY.map(p => [p, 'Paid – ' + p]), v: v.payMode, blank: 'Not paid yet' })}<div class="actions"><button type="button" class="btn" data-act="closeModal">Cancel</button><button class="btn primary" type="submit">Save fee</button></div></form>`);
  },
  async saveFee(op, b, form) {
    if (!validate(form)) return; const d = formData(form), v = await Store.get('visits', op);
    await Store.commit([{ t: 'update', col: 'visits', id: op, data: { fee: +d.fee, payMode: d.payMode, paid: !!d.payMode } }, App.audit('Changed fee', op, `${money(v.fee)} ${v.payMode || 'unpaid'} → ${money(d.fee)} ${d.payMode || 'unpaid'}`)]);
    closeModal(); toast('Fee saved.');
  },
  addNote(op) { openModal('Add a note to ' + op, html`<p>The original record stays as it is. Your note is added below it with your name and the time.</p><form data-submit="saveNote" data-arg="${op}" novalidate>${f({ n: 'text', l: 'Note', t: 'area', rows: 5, req: 1 })}<div class="actions"><button type="button" class="btn" data-act="closeModal">Cancel</button><button class="btn primary" type="submit">Add note</button></div></form>`); },
  async saveNote(op, b, form) {
    if (!validate(form)) return; const v = await Store.get('visits', op);
    await Store.commit([{ t: 'set', col: 'addenda', id: uid(), data: { visitId: op, patientId: v.patientId, sample: v.sample, text: formData(form).text, by: App.user.name, byId: App.user.id, at: nowISO() } }, App.audit('Added note', op)]);
    closeModal(); toast('Note added.');
  },
  addReport(op) { openModal('Add report to ' + op, html`<form data-submit="saveReport" data-arg="${op}" novalidate>${f({ n: 'title', l: 'Report name', req: 1, attrs: 'placeholder="For example: Blood test"' })}${f({ n: 'result', l: 'Result in words', t: 'area' })}
      <div class="field"><label for="f_file">Photo or PDF of the report</label><input id="f_file" name="file" type="file" accept="image/*,application/pdf"><em class="err" hidden></em></div><div class="actions"><button type="button" class="btn" data-act="closeModal">Cancel</button><button class="btn primary" type="submit">Add report</button></div></form>`); },
  async saveReport(op, b, form) {
    const file = $('[name=file]', form).files[0], d = formData(form);
    if (!validate(form, { file: !file && !d.result ? 'Choose a file or type the result' : file && file.type !== 'application/pdf' && !file.type.startsWith('image/') ? 'Choose a photo or a PDF' : file && file.size > 10 * 1048576 ? 'The file must be smaller than 10 MB' : '' })) return;
    const v = await Store.get('visits', op), ref = file ? await Store.putFile(file.type === 'application/pdf' ? file : await shrinkImage(file, 1600), file.name) : null;
    await Store.commit([{ t: 'set', col: 'reports', id: uid(), data: { visitId: op, patientId: v.patientId, sample: v.sample, title: d.title, result: d.result, file: ref, by: App.user.name, byId: App.user.id, at: nowISO() } }, App.audit('Added report', op, d.title)]);
    closeModal(); toast('Report added.');
  },
  async openReport(id) {
    const r = await Store.get('reports', id); if (!r.file) return openModal(r.title, html`<p class="pre">${r.result}</p>`);
    const u = await Store.fileUrl(r.file); if (!u) throw new Error('The file could not be opened. Please check the internet.');
    let href = u; if (u.startsWith('data:')) { const [h, b] = u.split(','), bin = Uint8Array.from(atob(b), c => c.charCodeAt(0)); href = URL.createObjectURL(new Blob([bin], { type: h.slice(5, h.indexOf(';')) })); }
    openModal(r.title, html`${r.file.type.startsWith('image/') && html`<img class="report-img" src="${u}" alt="${r.title}">`}${r.result && html`<p class="pre">${r.result}</p>`}<div class="actions"><a class="btn primary" href="${href}" target="_blank" rel="noopener">Open the file</a></div>`, { wide: true });
  }
});

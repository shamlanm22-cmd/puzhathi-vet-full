/* Daily, weekly, monthly and yearly reports with PDF and Excel export */
'use strict';
const periodOf = (kind, d) => {
  const x = fromYmd(d), y = x.getFullYear(), m = x.getMonth();
  if (kind === 'daily') return [d, d, fmtDate(d)];
  if (kind === 'weekly') { const a = addDays(d, -((x.getDay() + 6) % 7)), b = addDays(a, 6); return [a, b, `${fmtDate(a)} to ${fmtDate(b)}`]; }
  if (kind === 'monthly') return [ymd(new Date(y, m, 1)), ymd(new Date(y, m + 1, 0)), `${MON[m]} ${y}`];
  return [`${y}-01-01`, `${y}-12-31`, String(y)];
};
function buildReport(visits, appts, label, kind) {
  const v = visits.filter(x => x.status !== 'cancelled').sort(by('at')), done = v.filter(x => x.status === 'completed');
  const animals = [...new Map(v.map(x => [x.patientId, x])).values()], t = ymd();
  const st = a => a.status === 'scheduled' ? (a.date < t ? 'Missed' : 'Scheduled') : a.status === 'completed' ? 'Attended' : 'Cancelled';
  const sum = l => l.reduce((a, x) => a + (+x.fee || 0), 0), paid = v.filter(x => x.paid);
  const trend = kind === 'daily' ? null : countBy(v, x => kind === 'yearly' ? x.date.slice(0, 7) : x.date).sort((a, b) => a[0] < b[0] ? -1 : 1).map(([d, n]) => [kind === 'yearly' ? `${MON[+d.slice(5) - 1]} ${d.slice(0, 4)}` : fmtDate(d), n]);
  return {
    label, kind,
    summary: [['OP registrations', v.length], ['Different animals seen', animals.length], ['Consultations completed', done.length], ['Emergency cases', v.filter(x => x.emergency).length], ['Vaccinations given', done.filter(x => x.vacc).length], ['Cancelled visits', visits.length - v.length], ['Fees received (₹)', sum(paid)], ['Fees not yet paid (₹)', sum(v) - sum(paid)]],
    tables: [
      trend && { id: 'trend', name: kind === 'yearly' ? 'OP by month' : 'OP by day', cols: [kind === 'yearly' ? 'Month' : 'Date', 'Registrations'], rows: trend },
      { id: 'species', name: 'Species', cols: ['Species', 'Animals'], rows: countBy(animals, x => x.snap.species) },
      { id: 'breed', name: 'Breeds', cols: ['Species', 'Breed', 'Animals'], rows: countBy(animals, x => `${x.snap.species}\u0001${x.snap.breed || 'Not recorded'}`).map(([k, n]) => [...k.split('\u0001'), n]) },
      { id: 'disease', name: 'Diseases', cols: ['Diagnosis', 'Cases'], rows: (() => { const m = new Map(); done.forEach(x => { const d = (x.dx.final || x.dx.primary).trim(), k = d.toLowerCase(); const c = m.get(k) || [d, 0]; c[1]++; m.set(k, c); }); return [...m.values()].sort((a, b) => b[1] - a[1]); })() },
      { id: 'doctor', name: 'Doctors', cols: ['Doctor', 'Consultations'], rows: countBy(done, x => x.doctorName || 'Not recorded') },
      { id: 'op', name: 'OP register', wide: 1, cols: ['Date and time', 'OP number', 'Patient ID', 'Animal', 'Species', 'Owner', 'Mobile', 'Complaint', 'Doctor', 'Status', 'Fee (₹)', 'Payment'], rows: v.map(x => [fmtDT(x.at), x.opNo, x.patientId, x.snap.name, x.snap.species, x.snap.owner, x.snap.mobile, x.complaint, x.doctorName, STATUS[x.status][0], +x.fee || 0, x.payMode || 'Not paid']) },
      { id: 'vacc', name: 'Vaccinations', wide: 1, cols: ['Date', 'OP number', 'Animal', 'Species', 'Owner', 'Mobile', 'Vaccine', 'Batch', 'Next due'], rows: done.filter(x => x.vacc).map(x => [fmtDate(x.date), x.opNo, x.snap.name, x.snap.species, x.snap.owner, x.snap.mobile, x.vacc.name, x.vacc.batch, fmtDate(x.vacc.next)]) },
      { id: 'treat', name: 'Treatments', wide: 1, cols: ['Date', 'OP number', 'Animal', 'Diagnosis', 'Medicine', 'Dosage', 'Route', 'Frequency', 'Duration', 'Procedures', 'Doctor'], rows: done.flatMap(x => { const pr = listOf(x.proc, PROC).join('; '), b = [fmtDate(x.date), x.opNo, x.snap.name, x.dx.final || x.dx.primary]; return x.rx?.length ? x.rx.map(m => [...b, m.name, m.dosage, m.route, m.frequency, m.duration, pr, x.doctorName]) : pr ? [[...b, '–', '', '', '', '', pr, x.doctorName]] : []; }) },
      { id: 'follow', name: 'Follow-ups', wide: 1, cols: ['Date', 'Animal', 'Owner', 'Mobile', 'Type', 'Reason', 'Doctor', 'Status'], rows: appts.sort(by('date')).map(a => [fmtDate(a.date), a.snap.name, a.snap.owner, a.snap.mobile, a.type, a.reason, a.doctorName, st(a)]) }
    ].filter(Boolean)
  };
}
const PDF_ROWS = 400;
const repTable = (t, max = Infinity) => html`<table class="sh-table ${t.wide ? 'dense' : ''}"><thead><tr>${t.cols.map(c => html`<th>${c}</th>`)}</tr></thead><tbody>${t.rows.slice(0, max).map(r => html`<tr>${r.map(c => html`<td>${typeof c === 'number' ? c.toLocaleString('en-IN') : c}</td>`)}</tr>`)}</tbody></table>`;
const repSheet = (r, tabs) => html`${Sheets.head(r.kind.toUpperCase() + ' REPORT')}<h2 class="keep">${r.label}</h2>${Sheets.rows(r.summary.map(([a, b]) => [a, b.toLocaleString('en-IN')]))}
  ${tabs.map(t => html`<h3>${t.name}</h3>${t.rows.length ? repTable(t, PDF_ROWS) : html`<p class="sh-box keep">None in this period.</p>`}${t.rows.length > PDF_ROWS && html`<p class="sh-note keep">Showing the first ${PDF_ROWS} of ${t.rows.length} rows. The Excel file has all of them.</p>`}`)}`;

App.pages.reports = function (box) {
  const S = App._rep ||= { kind: 'daily', date: ymd(), tab: 'species' }; let R = null, n = 0;
  setHTML(box, html`<div class="page-head"><h1>Reports</h1><p id="r-label"></p></div>
    <section class="card r-bar"><div class="tabs" id="r-kind">${['daily', 'weekly', 'monthly', 'yearly'].map(k => html`<button data-k="${k}">${k[0].toUpperCase() + k.slice(1)}</button>`)}</div>${f({ n: 'date', k: 'r', l: 'Any date in the period', t: 'date', v: S.date, attrs: `max="${ymd()}"` })}
      <div class="actions"><button class="btn" data-act="repPrint">${icon('print')} Print</button><button class="btn" data-act="repPdf">${icon('down')} PDF</button><button class="btn primary" data-act="repExcel">${icon('down')} Excel</button></div></section>
    <div id="r-out"></div>`);
  const draw = () => {
    if (!R.tables.some(t => t.id === S.tab)) S.tab = 'species';
    const t = R.tables.find(x => x.id === S.tab);
    setHTML($('#r-out', box), html`<div class="stats compact">${R.summary.map(([l, x]) => html`<div class="stat"><b>${x.toLocaleString('en-IN')}</b><span>${l}</span></div>`)}</div>
      <section class="card"><div class="tabs" id="r-tabs">${R.tables.map(x => html`<button data-t="${x.id}" aria-selected="${String(x.id === S.tab)}">${x.name} <span>${x.rows.length || ''}</span></button>`)}</div>
      ${t.rows.length ? html`<div class="table-wrap"><table class="tbl ${t.wide ? 'nowrap' : 'narrow'}"><thead><tr>${t.cols.map(c => html`<th>${c}</th>`)}</tr></thead><tbody>${t.rows.slice(0, 500).map(r => html`<tr>${r.map((c, i) => html`<td data-l="${t.cols[i]}">${c}</td>`)}</tr>`)}</tbody></table></div>${t.rows.length > 500 && html`<p class="muted">Showing the first 500 rows. The Excel file has all ${t.rows.length}.</p>`}` : empty('None in this period.')}</section>`);
  };
  const load = async () => {
    const me = ++n, [a, b, label] = periodOf(S.kind, S.date);
    $$('#r-kind button', box).forEach(x => x.setAttribute('aria-selected', x.dataset.k === S.kind)); $('#r-label', box).textContent = Lang.t(label);
    const w = [['date', '>=', a], ['date', '<=', b]], [v, ap] = await Promise.all([Store.query('visits', w), Store.query('appointments', w)]);
    if (me !== n) return; R = App._report = buildReport(v, ap, label, S.kind); draw();
  };
  box.addEventListener('click', e => { const k = e.target.closest('[data-k]'), t = e.target.closest('[data-t]'); if (k) { S.kind = k.dataset.k; load().catch(x => toast(friendlyError(x), 'bad')); } if (t) { S.tab = t.dataset.t; draw(); } });
  $('[name=date]', box).addEventListener('change', e => { if (e.target.value) { S.date = e.target.value; load().catch(x => toast(friendlyError(x), 'bad')); } });
  return load();
};
const repName = r => `${r.kind[0].toUpperCase() + r.kind.slice(1)} report ${r.label}`;
Object.assign(App.actions, {
  repPrint() { const r = App._report; return Sheets.print(repSheet(r, r.tables), repName(r), true); },
  repPdf() { const r = App._report; return Sheets.pdf(repSheet(r, r.tables), repName(r), true); },
  repExcel() {
    const r = App._report, wb = XLSX.utils.book_new();
    const add = (name, aoa) => { const ws = XLSX.utils.aoa_to_sheet(aoa); const w = []; aoa.slice(0, 500).forEach(x => x.forEach((c, i) => { w[i] = Math.min(45, Math.max(w[i] || 9, String(c ?? '').length + 2)); })); ws['!cols'] = w.map(x => ({ wch: x })); XLSX.utils.book_append_sheet(wb, ws, name); };
    add('Summary', [[App.clinic.name || 'Veterinary Clinic'], [repName(r)], [], ...r.summary]);
    r.tables.forEach(t => add(t.name, [t.cols, ...t.rows]));
    XLSX.writeFile(wb, repName(r) + '.xlsx'); toast('Excel file downloaded.');
  }
});

/* Users, clinic settings, backup and audit log (administrator only) */
'use strict';
App.pages.settings = function (box) {
  const c = this.clinic;
  setHTML(box, html`<div class="page-head"><h1>Clinic settings</h1><p>These details are printed on OP tickets and prescriptions.</p></div>
    <form class="card form" data-submit="saveSettings" novalidate><div class="grid">${f({ n: 'name', l: 'Clinic name (English)', v: c.name, req: 1 })}${f({ n: 'nameMl', l: 'Clinic name (Malayalam)', v: c.nameMl })}${f({ n: 'phone', l: 'Phone', v: c.phone, req: 1 })}${f({ n: 'email', l: 'Email', t: 'email', v: c.email })}${f({ n: 'regNo', l: 'Clinic registration number', v: c.regNo })}${f({ n: 'address', l: 'Address', t: 'area', v: c.address, req: 1, cls: 'span' })}
      ${f({ n: 'fee', l: 'Usual consultation fee (₹)', t: 'number', v: c.fee, attrs: 'min="0"' })}<div class="field"><label for="f_logo">Clinic logo</label><input id="f_logo" type="file" name="logo" accept="image/*"><em class="err" hidden></em></div>
      ${f({ n: 'appUrl', l: 'Web address for QR codes', t: 'url', v: c.appUrl, hint: 'Leave empty to use the address the app is opened from', cls: 'span' })}${f({ n: 'medicines', l: 'Medicines the clinic uses, one per line', t: 'area', rows: 8, v: (c.medicines || []).join('\n'), hint: 'Suggested to the doctor while typing', cls: 'span' })}</div>
      <div class="actions">${c.logo && html`<label class="check"><input type="checkbox" name="noLogo"> Remove the current logo</label>`}<button class="btn primary" type="submit">Save settings</button></div></form>
    <section class="card"><h2>Users and backups</h2><p>Staff accounts, permissions, backups and website details are managed by the Super Administrator.</p></section>`);
  $('form', box).addEventListener('input', () => { App.dirty = true; });
};
Object.assign(App.actions, {
  async saveSettings(_, b, form) {
    if (!validate(form)) return; const d = formData(form), file = $('[name=logo]', form).files[0];
    const logo = file ? await readDataURL(await shrinkImage(file, 300, 'image/png')) : d.noLogo ? '' : App.clinic.logo || ''; delete d.noLogo;
    const data = { ...d, fee: +d.fee || 0, logo, medicines: [...new Set(d.medicines.split('\n').map(x => x.trim()).filter(Boolean))] };
    await Store.commit([{ t: 'set', col: 'settings', id: 'clinic', data }, App.audit('Changed clinic settings', d.name)]); App.dirty = false; App.clinic = data; toast('Settings saved.'); App.route();
  },
  async restorePatient(id) {
    if (!await confirmBox('Bring this patient back?', `${id} will appear in searches again.`, { ok: 'Bring back' })) return;
    await Store.commit([{ t: 'update', col: 'patients', id, data: { archived: false, updatedAt: nowISO(), updatedBy: App.user.name } }, { t: 'inc', col: 'counters', id: 'totals', data: { patients: 1 } }, App.audit('Brought back patient', id)]); toast('Patient is active again.'); App.route();
  }
});

App.pages.audit = async function (box) {
  setHTML(box, html`<div class="page-head"><h1>Audit log</h1><p>Who changed what, and when. Entries cannot be edited or deleted.</p></div><div id="a-gone"></div><section class="card"><form class="big-search flat" data-submit=""><label class="sr" for="a-q">Filter</label>${icon('search')}<input id="a-q" type="search" placeholder="Filter by person, action or number"></form><div id="a-out"></div></section>`);
  const [l, gone] = await Promise.all([Store.query('audit', [], { order: ['at', 'desc'], limit: 500 }), Store.query('patients', [['archived', '==', true]])]);
  setHTML($('#a-gone', box), gone.length > 0 && html`<section class="card"><h2>Removed patients</h2><ul class="q">${gone.map(p => html`<li class="q-row"><div class="q-main"><b>${p.name}</b> <span class="muted">${p.id} · ${p.owner} · ${p.mobile}</span></div><div class="q-side"><a class="btn small" href="#/patient/${p.id}">Open</a><button class="btn small" data-act="restorePatient" data-arg="${p.id}">Bring back</button></div></li>`)}</ul></section>`);
  const draw = () => { const q = $('#a-q', box).value.toLowerCase(), r = l.filter(a => `${a.byName} ${a.action} ${a.target} ${a.detail}`.toLowerCase().includes(q));
    setHTML($('#a-out', box), r.length ? html`<div class="table-wrap"><table class="tbl"><thead><tr><th>Date and time</th><th>Person</th><th>Action</th><th>Record</th><th>Details</th></tr></thead><tbody>${r.map(a => html`<tr><td data-l="When">${fmtDT(a.at)}</td><td data-l="Person">${a.byName}<br><span class="muted">${ROLES[a.role]}</span></td><td data-l="Action">${a.action}</td><td data-l="Record">${a.target}</td><td data-l="Details">${a.detail || '–'}</td></tr>`)}</tbody></table></div>${l.length === 500 && html`<p class="muted">Showing the latest 500 entries.</p>`}` : empty('Nothing to show yet.')); };
  $('#a-q', box).addEventListener('input', draw); draw();
};

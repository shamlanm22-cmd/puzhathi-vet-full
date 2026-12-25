/* Bookings and registrations that visitors send from the website */
'use strict';
/* Changes a request, and the small public status that the booking code shows */
const requestOps = (id, d) => [
  { t: 'update', col: 'requests', id, data: { ...d, by: App.user.name } },
  { t: 'set', col: 'requestStatus', id, data: { status: d.status, date: d.cDate || '', time: d.cTime || '', note: d.note || '' } }
];
const requestPatient = r => {
  const p = { name: r.name, species: SPECIES.includes(r.species) ? r.species : r.species ? 'Other' : '', sex: r.sex, breed: r.breed, owner: r.owner, mobile: r.mobile, address: r.place };
  if (r.ageY || r.ageM) { const b = new Date(); b.setMonth(b.getMonth() - (+r.ageY || 0) * 12 - (+r.ageM || 0), 1); p.dob = ymd(b); p.dobApprox = true; }
  return p;
};
/* Opened from a confirmed booking in the official portal: #/arrive/PZV-OP-... */
App.pages.arrive = async function (box, ref) { setHTML(box, html`<div class="page-head"><h1>${ref}</h1></div><p><a href="/official#/booking/${ref}">Back to the booking</a></p>`); const r = await Store.get('requests', ref); if (r.status !== 'confirmed') return void $('p', box).insertAdjacentHTML('beforebegin', htmlVal(html`<p class="warn-box">This booking already has an OP ticket or is not confirmed.</p>`)); await App.actions.arriveReq(ref); };
Object.assign(App.actions, {
  /* The animal is here: use its existing record if there is one, otherwise register it */
  async arriveReq(id) {
    const r = await Store.get('requests', id), l = await findDuplicates({ mobile: r.mobile });
    const pid = r.pid && /^vet-/i.test(r.pid) && await Store.get('patients', r.pid.toUpperCase()); if (pid && !pid.archived && !l.some(x => x.id === pid.id)) l.unshift(pid);
    if (!l.length) { location.hash = '#/register/' + id; return; }
    openModal('Is this animal already registered?', html`<p>These patients match the mobile number or Patient ID.</p><ul class="dups">${l.map(x => html`<li><div><b>${x.name}</b> · ${x.species}${x.breed && ', ' + x.breed} · ${x.owner}<br><span class="muted">${x.id} · ${x.mobile}</span></div><button class="btn small primary" data-act="newVisit" data-arg="${x.id}|${id}">New visit for ${x.name}</button></li>`)}</ul>
      <div class="actions"><button class="btn" data-act="go" data-arg="#/register/${id}">Register as a new animal</button></div>`, { wide: true });
  }
});

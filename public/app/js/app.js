/* Login, menu, page switching and dashboard */
'use strict';
let Store;
const ROLES = { admin: 'Administrator', doctor: 'Veterinary Doctor', receptionist: 'Receptionist' };
const roleName = u => u.role === 'admin' && u.regNo ? 'Doctor and Administrator' : ROLES[u.role];
const langBtn = () => html`<button type="button" class="lang" data-raw data-act="language" lang="${Lang.now === 'ml' ? 'en' : 'ml'}">${Lang.now === 'ml' ? 'English' : 'മലയാളം'}</button>`;
const clinicName = () => (Lang.now === 'ml' && (App.clinic.nameMl || (!App.clinic.name && CLINIC_CONFIG.clinicNameMl))) || App.clinic.name || CLINIC_CONFIG.clinicName || 'Veterinary Clinic';
const PERMS = {
  admin: ['register', 'consult', 'reports', 'admin', 'fee', 'appts', 'edit'],
  doctor: ['consult', 'appts', 'edit'],
  receptionist: ['register', 'fee', 'appts', 'edit']
};
const STATUS = { waiting: ['Waiting', 'wait'], progress: ['In progress', 'prog'], completed: ['Completed', 'done'], cancelled: ['Cancelled', 'off'] };
const pill = s => html`<span class="pill ${STATUS[s][1]}">${STATUS[s][0]}</span>`;

const App = {
  user: null, clinic: {}, staff: [], pages: {}, actions: {}, dirty: false, _subs: [], _core: [],
  can(p) { return !!this.user && (PERMS[this.user.role] || []).includes(p); },
  doctors() { return this.staff.filter(u => u.active && (u.role === 'doctor' || (u.role === 'admin' && u.regNo))).sort(by('name')); },
  /* With one doctor there is nothing to choose, so the doctor is filled in automatically */
  doctorField(v, blank) {
    const l = this.doctors();
    return l.length === 1 ? html`<input type="hidden" name="doctorId" value="${l[0].id}">`
      : f({ n: 'doctorId', l: 'Veterinary doctor', t: 'select', opts: l.map(d => [d.id, d.name]), v, blank });
  },
  sub(u) { this._subs.push(u); },
  audit(action, target, detail = '') {
    return { t: 'set', col: 'audit', id: uid(), data: { at: nowISO(), by: this.user.id, byName: this.user.name, role: this.user.role, action, target, detail } };
  },

  async start() {
    Lang.init();
    try {
      Store = new ServerStore();
      await Store.init();
    } catch (e) { console.error(e); setHTML($('#app'), html`<div class="login"><div class="login-card"><h1>The application could not start</h1><p>${friendlyError(e)}</p><p><a href="/official">Official portal</a></p></div></div>`); return; }
    Store.onAuth(u => this.onAuth(u));
    addEventListener('hashchange', () => this.route());
    addEventListener('beforeunload', e => { if (this.dirty) e.preventDefault(); });
    const net = () => document.body.classList.toggle('offline', !navigator.onLine);
    addEventListener('online', net); addEventListener('offline', net); net();
    document.addEventListener('click', e => {
      const b = e.target.closest('[data-act]'); if (!b || b.disabled) return;
      if (b.dataset.act === 'closeModal') return closeModal();
      this.run(b.dataset.act, b.dataset.arg, b);
    });
    document.addEventListener('submit', e => { const s = e.target.dataset.submit; e.preventDefault(); if (s) this.run(s, e.target.dataset.arg, $('[type=submit]', e.target), e.target); });
  },
  /* Runs a button's action once at a time and shows any error in plain words */
  async run(name, arg, btn, form) {
    if (btn) { if (btn.dataset.busy) return; btn.dataset.busy = 1; btn.classList.add('busy'); }
    try { await this.actions[name].call(this, arg, btn, form); }
    catch (e) { console.error(e); toast(friendlyError(e), 'bad'); }
    finally { if (btn) { delete btn.dataset.busy; btn.classList.remove('busy'); } }
  },

  onAuth(u) {
    this._core.forEach(x => x()); this._core = []; this.clear(); this.user = null; this.dirty = false; this._shell = false;
    if (!u) return this.login();
    let first = true;
    this._core.push(Store.watchDoc('users', u.uid, p => {
      if (!p || !p.active) { this.user = null; this._shell = false; this.clear(); return this.noAccess(u, p); }
      const changed = !this.user || this.user.role !== p.role; this.user = p;
      if (first) {
        first = false;
        this._core.push(Store.watchDoc('settings', 'clinic', c => {
          this.clinic = c || { name: CLINIC_CONFIG.clinicName, nameMl: CLINIC_CONFIG.clinicNameMl }; if ($('#clinic-name')) $('#clinic-name').textContent = clinicName();
          if (!this._shell) { this._shell = true; this.shell(); this.route(); }
        }), Store.watch('users', [], l => { this.staff = l; }));
      } else if (changed) { this.shell(); this.route(); }
    }, () => this.noAccess(u, null)));
  },
  noAccess(u, p) {
    setHTML($('#app'), html`<div class="login"><div class="login-card"><h1>${p ? 'Your access is switched off' : 'Your access is not set up yet'}</h1>
      <p>${p ? 'Please ask the clinic administrator to switch it on again.' : 'You are logged in, but no role has been given to you. Please show this to the clinic administrator.'}</p>
      ${!p && html`<p><b>User UID:</b> <code>${u.uid}</code></p>`}<button class="btn" data-act="logout">Log out</button></div></div>`);
  },
  login() { location.href = '/official-login?next=app'; },

  menu() {
    return [['dashboard', 'Dashboard', 'home'], this.can('register') && ['register', 'New registration', 'plus'], ['patients', 'Search patients', 'search'], ['queue', 'Consultations', 'steth'],
      ['appointments', 'Appointments', 'cal'], this.can('reports') && ['reports', 'Reports', 'chart'], this.can('admin') && ['audit', 'Audit log', 'log'], this.can('admin') && ['settings', 'Clinic settings', 'gear']].filter(Boolean);
  },
  shell() {
    const m = this.menu(), a = ([r, t, i]) => html`<a href="#/${r}" data-nav="${r}">${icon(i)}<span>${t}</span>${r === 'requests' && html`<em class="count" data-raw hidden></em>`}</a>`;
    const quick = [m[0], m.find(x => x[0] === 'register'), m.find(x => x[0] === 'patients'), m.find(x => x[0] === 'queue'), !this.can('register') && m.find(x => x[0] === 'appointments')].filter(Boolean);
    const short = { register: 'Register', patients: 'Search', queue: 'Consult', dashboard: 'Home', appointments: 'Follow-ups' };
    setHTML($('#app'), html`<a class="skip" href="#/" data-act="skip">Skip to content</a>
      <div class="shell"><aside class="side" id="side"><div class="brand"><img src="${LOGO}" alt="" width="44" height="44"><b id="clinic-name" data-raw>${clinicName()}</b></div>
        <nav aria-label="Main menu">${m.map(a)}</nav>
        <div class="me"><b>${this.user.name}</b><span>${roleName(this.user)}</span><button class="btn small" data-act="website">Official portal</button><button class="btn small" data-act="logout">${icon('out')} Log out</button></div></aside>
      <div class="main-col"><header class="top"><form class="top-search" data-submit="topSearch" role="search"><label class="sr" for="q-top">Search patients</label>${icon('search')}<input id="q-top" type="search" placeholder="Search name, mobile, patient ID or OP number" autocomplete="off"></form>
        ${this.can('register') && html`<a class="btn primary" href="#/register">${icon('plus')} New registration</a>`}${langBtn()}</header>
        <p class="banner bad off-note">No internet. Nothing can be saved until the connection is back.</p>
        <main id="main" tabindex="-1"></main></div></div>
      <nav class="bottom" aria-label="Quick menu">${quick.map(([r, , i]) => a([r, short[r], i]))}<button data-act="toggleMenu">${icon('menu')}<span>More</span></button></nav>`);
    this.badge();
  },
  badge() { $$('.count').forEach(e => { e.textContent = this.newReq || ''; e.hidden = !this.newReq; }); },
  clear() { this._subs.forEach(u => u()); this._subs = []; },
  async route() {
        if (!this.user) return;
    const hash = location.hash || '#/dashboard';
    if (this.dirty && hash !== this._hash) {
      const next = hash; history.replaceState(null, '', this._hash);
      if (!await confirmBox('Leave without saving?', 'What you typed on this page has not been saved.', { ok: 'Leave page', cancel: 'Stay here', danger: true })) return;
      this.dirty = false; location.hash = next; return;
    }
    const [, name, arg] = hash.split('/'), need = { register: 'register', arrive: 'register', consult: 'consult', reports: 'reports', users: 'admin', audit: 'admin', settings: 'admin' }[name];
    this._hash = hash; this.dirty = false; this.clear(); closeModal(); $('#side')?.classList.remove('open');
    const page = this.pages[name] && (!need || this.can(need)) ? name : 'dashboard', main = $('#main');
    const navName = { patient: 'patients', consult: 'queue' }[page] || page;
    $$('[data-nav]').forEach(x => x.dataset.nav === navName ? x.setAttribute('aria-current', 'page') : x.removeAttribute('aria-current'));
    // a fresh container per page, so a slow earlier page cannot draw over this one
    const box = document.createElement('div'); box.className = 'page'; main.replaceChildren(box); scrollTo(0, 0);
    try { await this.pages[page].call(this, box, arg && decodeURIComponent(arg)); } catch (e) { console.error(e); setHTML(box, html`<h1>This page could not be opened</h1><p>${friendlyError(e)}</p>`); }
  }
};

Object.assign(App.actions, {
  async logout() {
    if (this.dirty && !await confirmBox('Log out without saving?', 'What you typed on this page has not been saved.', { ok: 'Log out', danger: true })) return;
    this.dirty = false; await Store.signOut();
  },
  async language() {
    if (this.dirty) return toast('Please save this page before changing the language.', 'warn');
    Lang.set(Lang.now === 'ml' ? 'en' : 'ml');
    if (this.user) { this.shell(); this.route(); } else this.login();
  },
  website() { location.href = '/official'; },
  skip() { $('#main').focus(); },
  toggleMenu() { $('#side').classList.toggle('open'); },
  topSearch(_, b, form) { const q = $('input', form).value.trim(); if (!q) return; $('input', form).value = ''; const h = '#/patients/' + encodeURIComponent(q); location.hash === h ? this.route() : location.hash = h; },
  printTicket: op => PrintActions.printTicket(op), pdfTicket: op => PrintActions.pdfTicket(op), printRx: op => PrintActions.printRx(op), pdfRx: op => PrintActions.pdfRx(op),
  go: h => { location.hash = h; }
});
document.addEventListener('click', e => { const s = $('#side'); if (s?.classList.contains('open') && !e.target.closest('#side,.bottom')) s.classList.remove('open'); });

/* ---------- Small pieces used on several pages ---------- */
const opStub = v => html`<div class="stub ${v.emergency ? 'em' : ''}"><small>Token</small><b>${v.token}</b></div>`;
const visitRow = v => html`<li class="q-row ${v.emergency && v.status !== 'completed' ? 'em' : ''}">${opStub(v)}
  <div class="q-main"><a href="#/patient/${v.patientId}"><b>${v.snap.name}</b></a> <span class="muted">${v.snap.species}${v.snap.breed && ', ' + v.snap.breed}</span>
    <div>${v.complaint}</div><div class="muted">${v.opNo} · ${v.date === ymd() ? fmtTime(v.at) : fmtDT(v.at)} · ${v.snap.owner} · ${v.doctorName || 'No doctor chosen'}</div></div>
  <div class="q-side">${v.emergency && html`<span class="pill em">Emergency</span>`}${pill(v.status)}
    ${App.can('consult') && ['waiting', 'progress'].includes(v.status) && html`<a class="btn primary small" href="#/consult/${v.id}">${v.status === 'progress' ? 'Continue' : 'Start'}<span class="sr"> consultation for ${v.snap.name}</span></a>`}</div></li>`;
const queueSort = l => [...l].sort((a, b) => (b.emergency - a.emergency) || (a.at < b.at ? -1 : 1));
const empty = t => html`<p class="empty">${t}</p>`;

App.pages.dashboard = function (box) {
  const t = ymd(), from = addDays(t, -13);
  setHTML(box, html`<div class="page-head"><h1>Dashboard</h1><p>${['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'][new Date().getDay()]}, ${fmtDate(t)}</p></div>
    <div class="stats" id="d-stats"></div>
    <div class="cols"><section class="card"><header><h2>Waiting now</h2><a href="#/queue">All consultations</a></header><ul class="q" id="d-queue"></ul></section>
      <div><section class="card"><header><h2>Follow-ups today</h2><a href="#/appointments">All appointments</a></header><ul class="q" id="d-appt"></ul></section>
      <section class="card"><header><h2>OP registrations, last 14 days</h2></header><div id="d-chart"></div></section></div></div>
    <section class="card"><header><h2>Recent patient records</h2><a href="#/patients">Search patients</a></header><div id="d-recent"></div></section>`);
  const S = { visits: [], pending: [], appts: [], req: [], totals: {} };
  const draw = () => {
    const today = S.visits.filter(v => v.date === t && v.status !== 'cancelled'), due = S.appts.filter(a => a.date === t), missed = S.appts.filter(a => a.date < t);
    const stat = (n, l, href, cls = '') => html`<a class="stat ${cls}" href="${href}"><b>${n}</b><span>${l}</span></a>`;
    setHTML($('#d-stats', box), html`${stat(today.length, "Today's OP registrations", '#/queue', 'lead')}${stat(S.pending.length, 'Pending consultations', '#/queue', 'wait')}
      ${stat(today.filter(v => v.emergency).length, 'Emergency cases today', '#/queue', 'em')}${stat(due.length, 'Follow-ups today', '#/appointments')}${stat(missed.length, 'Missed appointments', '#/appointments')}
      ${stat(S.totals.patients || 0, 'Registered animal patients', '#/patients')}${stat(S.totals.consults || 0, 'Total consultations', '#/queue')}
      ${App.can('fee') && stat(money(today.filter(v => v.paid).reduce((a, v) => a + (+v.fee || 0), 0)), "Today's revenue received", App.can('reports') ? '#/reports' : '#/queue')}`);
    setHTML($('#d-queue', box), S.pending.length ? queueSort(S.pending).slice(0, 6).map(visitRow) : empty('Nobody is waiting.'));
    setHTML($('#d-appt', box), due.length ? due.sort(by('time')).slice(0, 6).map(apptRow) : empty('No follow-ups are due today.'));
    const days = Array.from({ length: 14 }, (_, i) => addDays(from, i)), n = days.map(d => S.visits.filter(v => v.date === d && v.status !== 'cancelled').length), max = Math.max(...n, 1);
    setHTML($('#d-chart', box), html`<div class="bars" role="img" aria-label="${days.map((d, i) => `${fmtDate(d)}: ${n[i]}`).join(', ')}">${days.map((d, i) => html`<div class="${d === t ? 'now' : ''}" title="${fmtDate(d)}: ${n[i]}"><b>${n[i] || ''}</b><i style="height:${n[i] / max * 100}%"></i><span>${+d.slice(8)}</span></div>`)}</div>`);
    const rec = [...S.visits].sort(by('at', -1)).slice(0, 8);
    setHTML($('#d-recent', box), rec.length ? html`<div class="table-wrap"><table class="tbl"><thead><tr><th>OP number</th><th>Animal</th><th>Owner</th><th>Doctor</th><th>Date and time</th><th>Status</th></tr></thead><tbody>${rec.map(v => html`<tr><td data-l="OP number">${v.opNo}</td><td data-l="Animal"><a href="#/patient/${v.patientId}"><b>${v.snap.name}</b></a> ${v.snap.species}</td><td data-l="Owner">${v.snap.owner}</td><td data-l="Doctor">${v.doctorName}</td><td data-l="Date">${fmtDT(v.at)}</td><td data-l="Status">${pill(v.status)}</td></tr>`)}</tbody></table></div>` : empty('No visits in the last 14 days. New registrations will appear here.'));
  };
  draw();
  this.sub(Store.watch('visits', [['date', '>=', from]], l => { S.visits = l; draw(); }));
  this.sub(Store.watch('visits', [['status', 'in', ['waiting', 'progress']]], l => { S.pending = l; draw(); }));
  this.sub(Store.watch('appointments', [['status', '==', 'scheduled']], l => { S.appts = l; draw(); }));
  this.sub(Store.watchDoc('counters', 'totals', d => { S.totals = d || {}; draw(); }));
};

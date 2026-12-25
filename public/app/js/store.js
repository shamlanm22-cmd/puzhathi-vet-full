/* Data layer: every read and save goes to the clinic server, which checks the officer's permission each time.
   Operations: {t:'set'|'update'|'inc', col, id, data} */
'use strict';
class ServerStore {
  mode = 'live'; csrf = ''; watchers = new Set(); rev = {};
  async call(method, url, body, raw) {
    let r; try { r = await fetch('/api' + url, { method, credentials: 'same-origin', headers: { ...(body ? { 'Content-Type': raw ? 'application/octet-stream' : 'application/json' } : {}), 'X-CSRF-Token': this.csrf }, body: body ? raw ? body : JSON.stringify(body) : undefined }); } catch { throw new Error(Lang.now === 'ml' ? 'ഇന്റർനെറ്റ് ഇല്ല. സേവ് ചെയ്തിട്ടില്ല.' : 'No connection. Nothing was saved.'); }
    const d = await r.json().catch(() => ({})); if (r.ok) return d;
    if (r.status === 401) { try { sessionStorage.setItem('app-hash', location.hash); } catch { } App.dirty = false; location.href = '/official-login?next=app'; return new Promise(() => { }); }
    throw Object.assign(new Error(Lang.now === 'ml' ? d.ml : d.en), { code: d.error });
  }
  async init() { const m = await this.call('GET', '/clinical/me'); this.csrf = m.csrf; this.user = m.user; try { this.rev = await this.call('GET', '/clinical/revisions'); } catch { } setInterval(() => this.poll(), 8000); }
  onAuth(cb) { cb({ uid: this.user.id }); }
  async signOut() { await this.call('POST', '/official/logout', {}); location.href = '/official-login'; }
  async get(col, id) { return (await this.call('POST', '/clinical/get', { col, id })).doc; }
  async query(col, where = [], { order, limit } = {}) { return this.call('POST', '/clinical/query', { col, where, order, limit }); }
  add(col, load, cb, bad) { const w = { col, run: () => load().then(r => this.watchers.has(w) && cb(r)).catch(e => bad ? bad(e) : toast(e.message, 'bad')) }; this.watchers.add(w); w.run(); return () => this.watchers.delete(w); }
  watch(col, where, cb) { return this.add(col, () => this.query(col, where), cb); }
  watchDoc(col, id, cb, bad) { return this.add(col, () => this.get(col, id), cb, bad); }
  async poll() { if (document.hidden) return; try { const n = await this.call('GET', '/clinical/revisions'), ch = Object.keys(n).filter(k => n[k] !== this.rev[k]); this.rev = n; this.refresh(ch); } catch { } }
  refresh(cols) { this.watchers.forEach(w => cols.includes(w.col) && w.run()); }
  async commit(ops, expect) { await this.call('POST', '/clinical/commit', { ops: clean(ops), expect }); try { this.rev = await this.call('GET', '/clinical/revisions'); } catch { } this.refresh([...new Set(ops.map(o => o.col))]); }
  /* New numbers: the server accepts them only if nobody else took them meanwhile */
  async tx(ids, fn) { for (let i = 0; ; i++) { const v = {}; for (const id of ids) v[id] = (await this.get('counters', id))?.n || 0; try { return await this.commit(fn(v), v); } catch (e) { if (e.code !== 'RETRY' || i > 6) throw e; await new Promise(r => setTimeout(r, 100 + Math.random() * 200)); } } }
  async putFile(blob, name) { return this.call('POST', '/clinical/files?name=' + encodeURIComponent(name), blob, true); }
  async fileUrl(ref) { return ref?.doc ? '/api/clinical/files/' + ref.doc : ''; }
}
const friendlyError = e => {
  const c = String(e?.code || '').replace(/^\w+\//, '');
  return ({
    'permission-denied': 'This change was not allowed. The consultation may already be completed, or your role does not permit it.',
    'unauthorized': 'Your role does not permit this file.',
    'invalid-credential': 'The email or password is not correct.', 'wrong-password': 'The email or password is not correct.',
    'user-not-found': 'The email or password is not correct.', 'invalid-email': 'Please enter a valid email address.',
    'too-many-requests': 'Too many attempts. Please wait a few minutes and try again.',
    'network-request-failed': 'No internet connection.', 'unavailable': 'The server could not be reached. Please check the internet.',
    'email-already-in-use': 'That email already has a login.', 'weak-password': 'Please use a password of at least 6 characters.',
    'user-disabled': 'This login has been switched off.', 'resource-exhausted': 'The Firebase usage limit for today has been reached.'
  })[c] || e?.message || 'Something went wrong. Please try again.';
};
/* Copy of the animal's details kept inside every OP record, exactly as on that day */
function snapOf(p) {
  return {
    name: p.name, species: p.species === 'Other' && p.speciesOther ? p.speciesOther : p.species, breed: p.breed || '', sex: p.sex, age: ageText(p.dob),
    weight: p.weight || '', owner: p.owner, address: p.address || '', mobile: p.mobile, allergies: p.allergies || ''
  };
}
/* Word beginnings saved with each patient, so part of a name or number can be searched quickly */
function searchTokens(p) {
  const s = new Set(), pre = (w, min, max) => { for (let i = min; i <= Math.min(w.length, max); i++) s.add(w.slice(0, i)); s.add(w); };
  words(`${p.name} ${p.owner}`).forEach(w => pre(w, 2, 15));
  const id = p.id.toLowerCase(); s.add(id); s.add(id.replace(/^vet-/, '')); s.add(id.replace(/^vet-0*/, ''));
  [p.mobile, p.altMobile].filter(Boolean).forEach(m => { pre(m, 4, 10); s.add(m.slice(-4)); });
  if (p.microchip) pre(p.microchip.toLowerCase().replace(/[^a-z0-9]/g, ''), 4, 20);
  return [...s];
}

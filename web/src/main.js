import gsap from 'gsap';
import ScrollTrigger from 'gsap/ScrollTrigger';
gsap.registerPlugin(ScrollTrigger);

const C = {}, $ = (s, r = document) => r.querySelector(s), $$ = (s, r = document) => [...r.querySelectorAll(s)];
const calm = matchMedia('(prefers-reduced-motion: reduce)').matches, fine = matchMedia('(hover: hover) and (pointer: fine)').matches;
const digits = s => String(s || '').replace(/\D/g, '');

/* ---------- Clinic details ---------- */
const cfgAll = $$('[data-cfg]');
function details() {
  cfgAll.forEach(e => {
    const k = e.dataset.cfg, v = String(C[k] || '').trim(); e.classList.remove('todo');
    if ('optional' in e.dataset) e.hidden = !v;
    if (v) { if (e.dataset.en) { e.dataset.en0 = e.dataset.en; e.removeAttribute('data-en'); } e.textContent = k === 'whatsapp' ? digits(v).slice(-10) : v; e.classList.remove('muted'); }
    else if (!('optional' in e.dataset) && !['address', 'doctorName'].includes(k)) e.classList.add('todo');
  });
  if (C.phone) $$('[data-tel]').forEach(a => { a.href = 'tel:' + C.phone.replace(/[^\d+]/g, ''); });
  if (C.whatsapp) $$('[data-wa]').forEach(a => { a.href = 'https://wa.me/' + waNum(); a.target = '_blank'; a.rel = 'noopener'; });
  if (C.email) $$('[data-mail]').forEach(a => { a.href = 'mailto:' + C.email; });
  $('#route').href = 'https://www.google.com/maps/dir/?api=1&destination=' + place(); if (mapOn) showMap();
}
const waNum = () => { const d = digits(C.whatsapp); return d.length === 10 ? '91' + d : d; };
const place = () => encodeURIComponent(C.mapQuery || 'Puzhathi, Kannur, Kerala, India');
/* The map loads by itself when the visitor reaches it */
let mapOn = false;
function showMap() {
  mapOn = true; const m = $('#map'), src = `https://www.google.com/maps?q=${place()}&z=15&output=embed`; if (!navigator.onLine || $('iframe', m)?.src === src) return; $('iframe', m)?.remove();
  const f = document.createElement('iframe'); f.src = src; f.title = 'Google Map: Puzhathi, Kannur'; f.allowFullscreen = true; f.referrerPolicy = 'no-referrer-when-downgrade'; m.append(f);
}
new IntersectionObserver((e, o) => { if (e[0].isIntersecting) { o.disconnect(); showMap(); } }, { rootMargin: '500px' }).observe($('#map'));
addEventListener('online', () => mapOn && showMap());
$('#yr').textContent = new Date().getFullYear();
details();
fetch('/api/site').then(r => r.ok ? r.json() : null).then(d => { if (!d) return; for (const k in d.profile) if (d.profile[k]) C[k] = d.profile[k]; const b = d.booking, c = x => { const [h, m] = x.split(':'); return `${h % 12 || 12}:${m} ${h < 12 ? 'AM' : 'PM'}`; }; C.hours ||= b.open ? `${c(b.openTime)} – ${c(b.closeTime)}` : ''; const st = $('#bk-state'); st.dataset.en = b.open ? 'Online booking is open.' : b.messageEn || 'Online booking is closed at present. Please call the clinic.'; st.dataset.ml = b.open ? 'ഓൺലൈൻ ബുക്കിങ് ലഭ്യമാണ്.' : b.messageMl || 'ഓൺലൈൻ ബുക്കിങ് ഇപ്പോൾ ലഭ്യമല്ല. ക്ലിനിക്കിലേക്ക് വിളിക്കുക.'; details(); setLang(lang); }).catch(() => { });

/* ---------- Malayalam and English ---------- */
const VACC = {
  dog: [['പേവിഷബാധ', 'Rabies', 'മനുഷ്യരിലേക്കും പകരും; ഒഴിവാക്കരുത്', 'Spreads to people; never skip it'], ['ഡിസ്റ്റെമ്പർ', 'Distemper', 'ശ്വാസകോശത്തെയും നാഡികളെയും ബാധിക്കും', 'Attacks the lungs and nerves'], ['പാർവോ വൈറസ്', 'Parvovirus', 'നായ്ക്കുട്ടികളിൽ കടുത്ത വയറിളക്കം', 'Severe diarrhoea in puppies'], ['ഹെപ്പറ്റൈറ്റിസ്', 'Hepatitis', 'കരളിനെ ബാധിക്കുന്ന വൈറസ്', 'A virus that harms the liver'], ['എലിപ്പനി', 'Leptospirosis', 'മഴക്കാലത്ത് വെള്ളത്തിലൂടെ; മനുഷ്യർക്കും വരാം', 'Through water in the rains; people can catch it']],
  cat: [['പേവിഷബാധ', 'Rabies', 'മനുഷ്യരിലേക്കും പകരും; ഒഴിവാക്കരുത്', 'Spreads to people; never skip it'], ['പാൻലൂക്കോപീനിയ', 'Panleukopenia', 'പൂച്ചക്കുട്ടികളിൽ മാരകം', 'Often deadly in kittens'], ['റൈനോട്രക്കിയൈറ്റിസ്', 'Rhinotracheitis', 'തുമ്മൽ, കണ്ണിൽ നിന്ന് നീരൊഴുക്ക്', 'Sneezing and runny eyes'], ['കാലിസി വൈറസ്', 'Calicivirus', 'വായിൽ വ്രണങ്ങൾ', 'Sores in the mouth']],
  cow: [['കുളമ്പുരോഗം', 'Foot-and-mouth disease', 'വായിലും കുളമ്പിലും കുമിളകൾ, പാൽ കുറയും', 'Blisters in mouth and feet, milk drops'], ['കുരലടപ്പൻ', 'Haemorrhagic septicaemia', 'പെട്ടെന്നുള്ള പനി, തൊണ്ടവീക്കം', 'Sudden fever and swollen throat'], ['കരിങ്കുരു', 'Black quarter', 'പേശികളിൽ വീക്കവും മുടന്തും', 'Swollen muscles and lameness'], ['ബ്രൂസെല്ലോസിസ്', 'Brucellosis', 'പെൺകിടാക്കൾക്ക്; ഗർഭമലസൽ തടയാൻ', 'For female calves; prevents abortion']],
  goat: [['ആട് വസന്ത', 'PPR', 'പനി, മൂക്കൊലിപ്പ്, വയറിളക്കം', 'Fever, runny nose, diarrhoea'], ['എന്ററോടോക്സീമിയ', 'Enterotoxaemia', 'തീറ്റമാറ്റത്തിനു ശേഷം പെട്ടെന്നുള്ള മരണം', 'Sudden death after a change of feed'], ['കുളമ്പുരോഗം', 'Foot-and-mouth disease', 'വായിലും കുളമ്പിലും കുമിളകൾ', 'Blisters in mouth and feet'], ['ആട് പോക്സ്', 'Goat pox', 'തൊലിയിൽ കുരുക്കൾ, പനി', 'Skin bumps and fever']]
};
let lang = 'ml', species = 'dog'; try { lang = localStorage.getItem('vet-lang') === 'en' ? 'en' : 'ml'; } catch { }
$$('[data-en]').forEach(e => { e.dataset.ml ??= e.textContent; }); $$('[data-alt-en]').forEach(e => { e.dataset.altMl = e.alt; });
function drawVacc() {
  $('#v-list').replaceChildren(...VACC[species].map(([m, e, md, ed]) => { const li = document.createElement('li'), b = document.createElement('b'), s = document.createElement('span'); b.textContent = lang === 'ml' ? m : e; if (lang === 'ml') { const i = document.createElement('i'); i.lang = 'en'; i.textContent = e; b.append(' ', i); } s.textContent = lang === 'ml' ? md : ed; li.append(b, s); return li; }));
}
function setLang(l) {
  lang = l; document.documentElement.lang = l; try { localStorage.setItem('vet-lang', l); } catch { }
  $$('[data-en]').forEach(e => { e.textContent = l === 'en' ? e.dataset.en : e.dataset.ml; }); $$('[data-alt-en]').forEach(e => { e.alt = l === 'en' ? e.dataset.altEn : e.dataset.altMl; });
  const b = $('#lang'); b.textContent = l === 'ml' ? 'English' : 'മലയാളം'; b.lang = l === 'ml' ? 'en' : 'ml';
  drawVacc(); ScrollTrigger.refresh();
}
$('#lang').addEventListener('click', () => setLang(lang === 'ml' ? 'en' : 'ml'));

/* ---------- Menu ---------- */
const burger = $('#burger'), menu = open => { document.body.classList.toggle('menu', open); burger.setAttribute('aria-expanded', open); };
burger.addEventListener('click', () => menu(!document.body.classList.contains('menu')));
$('#menu').addEventListener('click', e => { if (e.target.closest('a')) menu(false); });
addEventListener('keydown', e => { if (e.key === 'Escape' && document.body.classList.contains('menu')) { menu(false); burger.focus(); } });
addEventListener('scroll', () => $('#nav').classList.toggle('on', scrollY > 30), { passive: true });
const spy = new IntersectionObserver(es => es.forEach(e => { if (e.isIntersecting) $$('#menu a').forEach(a => a.toggleAttribute('aria-current', a.hash === '#' + e.target.id)); }), { rootMargin: '-45% 0px -50% 0px' });
['home', 'about', 'services', 'booking', 'records', 'contact'].forEach(i => spy.observe($('#' + i)));

/* ---------- Vaccine guide ---------- */
const tabs = $$('.tabs [role=tab]');
const pick = (t, focus) => { species = t.dataset.v; tabs.forEach(x => { x.setAttribute('aria-selected', x === t); x.tabIndex = x === t ? 0 : -1; }); $('#vp').setAttribute('aria-labelledby', t.id); $('#v-img').src = `/assets/${species}.webp`; drawVacc(); if (focus) t.focus(); if (!calm) gsap.fromTo('#v-list li, #v-img', { opacity: 0, y: 14 }, { opacity: 1, y: 0, duration: .5, stagger: .05, ease: 'power2.out' }); };
tabs.forEach((t, i) => { t.addEventListener('click', () => pick(t)); t.addEventListener('keydown', e => { const d = { ArrowRight: 1, ArrowLeft: -1 }[e.key]; if (d) { e.preventDefault(); pick(tabs[(i + d + tabs.length) % tabs.length], true); } }); });

$('#t-yr').textContent = new Date().getFullYear();

/* ---------- Heartbeat monitor ---------- */
const hero = { api: null, on: true, key: 'dog' }, KEYS = ['dog', 'cat', 'cow', 'goat'];
const ecg = $('#ecg'), g = ecg.getContext('2d'); let bpm = 95, phase = 0, pw = 0, ph = 0;
const wave = p => { const b = (c, w, h) => h * Math.exp(-(((p - c) / w) ** 2)); return b(.18, .028, .13) + b(.27, .010, -.14) + b(.30, .012, 1) + b(.335, .012, -.30) + b(.56, .050, .24); };
const sizeE = () => { const r = Math.min(devicePixelRatio || 1, 2); pw = ecg.clientWidth; ph = ecg.clientHeight; ecg.width = pw * r; ecg.height = ph * r; g.setTransform(r, 0, 0, r, 0, 0); }; sizeE();
function drawE(dt) {
  phase += dt * bpm / 60; g.clearRect(0, 0, pw, ph); const beat = 250, head = pw * .86, mid = ph * .72, amp = ph * .60;
  const gr = g.createLinearGradient(0, 0, head, 0); gr.addColorStop(0, 'rgba(0,217,255,0)'); gr.addColorStop(.35, 'rgba(0,217,255,.65)'); gr.addColorStop(1, '#00E676');
  g.beginPath(); let y = 0; for (let x = 0; x <= head; x += 2) { const q = phase - (head - x) / beat, p = q - Math.floor(q); y = mid - wave(p) * amp; x ? g.lineTo(x, y) : g.moveTo(x, y); }
  g.lineJoin = 'round'; g.strokeStyle = gr; for (const [w, a] of [[9, .10], [4.5, .20], [1.8, 1]]) { g.lineWidth = w; g.globalAlpha = a; g.stroke(); }
  g.globalAlpha = 1; const d = g.createRadialGradient(head, y, 0, head, y, 15); d.addColorStop(0, '#fff'); d.addColorStop(.22, '#5dffb0'); d.addColorStop(1, 'rgba(0,230,118,0)'); g.fillStyle = d; g.fillRect(head - 15, y - 15, 30, 30);
  return wave(phase - Math.floor(phase));
}
$$('#beats button').forEach((b, i) => b.addEventListener('click', () => { $$('#beats button').forEach(x => x.setAttribute('aria-pressed', x === b)); hero.key = KEYS[i]; gsap.to({ v: bpm }, { v: (+b.dataset.lo + +b.dataset.hi) / 2, duration: .8, onUpdate() { bpm = this.targets()[0].v; } }); }));

/* ---------- Hero 3D: loads after the page is ready ---------- */
const canvas = $('#scene'), small = innerWidth < 820 || (navigator.hardwareConcurrency || 8) <= 4;
const glOK = () => { try { return !!document.createElement('canvas').getContext('webgl2') && 'DecompressionStream' in window; } catch { return false; } };
const drop = () => { hero.api?.gl.dispose(); hero.api = null; document.body.classList.remove('on3d'); };
async function startHero() {
  if (calm || navigator.connection?.saveData || !glOK()) return;
  await new Promise((ok, no) => { const s = document.createElement('script'); s.src = '/assets/scene.js'; s.onload = ok; s.onerror = no; document.head.append(s); });
  const h = await window.HERO.createHero(canvas, { quality: small ? .42 : 1 });
  h.setDpr(Math.min(devicePixelRatio || 1, small ? 1.5 : 1.75)); hero.api = h; hero.t0 = performance.now(); h.frame(0, .016); document.body.classList.add('on3d');
  canvas.addEventListener('webglcontextlost', e => { e.preventDefault(); drop(); });
  gsap.to(h.view, { intro: 1, duration: 2.4, ease: 'power2.out' });
}
let last = performance.now(), slow = 0, count = 0, level = 0;
function loop(now) {
  requestAnimationFrame(loop); const raw = (now - last) / 1000, dt = Math.min(raw, .05); last = now; if (!hero.on || document.hidden) return;
  const b = drawE(dt), h = hero.api; if (!h) return;
  h.frame((now - hero.t0) / 1000, dt, hero.key, b);
  // keeps the page smooth: lowers detail step by step on slower devices
  if (now - hero.t0 > 1500 && raw < 3 && !window.KEEP3D) { slow += raw; if (++count >= 45 || (count > 4 && slow > 2.5)) { const avg = slow / count; slow = count = 0; if (avg > .15) return drop(); if (avg > .026) { level++; if (level === 1) h.setDpr(Math.min(h.dpr, 1.1)); else if (level === 2) h.fur(.6); else if (level === 3) { h.setDpr(.8); h.fur(.4); } else if (avg > .05) drop(); } } }
}
new IntersectionObserver(e => { hero.on = e[0].isIntersecting; last = performance.now(); }).observe($('#home'));
let rs; addEventListener('resize', () => { clearTimeout(rs); rs = setTimeout(() => { sizeE(); hero.api?.resize(); if (calm) drawE(0); }, 120); });
if (calm) { phase = 2.6; drawE(0); } else requestAnimationFrame(loop);
const glow = $('.glow');
if (fine && !calm) addEventListener('pointermove', e => {
  glow.style.transform = `translate(${e.clientX}px,${e.clientY}px)`; glow.style.opacity = 1; hero.api?.pointer(e.clientX / innerWidth * 2 - 1, 1 - e.clientY / innerHeight * 2);
  const c = e.target.closest?.('.card,.panel'); if (c) { const r = c.getBoundingClientRect(); c.style.setProperty('--x', e.clientX - r.left + 'px'); c.style.setProperty('--y', e.clientY - r.top + 'px'); if (c.classList.contains('card')) { c.style.setProperty('--rx', ((.5 - (e.clientY - r.top) / r.height) * 7).toFixed(2) + 'deg'); c.style.setProperty('--ry', (((e.clientX - r.left) / r.width - .5) * 7).toFixed(2) + 'deg'); } }
}, { passive: true });
const idle = window.requestIdleCallback || (f => setTimeout(f, 200)), go = () => idle(() => startHero().catch(e => { console.warn('3D scene unavailable, showing the picture instead.', e); drop(); }));
document.readyState === 'complete' ? go() : addEventListener('load', go);

/* ---------- Scroll movement ---------- */
const PAW = '<svg viewBox="0 0 48 48"><ellipse cx="11" cy="22" rx="4" ry="5.500"/><ellipse cx="19" cy="12" rx="4" ry="6"/><ellipse cx="30" cy="12" rx="4" ry="6"/><ellipse cx="38" cy="22" rx="4" ry="5.500"/><path d="M24.500 22c-7 0-12 7-12 12.500 0 3.500 2.700 5 5.700 5 2.400 0 4-1 6.300-1s3.900 1 6.300 1c3 0 5.700-1.500 5.700-5 0-5.500-5-12.500-12-12.500z"/></svg>';
$$('.trail').forEach((t, k) => { const n = innerWidth < 700 ? 7 : 13; for (let i = 0; i < n; i++) { const p = document.createElement('i'); p.innerHTML = PAW; const x = (i + .5) / n; p.style.cssText = `left:${(k % 2 ? 1 - x : x) * 100}%;top:${42 + Math.sin(x * 5 + k) * 24 + (i % 2 ? 13 : -13)}%;rotate:${(k % 2 ? -90 : 90) + Math.cos(x * 5 + k) * 22 * (k % 2 ? -1 : 1)}deg`; t.append(p); } });
if (!calm) {
  gsap.from('.hero-copy > *', { opacity: 0, y: 26, duration: 1, stagger: .09, ease: 'power3.out', delay: .1 });
  ScrollTrigger.create({ trigger: '#home', start: 'top top', end: 'bottom top', onUpdate: s => { if (hero.api) hero.api.view.scroll = s.progress; } });
  $$('main h2, main .lead, .ways > div, .panel, .ticket, .doctor, .emer, .bring li, .care li, .signs li, .map, .roles li, .check, .info > div, .warn').forEach(e => gsap.from(e, { opacity: 0, y: 34, duration: .9, ease: 'power3.out', scrollTrigger: { trigger: e, start: 'top 88%', once: true } }));
  ScrollTrigger.batch('.card', { start: 'top 90%', once: true, onEnter: b => gsap.fromTo(b, { opacity: 0, y: 50 }, { opacity: 1, y: 0, duration: .9, stagger: .08, ease: 'power3.out', clearProps: 'transform,opacity' }) }); gsap.set('.card', { opacity: 0 });
  gsap.fromTo('.portrait', { y: 70, scale: .94 }, { y: -50, scale: 1, ease: 'none', scrollTrigger: { trigger: '#about', start: 'top bottom', end: 'bottom top', scrub: .6 } });
  gsap.fromTo('.live img', { scale: 1.14, yPercent: 5 }, { scale: 1, yPercent: -3, ease: 'none', scrollTrigger: { trigger: '.live', start: 'top bottom', end: 'bottom top', scrub: .6 } });
  $$('.trail').forEach(t => gsap.fromTo($$('i', t), { opacity: 0, scale: .4 }, { opacity: 1, scale: 1, stagger: .5, ease: 'back.out(2)', scrollTrigger: { trigger: t, start: 'top 85%', end: 'bottom 45%', scrub: .5 } }));
  gsap.fromTo('.line', { '--fill': 0 }, { '--fill': 1, ease: 'none', scrollTrigger: { trigger: '.line', start: 'top 75%', end: 'bottom 55%', scrub: .4 } });
}
setLang(lang); document.fonts?.ready.then(() => ScrollTrigger.refresh());
if ('serviceWorker' in navigator && isSecureContext ) navigator.serviceWorker.register('/sw.js').catch(() => { });

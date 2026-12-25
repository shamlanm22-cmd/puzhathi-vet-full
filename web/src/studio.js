import { Animal, CAST, THREE, loadModels } from './scene.js';
import { createHero } from './hero.js';
window.shot = async (keys, yaw = 0, z = 2.4, y = -.25) => {
  await loadModels(); const c = document.querySelector('canvas'), r = new THREE.WebGLRenderer({ canvas: c, antialias: true, preserveDrawingBuffer: true }); r.setSize(innerWidth, innerHeight, false); r.setClearColor(0); r.outputColorSpace = THREE.LinearSRGBColorSpace;
  const s = new THREE.Scene(), cam = new THREE.PerspectiveCamera(32, innerWidth / innerHeight, .1, 50); cam.position.set(0, y, z * keys.length * .72 + 1); cam.lookAt(0, y, 0);
  keys.forEach((k, i) => { const a = new Animal(k, CAST[k]); a.group.position.x = (i - (keys.length - 1) / 2) * 1.35; a.group.rotation.y = yaw; a.nextBlink = 99; a.update(1, .5, 0, 0); s.add(a.group); });
  r.render(s, cam); return r.getContext().getError();
};
window.hero = async () => { const h = await createHero(document.querySelector('canvas'), { still: true }); h.resize(); h.cast.forEach(a => { a.nextBlink = 99; }); h.frame(2, .5); return h.gl.getContext().getError(); };
window.pair = async duo => { // cow and goat for the livestock section
  await loadModels(); const c = document.querySelector('canvas'), r = new THREE.WebGLRenderer({ canvas: c, antialias: true, preserveDrawingBuffer: true }); r.setSize(innerWidth, innerHeight, false); r.setPixelRatio(devicePixelRatio); r.setClearColor(0); r.outputColorSpace = THREE.LinearSRGBColorSpace;
  const s = new THREE.Scene(), cam = new THREE.PerspectiveCamera(30, innerWidth / innerHeight, .1, 50); const [X, Z] = duo ? [0, 3.1] : [.98, 4.75]; cam.position.set(X, -.2, Z); cam.lookAt(X, -.2, 0);
  for (const [k, x, y, z, sc, yaw] of duo ? [['dog', -.27, .06, -.25, 1, .16], ['cat', .50, -.30, .35, .80, -.34]] : [['cow', -.45, .1, -.3, 1.25, .42], ['goat', .62, -.28, .5, .92, -.30]]) { const a = new Animal(k, { ...CAST[k], fur: CAST[k].fur * 1.5 | 0 }); a.group.position.set(x, y, z); a.group.scale.setScalar(sc); a.group.rotation.y = yaw; a.nextBlink = 99; a.update(1, .5, 0, 0); s.add(a.group); }
  r.render(s, cam); return 0;
};

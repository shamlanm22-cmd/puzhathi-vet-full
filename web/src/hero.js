/* Composes the hero: animals, medical cross, particles and energy waves */
import { Animal, CAST, THREE, loadModels } from './scene.js';

const PLACE = { // x, y, z, scale, turn, tilt
  cow: [.62, .34, -1.25, 1.42, -.30, .04], goat: [-.86, .22, -.75, 1.10, .34, .03], dog: [-.22, -.26, .25, 1.0, .10, -.02], cat: [.80, -.46, .55, .84, -.26, -.03]
};
const wait = () => new Promise(r => setTimeout(r, 0));

export async function createHero(canvas, { quality = 1, still = false } = {}) {
  const gl = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: false, powerPreference: 'high-performance', preserveDrawingBuffer: still });
  gl.outputColorSpace = THREE.LinearSRGBColorSpace; gl.setClearColor(0x000000, 1);
  const scene = new THREE.Scene(), cam = new THREE.PerspectiveCamera(30, 1, .1, 40), stage = new THREE.Group(); scene.add(stage);
  await loadModels();
  const cast = [];
  for (const k of ['cow', 'goat', 'dog', 'cat']) {
    const c = CAST[k], a = new Animal(k, { ...c, fur: Math.round(c.fur * quality), width: c.width ? c.width / Math.pow(quality, .55) : 1 / Math.pow(quality, .55) }), p = PLACE[k];
    a.group.position.set(p[0], p[1], p[2]); a.group.scale.setScalar(p[3]); a.group.rotation.y = p[4]; a.rest = [p[5], p[4] * .35, 0]; a.u.uHead.value.set(p[5], p[4] * .35, 0); stage.add(a.group); cast.push(a); if (!still) await wait();
  }
  // light and energy waves behind the animals
  const back = new THREE.ShaderMaterial({
    depthWrite: false, uniforms: { t: { value: 0 }, m: { value: new THREE.Vector2() }, a: { value: 1 } },
    vertexShader: 'varying vec2 p; void main(){ p=position.xy; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.); }',
    fragmentShader: `varying vec2 p; uniform float t,a; uniform vec2 m;
      float h(vec2 q){ return fract(sin(dot(q,vec2(12.9898,78.233)))*43758.5453); }
      void main(){ vec2 q=p-m*vec2(.25,.15); vec3 c=vec3(0.);
        c+=vec3(0.,.46,.20)*exp(-dot((q-vec2(.9,.35))*vec2(.62,.85),(q-vec2(.9,.35))*vec2(.62,.85))*1.35)*.34;
        c+=vec3(0.,.30,.46)*exp(-dot((q-vec2(-1.35,.1))*vec2(.7,.8),(q-vec2(-1.35,.1))*vec2(.7,.8))*1.5)*.30;
        for(int i=0;i<7;i++){ float f=float(i), y=-.55+f*.085+sin(p.x*(.9+f*.07)+t*(.35+f*.03)+f*.8)*.24+sin(p.x*2.1-t*.5+f)*.06;
          float d=abs(p.y-y), e=smoothstep(4.6,1.2,abs(p.x)); c+=mix(vec3(0.,1.,.45),vec3(0.,.8,1.),f/6.)*(.0035/(d+.006)+.010*exp(-d*9.))*e*(.55-.05*f); }
        c+=(h(p*91.+t)-.5)*.012; gl_FragColor=vec4(pow(max(c,0.),vec3(.78))*a,1.); }`
  });
  const wall = new THREE.Mesh(new THREE.PlaneGeometry(16, 9), back); wall.position.z = -3; stage.add(wall);
  // glass medical crosses
  const S = new THREE.Shape(), w = .16, l = .5, r = .055, pts = [[w, l], [w, w], [l, w], [l, -w], [w, -w], [w, -l], [-w, -l], [-w, -w], [-l, -w], [-l, w], [-w, w], [-w, l]];
  pts.forEach((p, i) => { const n = pts[(i + 1) % 12], pr = pts[(i + 11) % 12], v = (a, b) => { const d = Math.hypot(b[0] - a[0], b[1] - a[1]); return [a[0] + (b[0] - a[0]) / d * r, a[1] + (b[1] - a[1]) / d * r]; }, A = v(p, pr), B = v(p, n); i ? S.lineTo(...A) : S.moveTo(...A); S.quadraticCurveTo(...p, ...B); });
  const cg = new THREE.ExtrudeGeometry(S, { depth: .13, bevelEnabled: true, bevelSize: .022, bevelThickness: .022, bevelSegments: 4, curveSegments: 6 }); cg.center();
  const glass = new THREE.ShaderMaterial({ transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending, vertexShader: 'varying vec3 n,v; void main(){ n=normalize(normalMatrix*normal); vec4 q=modelViewMatrix*vec4(position,1.); v=-q.xyz; gl_Position=projectionMatrix*q; }', fragmentShader: 'varying vec3 n,v; void main(){ float f=1.-abs(dot(normalize(n),normalize(v))); vec3 c=mix(vec3(0.,1.,.45),vec3(0.,.85,1.),n.x*.5+.5); gl_FragColor=vec4(c*(.10+pow(f,2.2)*1.25),1.); }' });
  const crosses = [[-.10, 1.06, -.9, .62, 1], [1.95, .62, -.3, .20, -1.4], [-1.72, -.12, .4, .15, 1.8]].map(([x, y, z, s, v]) => { const m = new THREE.Mesh(cg, glass); m.position.set(x, y, z); m.scale.setScalar(s); m.userData = { y, v }; stage.add(m); return m; });
  // floating particles: soft dots and tiny crosses
  const N = 240, pg = new THREE.BufferGeometry(), pp = new Float32Array(N * 3), ps = new Float32Array(N); for (let i = 0; i < N; i++) { pp[i * 3] = (Math.random() - .5) * 7.5; pp[i * 3 + 1] = Math.random() * 3.6; pp[i * 3 + 2] = -2.4 + Math.random() * 4.2; ps[i] = Math.random(); }
  pg.setAttribute('position', new THREE.BufferAttribute(pp, 3)); pg.setAttribute('s', new THREE.BufferAttribute(ps, 1));
  const pm = new THREE.ShaderMaterial({ transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, uniforms: { t: { value: 0 }, d: { value: 1 } }, vertexShader: 'attribute float s; uniform float t,d; varying float o,k; void main(){ vec3 p=position; p.y=mod(p.y+t*(.05+s*.08),3.6)-1.7; p.x+=sin(t*.4+s*40.)*.12; o=smoothstep(-1.7,-1.,p.y)*smoothstep(1.9,1.1,p.y)*(.35+.65*abs(sin(t*.8+s*30.))); k=step(.72,s); vec4 q=modelViewMatrix*vec4(p,1.); gl_PointSize=d*(k>.5?34.:15.)*(.5+fract(s*7.))/-q.z*1.9; gl_Position=projectionMatrix*q; }', fragmentShader: 'varying float o,k; void main(){ vec2 q=gl_PointCoord-.5; float a=k>.5?(step(abs(q.x),.09)*step(abs(q.y),.32)+step(abs(q.y),.09)*step(abs(q.x),.32))*.6:pow(max(0.,1.-length(q)*2.),2.6); if(a<.01)discard; gl_FragColor=vec4(mix(vec3(0.,1.,.5),vec3(0.,.85,1.),k)*min(a,1.)*o,1.); }' });
  const dust = new THREE.Points(pg, pm); dust.frustumCulled = false; stage.add(dust);

  let W = 0, H = 0, dpr = 1, portrait = false; const p = { x: 0, y: 0, sx: 0, sy: 0 }, view = { scroll: 0, intro: still ? 1 : 0 };
  const resize = () => {
    W = canvas.clientWidth; H = canvas.clientHeight; if (!W || !H) return; portrait = W / H < .95; const mid = !portrait && W / H < 1.45;
    gl.setPixelRatio(dpr); gl.setSize(W, H, false); cam.aspect = W / H; pm.uniforms.d.value = dpr * H / 900;
    crosses[0].userData.y = portrait ? .86 : 1.06; crosses[0].scale.setScalar(portrait ? .4 : .62);
    cam.fov = portrait ? 34 : 30; cam.userData.z = portrait ? Math.max(5.6, 3.95 / (W / H)) : mid ? 6.9 : 5.75;
    cam.setViewOffset(W, H, portrait ? 0 : -W * (mid ? .235 : .225), portrait ? -H * .272 : -H * .015, W, H); cam.updateProjectionMatrix();
  };
  const frame = (t, dt, key, beat = 0) => {
    p.sx += (p.x - p.sx) * Math.min(1, dt * 4); p.sy += (p.y - p.sy) * Math.min(1, dt * 4);
    cast.forEach((a, i) => { a.update(t + i * 3, dt, p.x, p.y); a.lift = (a.lift || 0) + ((a.key === key ? 1 : 0) - (a.lift || 0)) * Math.min(1, dt * 5); a.u.uPower.value = view.intro * (1 - view.scroll * .75) * (.92 + a.lift * (.13 + Math.max(0, beat) * .16)); });
    cam.position.set(p.sx * .22, .02 + p.sy * .10 + view.scroll * .5, cam.userData.z + (1 - view.intro) * .9 + view.scroll * 1.1); cam.lookAt(0, -.02 + view.scroll * .2, 0);
    crosses.forEach(c => { c.rotation.y = t * .55 * c.userData.v; c.rotation.z = Math.sin(t * .4) * .08; c.position.y = c.userData.y + Math.sin(t * .8 + c.userData.v) * .045; });
    back.uniforms.t.value = pm.uniforms.t.value = t; back.uniforms.m.value.set(p.sx, p.sy); back.uniforms.a.value = view.intro * (1 - view.scroll);
    gl.render(scene, cam);
  };
  return {
    gl, view, resize, frame, pointer(x, y) { p.x = x; p.y = y; }, setDpr(v) { dpr = v; resize(); }, get dpr() { return dpr; },
    fur(f) { cast.forEach(a => { a.fur.instanceCount = Math.round(a.furMax * f); }); }, cast, stage, cam, scene
  };
}

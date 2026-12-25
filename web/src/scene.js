/* The living hero: four sculpted animals with real strand fur, lit in emerald and cyan. */
import * as THREE from 'three';
import { META, DATA } from './models.js';

let RAW = null;
export async function loadModels() {
  const z = Uint8Array.from(atob(DATA), c => c.charCodeAt(0)), b = new Uint8Array(await new Response(new Blob([z]).stream().pipeThrough(new DecompressionStream('gzip'))).arrayBuffer());
  RAW = {}; let o = 0;
  for (const k in META) { const { n, t } = META[k]; RAW[k] = b.subarray(o, o += n * 6 + n * 9 + t * 6); }
}
const LID = { dog: -.95, cat: -.95, cow: -.95, goat: -.95 };
const LIGHT = /* glsl */`
  const vec3 KEY = vec3(-.42,.62,.66), RIM = vec3(.86,.38,-.34), CYA = vec3(-.90,.30,-.32);
  uniform float uPower;
  vec3 toSRGB(vec3 c){ c = c*(2.51*c+.03)/(c*(2.43*c+.59)+.14); return pow(clamp(c,0.,1.), vec3(1./2.2)); }
  vec3 lit(vec3 alb, vec3 n, vec3 v, float ao, float glossy){
    float fr = pow(1.-max(dot(n,v),0.), 2.6);
    float k = max(dot(n,normalize(KEY))*.86+.14, 0.); k *= k;
    float r = smoothstep(.06,.95,dot(n,normalize(RIM))), c = smoothstep(-.1,.95,dot(n,normalize(CYA)));
    vec3 h = normalize(normalize(KEY)+v);
    vec3 col = alb*(vec3(1.,.90,.78)*k*1.75 + vec3(.035,.07,.075)*(.6+.4*n.y));
    col += alb*(vec3(.04,1.,.42)*r*r*3.0 + vec3(.0,.62,1.)*c*c*2.6);
    col += vec3(.0,1.,.45)*fr*r*.85 + vec3(.0,.7,1.)*fr*c*.6;
    col += glossy*pow(max(dot(n,h),0.),42.)*vec3(1.1) + glossy*fr*.18*vec3(.4,1.,.8);
    return col*ao*uPower;
  }`;
const HEAD = /* glsl */`
  uniform vec3 uHead; uniform float uBreath; uniform vec3 uPivot;
  mat3 rotH(float w){ vec3 a = uHead*w; float cx=cos(a.x),sx=sin(a.x),cy=cos(a.y),sy=sin(a.y),cz=cos(a.z),sz=sin(a.z);
    return mat3(cy,0.,-sy, 0.,1.,0., sy,0.,cy)*mat3(1.,0.,0., 0.,cx,sx, 0.,-sx,cx)*mat3(cz,sz,0., -sz,cz,0., 0.,0.,1.); }
  float headW(float y){ return smoothstep(-.78,-.22,y); }
  vec3 move(vec3 p, float w){ p += normalize(vec3(p.x,.0,p.z+.2))*uBreath*(1.-w)*smoothstep(-1.5,-.7,p.y); return uPivot + rotH(w)*(p-uPivot); }
  float floorFade(float y){ return smoothstep(FLOOR,FLOOR+.62,y); }`;

function decode(key) {
  const m = META[key], b = RAW[key], n = m.n, T = m.t; let o = 0;
  const p16 = c => { const r = new Uint16Array(c); let v = 0; for (let i = 0; i < c; i++) r[i] = v = (v + b[o + i] + (b[o + c + i] << 8)) & 65535; o += c * 2; return r; };
  const p8 = c => { const r = new Uint8Array(c); let v = 0; for (let i = 0; i < c; i++) r[i] = v = (v + b[o + i]) & 255; o += c; return r; };
  const q = [p16(n), p16(n), p16(n)], a = Array.from({ length: 9 }, () => p8(n)), x = [p16(T), p16(T), p16(T)];
  const pos = new Float32Array(n * 3), nor = new Float32Array(n * 3), col = new Float32Array(n * 3), ext = new Float32Array(n * 3), idx = new Uint16Array(T * 3);
  for (let i = 0; i < n; i++) for (let k = 0; k < 3; k++) {
    pos[i * 3 + k] = m.lo[k] + q[k][i] / 65535 * (m.hi[k] - m.lo[k]); nor[i * 3 + k] = (a[k][i] << 24 >> 24) / 127;
    col[i * 3 + k] = Math.pow(a[3 + k][i] / 255, 2.2); ext[i * 3 + k] = a[6 + k][i] / 255;
  }
  for (let i = 0; i < T; i++) for (let k = 0; k < 3; k++) idx[i * 3 + k] = x[k][i];
  return { pos, nor, col, ext, idx };
}
/* Grows hair on the mesh: each strand knows its root, direction, colour and length */
function growFur(d, count, nose, floor) {
  const { pos, nor, col, ext, idx } = d, T = idx.length / 3, cdf = new Float32Array(T); let sum = 0;
  const A = new THREE.Vector3(), B = new THREE.Vector3(), C = new THREE.Vector3();
  for (let t = 0; t < T; t++) {
    const [a, b, c] = [idx[t * 3], idx[t * 3 + 1], idx[t * 3 + 2]];
    A.fromArray(pos, a * 3); B.fromArray(pos, b * 3).sub(A); C.fromArray(pos, c * 3).sub(A);
    const fur = (ext[a * 3 + 1] + ext[b * 3 + 1] + ext[c * 3 + 1]) / 3, back = nor[a * 3 + 2] < -.55 ? .12 : 1;
    sum += B.cross(C).length() * (fur > .03 ? 1 / (.35 + fur * 1.6) : 0) * back * (A.y < floor + .1 ? .1 : A.y < -.6 ? .7 : 1.5); cdf[t] = sum;
  }
  const root = new Float32Array(count * 3), nrm = new Float32Array(count * 3), dir = new Float32Array(count * 3), tint = new Float32Array(count * 3), info = new Float32Array(count * 3);
  let seed = 7; const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  const N = new THREE.Vector3(), F = new THREE.Vector3(), P = new THREE.Vector3();
  for (let i = 0; i < count; i++) {
    const r = rnd() * sum; let lo = 0, hi = T - 1; while (lo < hi) { const m = (lo + hi) >> 1; cdf[m] < r ? lo = m + 1 : hi = m; }
    let u = rnd(), v = rnd(); if (u + v > 1) { u = 1 - u; v = 1 - v; } const w = 1 - u - v, k = [idx[lo * 3], idx[lo * 3 + 1], idx[lo * 3 + 2]];
    const g = (arr, c) => arr[k[0] * 3 + c] * w + arr[k[1] * 3 + c] * u + arr[k[2] * 3 + c] * v;
    P.set(g(pos, 0), g(pos, 1), g(pos, 2)); N.set(g(nor, 0), g(nor, 1), g(nor, 2)).normalize();
    const body = THREE.MathUtils.smoothstep(-P.y, .1, .6);
    F.set(P.x - nose[0], P.y - nose[1], P.z - nose[2]).normalize().multiplyScalar(1 - body * .8); F.y -= body * 1.5 + .12;
    F.x += (rnd() - .5) * .42 + Math.sin(P.y * 17 + P.x * 9) * .16; F.y += (rnd() - .5) * .42; F.z += (rnd() - .5) * .42 + Math.sin(P.x * 15 - P.y * 8) * .16;
    F.addScaledVector(N, -F.dot(N)).normalize();
    P.toArray(root, i * 3); N.toArray(nrm, i * 3); F.toArray(dir, i * 3);
    const j = .74 + rnd() * .52; for (let c = 0; c < 3; c++) tint[i * 3 + c] = g(col, c) * j;
    info[i * 3] = g(ext, 1) * .25 * (.6 + rnd() * .6); info[i * 3 + 1] = g(ext, 0); info[i * 3 + 2] = rnd();
  }
  return { root, nrm, dir, tint, info };
}
const EYE_F = /* glsl */`
  varying vec3 vL; varying vec3 vN; varying vec3 vV; uniform vec3 uIris; uniform float uPupil, uPower; uniform vec2 uGaze;
  void main(){
    vec3 l = normalize(vL); vec2 q = l.xy - uGaze*.35; float d = length(q), n = fract(sin(dot(floor(atan(q.y,q.x)*26.),12.98))*43758.5);
    vec3 iris = uIris*(.35+.95*smoothstep(.62,.12,d))*(.8+.35*n);
    float p = uPupil<.5 ? smoothstep(.31,.27,d) : uPupil<1.5 ? smoothstep(1.03,.93,length(q*vec2(6.2,1.75))) : smoothstep(1.05,.92,length(q*vec2(1.9,4.6)));
    vec3 c = mix(iris, vec3(.004), p); float limb = smoothstep(.60,.72,d); c = mix(c, vec3(.012,.008,.006), limb);
    vec3 N = normalize(vN), V = normalize(vV), R = reflect(-V,N);
    float key = smoothstep(.955,.985,dot(R,normalize(vec3(-.35,.62,.70))));
    float strip = smoothstep(.90,.97,dot(R,normalize(vec3(.75,.35,.55))))*.55, low = smoothstep(.82,1.,dot(R,normalize(vec3(-.7,-.1,.7))))*.18;
    c *= .75+.8*max(N.y*.3+.5,0.); c += key*vec3(1.) + strip*vec3(0.,1.,.5) + low*vec3(0.,.7,1.) + pow(1.-max(dot(N,V),0.),3.)*vec3(.03,.12,.09);
    c *= uPower; gl_FragColor = vec4(pow(clamp(c,0.,1.),vec3(1./2.2)),1.);
  }`;

export class Animal {
  constructor(key, { fur, floor = -1.35, nose, pivot = [0, -.42, -.15], width = 1 }) {
    const m = META[key], d = decode(key); this.key = key; this.group = new THREE.Group(); this.look = new THREE.Vector2(); this.rest = [0, 0, 0]; this.nextBlink = 1 + Math.random() * 4; this.blink = 0;
    this.u = { uHead: { value: new THREE.Vector3() }, uBreath: { value: 0 }, uPivot: { value: new THREE.Vector3(...pivot) }, uPower: { value: 1 }, uTime: { value: 0 } };
    const H = `#define FLOOR ${floor.toFixed(3)}\n` + HEAD;
    const g = new THREE.BufferGeometry(); for (const [n, a] of [['position', d.pos], ['normal', d.nor], ['color', d.col], ['ext', d.ext]]) g.setAttribute(n, new THREE.BufferAttribute(a, 3)); g.setIndex(new THREE.BufferAttribute(d.idx, 1));
    const skin = new THREE.ShaderMaterial({
      uniforms: this.u,
      vertexShader: `${H} attribute vec3 color; attribute vec3 ext; varying vec3 vN,vV,vC,vE; varying float vY;
        void main(){ float w=headW(position.y); vec3 p=move(position,w); vN=normalize(mat3(modelMatrix)*(rotH(w)*normal)); vec4 q=modelMatrix*vec4(p,1.); vV=cameraPosition-q.xyz; vC=color; vE=ext; vY=position.y; gl_Position=projectionMatrix*viewMatrix*q; }`,
      fragmentShader: `${H} ${LIGHT} varying vec3 vN,vV,vC,vE; varying float vY;
        void main(){ float furry=step(.03,vE.y); vec3 c=lit(vC*mix(1.,.55,furry),normalize(vN),normalize(vV),vE.x*mix(1.,.75,furry),vE.z); gl_FragColor=vec4(toSRGB(c)*floorFade(vY),1.); }`
    });
    this.skin = new THREE.Mesh(g, skin); this.skin.frustumCulled = false; this.group.add(this.skin);
    // fur
    const f = growFur(d, fur, nose, floor), s = new THREE.InstancedBufferGeometry();
    s.setAttribute('position', new THREE.BufferAttribute(new Float32Array([-1, 0, 0, 1, 0, 0, -.72, .55, 0, .72, .55, 0, 0, 1, 0]), 3)); s.setIndex([0, 1, 2, 2, 1, 3, 2, 3, 4]);
    for (const [n, a] of [['root', f.root], ['nrm', f.nrm], ['dir', f.dir], ['tint', f.tint], ['info', f.info]]) s.setAttribute(n, new THREE.InstancedBufferAttribute(a, 3));
    s.instanceCount = fur; this.fur = s; this.furMax = fur;
    const hair = new THREE.ShaderMaterial({
      uniforms: this.u, side: THREE.DoubleSide,
      vertexShader: `${H} ${LIGHT} attribute vec3 root,nrm,dir,tint,info; uniform float uTime; varying vec3 vCol; varying float vA;
        void main(){
          float t=position.y, w=headW(root.y), L=info.x; mat3 R=rotH(w);
          vec3 n=normalize(R*nrm), d=normalize(R*dir), base=move(root,w);
          float sway=sin(uTime*1.3+root.x*6.+root.y*4.+info.z*2.)*.10*smoothstep(.04,.14,L);
          vec3 g=n*(.42+.30*info.z)*t*(1.-.35*t) + d*(t*.55+t*t*.62) + vec3(sway,-.30*smoothstep(.05,.2,L),0.)*t*t;
          vec3 p=base+g*L; vec3 tan=normalize(n*.35*(1.-t)+d);
          mat3 M=mat3(modelMatrix); vec4 q=modelMatrix*vec4(p,1.); vec3 T=normalize(M*tan), V=normalize(cameraPosition-q.xyz), N=normalize(M*n);
          float dist=length(cameraPosition-q.xyz); vec3 S=normalize(cross(T,V));
          q.xyz+=S*position.x*max(${(.0023 * width).toFixed(5)}, dist*.00042);
          float th=dot(T,normalize(normalize(KEY)+V)), sp=pow(sqrt(max(1.-th*th,0.)),38.), kd=max(dot(N,normalize(KEY))+.15,0.);
          vec3 bend=normalize(N+T*.25*t);
          vec3 c=lit(tint*mix(.42,1.28,t),bend,V,mix(info.y,1.,t*.35)*mix(.55,1.,t),0.);
          c+=(tint*.55+.05)*sp*kd*.55*t*uPower;
          vCol=toSRGB(c)*floorFade(root.y); gl_Position=projectionMatrix*viewMatrix*q; }`,
      fragmentShader: `varying vec3 vCol; void main(){ gl_FragColor=vec4(vCol,1.); }`
    });
    this.hair = new THREE.Mesh(s, hair); this.hair.frustumCulled = false; this.group.add(this.hair);
    // head parts: eyes, eyelids, whiskers, tongue
    this.head = new THREE.Group(); this.head.position.set(...pivot); this.group.add(this.head); this.lids = []; this.eyes = [];
    const e = m.eyes[0], ball = new THREE.SphereGeometry(e.r, 28, 20), cap = new THREE.SphereGeometry(e.r * 1.03, 24, 12, 0, Math.PI * 2, 0, Math.PI / 2), iris = new THREE.Color('#' + e.iris);
    for (const sx of [-1, 1]) {
      const o = new THREE.Group(); o.position.set(e.p[0] * sx - pivot[0], e.p[1] - pivot[1], e.p[2] - pivot[2]); o.rotation.y = sx * e.out; this.head.add(o);
      const mat = new THREE.ShaderMaterial({ uniforms: { uIris: { value: iris }, uPupil: { value: e.pupil }, uGaze: { value: this.look }, uPower: this.u.uPower }, vertexShader: 'varying vec3 vL,vN,vV; void main(){ vL=position; vN=normalize(mat3(modelMatrix)*normal); vec4 q=modelMatrix*vec4(position,1.); vV=cameraPosition-q.xyz; gl_Position=projectionMatrix*viewMatrix*q; }', fragmentShader: EYE_F });
      o.add(new THREE.Mesh(ball, mat));
      const lid = new THREE.Mesh(cap, this.solid('#' + e.lid, .05)); lid.rotation.x = LID[key]; o.add(lid); this.lids.push(lid);
    }
    if (key === 'cat') for (const sx of [-1, 1]) for (let i = 0; i < 7; i++) {
      const a = new THREE.Vector3(sx * (.075 + (i % 3) * .012), -.09 - (i % 4) * .014, .255), t = new THREE.Vector3(sx * (.36 + (i % 3) * .05), -.02 - i * .034, .30 - (i % 2) * .05), c = new THREE.QuadraticBezierCurve3(a, a.clone().lerp(t, .5).add(new THREE.Vector3(0, .045, .03)), t);
      const w = new THREE.Mesh(new THREE.TubeGeometry(c, 14, .0014, 4), new THREE.MeshBasicMaterial({ color: 0xb9d8cf })); w.position.set(-pivot[0], -pivot[1], -pivot[2]); this.head.add(w);
    }
    if (key === 'dog') { // gentle open mouth
      const t = new THREE.SphereGeometry(1, 24, 16); t.scale(.054, .017, .125); const p = t.attributes.position; for (let i = 0; i < p.count; i++) { const x = p.getX(i), z = p.getZ(i); p.setY(i, p.getY(i) + x * x * 2.4 - Math.max(0, z - .02) ** 2 * 3.2); } t.computeVertexNormals();
      const to = new THREE.Mesh(t, this.solid('#d4626b', .6)); to.position.set(0 - pivot[0], -.25 - pivot[1], .375 - pivot[2]); this.head.add(to); this.tongue = to;
    }
  }
  solid(hex, gloss) {
    const c = new THREE.Color(hex); return new THREE.ShaderMaterial({
      uniforms: { ...this.u, uC: { value: c } }, side: THREE.DoubleSide,
      vertexShader: 'varying vec3 vN,vV; void main(){ vN=normalize(mat3(modelMatrix)*normal); vec4 q=modelMatrix*vec4(position,1.); vV=cameraPosition-q.xyz; gl_Position=projectionMatrix*viewMatrix*q; }',
      fragmentShader: `${LIGHT} varying vec3 vN,vV; uniform vec3 uC; void main(){ gl_FragColor=vec4(toSRGB(lit(uC,normalize(vN),normalize(vV),.8,${gloss.toFixed(2)})),1.); }`
    });
  }
  update(t, dt, px, py) {
    const h = this.u.uHead.value, k = 1 - Math.exp(-dt * 2.6), s = this.rest[1] * 5;
    h.x += (this.rest[0] - py * .13 + Math.sin(t * .6 + s) * .022 - h.x) * k; h.y += (this.rest[1] + px * .26 + Math.sin(t * .43 + s * 2) * .035 - h.y) * k; h.z += (this.rest[2] + px * .05 + Math.sin(t * .37 + s) * .018 - h.z) * k;
    this.head.rotation.set(h.x, h.y, h.z, 'YXZ'); this.u.uBreath.value = Math.sin(t * 1.5 + s) * .011; this.u.uTime.value = t;
    this.look.set(THREE.MathUtils.clamp(px * .55, -.45, .45), THREE.MathUtils.clamp(py * .35, -.25, .25));
    if (t > this.nextBlink) { this.blink = 1; this.nextBlink = t + 2.5 + Math.random() * 4.5; }
    this.blink = Math.max(0, this.blink - dt * 5); const b = Math.sin(Math.min(1, this.blink) * Math.PI);
    this.lids.forEach(l => { l.rotation.x = LID[this.key] + b * (.75 - LID[this.key]); });
    if (this.tongue) this.tongue.position.y = .170 + Math.sin(t * 9) * .003;
  }
}

export const CAST = {
  cow: { fur: 60000, floor: -1.3, nose: [0, -.52, .5], width: .9, pivot: [0, -.42, -.35] }, goat: { fur: 52000, floor: -1.2, nose: [0, -.3, .42], width: .85, pivot: [0, -.42, -.22] },
  dog: { fur: 95000, floor: -1.12, nose: [0, -.05, .56], width: 1.15 }, cat: { fur: 80000, floor: -1.08, nose: [0, -.07, .24], width: .8 }
};
export { THREE };

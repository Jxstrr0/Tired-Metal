// Engines: propeller engines on the wing, and jets on a pylon, on the tail or in the fin.
import * as T from 'three';
import { curve, lerp, loft, turned } from './geo.js';

const STEEL = { color: '#b9bdc3', metal: .95, rough: .3 }, BURNT = { color: '#6d6358', metal: .9, rough: .42 }, DARK = { color: '#111317', rough: .8 };

// ---- propellers ----
function bladeShape(kind, R, hub) {
  const paddle = kind === 'paddle', rings = [];
  const chord = paddle ? curve([0, .15, .4, .7, .92, 1], [.075, .10, .165, .175, .15, .10]) : curve([0, .15, .4, .7, .9, 1], [.07, .10, .20, .19, .115, .03]);
  const back = paddle ? () => 0 : curve([0, .35, .7, 1], [0, -.035, .01, .17]);              // curved blades sweep back at the tip
  // the doubled steps near the end keep the painted tip's edges sharp
  for (const v of [0, .06, .14, .24, .36, .48, .6, .7, .8, .859, .861, .899, .901, .95, .98, 1]) {
    const y = v < .8 ? lerp(hub, R * .8, v / .8) : R * v, u = (y - hub) / (R - hub), c = chord(u) * R, tw = lerp(1.02, .34, u ** .8), t = lerp(.30, .055, Math.min(1, u * 1.6)) * c * (u < .12 ? 1.5 : 1);
    rings.push(Array.from({ length: 10 }, (_, j) => {
      const a = j / 10 * Math.PI * 2, p = Math.cos(a) * c * .5 - back(u) * R, q = Math.sin(a) * t * .5 * (1 + .35 * Math.cos(a));
      return [q * Math.cos(tw) + p * Math.sin(tw), y, p * Math.cos(tw) - q * Math.sin(tw)];
    }));
  }
  return loft(rings, { capEnd: true, flip: true });
}

// The blur you see when it's turning fast: a soft disc with a hint of each blade.
let blur;
function blurDisc() {
  return blur ||= new T.ShaderMaterial({
    transparent: true, depthWrite: false, side: T.DoubleSide, uniforms: {},
    vertexShader: 'varying vec2 vQ; varying vec3 vK; attribute vec3 aInk; void main(){ vQ = uv * 2. - 1.; vK = aInk; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }',
    // aInk: blades, tip start, darkness
    fragmentShader: `varying vec2 vQ; varying vec3 vK;
      void main(){ float r = length(vQ), a = atan(vQ.y, vQ.x), b = pow(.5 + .5 * cos(a * vK.x), 3.);
        float tip = smoothstep(vK.y, vK.y + .02, r), e = 1. - smoothstep(.985, 1., r), i = smoothstep(.13, .2, r);
        vec3 c = mix(vec3(.05, .055, .065), vec3(.95, .82, .45), tip);
        gl_FragColor = vec4(c, (.10 + .22 * b + tip * .22) * e * i * vK.z);
        #include <colorspace_fragment>
      }`,
  });
}

// The shapes are made once and shared by every engine on the plane.
export function propellerShapes(Kit, m) {
  const { look, er, pr } = m, kit = new Kit(), hub = er * .34;
  const cone = [[er * 1.02, .001], [er * .98, er * .10], [er * .84, er * .22], [er * .58, er * .33], [er * .25, er * .405], [-er * .06, er * .43], [-er * .12, er * .42]];
  const b = bladeShape(look.blade, pr, hub), ink = look.blade === 'paddle' ? '#3a3f47' : '#1c1f24';
  for (let i = 0; i < look.blades; i++) kit.add(b, { rough: .42, metal: look.blade === 'paddle' ? .55 : .1, rot: [i / look.blades * Math.PI * 2, 0, 0], at: [er * .16, 0, 0], paint: (x, y) => (y > pr * .9 ? (look.electric ? '#27c4e8' : '#f2c230') : y > pr * .86 && look.blade === 'paddle' ? '#f4f4f0' : ink) });
  const nose = new Kit(); nose.add(turned(cone, 24), { color: m.colors[0], rough: .22 });
  const cg = new T.PlaneGeometry(pr * 2, pr * 2); cg.rotateY(Math.PI / 2);
  cg.setAttribute('aInk', new T.Float32BufferAttribute(Array.from({ length: 4 }, () => [look.blades, .9, 1]).flat(), 3));
  return [kit.geometry(), nose.geometry(), cg];
}
export function propeller(shapes, material, m) {
  const g = new T.Group(), turning = new T.Group(), { er } = m, blades = new T.Mesh(shapes[0], material), spinner = new T.Mesh(shapes[1], material);
  blades.castShadow = spinner.castShadow = true; turning.add(blades, spinner);
  const disc = new T.Mesh(shapes[2], blurDisc()); disc.position.x = er * .18; disc.visible = false; disc.renderOrder = 2;
  g.add(turning, disc);
  return { g, turning, blades, spinner, disc };
}

// ---- the cover round a propeller engine ----
export function propPod(m, low) {
  const { er, el } = m, n = low ? 8 : 22, flat = m.look.flat, sides = low ? 12 : 28;
  const front = el * .56, back = -(el * .5 + m.root * .62), len = front - back;
  const hh = curve([0, .06, .2, .4, .62, .85, 1], [.58, .78, .98, 1.02, .86, .42, .06]), ww = curve([0, .06, .2, .4, .62, .85, 1], flat ? [.72, .98, 1.16, 1.1, .8, .36, .04] : [.52, .68, .84, .86, .74, .38, .04]);
  const cy = curve([0, .2, .6, 1], [0, -.10, .08, .42]), rings = [], uv = [];
  for (let i = 0; i <= n; i++) {
    const u = (i / n) ** 1.25, x = front - u * len, P = [], U = [];
    for (let j = 0; j < sides; j++) { const a = j / sides * Math.PI * 2, c = Math.cos(a), s = Math.sin(a), sq = v => Math.sign(v) * Math.abs(v) ** (.86); P.push([x, (cy(u) + sq(c) * hh(u)) * er, sq(s) * ww(u) * er]); U.push([u, j / sides]); }
    rings.push(P); uv.push(U);
  }
  return { geometry: loft(rings, { uv, capStart: true, capEnd: true }), front, len };
}

export function propExtras(kit, m, side) {
  const { er, el, look } = m, front = el * .56;
  // the chin that breathes
  const lip = Array.from({ length: 7 }, (_, i) => { const u = i / 6, k = lerp(.30, .20, u ** 2); return Array.from({ length: 16 }, (_, j) => { const a = j / 16 * Math.PI * 2; return [front + er * .10 - u * er * 1.3, -er * (.62 + .16 * (1 - u)) + Math.cos(a) * er * k * .62, Math.sin(a) * er * k * 1.5]; }); });
  kit.add(loft(lip), { color: '#e9e7e0', rough: .3 });
  const hole = new T.CircleGeometry(1, 18); hole.rotateY(Math.PI / 2);
  kit.add(hole, { ...DARK, at: [front + er * .085, -er * .78, 0], scale: [1, er * .155, er * .38] });
  const rim = new T.TorusGeometry(1, .09, 6, 22); rim.rotateY(Math.PI / 2);
  kit.add(rim, { ...STEEL, at: [front + er * .1, -er * .78, 0], scale: [er * .5, er * .185, er * .44] });
  if (look.electric) for (let i = 0; i < 5; i++) kit.add(new T.BoxGeometry(er * .5, er * .035, er * .02), { ...DARK, at: [front - er * 1.0, er * (.28 - i * .10), side * er * .80] });
  else {                                                                   // exhaust pipes on the outer side
    const x = front - er * (look.flat ? 1.1 : 1.9), g = turned([[er * .3, er * .15], [-er * .35, er * .17], [-er * .38, er * .15], [-er * .1, er * .13]], 14);
    for (const s of look.flat ? [-1, 1] : [side]) { kit.add(g, { ...BURNT, at: [x, er * .22, s * er * .84], rot: [0, s * -.42, 0] }); const c = new T.CircleGeometry(er * .13, 12); c.rotateY(-Math.PI / 2); kit.add(c, { ...DARK, at: [x - er * .2, er * .22, s * er * .93], rot: [0, s * -.42, 0] }); }
  }
}

// ---- jets ----
// Outer cover. x runs from the front lip back; everything is measured in fan radii.
export function jetPod(m, low) {
  const { er, el, look } = m, sides = low ? 16 : 48, thin = look.long > 4;
  const outer = thin ? [[.0, 1.0], [.012, 1.045], [.035, 1.085], [.08, 1.13], [.18, 1.18], [.4, 1.2], [.65, 1.16], [.85, .98], [1, .80]] : [[0, 1.02], [.010, 1.075], [.03, 1.115], [.08, 1.165], [.2, 1.215], [.42, 1.225], [.65, 1.17], [.85, 1.03], [1, .90]];
  const inner = [[.10, .97], [.045, .955], [.018, .97], [.005, .995]], prof = [...inner, ...outer], uv = [];
  const zig = (i, j) => (look.chevrons && i === prof.length - 1 ? [0, .5, 1, .5][j % 4] * -er * .16 : 0);
  const g = turned(prof.map(([x, y]) => [el * (.5 - x), y * er]), sides, { edge: zig });
  prof.forEach(([x], i) => { for (let j = 0; j < sides; j++) uv.push(i < inner.length ? 0 : x, j / sides); });
  g.setAttribute('uv', new T.Float32BufferAttribute(uv, 2));
  return g;
}

export function jetInsides(kit, m) {
  const { er, el, look } = m, thin = look.long > 4, x = u => el * (.5 - u);
  // the duct you look into, and the fan's outer guide
  kit.add(turned([[x(.10), er * .97], [x(.17), er * .985], [x(.17) - er * .3, er * .985]], 40, { inner: true }), { color: '#7d838b', metal: .15, rough: .6 });
  const back = new T.CircleGeometry(er * .98, 32); back.rotateY(Math.PI / 2); kit.add(back, { ...DARK, at: [x(.17) - er * .30, 0, 0] });
  // the hot end
  const inside = turned([[x(.86), er * (thin ? .84 : .93)], [x(.97), er * (thin ? .76 : .86)]], 36, { inner: true }); kit.add(inside, { ...DARK });
  if (thin) { const c = new T.CircleGeometry(er * .80, 28); c.rotateY(-Math.PI / 2); kit.add(c, { ...DARK, at: [x(.93), 0, 0] }); kit.add(turned([[x(.90), er * .34], [x(.98), er * .28], [x(1.05), er * .02]], 20), BURNT); }
  else {
    const c = new T.CircleGeometry(er * .9, 32); c.rotateY(-Math.PI / 2); kit.add(c, { ...DARK, at: [x(.9), 0, 0] });
    kit.add(turned([[x(.84), er * .70], [x(1.0), er * .64], [x(1.16), er * .50], [x(1.17), er * .46], [x(1.08), er * .46]], 36), BURNT);
    const d = new T.CircleGeometry(er * .47, 24); d.rotateY(-Math.PI / 2); kit.add(d, { ...DARK, at: [x(1.10), 0, 0] });
    kit.add(turned([[x(1.08), er * .30], [x(1.18), er * .27], [x(1.34), er * .03]], 22), BURNT);
  }
}

export function fan(Kit, m, low) {
  const { er, el, look } = m, kit = new Kit(), x = el * (.5 - .17) - er * .04;
  const n = look.blades, wide = 1.75 * Math.PI * 2 / n, rings = [];
  for (let i = 0; i <= 6; i++) { const u = i / 6, R = lerp(.26, .955, u) * er, tw = lerp(.35, 1.05, u), c = wide * er * lerp(.34, .62, u), sw = Math.sin(u * Math.PI) * -.10 * er; rings.push([[c / 2 * Math.cos(tw) + sw, R, c / 2 * Math.sin(tw)], [sw + .02 * er, R, .015 * er], [-c / 2 * Math.cos(tw) + sw, R, -c / 2 * Math.sin(tw)], [sw - .02 * er, R, -.015 * er]]); }
  const b = loft(rings, { capEnd: true }), ink = look.long > 4 ? '#9aa0a8' : '#4b5059';
  if (low) { const c = new T.CircleGeometry(er * .97, 14); c.rotateY(Math.PI / 2); kit.add(c, { color: '#2b2f36', rough: .5, at: [x, 0, 0] }); }
  else for (let i = 0; i < n; i++) kit.add(b, { color: ink, metal: .85, rough: .34, rot: [i / n * Math.PI * 2, 0, 0], at: [x, 0, 0] });
  kit.add(turned([[x + er * .46, .001], [x + er * .42, er * .07], [x + er * .28, er * .18], [x + er * .08, er * .26], [x - er * .1, er * .29]], 24), { color: '#3c4047', metal: .3, rough: .35 });
  if (low) return kit.geometry();
  // the white swirl painted on the nose, so ground crew can see it turning
  const swirl = []; for (let i = 0; i <= 16; i++) { const u = i / 16, a = u * 5.2, R = er * (.05 + .19 * u), px = x + er * (.455 - .37 * u ** 1.6), w = er * .022 * (1 + u); const p = k => [px + er * .012, Math.cos(a) * (R + k), Math.sin(a) * (R + k)]; swirl.push([p(-w), p(w)]); }
  kit.add(loft(swirl, { closed: false }), { color: '#f7f7f4', rough: .4 }); kit.add(loft(swirl, { closed: false, flip: true }), { color: '#f7f7f4', rough: .4 });
  return kit.geometry();
}

// The strut that holds a jet to the wing (points forward and up) or to the body.
export function pylon(m, up, reach) {
  const { er, el } = m, rings = [];
  for (let i = 0; i <= 4; i++) {
    const v = i / 4, y = lerp(er * 1.02, up, v), a = lerp(el * .22, -reach * .12, v), b = lerp(-el * .46, -reach * .82, v), t = er * .11;
    rings.push(Array.from({ length: 12 }, (_, j) => { const k = j / 12 * Math.PI * 2; return [lerp(a, b, (1 - Math.cos(k)) / 2), y, Math.sin(k) * t * (1.15 - .35 * Math.cos(k + .5))]; }));
  }
  return loft(rings);
}

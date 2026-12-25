// Builds the 3D plane from a design. Every choice changes something you can see.
// The measurements come from plane/shape.js, the paint from plane/paint.js, and each part has its own file.
import * as T from 'three';
import { measure } from './plane/shape.js';
import { Kit, clamp, lerp, loft, turned } from './plane/geo.js';
import { copyOf, give, lettering, parts, take } from './plane/paint.js';
import { bodySkin, bullet, fairing, fin, tailplane, trinkets } from './plane/body.js';
import { flapSpan, wingGeometry, wingPoint } from './plane/wing.js';
import { fan, jetInsides, jetPod, propExtras, propPod, propeller, propellerShapes, pylon } from './plane/engine.js';
import { leg } from './plane/gear.js';
import { innards, seats, split, tear } from './plane/break.js';

// Three colours for each new model of plane: main, second, dark.
const LIVERIES = [['#d3271e', '#f08a1c', '#6d1a36'], ['#1657b4', '#1fa3c8', '#0f2c57'], ['#0e7a5f', '#f2b51d', '#123b3a'], ['#6a2c91', '#e5447a', '#2b1746'], ['#e0483e', '#8fb7cf', '#1d2738']];
const STYLE = { dials: 0, glass: 1, wire: 2 }, SKIN = { alu: 0, bonded: 1, lithium: 2, carbon: 3 };
const NAME = 'LONGLIGHT', letters = 'ABCDEFGHJKLMNPRSTUVWXYZ';

// opts: far (a simpler plane for the map), colors, name, style
export function buildPlane(d, mk = 1, tired = 0, opts = {}) {
  const m = measure(d), { L, r, b, H, jet, er, el, root, wx, wy, look } = m, far = !!opts.far;
  tired = clamp(tired, 0, 1);
  m.colors = opts.colors || LIVERIES[(Math.max(1, mk) - 1) % LIVERIES.length];
  const [c0, c1, c2] = m.colors.map(c => new T.Color(c)), style = opts.style ?? STYLE[m.deck], borrowed = [], own = [];
  const rows = d.seats / (r < 1.3 ? 3 : r < 1.7 ? 4 : r < 2.2 ? 6 : 8.5), win0 = m.nl * 1.02 + .95 + r * .1, win1 = L - m.tl * .80, pitch = clamp((win1 - win0) / Math.max(3, Math.round(rows)), .5, 1.15);
  const common = { uTired: tired, uSkin: SKIN[m.skin] ?? 0, uR: r, uL: L, uSeed: mk, uC0: c0, uC1: c1, uC2: c2, uBase: new T.Color(style > 1.5 ? '#f7f8f9' : '#f3f1ea'), uStyle: style };
  const paint = (kind, v) => { const q = take(kind, { ...common, ...v }); borrowed.push(q); return q; };
  const mesh = (g, q, shadow = true) => { const o = new T.Mesh(g, q); o.castShadow = shadow; o.receiveShadow = shadow; own.push(g); return o; };
  const small = kit => mesh(kit.geometry(), parts());
  const group = (parent, x = 0, y = 0, z = 0) => { const g = new T.Group(); g.position.set(x, y, z); parent.add(g); return g; };

  const top = new T.Group(), plane = group(top, 0, H, 0), body = group(plane);

  // ---- body ----
  const nameLen = Math.min(r * (style > .5 ? 6 : 4.6), m.low ? (win1 - win0) * .6 : L / 2 - wx - root * .57 - r * .4 - win0);
  const bodyPaint = paint('body', { uNose: m.nl, uTail: m.tl, uPitch: pitch, uWin0: win0, uWin1: win0 + Math.floor((win1 - win0) / pitch) * pitch, uDeck: style > 1.5 ? 2 : m.deck === 'glass' ? 1 : 0, uReg: m.mount === 'tail' ? m.tl * 1.12 : m.tl * .74, uName: new T.Vector2(win0 - .1, nameLen), uOpen: m.build === 'open' ? 1 : 0, uText: lettering(opts.name || NAME, `C-G${letters[(mk * 7) % 23]}${letters[(mk * 11 + 4) % 23]}${letters[(mk * 5 + 9) % 23]}`) });
  const skin = mesh(bodySkin(m, far), bodyPaint), hump = mesh(fairing(m, far), bodyPaint);
  body.add(skin, hump);
  let trims;
  if (!far) { const kit = new Kit(); trinkets(kit, m); trims = small(kit); body.add(trims); }

  // ---- tail ----
  const tail = group(body), finMesh = mesh(fin(m, far), paint('tail', { uFin: 1, uSpanM: m.th, uChord: (m.finRoot + m.finTip) / 2 }));
  tail.add(finMesh);
  const tp = tailplane(m, far), stab = group(tail, tp.x, tp.y, 0), stabPaint = paint('tail', { uFin: 0, uSpanM: m.sb, uChord: m.sc * .75 }), stabs = tp.pieces.map(g => mesh(g, stabPaint));
  stab.add(...stabs);
  if (m.tTail) { const kit = new Kit(); kit.add(bullet(m), { color: m.colors[0], rough: .25 }); stab.add(small(kit)); }

  // ---- engines ----
  const props = [], engines = [];
  const podPaint = paint('pod', { uLen: jet ? el : el * 1.06 + root * .62, uJet: jet ? 1 : 0, uElec: look.electric ? 1 : 0, uR: er });
  // left and right share their shapes
  const shared = {}, once = (key, make) => (shared[key] ||= make());
  function engine(parent, side, hold) {
    const e = group(parent), kit = new Kit();
    if (jet) {
      e.add(mesh(once('pod', () => jetPod(m, far)), podPaint));
      if (!far) e.add(mesh(once('insides', () => { const k = new Kit(); jetInsides(k, m); return k.geometry(); }), parts()));
      const turning = group(e); turning.add(mesh(once('fan', () => fan(Kit, m, far)), parts(), false));
      props.push({ pr: turning, jet: true, speed: 0 });
      if (hold === 'wing') { const g = pylon(m, m.drop + root * .02, el * .5 + root * .5); e.add(mesh(g, podPaint)); }
      if (hold === 'body') { const g = pylon(m, er * 1.45 + r * .3, el * .32); g.rotateX(-side * Math.PI / 2); e.add(mesh(g, podPaint)); }
    } else {
      const pod = once('pod', () => propPod(m, far)); e.add(mesh(pod.geometry, podPaint));
      if (!far) propExtras(kit, m, side);
      const shapes = once('prop', () => propellerShapes(Kit, m)), p = propeller(shapes, parts(), m); own.push(...shapes);
      p.g.position.x = pod.front + er * .02; e.add(p.g);
      props.push({ pr: p.turning, blades: p.blades, disc: p.disc, speed: 0 });
    }
    if (!kit.empty) e.add(small(kit));
    engines.push(e);
    return e;
  }

  // ---- wings ----
  const [f0, f1] = flapSpan(m), ez = m.mount === 'wing' && !jet ? m.es.map(s => s * b) : [], wings = [];
  const strutted = m.strong && !m.low && m.wing === 'straight' && b < 17;
  for (const side of [1, -1]) {
    const w = group(plane, wx, wy, 0);
    const q = paint('wing', { uB: b, uBm: b, uBend: 0, uFlap: 0, uStress: 0, uBoot: jet ? 0 : 1, uFlapIn: f0, uFlapOut: f1, uWalk: Math.min(.3, m.es[0]), uBrace: d.brace ? 1 : 0, uChord: root, uSpare: m.build === 'spare' || (m.strong && !strutted) ? 1 : 0, uOpen: m.build === 'open' ? 1 : 0, uEz: new T.Vector4(ez[0] || 0, ez[1] || 0, 0, 0) });
    const wm = mesh(wingGeometry(m, side, far), q); wm.customDepthMaterial = q.userData.shadow; wm.frustumCulled = false; w.add(wm);
    const list = m.mount === 'wing' ? m.es.map(s => ({ s, g: engine(w, side, 'wing') })) : [], e = list[0]?.g || group(w);

    const pods = [];
    // the tip: a light, and a fuel tank that grows with the fuel
    const tk = group(w), kit = new Kit(), tr = .13 + Math.cbrt(d.fuel) * .021, tc = m.chord(1), tank = m.tip === 'tank', tipZ = b + (tank ? tr * .55 : tc * .06), tx = m.lead(1);
    kit.add(new T.SphereGeometry((tank ? .07 : .05) * m.size, 10, 8), { color: side > 0 ? '#12c25a' : '#f0271c', rough: .1, at: tank ? [tx - tc * .45 + tr * 4.4, 0, tr * .2 * side] : [tx - tc * .06, 0, 0], scale: [1.7, .8, .8] });
    if (tank) {
      const prof = Array.from({ length: 19 }, (_, i) => { const u = i / 18; return [tr * lerp(4.5, -5.4, u), tr * (u < .4 ? Math.sqrt(1 - ((.4 - u) / .4) ** 2.2) : 1 - .96 * ((u - .4) / .6) ** 2.1) + .001]; });
      kit.add(turned(prof, far ? 10 : 24), { color: m.colors[0], rough: .22, at: [tx - tc * .45, 0, 0], paint: x => (Math.abs(x - tr * 1.3) < tr * .32 ? '#f3f1ea' : m.colors[0]) });
      const s = new T.BoxGeometry(tr * 1.8, tr * .07, tr * 1.1); kit.add(s, { color: '#f3f1ea', rough: .3, at: [tx - tc * .45 - tr * 4.4, 0, side * tr * .7], rot: [0, side * .25, 0] });
    }
    tk.add(small(kit));
    if (!tank && !jet) {                                                              // no tip tank: the fuel hangs in a pod under the wing
      const s = clamp(m.es.at(-1) + .24, 0, .82), pod = group(w), k = new Kit(), R = tr * .62, c = m.chord(s);
      k.add(turned(Array.from({ length: 17 }, (_, i) => { const u = i / 16; return [R * lerp(4.6, -5.6, u), R * (u < .36 ? Math.sqrt(1 - ((.36 - u) / .36) ** 2.2) : 1 - .95 * ((u - .36) / .64) ** 2.2) + .001]; }), far ? 9 : 22), { color: '#f3f1ea', rough: .24, at: [m.lead(s) - c * .42, -R * 1.05 - c * .05, 0], paint: x => (x > R * 2.2 ? m.colors[0] : '#f3f1ea') });
      k.add(new T.BoxGeometry(c * .5, R * .7 + c * .06, .05), { color: '#f3f1ea', rough: .3, at: [m.lead(s) - c * .40, -R * .3 - c * .03, 0] });
      pod.add(small(k)); pods.push({ s, g: pod });
    }

    let st;
    if (strutted) { const k = new Kit(); k.add(new T.CylinderGeometry(.5, .5, 1, 14), { color: '#eceae4', rough: .3 }); st = small(k); w.add(st); }
    const ribs = [...pods];                                                                // things that ride on the bending wing
    const o = {
      snapped: 0, pods, w, e, tk, side, st, engines: list, ribs, bend: 0, mesh: wm,
      rib(s) { let q2 = ribs.find(a => a.s === s); if (!q2) { q2 = { s, g: group(w) }; ribs.push(q2); o.set(o.bend); } return q2.g; },
      set(B) {
        o.bend = B; q.userData.u.uBend.value = B;
        const ride = (g, s, y = 0) => { const k = m.slope(B, s); g.position.set(g.userData.x || 0, m.rise(s) + m.lift(B, s) + y, side * (s * b - k * m.lift(B, s) * .3)); g.rotation.x = -side * Math.atan(k); };
        for (const { s, g } of list) {
          if (g.parent !== w) continue;                                             // torn off with the tip
          g.userData.x = jet ? m.lead(s) - m.chord(s) * .12 + el * .34 : m.lead(s) - m.chord(s) * .5 + (el * .5 + root * .62) * .72; ride(g, s, jet ? -m.drop : -er * .55); }
        if (tk.parent === w) { ride(tk, 1); tk.position.z += side * (tipZ - b); }
        for (const q2 of ribs) if (q2.g.parent === w) q2.raw ? (q2.g.position.y = m.lift(B, q2.s)) : ride(q2.g, q2.s);
        if (st) {
          const s = .52, A = new T.Vector3(-wx + wx - root * .12, -wy - r * .42, side * r * .86), E = new T.Vector3(m.lead(s) - m.chord(s) * .36, m.rise(s) + m.lift(B, s) - .06, side * b * s), t = .11 + d.frame * .05;
          st.position.copy(A).lerp(E, .5); st.scale.set(t * 2.6, A.distanceTo(E), t * .8); st.quaternion.setFromUnitVectors(new T.Vector3(0, 1, 0), E.sub(A).normalize());
        }
      },
    };
    wings.push(o);
  }

  // ---- engines that don't sit on the wing ----
  if (m.mount === 'tail') for (const side of [1, -1]) { const e = engine(body, side, 'body'); e.position.set(-L / 2 + m.tl * .82, r * .34, side * (r + er * 1.32)); }
  if (m.count === 3) { const e = engine(tail, 1, null); jet ? e.position.set(m.finX - m.finRoot * .72 - er * .4, m.finY + er * 1.12, 0) : e.position.set(m.finX - m.th * m.finLean * .5 + el * .1, m.finY + m.pr + .3, 0); }

  // ---- wheels ----
  const gear = group(plane), mainX = m.low ? wx - root * .42 : wx - L * .055, mainZ = m.low ? r * 1.42 : r * 1.16, hingeY = m.low ? wy + m.rise(mainZ / b) - root * .02 : -r * .58, noseX = L / 2 - m.nl * .98, noseY = -r * .74;
  const big = d.seats > 200, single = r < 1.32 || (d.fat && r < 1.5), wheels = [];
  const standing = (shape, x, y, z) => { const g = group(gear, x, y, z); g.add(mesh(shape, parts())); return g; };
  const mainLeg = leg(Kit, m, { drop: hingeY + H - m.wheel, wheels: single ? 1 : 2, axles: big ? 2 : 1, brace: m.low ? .5 : 1, low: far });
  for (const side of [1, -1]) { const g = standing(mainLeg, mainX, hingeY, side * mainZ); g.userData.fold = m.low ? [-side * 1.5, 0, 0] : [0, 0, -1.55]; wheels.push(g); }
  { const g = standing(leg(Kit, m, { drop: noseY + H - m.wheel * .78, wheels: r < 1.15 ? 1 : 2, steer: true, k: .78, low: far }), noseX, noseY, 0); g.userData.fold = [0, 0, 1.6]; wheels.push(g); }
  if (!m.low) for (const side of [1, -1]) {                                          // blisters the legs fold into
    const len = r * 3.6, g = loft(Array.from({ length: far ? 7 : 17 }, (_, i, n = far ? 6 : 16) => { const u = (1 - Math.cos(i / n * Math.PI)) / 2, k = Math.sin(Math.PI * u ** .72) ** .62 + .002; return Array.from({ length: far ? 8 : 18 }, (_, j, p = far ? 8 : 18) => { const a = j / p * Math.PI * 2; return [mainX + len * (.44 - u), -r * .60 + Math.cos(a) * r * .33 * k, side * (r * .80 + Math.sin(a) * r * .46 * k)]; }); }));
    body.add(mesh(g, bodyPaint));
  }

  // ---- places metal cracks ----
  const spots = far ? [] : findSpots(m, { body, tail, stab, wings, wheels, win0, pitch, hingeY, engines });

  // Tears a wing off outside its engine and gives you the loose piece, already where it was. The stump stays on.
  function breakWing(i) {
    const o = wings[i];
    if (o.snapped) return null;
    const s = clamp(m.mount === 'wing' ? m.es[0] + (jet ? .07 : er * 1.1 / b) : .22, .2, .6), cut = s * b, out = group(o.w), B = o.bend, up = m.rise(s) + m.lift(B, s), side = o.side, ch = m.chord(s);
    const q = copyOf(o.mesh.material); borrowed.push(q);
    const loose = mesh(split(o.mesh, v => Math.abs(v.z) < cut), q); loose.customDepthMaterial = q.userData.shadow; loose.frustumCulled = false; out.add(loose);
    // everything outboard goes with it
    for (const x of [...o.engines, ...o.ribs]) if (x.s > s) out.add(x.g);
    out.add(o.tk);
    // torn ends
    const ring = []; for (const c of [.98, .8, .6, .42, .26, .12, .03]) ring.push([c, 1]); for (const c of [.0, .06, .2, .36, .55, .75, .92]) ring.push([c, -1]);
    for (const [parent, dir] of [[o.w, side], [out, -side]]) {
      const kit = new Kit(), n = new T.Vector3(0, 0, dir), pts = ring.map(([c, k]) => { const p = wingPoint(m, s, c, k, side); return [p[0], p[1] + m.lift(B, s), side * cut + dir * .02]; });
      tear(kit, pts, n, ch * .16); innards(kit, new T.Vector3(m.lead(s) - ch * .4, up, side * cut), n, ch * .16, ch * m.thick(s) * .5);
      const t = small(kit); if (parent === o.w) { const g = group(o.w); g.add(t); t.position.y = -m.lift(B, s); o.ribs.push({ s, g, raw: true }); } else parent.add(t);
    }
    o.snapped = 1;
    // move the pivot to the middle of the piece, so it tumbles properly
    const c = new T.Vector3(m.lead(.7) - ch * .4, m.rise(.7) + m.lift(B, .7), side * b * .7); out.children.forEach(x => x.position.sub(c)); out.position.copy(c);
    o.set(B);
    return out;
  }

  // Breaks the body behind the cockpit and in front of the tail. Gives you the front and the back; the middle keeps the wings.
  let broken = false;
  function breakBody() {
    if (broken) return [];
    broken = true;
    const [x0, x1] = m.cuts, front = group(plane), back = group(plane), loose = [];
    for (const [g, keep] of [[front, v => v.x < x0], [back, v => v.x > x1]]) g.add(mesh(split(skin, keep), bodyPaint));
    back.add(tail);
    engines.forEach(e => { if (e.parent === body) back.add(e); });
    for (const [x, dir, a, c] of [[x0, 1, body, front], [x1, -1, body, back]]) for (const [g, d2] of [[a, dir], [c, -dir]]) {
      const kit = new Kit(); tear(kit, Array.from({ length: 22 }, (_, j) => m.skinAt(x, j / 22 * Math.PI * 2)), new T.Vector3(d2, 0, 0), r * .34);
      seats(kit, m.section(x)[1], x - d2 * .5, d2, 1); g.add(small(kit));
    }
    if (trims) { const f = split(trims, v => v.x < x0); front.add(mesh(f, parts())); back.add(mesh(split(trims, v => v.x > x1), parts())); }
    for (const [g, x] of [[front, (x0 + L / 2) / 2], [back, (x1 - L / 2) / 2]]) { g.children.forEach(o => (o.position.x -= x)); g.position.x = x; loose.push(g); }
    return loose;
  }

  const api = {
    breakWing, breakBody,
    // 0 calm, 1 about to go: the wing skin buckles
    stress(k) { wings.forEach(w => { w.mesh.material.userData.u.uStress.value = clamp((k - .62) / .38, 0, 1); }); },
    root: top, plane, body, tail, wings, gear, wheels, props, engines, spots, H, L, r, span: d.span, size: m,
    pickables: [skin, hump, finMesh, ...stabs, ...wings.map(w => w.mesh), ...wheels.map(w => w.children[0])],
    bend(B) { wings.forEach(w => w.set(B)); },
    flaps(k) { wings.forEach(w => { w.mesh.material.userData.u.uFlap.value = k * (m.flaps ? .62 : .42); }); },
    // off: numbers of the engines that are stopped. They wind down instead of freezing.
    spin(v, dt, off = []) {
      for (const w of wings) if (w.snapped) w.set(w.bend * Math.exp(-dt * 7));     // a broken stump springs back
      props.forEach((o, i) => {
        const want = off.includes(i) ? 0 : v; o.speed += (want - o.speed) * (want < o.speed && off.includes(i) ? 1 - Math.exp(-dt * 1.4) : 1);
        o.pr.rotation.x += Math.min(o.speed, 14) * dt * 3;
        if (o.disc) { const fast = o.speed > 6; o.disc.visible = o.speed > 3; o.blades.visible = !fast; o.disc.rotation.x += o.speed * dt * .35; }
      });
    },
    gearUp(k) {
      const f = 1 - clamp(k, 0, 1), e = f * f * (3 - 2 * f);
      wheels.forEach(g => { if (g.parent !== gear) return; const [x, y, z] = g.userData.fold; g.rotation.set(x * e, y * e, z * e); g.visible = k > .03; });
      api.flaps(clamp(k, 0, 1) * .55);
    },
    dispose() {
      top.removeFromParent();
      own.forEach(g => g.dispose());
      borrowed.forEach(give);
    },
  };
  api.bend(-.012 * b); api.gearUp(1);
  return api;
}

function findSpots(m, { body, tail, stab, wings, wheels, win0, pitch, hingeY, engines }) {
  const { L, r, H } = m, out = [], v = (x, y, z) => new T.Vector3(x, y, z);
  const add = (id, name, obj, pos, normal, along, size, view) => out.push({ id, name, obj, pos, normal: normal.normalize(), along: along.normalize(), size: size * m.size, view: view * m.size });
  const onBody = (x, a) => { const p = v(...m.skinAt(x, a)), q = v(...m.skinAt(x, a + .01)).sub(p), f = v(...m.skinAt(x + .05, a)).sub(p); return [p, f.cross(q).multiplyScalar(-1).normalize()]; };
  for (const w of wings) {
    const R = w.side > 0 ? 'R' : 'L', over = 1, at = (id, name, s, c, o, along, size, view) => { const g = w.rib(s), p = wingPoint(m, s, c, o, w.side); add(id + R, name, g, v(p[0], p[1] - m.rise(s), 0), v(0, o, 0), along, size, view); };
    at('root', 'Where the wing meets the body', Math.min(.3, r * 1.12 / m.b), .34, over, v(1, 0, .12), .5, 3);
    at('spar', 'Middle of the wing', .48, .32, over, v(1, 0, .1), .42, 3);
    at('tank', 'Fuel tank seam', m.tip === 'tank' ? .985 : .7, .42, m.tip === 'tank' ? 1 : -1, v(1, 0, 0), .3, 2.4);
    if (m.mount === 'wing') at('mount', 'Engine mount', Math.min(.97, m.es[0] + (m.er * 1.1) / m.b), .16, m.low ? -1 : 1, v(0, 0, 1), .32, 3);
    else { const e = engines[w.side > 0 ? 0 : 1]; add('mount' + R, 'Engine mount', e, v(0, m.er * .16, -w.side * (m.er * 1.28)), v(0, 1, 0), v(1, 0, 0), .32, 3); }
    const g = wheels[w.side > 0 ? 0 : 1]; add('gear' + R, 'Top of the wheel leg', g, v(.09 * m.size, -.22 * m.size, 0), v(1, 0, 0), v(0, 0, 1), .16, 2.2);
  }
  const wa = Math.PI / 2 - .24;                                             // the height of the windows, as an angle
  for (const s of [1, -1]) { const x = L / 2 - win0 - pitch - .13, [p, n] = onBody(x, s * (wa - .16)); add('window' + (s > 0 ? 'R' : 'L'), 'Corner of a window', body, p, n, v(-1, .6, 0), .26, 2.2); }
  { const x = L / 2 - (win0 - pitch * .5 - .75) - .40, [p, n] = onBody(x, -(Math.PI / 2 - .15 - Math.min(.93, r * .62) / r + .06)); add('doorL', 'Corner of the door', body, p, n, v(-1, .8, 0), .32, 2.4); }
  { const [p, n] = onBody(L / 2 - m.nl * .5, -.95); add('cockpit', 'Cockpit window post', body, p, n, v(.2, 1, 0), .16, 2.2); }
  { const [p, n] = onBody(-L / 2 + m.tl * 1.15, Math.PI * .86); add('belly', 'Belly seam', body, p, n, v(1, 0, 0), .5, 3); }
  { const tk = m.finRoot * .105 * .5; add('tail', 'Bottom of the fin', tail, v(m.finX - m.finRoot * .45 - m.th * .12 * m.finLean, m.finY + m.th * .12, tk), v(0, 0, 1), v(1, .1, 0), .4, 3); }
  add('stab', 'Tailplane hinge', stab, v(-m.sc * .05, m.sc * .05, m.sb * .16), v(0, 1, 0), v(0, 0, 1), .3, 2.6);
  void H; void hingeY;
  return out;
}

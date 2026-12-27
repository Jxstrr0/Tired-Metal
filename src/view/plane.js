// Builds the 3D plane from a design. Every choice changes something you can see.
// Its parts are in plane/: shape.js measures it, paint.js paints it, and each kind of part has its own file.
// To look at one up close: node tools/studio.mjs
import * as T from 'three';
import { bodySkin, fairing, holdBits, trinkets } from './plane/body.js';
import { inksFor } from './plane/bits.js';
import { inks, part } from './plane/models.js';
import { breakBody, breakWing } from './plane/break.js';
import { engineMaker } from './plane/engine.js';
import { addGear } from './plane/gear.js';
import { Kit, clamp, skinOf } from './plane/geo.js';
import { give, glass, lettering, parts, take, underneath } from './plane/paint.js';
import { measure } from './plane/shape.js';
import { findSpots } from './plane/spots.js';
import { bullet, fin, tailplane } from './plane/tail.js';
import { addWing } from './plane/wing.js';

// Three colours for each new model of plane: main, second, dark.
const LIVERIES = [
  ['#d3271e', '#f08a1c', '#6d1a36'],
  ['#1657b4', '#1fa3c8', '#0f2c57'],
  ['#0e7a5f', '#f2b51d', '#123b3a'],
  ['#6a2c91', '#e5447a', '#2b1746'],
  ['#e0483e', '#8fb7cf', '#1d2738'],
];
export const liveryOf = (mk) => LIVERIES[(Math.max(1, mk) - 1) % LIVERIES.length];
const STRIPES = { dials: 0, glass: 1, wire: 2, solo: 2 }; // the paint scheme goes with the cockpit's era
const SKIN = { alu: 0, bonded: 1, lithium: 2, carbon: 3, thermo: 4, heal: 5 };
const NAME = 'LONGLIGHT';
const LETTERS = 'ABCDEFGHJKLMNPRSTUVWXYZ';

// mk: which model it is, for the colours. tired: 0 new to 1 worn out.
// opts: far (a simpler plane for the map), colors, name, style
export function buildPlane(d, mk = 1, tired = 0, opts = {}) {
  const p = workshop(d, mk, clamp(tired, 0, 1), opts),
    { m } = p;
  const body = addBody(p, mk, opts.name || NAME),
    tail = addTail(p),
    engine = engineMaker(p);
  const wings = [1, -1].map((side) => addWing(p, side, engine));
  addOtherEngines(p, engine, tail.tail);
  const { gear, wheels } = addGear(p, body.paint),
    spots = p.far ? [] : findSpots(m, { ...p, ...body, ...tail, wings, wheels });

  if (!p.far) p.top.add(contact(p, wheels));

  let broken = false,
    folded = 0;
  const plane = {
    root: p.top,
    plane: p.plane, // everything, sitting H above the ground
    body: p.body,
    tail: tail.tail,
    engines: p.engines,
    props: p.props,
    wings,
    gear,
    wheels,
    spots, // where metal cracks
    pickables: [body.skin, body.hump, ...tail.skins, ...wings.map((w) => w.mesh), ...wheels.flatMap((g) => g.children)],
    H: m.H,
    L: m.L,
    r: m.r,
    span: d.span,
    size: m,
    sounds: { id: m.engine, jet: m.jet, count: m.count }, // for sound.js

    // how far the wing tips bend up, in metres
    bend: (B) => wings.forEach((w) => w.set(B)),
    // 0 calm, 1 about to go: the wing skin buckles
    stress: (k) => wings.forEach((w) => (dial(w).uStress.value = clamp((k - 0.62) / 0.38, 0, 1))),
    // 0 tucked in, 1 all the way out
    flaps: (k) => wings.forEach((w) => (dial(w).uFlap.value = k * (m.flaps ? 0.62 : 0.42))),
    // 1 down, 0 folded away. The flaps come in with the wheels.
    gearUp(k) {
      if (k < 1 && folded) plane.fold(0);
      foldGear(gear, wheels, 1 - clamp(k, 0, 1));
      plane.flaps(clamp(k, 0, 1) * 0.55);
    },
    // 1 with the wing tips folded up, as they stand when parked. The engines starting brings them down.
    fold(k) {
      if (m.tip !== 'fold') return;
      folded = clamp(k, 0, 1);
      wings.forEach((w) => w.snapped || w.fold(folded * folded * (3 - 2 * folded)));
    },
    // The pilot's hands and feet, each -1 to 1: nose up, roll right, nose right
    steer({ pitch = 0, roll = 0, yaw = 0 }) {
      wings.forEach((w) => (dial(w).uAileron.value = roll * w.side * 0.36));
      tail.skins.forEach((o, i) => (dial(o).uSwing.value = i ? pitch * 0.38 : yaw * 0.4));
    },
    // Turn the wheels for a plane going v metres a second. Past a point they only blur, so they stop speeding up.
    roll(v, dt) {
      for (const g of wheels) if (g.parent === gear) for (const o of g.userData.axles) o.rotation.z -= Math.min(v / o.userData.R, 34) * dt;
    },
    // off: numbers of the engines that have stopped
    spin(v, dt, off = []) {
      if (folded && v) plane.fold(folded - dt * 0.8);
      for (const w of wings) if (w.snapped) w.set(w.bend * Math.exp(-dt * 7)); // a broken stump springs back
      p.props.forEach((prop, i) => turn(prop, off.includes(i) ? 0 : v, dt, off.includes(i)));
    },

    // These two hand you the loose pieces, still where they were, ready to throw.
    breakWing: (i) => breakWing(p, wings[i]),
    breakBody() {
      if (broken) return [];
      broken = true;
      return breakBody(p, { ...body, tail: tail.tail });
    },

    dispose() {
      p.top.removeFromParent();
      p.own.forEach((shape) => shape.dispose());
      p.borrowed.forEach(give);
    },
  };
  plane.bend(-0.012 * m.b); // they droop a little on the ground
  plane.gearUp(1);
  if (!p.far) plane.fold(1);
  return plane;
}

const dial = (o) => (o.mesh || o).material.userData.u;

// Soft shade on the ground: one long patch under the body and a small dark one under each leg's wheels.
function contact(p, wheels) {
  const { m, d } = p,
    pos = [],
    uv = [],
    dark = [],
    index = [];
  const patch = (x, z, long, wide, k) => {
    const o = pos.length / 3;
    for (const [u, v] of [
      [0, 0],
      [0, 1],
      [1, 1],
      [1, 0],
    ]) {
      pos.push(x + (u * 2 - 1) * long, 0.01, z + (v * 2 - 1) * wide);
      uv.push(u, v);
      dark.push(k);
    }
    index.push(o, o + 1, o + 2, o, o + 2, o + 3);
  };
  patch(0, 0, m.L * 0.56, m.r * 2.6, 0.38);
  for (const g of wheels) patch(g.position.x, g.position.z, m.wheel * 1.25, m.wheelW * (m.r < 1.32 ? 1.7 : 3), d.fat ? 0.8 : 0.7);
  const g = new T.BufferGeometry();
  g.setAttribute('position', new T.Float32BufferAttribute(pos, 3));
  g.setAttribute('uv', new T.Float32BufferAttribute(uv, 2));
  g.setAttribute('aDark', new T.Float32BufferAttribute(dark, 1));
  g.setIndex(index);
  const o = p.mesh(g, underneath(), false);
  o.renderOrder = -1;
  return o;
}

// What every part needs: the measurements, and helpers that remember what to clean up afterwards.
function workshop(d, mk, tired, opts) {
  const m = measure(d),
    own = [],
    borrowed = [],
    style = opts.style ?? STRIPES[m.deck];
  m.colors = opts.colors || liveryOf(mk);
  const [main, second, dark] = m.colors.map((c) => new T.Color(c));
  const common = {
    uTired: tired,
    uSkin: SKIN[m.skin] ?? 0,
    uR: m.r,
    uL: m.L,
    uSeed: mk,
    uC0: main,
    uC1: second,
    uC2: dark,
    uBase: new T.Color(style > 1.5 ? '#f7f8f9' : '#f3f1ea'),
    uStyle: style,
  };
  // paint comes from a shared shelf (take and give), so changing the design never stops to prepare new paint
  const paint = (kind, values) => {
    const material = take(kind, { ...common, ...values });
    borrowed.push(material);
    return material;
  };
  const mesh = (shape, material, shadow = true) => {
    const o = new T.Mesh(shape, material);
    o.castShadow = o.receiveShadow = shadow;
    own.push(shape);
    return o;
  };
  const small = (kit) => mesh(kit.geometry(), parts()),
    kit = () => new Kit(tired),
    ink = inks({ main: [m.colors[0], 0, 0.24] });
  const group = (parent, x = 0, y = 0, z = 0) => {
    const g = new T.Group();
    g.position.set(x, y, z);
    parent.add(g);
    return g;
  };
  const top = new T.Group(),
    plane = group(top, 0, m.H, 0),
    body = group(plane);
  return {
    d,
    m,
    style,
    far: !!opts.far,
    own,
    borrowed,
    paint,
    mesh,
    small,
    kit,
    ink,
    group,
    top,
    plane,
    body,
    engines: [],
    props: [],
  };
}

// Where the windows start and stop, measured from the nose, and how far apart they are.
function windows({ d, m }) {
  const across = m.r < 1.3 ? 3 : m.r < 1.7 ? 4 : m.r < 2.2 ? 6 : 8.5,
    rows = Math.max(3, Math.round(d.seats / across)),
    win0 = m.nl * 1.02 + 0.95 + m.r * 0.1,
    end = m.L - m.tl * 0.8;
  return { win0, end, pitch: clamp((end - win0) / rows, 0.5, 1.15) };
}

function addBody(p, mk, name) {
  const { m, style, far, mesh } = p,
    { win0, end, pitch } = windows(p),
    letter = (k) => LETTERS[k % LETTERS.length];
  const nameRoom = m.low ? (end - win0) * 0.6 : m.L / 2 - m.wx - m.root * 0.57 - m.r * 0.4 - win0;
  const paint = p.paint('body', {
    uNose: m.nl,
    uTail: m.tl,
    uPitch: pitch,
    uWin0: win0,
    uWin1: win0 + Math.floor((end - win0) / pitch) * pitch,
    uDeck: style > 1.5 ? 2 : m.deck === 'glass' ? 1 : 0,
    uReg: m.mount === 'tail' ? m.tl * 1.12 : m.tl * 0.74,
    uName: new T.Vector2(win0 - 0.1, Math.min(m.r * (style > 0.5 ? 6 : 4.6), nameRoom)),
    uWing: new T.Vector3(m.wx, m.root * 0.62, m.wy),
    uPanes: !far && part('nose_' + m.deck) ? 0 : 1, // paint the cockpit windows on, or leave it to the real ones
    uOpen: m.build === 'open' ? 1 : 0,
    uStab: new T.Vector3(-m.L / 2 + m.r * 0.9 + m.sc * 0.5, m.sc * 0.62, m.tTail ? 0 : 1), // where a low tailplane tilts
    uText: lettering(name, `C-G${letter(mk * 7)}${letter(mk * 11 + 4)}${letter(mk * 5 + 9)}`),
  });
  const skin = mesh(bodySkin(m, far), paint),
    hump = mesh(fairing(m, far), paint);
  p.body.add(skin, hump);
  let trims = null;
  if (!far) {
    const kit = p.kit();
    trinkets(kit, m);
    if (m.store) holdBits(p, kit);
    trims = p.small(kit);
    p.body.add(trims);
  }
  const cabin = !far && cockpit(m.deck);
  if (cabin) {
    cabin.position.x = m.L / 2;
    cabin.scale.setScalar(m.r);
    p.body.add(cabin);
  }
  return { skin, hump, trims, cabin, paint, win0, pitch };
}

// The cockpit and its windows are the same on every plane with that kind of cockpit, so they're only made once.
const cabins = {};
function cockpit(deck) {
  if (!part('cockpit_' + deck)) return null;
  const [room, panes] = (cabins[deck] ||= [
      new Kit().put(part('cockpit_' + deck), { inks: inks() }).geometry(),
      skinOf(part('glass_' + deck)),
    ]),
    g = new T.Group();
  g.add(new T.Mesh(room, parts()), new T.Mesh(panes, glass()));
  g.children[0].receiveShadow = true;
  return g;
}

function addTail(p) {
  const { m, far, mesh, group } = p,
    tail = group(p.body),
    flat = tailplane(m, far),
    stab = group(tail, flat.x, flat.y, 0),
    look = { uInk: inksFor(p), uReal: far ? 0 : 1, uBoot: m.jet ? 0 : 1 };
  const upright = mesh(fin(m, far), p.paint('tail', { ...look, uFin: 1, uSwing: 0, uSpanM: m.th, uChord: (m.finRoot + m.finTip) / 2 })),
    paint = p.paint('tail', { ...look, uFin: 0, uSwing: 0, uSpanM: m.sb, uChord: m.sc * 0.75 }),
    sides = flat.pieces.map((shape) => mesh(shape, paint));
  tail.add(upright);
  stab.add(...sides);
  if (m.tTail) {
    const kit = p.kit();
    if (!far && part('bullet')) kit.put(part('bullet'), { inks: p.ink, scale: [m.finTip * 1.5, m.finTip * 0.125, m.finTip * 0.125] });
    else kit.add(bullet(m), { color: m.colors[0], rough: 0.25 });
    stab.add(p.small(kit));
  }
  return { tail, stab, skins: [upright, ...sides] };
}

// Engines that don't sit on the wing: one or two pairs at the back, and the third one in the fin.
function addOtherEngines(p, engine, tail) {
  const { m } = p,
    { er, el } = m;
  if (m.mount === 'tail')
    for (const out of m.count === 4 ? [1.32, 3.7] : [1.32])
      // four sit side by side in pairs
      for (const side of [1, -1])
        engine(p.body, side, 'body').position.set(-m.L / 2 + m.tl * 0.82, m.r * 0.34, side * (m.r + er * out));
  if (m.count === 3) {
    const e = engine(tail, 1, null);
    // bare blades have to turn in front of the fin, not through it
    if (m.look.open) e.position.set(m.finX - er * (1.1 * m.finLean - 0.15), m.finY + er * 1.1, 0);
    else if (m.jet) e.position.set(m.finX - m.finRoot * 0.72 - er * 0.4, m.finY + er * 1.12, 0);
    else e.position.set(m.finX - m.th * m.finLean * 0.5 + el * 0.1, m.finY + m.pr + 0.3, 0);
  }
}

// up: 0 standing on its wheels, 1 all folded
function foldGear(gear, wheels, up) {
  const k = up * up * (3 - 2 * up);
  for (const g of wheels) {
    if (g.parent !== gear) continue; // torn off
    g.rotation.set(...g.userData.fold.map((a) => a * k));
    g.visible = up < 0.97;
  }
}

// Turns one propeller or fan. A stopped engine winds down instead of freezing.
function turn(prop, want, dt, stopped) {
  if (stopped && want < prop.speed) prop.speed = lerpTo(prop.speed, want, dt * 1.4);
  else prop.speed = want;
  prop.pr.rotation.x += Math.min(prop.speed, 14) * dt * 3;
  if (!prop.disc) return;
  prop.disc.visible = prop.speed > 3; // at speed you see a blur, not blades
  prop.blades.visible = prop.speed <= 6;
  prop.disc.rotation.x += prop.speed * dt * 0.35;
}
const lerpTo = (a, b, k) => b + (a - b) * Math.exp(-k);

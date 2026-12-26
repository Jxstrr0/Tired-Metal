// Breaking a plane, and what the pieces do next. Every piece is a real Body (physics/body.js): it leaves with the speed it
// had, tumbles through the air, and lies where it stops. The pilots always get out.
import * as sound from '../sound.js';
import { Body } from './physics/body.js';
import { bodyShape, planeShape, wheelShape, wingShape } from './physics/shapes.js';
import { bits, chips, puff, worldPos } from './effects.js';
import { ground, strip } from './stage.js';
import { app, lens } from '../state.js';
import * as THREE from 'three';
import { calm } from '../util.js';

const vec = (x, y, z) => new THREE.Vector3(x, y, z);
const any = THREE.MathUtils.randFloat;

// A shape is measured from the plane's middle. Measure it from the piece's own middle instead.
function from(shape, spot) {
  for (const p of [...shape.points, ...shape.panels ?? []].map((p) => p.at || p).concat(shape.centre)) p.sub(spot);
  return shape;
}

// Let go of a part, and it's on its own. v and w: how it moves and spins, in the world.
export function drop(part, shape, v, w) {
  strip.scene.attach(part);
  const body = new Body(part, shape, v, w);
  bits.push(body);
  return body;
}

// A whole wing, off at the root
export function dropWing(i, v, w) {
  const { size: m, wings } = app.plane,
    wing = wings[i];
  if (!wing.w.parent || wing.lost) return null;
  wing.lost = true;
  return drop(wing.w, from(wingShape(m, app.flight.s.mass, wing.side, 0.02, wing.stub || 1, wing.bend), vec(m.wx, m.wy, 0)), v, w);
}

export function dropWheels(v) {
  const { wheels, gear, H, size } = app.plane;
  wheels.forEach((leg, i) => {
    if (leg.parent !== gear) return;
    const out = i < 2 ? (i ? -1 : 1) : any(-0.3, 0.3);
    drop(leg, wheelShape(size, leg.position.y + H - size.wheel), vec(v.x * any(0.75, 1), any(3, 6), v.z + out * any(2, 6)), vec(out * 2, any(-2, 2), any(-24, -12)));
  });
}

// ---- a wing lets go ----
// It doesn't just fall off. It folds up at the break first, because it's still flying, and then tears free.
const FOLD = 0.2, // seconds, before slow motion stretches it
  FREE = 1.25; // how far round it folds, radians
export function foldWing(i) {
  const { plane } = app,
    f = app.flight,
    wing = plane.wings[i],
    bend = wing.bend,
    piece = plane.breakWing(i),
    { s } = piece.userData,
    m = plane.size;
  wing.stub = s;
  const hinge = new THREE.Group();
  hinge.position.set(m.lead(s) - m.chord(s) * 0.4, m.rise(s) + m.lift(bend, s), wing.side * s * m.b);
  wing.w.add(hinge);
  hinge.updateWorldMatrix(true, false);
  hinge.attach(piece);
  const seam = worldPos(hinge),
    v = f.vel.clone().multiplyScalar(0.8);
  chips(seam, v, 16);
  chips(seam, v.clone().multiplyScalar(0.9), 10, ['#8a9a5b', '#c9ced4', '#aeb6bf']);
  f.fold = { hinge, piece, wing, bend, turn: 0, speed: 1.5 };
}

function keepFolding(dt, f) {
  const { hinge, piece, wing, bend } = f.fold;
  f.fold.speed += (dt * (2 * FREE)) / FOLD ** 2;
  f.fold.turn += f.fold.speed * dt;
  hinge.rotation.x = -wing.side * f.fold.turn;
  if (f.fold.turn < FREE) return;
  const m = app.plane.size,
    shape = from(wingShape(m, f.s.mass, wing.side, wing.stub, 1, bend), piece.userData.from),
    along = vec(1, 0, 0).applyQuaternion(f.body.q),
    // it was swinging round the break, so it leaves that way
    out = worldPos(piece).sub(worldPos(hinge)),
    w = along.multiplyScalar(-wing.side * Math.min(9, f.fold.speed) * 0.55);
  const v = w.clone().cross(out).add(f.body.v).multiplyScalar(0.92);
  drop(piece, shape, v, w.add(vec(any(-1, 1), any(-1, 1), any(1, 3))));
  hinge.removeFromParent();
  f.fold = null;
}

// The rest of the plane, with whatever is left of its wings. It's a Body from here on.
export function loose(f, v = f.vel, w = vec(0, 0, 0)) {
  const { plane } = app,
    { root } = plane;
  // the lean of the plane on its legs belongs to the whole now
  root.quaternion.multiply(plane.plane.quaternion);
  plane.plane.quaternion.identity();
  const shape = planeShape(plane.size, f.s.mass, plane.wings.map((x) => (x.lost ? 0 : x.stub || 1)), 0),
    high = plane.plane.position.y;
  f.body = new Body(root, from(shape, vec(0, -high, 0)), v, w);
  return f.body;
}

export function startFall(i) {
  const f = app.flight,
    m = app.plane.size,
    side = app.plane.wings[i].side,
    ahead = vec(1, 0, 0).applyQuaternion(app.plane.root.quaternion);
  foldWing(i);
  loose(f, f.vel, ahead.clone().multiplyScalar(side * 0.8 + f.roll));
  // the good engine keeps pulling, on one side only
  const e = m.es?.[0] ?? 0,
    other = m.mount === 'wing' ? -side * e * m.b : 0;
  f.body.push = { at: vec(m.wx, m.wy + app.plane.H, other), force: vec(f.s.mass * 1.6, 0, 0) };
}

// One moment of the fall. True once it has hit the ground.
export function tumble(dt, f) {
  if (f.fold) keepFolding(dt, f);
  f.body.move(dt, ground);
  f.pos.copy(f.body.pos).y -= app.plane.H;
  f.vel.copy(f.body.v);
  return f.body.hits > 3 || f.pos.y < ground(f.pos.x, f.pos.z) - app.plane.H;
}

// ---- hitting the ground ----
// The plane comes apart and every piece keeps some of the speed it had. floor: how high the ground is, where it isn't the
// land's own height. slow: how much of the speed is left after the hit.
export function shatter(f, { floor = null, keep = 0.42 } = {}) {
  const { plane } = app,
    m = plane.size,
    v = f.body ? f.body.v.clone() : f.vel.clone(),
    w = f.body ? f.body.w.clone() : vec(0, 0, 0),
    middle = worldPos(plane.body),
    land = floor === null ? ground(middle.x, middle.z) : floor;
  sound.crash();
  lens.shake = 1.6;
  const flat = Math.hypot(v.x, v.z),
    ease = (flat > 60 ? 60 / flat : 1) * keep;
  // each piece's own speed: the plane's, plus what its spin adds out where the piece is
  const own = (part) => {
    const out = worldPos(part).sub(middle),
      u = w.clone().cross(out).multiplyScalar(0.35).add(v);
    return vec(u.x * ease * any(0.7, 1.2) + any(-4, 4), Math.abs(u.y) * any(0.08, 0.2) + any(1, 5), u.z * ease * any(0.7, 1.2) + any(-4, 4));
  };
  const roll = (k) => w.clone().multiplyScalar(0.4).add(vec(any(-k, k), any(-k, k) * 0.7, any(-k, k)));
  const engines = m.mount === 'wing' ? plane.wings.flatMap((x) => x.engines.map((e) => e.g)).filter((g) => g.parent && !flying(g)) : [];
  const [x0, x1] = m.cuts,
    halves = plane.breakBody();
  for (const g of engines) drop(g, engineShape(m), own(g).multiplyScalar(1.25), roll(4));
  plane.wings.forEach((_, i) => dropWing(i, own(plane.wings[i].w), roll(2)));
  halves.forEach((g) => {
    const [a, b] = g.userData.ends;
    drop(g, from(bodyShape(m, f.s.mass, a, b), vec(g.userData.at, 0, 0)), own(g), roll(1.2));
  });
  f.rest = drop(plane.body, bodyShape(m, f.s.mass, x1, x0), own(plane.body), roll(0.8));
  f.body = null;
  // dirt goes up where it hit, and forward with the pieces
  const p = middle.clone().setY(land);
  puff(p.x, p.y + 1, p.z, 3.6, '#8d7f69', 12);
  for (let i = 1; i < 5; i++) puff(p.x + v.x * 0.06 * i, p.y + 1, p.z + v.z * 0.06 * i, 2.4, '#7d705c', 3);
  puff(p.x, p.y + 3, p.z, 2.8, '#4b4f55', 6);
  chips(p.clone().setY(p.y + 2), vec(v.x * ease, 6, v.z * ease), 34);
  chips(p.clone().setY(p.y + 1), vec(v.x * ease * 0.7, 9, v.z * ease * 0.7), 22, ['#5d4d38', '#6f5f47', '#4a4030']); // earth
}
const flying = (g) => bits.some((b) => b.object === g);

const engineShape = (m) => {
  const long = m.el * 0.45,
    wide = m.er * (m.jet ? 1.1 : 0.8),
    points = [];
  for (const x of [-long, long]) for (let i = 0; i < 6; i++) points.push(vec(x, Math.cos(i * 1.047) * wide, Math.sin(i * 1.047) * wide));
  return { mass: 600 * m.size, centre: vec(long * 0.2, 0, 0), spread: [long * 0.5, wide * 0.5, wide * 0.5], points, drag: wide * wide * 3, grip: 0.6, bounce: 0.2 };
};

// ---- down on its belly ----
// The legs are gone and it slides. run: how far it goes before it stops, which the rules of the place decide.
export function bellyDown(f, run, twist) {
  const v = vec(Math.min(46, f.v), Math.min(0, f.vel?.y || 0) - 0.5, 0);
  f.v0 = f.v = v.x;
  dropWheels(v);
  loose(f, v, twist);
  f.body.grip = Math.max(0.3, v.x ** 2 / 2 / 9.81 / run);
}

export function skid(dt, f, dust) {
  const { body } = f,
    was = f.scraped;
  body.move(dt, ground);
  f.vel.copy(body.v);
  f.pos.copy(body.pos).y -= app.plane.H;
  f.x = f.pos.x;
  f.v = body.v.length();
  const low = body.pos.y - ground(body.pos.x, body.pos.z) < app.plane.r * 1.5;
  if (low && !was) {
    // the propellers bite the ground, and that's the end of them
    f.scraped = true;
    sound.crash();
    lens.shake = 1.1;
    for (const { g } of app.plane.wings.flatMap((w) => w.engines)) if (!app.plane.size.jet && g.parent) chips(worldPos(g), vec(f.v * 0.7, 9, 0), 5, ['#23272e', '#f2c230', '#23272e']);
  }
  if (low && f.v > 5 && !calm && Math.random() < dt * (14 + f.v * 1.3)) {
    const side = any(-1, 1);
    puff(body.pos.x - app.plane.L * any(0.1, 0.45), 0.3, body.pos.z + side * app.plane.r, 1.2 + f.v * 0.035, dust);
  }
}

// The outer part of one wing goes in a storm: the tip and the engine or the tank.
export function tearTip(f) {
  const wing = app.plane.wings[0],
    m = app.plane.size;
  sound.snap();
  lens.shake = 1.6;
  const v = f.vel.clone().multiplyScalar(0.75);
  chips(worldPos(wing.tk), v, 18);
  const tip = { mass: 60, centre: vec(0, 0, 0), spread: [0.5, 0.4, 0.4], points: [vec(1, 0, 0), vec(-1, 0, 0), vec(0, 0.3, 0.3)], drag: 0.7 };
  drop(wing.tk, tip, v.clone().add(vec(0, 6, 0)), vec(5, 3, 2));
  drop(wing.e, engineShape(m), v.clone().multiplyScalar(0.95), vec(1.5, 1, -4));
  f.smoke = 1;
}

// How planes move: the numbers behind a flight have to agree with the rules, and nothing may ever fly off to nowhere.
import './three.mjs';
import test from 'node:test';
import assert from 'node:assert/strict';

globalThis.matchMedia ??= () => ({ matches: false, addEventListener() {} });
const THREE = await import('three'),
  sim = await import('../src/sim/index.js'),
  { handling } = await import('../src/play/physics/craft.js'),
  { airborne, fly } = await import('../src/play/physics/air.js'),
  { Legs } = await import('../src/play/physics/legs.js'),
  { Body } = await import('../src/play/physics/body.js'),
  { bodyShape, planeShape, wheelShape, wingShape } = await import('../src/play/physics/shapes.js'),
  { measure } = await import('../src/view/plane/shape.js');

const FIRST = sim.completeDesign({}),
  LIVELY = sim.completeDesign({ span: 24, hp: 1600 }),
  JET = sim.completeDesign({ seats: 150, span: 34, hp: 13000, fuel: 15000, frame: 1.2, engine: 'fan2', wing: 'swept', fat: false }),
  HUGE = sim.completeDesign({ seats: 300, span: 62, hp: 60000, fuel: 80000, frame: 1.3, engine: 'fan2', wing: 'swept', fat: false }),
  ALL = { FIRST, LIVELY, JET, HUGE },
  vec = (x, y, z) => new THREE.Vector3(x, y, z),
  field = () => 0;
const ready = (d, r = sim.place('gravel')) => airborne({ d, r, s: sim.stats(d), head: 0, bank: 0, pos: vec(0, 100, 0) });
const good = (...v) => v.every(Number.isFinite);

test('a take-off uses exactly the runway the rules say, and nobody waits long for it', () => {
  for (const d of Object.values(ALL))
    for (const r of sim.PLACES) {
      const s = sim.stats(d),
        h = handling(d, s, r);
      let v = 0,
        x = 0,
        t = 0;
      while (v < h.vl && t < 60) {
        const fast = h.rush(v) / 240,
          was = v;
        v += h.gain(v) * fast;
        x += ((was + v) / 2) * fast;
        t += 1 / 240;
      }
      assert.ok(Math.abs(x / s.need(r) - 1) < 0.02, `${r.id}: ${x.toFixed(0)} m, and the rules say ${s.need(r).toFixed(0)}`);
      assert.ok(t > 4 && t < 8.7, `${r.id}: ${t.toFixed(1)} s`);
    }
});

test('big planes answer slower, and strong ones climb steeper', () => {
  const [a, b, c] = [LIVELY, JET, HUGE].map((d) => ready(d).h);
  assert.ok(a.pitch > b.pitch && b.pitch > c.pitch);
  assert.ok(a.roll > b.roll && b.roll > c.roll);
  assert.ok(ready(LIVELY).h.climb > ready(FIRST).h.climb);
});

test('left alone, a plane flies straight and level', () => {
  for (const [name, d] of Object.entries(ALL)) {
    const f = ready(d);
    for (let i = 0; i < 600; i++) fly(f, 1 / 60, { g: 1 - f.path });
    assert.ok(Math.abs(f.pos.y - 100) < 5 && Math.abs(f.pos.z) < 0.01, `${name} ended up at ${f.pos.y.toFixed(1)} m`);
  }
});

test('pulling hard in a turn costs speed, and never breaks the numbers', () => {
  for (const d of Object.values(ALL)) {
    const f = ready(d),
      g = f.s.limit * 0.95;
    for (let i = 0; i < 600; i++) fly(f, 1 / 60, { g, bank: Math.acos(1 / g), gust: Math.sin(i), shove: Math.cos(i * 0.7) * 3 });
    assert.ok(good(f.g, f.vfly, f.path, f.bank, f.head, ...f.pos.toArray(), ...f.q.toArray()));
    assert.ok(f.vfly < f.h.speed);
  }
});

test('a parked plane sits level on its legs, and a hard landing settles', () => {
  for (const [name, d] of Object.entries(ALL)) {
    const size = measure(d),
      gear = new THREE.Group(),
      wheel = (x, z) => {
        const g = new THREE.Group();
        g.position.set(x, -1, z);
        gear.add(g);
        return g;
      },
      wheels = [wheel(-size.L * 0.04, 2), wheel(-size.L * 0.04, -2), wheel(size.L * 0.36, 0)],
      legs = new Legs({ size, wheels, gear, H: 2.5, plane: new THREE.Group() }, d, ready(d).h.big);
    Object.assign(legs, { y: legs.sag, vy: -3, pitch: 0.08 });
    for (let i = 0; i < 480; i++) legs.move(1 / 60, {});
    assert.ok(Math.abs(legs.pitch) < 0.02 && Math.abs(legs.y) < 0.1, `${name}: nose ${legs.pitch.toFixed(3)}, height ${legs.y.toFixed(2)}`);
  }
});

test('whatever breaks off comes down, stops, and lies on the ground', () => {
  for (const [name, d] of Object.entries(ALL)) {
    const m = measure(d),
      { mass } = sim.stats(d),
      pieces = {
        wing: wingShape(m, mass, 1, 0.02, 1),
        tip: wingShape(m, mass, -1, 0.6, 1, 2),
        tail: bodyShape(m, mass, -m.L / 2, -m.L * 0.2),
        nose: bodyShape(m, mass, m.L * 0.2, m.L / 2),
        wheel: wheelShape(m, 1.5),
        plane: planeShape(m, mass, [0.5, 1]),
      };
    for (const [part, shape] of Object.entries(pieces)) {
      const thing = new THREE.Object3D();
      thing.position.set(0, 30, 0);
      const body = new Body(thing, shape, vec(55, 3, 4), vec(1, 0.5, -2));
      let t = 0;
      for (; t < 40 && !body.still; t += 1 / 60) body.move(1 / 60, field);
      const low = Math.min(...shape.points.map((p) => p.clone().applyQuaternion(thing.quaternion).add(thing.position).y));
      assert.ok(body.still, `${name} ${part} is still moving after ${t.toFixed(0)} s: ${body.v.length().toFixed(2)} m/s, ${body.w.length().toFixed(2)} rad/s`);
      assert.ok(low > -0.6 && low < 0.3, `${name} ${part} lies ${low.toFixed(2)} m off the ground`);
    }
  }
});

// Breaking the plane: a skin is cut in two along its triangles, and torn metal covers the holes.
import * as T from 'three';
import { Kit, clamp, lerp, loft } from './geo.js';
import { copyOf, parts } from './paint.js';
import { wingPoint } from './wing.js';

// Splits a mesh where `keep` changes its mind about a triangle's middle. The mesh keeps one part; you get the other.
export function split(mesh, keep) {
  const g = mesh.geometry,
    p = g.attributes.position,
    ix = g.index.array,
    mine = [],
    rest = [],
    v = new T.Vector3();
  for (let i = 0; i < ix.length; i += 3) {
    v.set(0, 0, 0);
    for (let k = 0; k < 3; k++) {
      v.x += p.getX(ix[i + k]) / 3;
      v.y += p.getY(ix[i + k]) / 3;
      v.z += p.getZ(ix[i + k]) / 3;
    }
    (keep(v) ? mine : rest).push(ix[i], ix[i + 1], ix[i + 2]);
  }
  const other = new T.BufferGeometry();
  for (const k in g.attributes) other.setAttribute(k, g.attributes[k]); // the points themselves are shared
  other.setIndex(rest);
  g.setIndex(mine);
  return other;
}

const RAW = { color: '#c9ced4', metal: 0.9, rough: 0.34 },
  DARK = { color: '#1a1c1f', rough: 0.9 },
  PRIMER = { color: '#8a9a5b', rough: 0.7 }; // bare metal inside is painted green
let k = 3;
const dice = () => (k = (k * 16807) % 2147483647) / 2147483647;

// Torn metal round a hole. ring: points on the edge; out: which way the broken end faces.
export function tear(kit, ring, out, size) {
  const n = ring.length,
    c = [0, 1, 2].map((a) => ring.reduce((s, p) => s + p[a], 0) / n),
    o = out.toArray(),
    at = (p, q, d) => p.map((v, a) => lerp(v, c[a], q) + o[a] * d);
  // the dark inside, set back a little, seen from both sides
  const deep = ring.map((p) => at(p, 0.03, -size * 0.5)),
    flat = [deep, deep.map(() => c.map((v, a) => v - o[a] * size * 0.5))];
  for (const flip of [false, true]) kit.add(loft(flat, { flip }), DARK);
  // the raw inner edge
  for (const flip of [false, true])
    kit.add(
      loft([ring.map((p) => at(p, 0.015, size * 0.1)), ring.map((p) => at(p, 0.06, -size * 0.5))], { flip }),
      PRIMER,
    );
  // peeled strips of skin
  for (let i = 0; i < n; i++) {
    const a = ring[i],
      b = ring[(i + 1) % n],
      len = size * (0.25 + dice() * 1.1),
      curl = (dice() - 0.35) * 0.35,
      tip = at(
        a.map((v, j) => lerp(v, b[j], 0.2 + dice() * 0.6)),
        curl,
        len,
      ),
      A = at(a, 0, -size * 0.12),
      B = at(b, 0, -size * 0.12),
      g = new T.BufferGeometry();
    const mid = at(
      a.map((v, j) => lerp(v, b[j], 0.5)),
      curl * 0.3,
      len * 0.5,
    );
    g.setAttribute(
      'position',
      new T.Float32BufferAttribute(
        [
          ...A,
          ...B,
          ...mid,
          ...mid,
          ...B,
          ...tip,
          ...A,
          ...mid,
          ...tip,
          ...B,
          ...A,
          ...mid,
          ...B,
          ...mid,
          ...tip,
          ...mid,
          ...A,
          ...tip,
        ],
        3,
      ),
    );
    g.computeVertexNormals();
    kit.add(g, RAW);
  }
}

// Beams and wires left sticking out of a broken wing.
export function innards(kit, from, out, size, high) {
  for (const x of [-1, 1]) {
    const a = from.clone().add(new T.Vector3(x * size * 1.6, 0, 0)),
      len = size * (1 + dice() * 1.4),
      b = a
        .clone()
        .addScaledVector(out, len)
        .add(new T.Vector3((dice() - 0.5) * size * 0.5, (dice() - 0.2) * size * 0.7, 0));
    kit.rod(a.clone().addScaledVector(out, -size).toArray(), b.toArray(), high * 0.28, PRIMER, 4, high * 0.16);
  }
  for (let i = 0; i < 6; i++) {
    let p = from
        .clone()
        .add(new T.Vector3((dice() - 0.5) * size * 4, (dice() - 0.5) * high, 0))
        .addScaledVector(out, -size * 0.4),
      col = ['#d9352b', '#1c5fb8', '#f2c230', '#20242a'][i % 4];
    for (let j = 0; j < 4; j++) {
      const q = p
        .clone()
        .addScaledVector(out, size * (0.35 + dice() * 0.3))
        .add(new T.Vector3((dice() - 0.5) * size * 0.7, -j * size * 0.12 + (dice() - 0.5) * size * 0.4, 0));
      kit.rod(p.toArray(), q.toArray(), 0.014, { color: col, rough: 0.5 }, 4);
      p = q;
    }
  }
}

// A few rows of seats, for when the body opens up.
export function seats(kit, r, x, dir, rows) {
  for (let i = 0; i < rows; i++)
    for (const z of [-0.62, -0.3, 0.3, 0.62]) {
      const w = r * 0.27,
        y = -r * 0.42,
        px = x + dir * (i * 0.8 + 0.1),
        col = { color: '#2d5f8f', rough: 0.85 };
      kit.add(new T.BoxGeometry(0.42, 0.12, w), { ...col, at: [px, y, z * r] });
      kit.add(new T.BoxGeometry(0.1, 0.62, w), { ...col, at: [px - 0.24, y + 0.32, z * r], rot: [0, 0, 0.16] });
      kit.add(new T.BoxGeometry(0.105, 0.16, w * 0.8), {
        color: '#f1efe6',
        rough: 0.8,
        at: [px - 0.27, y + 0.55, z * r],
        rot: [0, 0, 0.16],
      });
    }
  for (const flip of [false, true])
    kit.add(
      loft(
        [
          [
            [x - dir * 0.8, -r * 0.52, -r * 0.82],
            [x - dir * 0.8, -r * 0.52, r * 0.82],
          ],
          [
            [x + dir * (rows * 0.8 + 0.2), -r * 0.52, -r * 0.82],
            [x + dir * (rows * 0.8 + 0.2), -r * 0.52, r * 0.82],
          ],
        ],
        { closed: false, flip },
      ),
      { color: '#6b7178', rough: 0.9 },
    );
}

// The outline of the wing at s, once round: over the top from the back, then under it.
const wingEdge = (m, s, side, x) =>
  [
    ...[0.98, 0.8, 0.6, 0.42, 0.26, 0.12, 0.03].map((c) => [c, 1]),
    ...[0, 0.06, 0.2, 0.36, 0.55, 0.75, 0.92].map((c) => [c, -1]),
  ].map(([c, over]) => {
    const q = wingPoint(m, s, c, over, side);
    return [q[0], q[1] + x.lift, x.z];
  });

// Tears a wing off outside its first engine and gives you the loose piece, already where it was. The stump stays on.
export function breakWing(p, wing) {
  if (wing.snapped) return null;
  wing.snapped = 1;
  const { m, group } = p,
    { w, side, bend } = wing,
    s = clamp(m.mount === 'wing' ? m.es[0] + (m.jet ? 0.07 : (m.er * 1.1) / m.b) : 0.22, 0.2, 0.6),
    cut = s * m.b,
    chord = m.chord(s),
    lift = m.lift(bend, s),
    out = group(w);
  const paint = copyOf(wing.mesh.material);
  p.borrowed.push(paint);
  const skin = split(wing.mesh, (v) => Math.abs(v.z) < cut),
    loose = p.mesh(skin, paint);
  loose.customDepthMaterial = paint.userData.shadow;
  loose.frustumCulled = false;
  out.add(loose, wing.tk);
  if (wing.st) out.add(wing.st); // the brace goes with the piece it holds up
  for (const x of [...wing.engines, ...wing.ribs]) if (x.s > s) out.add(x.g);

  // torn metal on both ends. dir: which way that end faces
  const torn = (dir) => {
    const kit = new Kit(),
      face = new T.Vector3(0, 0, dir),
      middle = new T.Vector3(m.lead(s) - chord * 0.4, m.rise(s) + lift, side * cut);
    tear(kit, wingEdge(m, s, side, { lift, z: side * cut + dir * 0.02 }), face, chord * 0.16);
    innards(kit, middle, face, chord * 0.16, chord * m.thick(s) * 0.5);
    return p.small(kit);
  };
  out.add(torn(-side));
  const stump = { s, g: group(w), flat: true },
    end = torn(side);
  end.position.y = -lift;
  stump.g.add(end);
  wing.ribs.push(stump);

  // move the pivot to the middle of the loose piece, so it tumbles properly
  const c = new T.Vector3(m.lead(0.7) - chord * 0.4, m.rise(0.7) + m.lift(bend, 0.7), side * m.b * 0.7);
  out.children.forEach((x) => x.position.sub(c));
  out.position.copy(c);
  out.userData = { s, from: c.clone().add(w.position) }; // where it broke, and where its pivot was, from the plane's middle
  wing.set(bend);
  return out;
}

// Breaks the body behind the cockpit and in front of the tail. Gives you the front and the back; the middle keeps the wings.
export function breakBody(p, { skin, trims, cabin, tail, paint }) {
  const { m, body } = p,
    [x0, x1] = m.cuts,
    front = p.group(p.plane),
    back = p.group(p.plane),
    inFront = (v) => v.x < x0,
    behind = (v) => v.x > x1;
  front.add(p.mesh(split(skin, inFront), paint));
  back.add(p.mesh(split(skin, behind), paint), tail);
  if (cabin) front.add(cabin);
  if (trims) {
    front.add(p.mesh(split(trims, inFront), parts()));
    back.add(p.mesh(split(trims, behind), parts()));
  }
  p.engines.forEach((e) => {
    if (e.parent === body) back.add(e);
  });
  // a torn end with a row of seats behind it. dir: which way that end faces
  const torn = (x, dir) => {
    const kit = new Kit(),
      ring = Array.from({ length: 22 }, (_, j) => m.skinAt(x, (j / 22) * Math.PI * 2));
    tear(kit, ring, new T.Vector3(dir, 0, 0), m.r * 0.34);
    seats(kit, m.section(x)[1], x - dir * 0.5, dir, 1);
    return p.small(kit);
  };
  body.add(torn(x0, 1), torn(x1, -1));
  front.add(torn(x0, -1));
  back.add(torn(x1, 1));
  // pivots in the middle of each piece
  const centre = (g, a, b) => {
    const x = (a + b) / 2;
    g.children.forEach((o) => (o.position.x -= x));
    g.position.x = x;
    g.userData = { at: x, ends: [a, b] };
  };
  centre(front, x0, m.L / 2);
  centre(back, -m.L / 2, x1);
  return [front, back];
}

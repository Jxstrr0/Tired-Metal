// Draws cracks and repairs on the 3D plane, as thin stickers bent to fit the skin.
// Every plane shares one small painted picture, because iPhones are tight on canvas memory.
import * as T from 'three';
import { metal, crackShows, JOINTS, PLAIN } from '../sim/fatigue.js';

// Where each sticker sits in the shared picture: [x, y, wide, high] in pixels of 512 by 512.
const CELLS = {
  crack: [0, 0, 512, 128],
  scratch: [0, 128, 512, 128],
  plate: [0, 256, 256, 256],
  hole: [256, 256, 128, 128],
  ring: [256, 384, 128, 128],
  soot: [384, 256, 128, 256],
};
let mats;
function paint() {
  const c = document.createElement('canvas');
  c.width = c.height = 512;
  const g = c.getContext('2d');
  let k = 41;
  const rnd = () => (k = (k * 16807) % 2147483647) / 2147483647;
  // A crack: starts at a rivet, wanders, forks once, and gets thinner toward the tip. A bright torn edge sits just under the dark line.
  const line = [[14, 64]];
  for (let x = 34; x < 500; x += 9 + rnd() * 13) line.push([x, line.at(-1)[1] * 0.8 + 64 * 0.2 + (rnd() - 0.5) * 25]);
  const fork = [
    line[17],
    ...Array.from({ length: 8 }, (_, i) => [
      line[17][0] + 13 * (i + 1),
      line[17][1] + 5.5 * (i + 1) + (rnd() - 0.5) * 8,
    ]),
  ];
  const run = (pts, colour, w0, dy) => {
    g.strokeStyle = colour;
    g.lineCap = 'round';
    for (let i = 1; i < pts.length; i++) {
      g.lineWidth = Math.max(1.6, w0 * (1 - i / pts.length));
      g.beginPath();
      g.moveTo(pts[i - 1][0], pts[i - 1][1] + dy);
      g.lineTo(pts[i][0], pts[i][1] + dy);
      g.stroke();
    }
  };
  for (const [p, w] of [
    [line, 11],
    [fork, 6],
  ]) {
    run(p, 'rgba(60,44,34,.28)', w * 2.6, 0);
    run(p, 'rgba(255,255,255,.75)', w * 0.9, w * 0.45);
    run(p, '#120d0b', w, 0);
  }
  g.fillStyle = '#8d949b';
  g.beginPath();
  g.arc(14, 64, 11, 0, 7);
  g.fill();
  g.fillStyle = '#2a2523';
  g.beginPath();
  g.arc(14, 64, 4, 0, 7);
  g.fill();
  // Scratches: pale, straight and shallow. They look like something, but the metal still rings.
  for (let i = 0; i < 6; i++) {
    const x = 60 + rnd() * 150,
      y = 160 + rnd() * 60,
      L = 90 + rnd() * 190;
    g.strokeStyle = `rgba(${i % 2 ? '120,126,132' : '88,92,98'},${0.45 + rnd() * 0.35})`;
    g.lineWidth = 1.5 + rnd() * 3;
    g.beginPath();
    g.moveTo(x, y);
    g.lineTo(x + L, y + 14 + rnd() * 8);
    g.stroke();
  }
  // A metal plate with rivets around the edge.
  const m = g.createLinearGradient(0, 262, 256, 506);
  m.addColorStop(0, '#e3e8ec');
  m.addColorStop(0.5, '#b4bcc4');
  m.addColorStop(1, '#cfd6dc');
  g.fillStyle = 'rgba(20,24,30,.5)';
  g.beginPath();
  g.roundRect(5, 263, 248, 246, 34);
  g.fill();
  g.fillStyle = m;
  g.beginPath();
  g.roundRect(8, 262, 240, 238, 32);
  g.fill();
  const rivet = (x, y) => {
    g.fillStyle = '#6d757d';
    g.beginPath();
    g.arc(x + 1.5, y + 2, 7.5, 0, 7);
    g.fill();
    g.fillStyle = '#eef1f3';
    g.beginPath();
    g.arc(x, y, 6, 0, 7);
    g.fill();
  };
  for (let i = 0; i < 6; i++) {
    const a = 32 + i * 38.4;
    rivet(a, 284);
    rivet(a, 478);
    if (i && i < 5) {
      rivet(30, 246 + a + 6);
      rivet(226, 246 + a + 6);
    }
  }
  // The hole drilled at the tip of a crack, the grease-pencil ring around one you've found, and the soot that works its way out.
  g.fillStyle = '#d9dee2';
  g.beginPath();
  g.arc(320, 320, 44, 0, 7);
  g.fill();
  g.fillStyle = '#0c0a0a';
  g.beginPath();
  g.arc(320, 320, 29, 0, 7);
  g.fill();
  // red, with a pale edge so it shows on red paint too
  for (const [colour, width] of [
    ['#fff6e6', 13],
    ['#e0291d', 7],
  ]) {
    g.strokeStyle = colour;
    g.lineWidth = width;
    g.beginPath();
    g.ellipse(320, 448, 54, 50, 0.3, 0.2, 6.6);
    g.stroke();
  }
  g.globalAlpha = 0.5;
  g.lineWidth = 4;
  g.beginPath();
  g.ellipse(321, 446, 50, 54, 0.1, 1, 5);
  g.stroke();
  g.globalAlpha = 1;
  for (let i = 0; i < 26; i++) {
    const x = 448 + (rnd() - 0.5) * 60,
      w = 5 + rnd() * 16,
      L = 90 + rnd() * 150,
      s = g.createLinearGradient(0, 260, 0, 260 + L);
    s.addColorStop(0, 'rgba(46,34,27,0)');
    s.addColorStop(0.18, `rgba(46,34,27,${0.1 + rnd() * 0.16})`);
    s.addColorStop(1, 'rgba(46,34,27,0)');
    g.fillStyle = s;
    g.fillRect(x - w / 2, 260, w, L);
  }
  const t = new T.CanvasTexture(c);
  t.colorSpace = T.SRGBColorSpace;
  t.anisotropy = 4;
  return t;
}
function materials() {
  if (mats) return mats;
  const base = {
    map: paint(),
    transparent: true,
    depthWrite: false,
    polygonOffset: true,
    polygonOffsetFactor: -4,
    polygonOffsetUnits: -4,
  };
  mats = {
    flat: new T.MeshStandardMaterial({ ...base, roughness: 0.8 }),
    metal: new T.MeshStandardMaterial({ ...base, roughness: 0.38, metalness: 0.35 }),
    dark: new T.MeshStandardMaterial({ ...base, color: '#8f9aa6', roughness: 0.35, metalness: 0.45 }),
  };
  return mats;
}
const ray = new T.Raycaster(),
  V = () => new T.Vector3();

// The spot's own flat axes in world space: x along the crack, y across it, z out of the skin.
export function axes(spot) {
  spot.obj.updateWorldMatrix(true, false);
  const m = spot.obj.matrixWorld;
  const at = V().copy(spot.pos).applyMatrix4(m),
    z = V().copy(spot.normal).transformDirection(m),
    x = V().copy(spot.along).transformDirection(m);
  x.addScaledVector(z, -x.dot(z)).normalize();
  return { at, x, y: V().crossVectors(z, x), z };
}
// One sticker, `w` by `h` metres, moved (dx, dy) from the spot and turned by `turn`. Bent to fit whatever skin is under it.
function sticker(targets, spot, cell, w, h, { dx = 0, dy = 0, turn = 0, mat = 'flat', order = 1 } = {}) {
  const { at, x, y, z } = axes(spot),
    nx = 7,
    ny = 7,
    g = new T.PlaneGeometry(1, 1, nx, ny),
    p = g.attributes.position,
    uv = g.attributes.uv,
    [cx, cy, cw, ch] = CELLS[cell],
    cos = Math.cos(turn),
    sin = Math.sin(turn),
    back = V().copy(z).negate();
  // Only the panel right under the spot counts, or a sticker by the engine would fold onto the wing.
  const drop = (q, on) => {
      ray.set(V().copy(q).addScaledVector(z, 0.3), back);
      ray.far = 0.7;
      return ray.intersectObjects(on, false)[0];
    },
    under = drop(at, targets),
    panel = under?.object,
    // Wings bend while they're being drawn, so the shape the ray hits can be a little off from the skin you see.
    bent = under && spot.bends ? V().copy(at).sub(under.point) : V();
  for (let i = 0; i < p.count; i++) {
    const a = p.getX(i) * w,
      b = p.getY(i) * h,
      u = dx + a * cos - b * sin,
      v = dy + a * sin + b * cos,
      q = V();
    // Off the edge of the panel, pull the corner back in until it's over metal again.
    for (let pull = 1, hit; pull > 0.3; pull -= 0.12) {
      q.copy(at)
        .addScaledVector(x, u * pull)
        .addScaledVector(y, v * pull);
      if (!panel) break;
      hit = drop(q, [panel]);
      if (hit) {
        q.copy(hit.point).add(bent);
        break;
      }
    }
    q.addScaledVector(z, 0.006 + order * 0.002);
    spot.obj.worldToLocal(q);
    p.setXYZ(i, q.x, q.y, q.z);
    uv.setXY(i, (cx + uv.getX(i) * cw) / 512, 1 - (cy + (1 - uv.getY(i)) * ch) / 512);
  }
  g.computeVertexNormals();
  const o = new T.Mesh(g, materials()[mat]);
  o.renderOrder = order;
  o.receiveShadow = true;
  o.userData.sticker = true;
  spot.obj.add(o);
  return o;
}
// How long a crack is drawn. Real ones are too small for a phone, so short ones are stretched the most.
export const drawn = (mm, size) => size * (0.3 + 0.7 * Math.min(1, mm / 110) ** 0.7);

// Puts one plane's damage and repairs on its model. Call undress() on the result before the plane is thrown away or drawn again.
// `scuffs` is a list of spot ids that get a harmless scratch, for the inspection.
export function dress(P, p, { spots, t = PLAIN, scuffs = [], targets } = {}) {
  const made = [],
    m = metal(p);
  P.root.updateWorldMatrix(true, true);
  targets ??= P.pickables ?? skins(P);
  const put = (...a) => made.push(sticker(targets, ...a));
  for (const id in JOINTS) {
    const g = m[id],
      spot = spots.find((s) => s.id === g.spot);
    if (!spot) continue;
    const size = spot.size;
    if (g.strong) put(spot, 'plate', size * 1.7, size * 1.25, { mat: 'dark', order: 1 });
    if (g.patched) put(spot, 'plate', size * 1.25, size * 0.85, { mat: 'metal', order: 2 });
    if (crackShows(g, t) !== 'see' && !g.found) continue;
    if (!g.crack) continue;
    const L = drawn(g.crack, size),
      edge = g.patched ? size * 0.5 : 0; // on a patched joint, the new crack runs out from the patch's edge
    if (g.crack > 12 && t.hide < 0.5)
      put(spot, 'soot', size * 0.5, size * 1.3, { dx: edge - size * 0.45, turn: -Math.PI / 2, order: 3 });
    for (let i = 0; i < Math.min(4, Math.max(1, Math.round(t.spread))); i++)
      put(spot, 'crack', L * (i ? 0.7 : 1), L * 0.25, {
        dx: edge + (i ? size * 0.2 * (i % 2 ? 1 : -1) : 0),
        dy: i * size * 0.17,
        order: 4,
      });
    if (g.drilled) put(spot, 'hole', size * 0.13, size * 0.13, { dx: edge + L * 0.47, order: 5 });
    if (g.found) put(spot, 'ring', L * 1.35, Math.max(L * 0.8, size * 0.35), { dx: edge, order: 6 });
  }
  for (const id of scuffs) {
    const s = spots.find((s) => s.id === id);
    if (s) put(s, 'scratch', s.size * 0.9, s.size * 0.24, { turn: 0.4, order: 3 });
  }
  return {
    undress() {
      for (const o of made) {
        o.removeFromParent();
        o.geometry.dispose();
      }
      made.length = 0;
    },
  };
}
// Meshes worth sticking things to, for a model that doesn't list its own.
export function skins(P) {
  const out = [];
  P.root.traverse((o) => {
    if (o.isMesh && !o.userData.sticker && !o.material.transparent) out.push(o);
  });
  return out;
}

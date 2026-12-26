// Buildings: walls, windows and roofs cut from one picture, the building sheet, and all of a place's buildings melted
// into one mesh. tools/world/sheet.py makes the picture in Blender.
import * as T from 'three';
import { HERE } from '../../load.js';

// The sheet is 16 rows, one storey (3.2 m) tall and 25.6 m wide, and each repeats sideways without a seam.
// Windows and doors sit every 3.2 m. Paint takes the colour you give it; glass and frames keep their own.
export const ROWS = [
  'siding',
  'sidingWindows',
  'metal',
  'metalWindows',
  'brick',
  'brickWindows',
  'stoneWindows',
  'plaster',
  'office',
  'glass',
  'mirror',
  'shingles',
  'castle',
  'tiles',
  'doors',
  'planks',
];
const STOREY = 3.2,
  WIDE = 25.6,
  BAY = 3.2,
  PAD = 5 / 2048,
  TALL = 1 / 16 - 2 * PAD; // how much of the sheet a storey takes
const TAU = Math.PI * 2;
let paint = new T.Color();
const known = {}; // colours already read from their names, which is slow
const rowOf = (name) => Math.max(0, ROWS.indexOf(name === 'metalRoof' ? 'metal' : name));
const colourOf = (name) => (known[name] ??= new T.Color(name));

// Collects walls and roofs. Land height is added under each thing by itself, so nothing floats or sinks.
export class Builder {
  constructor(height = () => 0) {
    this.height = height;
    this.pos = [];
    this.uv = [];
    this.row = [];
    this.col = [];
    this.round = []; // [first corner, last corner, x, z]: what's a tube around (x, z), so it's shaded smoothly
    this.faces = []; // [first corner, six directions]: a facet that knows which way it faces
    this.planted = []; // trees that go with the buildings, six numbers each, see treeCards()
    this.deep = 0; // in a big city, how many metres up it takes to get out of the other buildings' shade
  }
  // Four corners, bottom left, bottom right, top right, top left. u runs along the bottom in metres, v up in storeys, as
  // many as you like. low and high: how much light the bottom and top edges get.
  quad(a, b, c, d, colour, row, u0, u1, { v0 = 0, v1 = 1, low = 1, high = 1 } = {}) {
    const U0 = u0 / WIDE,
      U1 = u1 / WIDE,
      r = rowOf(row);
    this.pos.push(...a, ...b, ...c, ...a, ...c, ...d);
    this.uv.push(U0, v0, U1, v0, U1, v1, U0, v0, U1, v1, U0, v1);
    this.row.push(r, r, r, r, r, r);
    const { r: R, g: G, b: B } = colourOf(colour);
    for (const k of [low, low, high, low, high, high]) this.col.push(R * k, G * k, B * k);
  }
  // A wall from (x0, z0) to (x1, z1), seen from its right-hand side. foot: metres of plain wall under it, for ground that slopes.
  wall(x0, z0, x1, z1, y0, y1, colour, row, { first = row, start = 0, ground = true, eaves = false, foot = 0 } = {}) {
    const wide = Math.hypot(x1 - x0, z1 - z0),
      snug = Math.max(1, Math.round(wide / BAY)) * BAY, // never cut a window in half
      n = Math.max(1, Math.round((y1 - y0) / STOREY)),
      u = start * BAY,
      sun = (y) => (this.deep ? 0.5 + 0.5 * Math.min(1, (y - y0) / this.deep) : 1);
    const part = (from, to, name, low, high) => {
      const lo = y0 + ((y1 - y0) * from) / n,
        hi = y0 + ((y1 - y0) * to) / n;
      this.quad([x0, lo, z0], [x1, lo, z1], [x1, hi, z1], [x0, hi, z0], colour, name, u, u + snug, { v0: from, v1: to, low: low * sun(lo), high: high * sun(hi) });
    };
    if (foot) this.quad([x0, y0 - foot, z0], [x1, y0 - foot, z1], [x1, y0, z1], [x0, y0, z0], '#8f8b83', 'plaster', 0, wide, { v1: foot / STOREY, low: 0.6, high: 0.75 });
    const base = ground || first !== row ? 1 : 0,
      top = eaves && n - base > 1 ? n - 1 : n;
    if (base) part(0, 1, first, ground ? 0.62 : 1, eaves && n === 1 ? 0.72 : 1);
    if (top > base) part(base, top, row, 1, eaves && top === n ? 0.72 : 1);
    if (top < n) part(top, n, row, 1, 0.72);
  }
  // A block with four walls and a flat roof. turn: radians.
  block(w, h, d, colour, x, z, { y = 0, turn = 0, row = 'plaster', first, roof = '#8b8d8c', roofRow = 'plaster', start = 0, parapet = 0 } = {}) {
    const at = this.spot(x, z, turn, y),
      W = w / 2,
      D = d / 2,
      c = [at(-W, D), at(W, D), at(W, -D), at(-W, -D)],
      lo = c[0][1],
      hi = lo + h;
    for (let i = 0; i < 4; i++) {
      const p = c[i],
        q = c[(i + 1) % 4];
      this.wall(p[0], p[2], q[0], q[2], lo, hi, colour, row, { first, start: start + i * 3, ground: !y, foot: y ? 0 : 1.2 });
      if (parapet) this.quad([p[0], hi, p[2]], [q[0], hi, q[2]], [q[0], hi + parapet, q[2]], [p[0], hi + parapet, p[2]], colour, 'plaster', 0, w, { v1: parapet / STOREY });
    }
    const t = (p) => [p[0], hi, p[2]];
    this.quad(t(c[0]), t(c[1]), t(c[2]), t(c[3]), roof, roofRow, 0, w, { v1: d / STOREY });
    return this;
  }
  // Turns a spot measured from the middle of something into one in the world: at(along, across, up)
  spot(x, z, turn, y = 0) {
    const c = Math.cos(turn),
      s = Math.sin(turn),
      base = this.height(x, z) + y;
    return (a, b, up = 0) => [x + a * c + b * s, base + up, z - a * s + b * c];
  }
  // Walls with a pitched roof that sticks out past them. pitch: how steep, as height over half the depth.
  gabled(w, h, d, colour, roof, x, z, { turn = 0, row = 'sidingWindows', first, gable = 'siding', roofRow = 'shingles', pitch = 0.75, over = 0.5, start = 0, y = 0, chimney = 0 } = {}) {
    const at = this.spot(x, z, turn, y),
      W = w / 2,
      D = d / 2,
      up = D * pitch;
    const go = (a, b, c2, d2) => {
      const p = at(a, b),
        q = at(c2, d2);
      this.wall(p[0], p[2], q[0], q[2], p[1], p[1] + h, colour, row, { first, start, eaves: true, foot: y ? 0 : 1.2 });
    };
    go(-W, D, W, D);
    go(W, D, W, -D);
    go(W, -D, -W, -D);
    go(-W, -D, -W, D);
    for (const k of [-1, 1]) {
      // the triangle under the roof, as a quad with two corners together
      const a = at(k * W, k * D, h),
        b = at(k * W, -k * D, h),
        t = at(k * W, 0, h + up);
      this.quad(a, b, t, t, colour, gable, 0, d, { high: 0.85 });
      const long = Math.hypot(D + over, up + over * pitch),
        E0 = (W + over) * k,
        low = h - over * pitch + 0.12;
      this.quad(at(-E0, (D + over) * k, low), at(E0, (D + over) * k, low), at(E0, 0, h + up + 0.12), at(-E0, 0, h + up + 0.12), roof, roofRow, 0, w + over * 2, { v1: long / STOREY, low: 0.92 });
      // the roof's edge, so it has some thickness
      const e = (W + over) * k,
        b0 = (D + over) * k,
        h0 = h - over * pitch;
      this.quad(at(-e, b0, h0 - 0.18), at(e, b0, h0 - 0.18), at(e, b0, h0 + 0.12), at(-e, b0, h0 + 0.12), '#e9e6de', 'plaster', 0, 2);
      for (const j of [-1, 1]) {
        const E = (W + over) * j,
          lo = at(E, b0, h0 - 0.18),
          lo2 = at(E, b0, h0 + 0.14),
          hi = at(E, 0, h + up - 0.18),
          hi2 = at(E, 0, h + up + 0.14);
        this.quad(...(j * k > 0 ? [lo, hi, hi2, lo2] : [hi, lo, lo2, hi2]), '#e9e6de', 'plaster', 0, 2);
      }
    }
    if (chimney) {
      const p = at(W * 0.45, D * 0.3);
      this.block(0.8, up + chimney, 0.8, '#a5583f', p[0], p[2], { y: h + y, turn, row: 'brick', roof: '#3a3735' });
    }
    return this;
  }
  // Half a pipe lying down, for hangars: its ends are left open for doors() and walls
  arch(r, long, x, z, turn, colour, row = 'metalRoof', flat = 0.72) {
    const at = this.spot(x, z, turn),
      n = 14,
      f = (i) => {
        const a = (i / n) * Math.PI;
        return [Math.cos(a) * r, Math.sin(a) * r * flat];
      };
    for (let i = 0; i < n; i++) {
      const [z0, y0] = f(i),
        [z1, y1] = f(i + 1),
        L = long / 2;
      this.quad(at(-L, z0, y0), at(L, z0, y0), at(L, z1, y1), at(-L, z1, y1), colour, row, 0, long, { low: i ? 1 : 0.7, high: i < n - 1 ? 1 : 0.7 });
    }
    return this;
  }
  // A tree in a garden or a street. card: which one in the place's sheet (trees.js)
  tree(x, z, tall, card = 0, shade = 1) {
    this.planted.push(x, this.height(x, z) - 0.2, z, tall, card, shade);
    return this;
  }
  // A tower on any floor plan: corners are [x, z] from (x, z), going around so their outsides are on the right.
  // cap: the colour of a flat top, or null for none.   lean: how much narrower the top is, 1 for straight.
  prism(corners, h, colour, x, z, { y = 0, turn = 0, row = 'plaster', first, cap = '#8b8d8c', start = 0, lean = 1, foot = y ? 0 : 1.2, ground = !y, smooth = false } = {}) {
    const at = this.spot(x, z, turn, y),
      n = corners.length,
      from = this.pos.length / 3,
      top = corners.map(([a, b]) => at(a * lean, b * lean, h));
    let along = start;
    for (let i = 0; i < n; i++) {
      const j = (i + 1) % n,
        p = at(...corners[i]),
        q = at(...corners[j]);
      if (lean === 1) this.wall(p[0], p[2], q[0], q[2], p[1], p[1] + h, colour, row, { first, start: along, ground, foot });
      else this.quad(p, q, top[j], top[i], colour, row, 0, Math.hypot(p[0] - q[0], p[2] - q[2]), { v1: h / STOREY, low: ground ? 0.7 : 1 });
      along += Math.max(1, Math.round(Math.hypot(p[0] - q[0], p[2] - q[2]) / BAY));
    }
    if (smooth) this.round.push([from, this.pos.length / 3, x, z]);
    if (cap) for (let i = 1; i + 1 < n; i += 2) this.quad(top[0], top[i], top[i + 1], top[Math.min(i + 2, n - 1)], cap, 'plaster', 0, 3);
    return this;
  }
  // A round tower: its sides are walls, `sides` of them
  drum(r, h, colour, x, z, { sides = 14, ...more } = {}) {
    const ring = Array.from({ length: sides }, (_, i) => [Math.cos((i / sides) * -TAU) * r, Math.sin((i / sides) * -TAU) * r]);
    return this.prism(ring, h, colour, x, z, { smooth: true, ...more });
  }
  // Any shape, painted one colour. For poles, wheels, rocks.
  add(geo, colour, x = 0, y = 0, z = 0, turn = 0, row = 'plaster') {
    const g = geo.index ? geo.toNonIndexed() : geo,
      p = g.attributes.position,
      at = this.spot(x, z, turn, y),
      r = rowOf(row);
    if (typeof colour !== 'function') paint = colourOf(colour);
    for (let i = 0; i < p.count; i++) {
      this.pos.push(...at(p.getX(i), p.getZ(i), p.getY(i)));
      if (i % 3 === 0 && typeof colour === 'function') paint = colourOf(colour(...this.pos.slice(-3)));
      this.uv.push(0.031 + (p.getX(i) + p.getZ(i)) / WIDE, 0.5 + ((p.getY(i) % 1) * 0.5) / STOREY);
      this.row.push(r);
      this.col.push(paint.r, paint.g, paint.b);
    }
    g.dispose();
    geo.dispose();
    return this;
  }
  // One four-sided piece of something smooth. corners: in the world, going around with its outside toward you.
  // faces: which way the surface looks at each corner, or nothing for a flat piece.
  facet([p, q, r, s], colour, faces) {
    if (faces) this.faces.push([this.pos.length / 3, [0, 1, 2, 0, 2, 3].map((i) => faces[i])]);
    this.pos.push(...p, ...q, ...r, ...p, ...r, ...s);
    const { r: R, g: G, b: B } = colourOf(colour),
      row = rowOf('plaster');
    for (let i = 0; i < 6; i++) {
      this.uv.push(0.031, 0.5);
      this.row.push(row);
      this.col.push(R, G, B);
    }
  }
  box(w, h, d, colour, x, z, y = 0, turn = 0) {
    return this.add(new T.BoxGeometry(w, h, d), colour, x, y + h / 2, z, turn);
  }
  flat(w, d, colour, x, z, turn = 0) {
    return this.add(new T.PlaneGeometry(w, d).rotateX(-Math.PI / 2), colour, x, 0, z, turn);
  }
  // A thin bar between two points: masts, railings, cranes. Points are [x, y, z] with y from the ground at `foot`.
  bar(a, b, thick, colour, foot = a) {
    const base = this.height(foot[0], foot[2]),
      A = new T.Vector3(...a),
      B = new T.Vector3(...b),
      g = new T.BoxGeometry(thick, A.distanceTo(B), thick);
    g.applyQuaternion(new T.Quaternion().setFromUnitVectors(new T.Vector3(0, 1, 0), B.clone().sub(A).normalize()));
    g.translate((a[0] + b[0]) / 2, (a[1] + b[1]) / 2 + base, (a[2] + b[2]) / 2);
    const keep = this.height;
    this.height = () => 0;
    this.add(g, colour);
    this.height = keep;
    return this;
  }
  mesh(material) {
    const g = new T.BufferGeometry();
    g.setAttribute('position', new T.Float32BufferAttribute(this.pos, 3));
    g.setAttribute('uv', new T.Float32BufferAttribute(this.uv, 2));
    g.setAttribute('color', new T.Float32BufferAttribute(this.col, 3));
    g.setAttribute('aRow', new T.Uint8BufferAttribute(this.row, 1));
    g.computeVertexNormals();
    const nor = g.attributes.normal;
    for (const [from, to, x, z] of this.round)
      for (let i = from; i < to; i++) {
        const a = this.pos[i * 3] - x,
          c = this.pos[i * 3 + 2] - z,
          up = nor.getY(i),
          k = Math.sqrt(1 - up * up) / (Math.hypot(a, c) || 1);
        nor.setXYZ(i, a * k, up, c * k);
      }
    for (const [from, six] of this.faces) six.forEach((n, i) => nor.setXYZ(from + i, ...n));
    const m = new T.Mesh(g, material);
    m.receiveShadow = true;
    return m;
  }
}

// One material for every building. The sheet's see-through channel says how much paint shows: 1 takes the wall's
// colour, below that it keeps its own, and the lowest is glass, which mirrors the sky.
// tiny: for the map, where a whole wall is a few dots and windows would wash its colour out.
export function buildingMaterial(sheet, light, { top = '#5f93c4', low = '#cfe2ec', ground = '#7b8285', tiny = false } = {}) {
  const m = new T.MeshLambertMaterial({ vertexColors: true, side: T.DoubleSide }),
    u = (m.userData.u = {
      tSheet: { value: sheet },
      uTop: { value: new T.Color(top) },
      uLow: { value: new T.Color(low) },
      uGround: { value: new T.Color(ground) },
      uSun: light.uniforms.uSun,
      uSky: light.uniforms.uSky,
      uSunFrom: light.uniforms.uSunFrom,
    });
  m.defines = tiny ? { TINY: 1 } : {};
  m.onBeforeCompile = (sh) => {
    Object.assign(sh.uniforms, u);
    sh.vertexShader = sh.vertexShader
      .replace('#include <common>', '#include <common>\nattribute float aRow; varying vec2 vUv; varying vec3 vAt; flat varying float vRow;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvUv = uv; vRow = aRow; vAt = position;');
    sh.fragmentShader = sh.fragmentShader
      .replace('void main() {', HERE + WALLS + 'void main() {')
      .replace('#include <color_fragment>', 'wallColour(diffuseColor.rgb);')
      .replace('#include <opaque_fragment>', '#ifndef TINY\nif (glass > .01) mirror(outgoingLight, normal);\n#endif\n#include <opaque_fragment>');
  };
  m.customProgramCacheKey = () => 'building' + tiny;
  return m;
}
const WALLS = `
varying vec2 vUv; varying vec3 vAt; flat varying float vRow;
uniform sampler2D tSheet; uniform vec3 uTop, uLow, uGround, uSky, uSun, uSunFrom;
float glass, plain; vec2 pane;
float luck(vec3 p) { p = fract(p * .1031); p += dot(p, p.zyx + 31.32); return fract((p.x + p.y) * p.z); }
// smooth blotches, 0 to 1
float blot(vec3 p) {
  vec3 i = floor(p), f = p - i; f *= f * (3. - 2. * f);
  vec2 e = vec2(0., 1.);
  return mix(mix(mix(luck(i), luck(i + e.yxx), f.x), mix(luck(i + e.xyx), luck(i + e.yyx), f.x), f.y),
    mix(mix(luck(i + e.xxy), luck(i + e.yxy), f.x), mix(luck(i + e.xyy), luck(i + e.yyy), f.x), f.y), f.z);
}
void wallColour(inout vec3 c) {
  // which storey this is, and where in it. Every storey starts somewhere else along the row, so windows don't line up in patterns
  float v = vUv.y - .0001, storey = floor(v);
  vec2 along = vec2(vUv.x, -vUv.y * ${TALL}), dx = dFdx(along), dy = dFdy(along);
  vec4 s = textureGrad(tSheet, vec2(vUv.x + storey * .625, (vRow + 1.) / 16. - ${PAD} - (v - storey) * ${TALL}), dx, dy);
  // far off, a row melts into its own average, before its neighbours in the sheet can show and before it can shimmer
  vec2 px = max(abs(dx), abs(dy)) * vec2(1024., 2048.);
  plain = smoothstep(2.2, 5.2, log2(max(px.x + px.y, 1.) * .6));
  s = mix(s, textureLod(tSheet, vec2(.5, (vRow + .5) / 16.), 7.), plain * .85);
  float painted = smoothstep(.62, .95, s.a), ready = here(tSheet);
  glass = ready * (1. - smoothstep(.3, .5, s.a));
  pane = vec2(floor(vUv.x * 16.), storey);
#ifdef TINY
  c = mix(vColor, vColor * (.55 + s.g * .9), ready);
#else
  if (vRow == 10.) painted = 1.; // mirror glass is tinted
  // weather: no wall is one colour all over, and rain leaves streaks
  float worn = .8 + .22 * blot(vAt * .11) + .12 * blot(vAt * vec3(.9, .14, .9)) + .06 * blot(vAt * 1.7);
  c = mix(vColor, s.rgb * mix(vec3(max(vColor.r, max(vColor.g, vColor.b)) * .3 + .7), vColor * 1.25, painted), ready) * mix(worn, 1., glass);
#endif
}
// What a window sees: the sky with some clouds, the city across the street, and the ground
vec3 sees(vec3 d) {
  vec2 p = d.xz / (abs(d.y) + .22);
  float cloud = smoothstep(.45, .8, blot(vec3(p * 1.1, 1.)) * .65 + blot(vec3(p * 2.9, 5.)) * .35);
  vec3 sky = mix(mix(uLow, uTop, smoothstep(0., .55, d.y)), vec3(1.05), cloud * .75);
  return mix(uGround * .55, sky, smoothstep(-.03, .05, d.y));
}
void mirror(inout vec3 light, vec3 normal) {
  vec3 n = inverseTransformDirection(normal, viewMatrix), look = inverseTransformDirection(-normalize(vViewPosition), viewMatrix);
  // no two panes sit quite flat
  vec2 tilt = vec2(luck(vec3(pane, 3.)), luck(vec3(pane, 7.))) - .5;
  n = normalize(n + (1. - plain) * .035 * vec3(tilt.x, tilt.y, -tilt.x));
  vec3 r = reflect(look, n);
  bool coated = vRow == 10.;
  float f = mix(coated ? .5 : .13, 1., pow(1. - max(0., dot(-look, n)), 4.));
  vec3 tint = coated ? mix(vColor * 1.15, vec3(1.), f * f * .5) : vec3(1.);
  light = light * (coated ? .3 : 1.) + glass * f * tint * (sees(r) * uSky.b * .5 + uSun * .35 * pow(max(0., dot(r, uSunFrom)), 60.));
}
`;

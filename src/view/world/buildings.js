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
  'concrete',
  'shingles',
  'metalRoof',
  'tiles',
  'doors',
  'planks',
];
const STOREY = 3.2,
  WIDE = 25.6,
  BAY = 3.2,
  PAD = 5 / 2048;
let paint = new T.Color();
const known = {}; // colours already read from their names, which is slow
const colourOf = (name) => (known[name] ??= new T.Color(name));

// Collects walls and roofs. Land height is added under each thing by itself, so nothing floats or sinks.
export class Builder {
  constructor(height = () => 0) {
    this.height = height;
    this.pos = [];
    this.uv = [];
    this.col = [];
  }
  // Four corners, bottom left, bottom right, top right, top left. u runs along the bottom in metres, v in storeys (0 to 1).
  // low and high: how much light the bottom and top edges get.
  quad(a, b, c, d, colour, row, u0, u1, { v0 = 0, v1 = 1, low = 1, high = 1 } = {}) {
    const r = Math.max(0, ROWS.indexOf(row)),
      tall = 1 / 16 - 2 * PAD,
      foot = (r + 1) / 16 - PAD,
      V0 = foot - v0 * tall,
      V1 = foot - v1 * tall,
      U0 = u0 / WIDE,
      U1 = u1 / WIDE;
    this.pos.push(...a, ...b, ...c, ...a, ...c, ...d);
    this.uv.push(U0, V0, U1, V0, U1, V1, U0, V0, U1, V1, U0, V1);
    const { r: R, g: G, b: B } = colourOf(colour);
    for (const k of [low, low, high, low, high, high]) this.col.push(R * k, G * k, B * k);
  }
  // A wall from (x0, z0) to (x1, z1), seen from its right-hand side, stacked up storey by storey.
  wall(x0, z0, x1, z1, y0, y1, colour, row, { first = row, start = 0, ground = true, eaves = false } = {}) {
    const wide = Math.hypot(x1 - x0, z1 - z0),
      snug = Math.max(1, Math.round(wide / BAY)) * BAY, // never cut a window in half
      n = Math.max(1, Math.round((y1 - y0) / STOREY)),
      step = (y1 - y0) / n;
    for (let i = 0; i < n; i++) {
      const lo = y0 + i * step,
        hi = lo + step,
        shift = (start + (i ? (i * 5) % 8 : 0)) * BAY;
      this.quad([x0, lo, z0], [x1, lo, z1], [x1, hi, z1], [x0, hi, z0], colour, i ? row : first, shift, shift + snug, {
        low: i === 0 && ground ? 0.62 : 1,
        high: i === n - 1 && eaves ? 0.72 : 1,
      });
    }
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
      this.wall(p[0], p[2], q[0], q[2], lo - (y ? 0 : 1.2), hi + parapet, colour, row, { first, start: start + i * 3, ground: !y });
    }
    const t = (p) => [p[0], hi, p[2]];
    this.quad(t(c[0]), t(c[1]), t(c[2]), t(c[3]), roof, roofRow, 0, Math.min(w, WIDE), { v1: Math.min(1, d / STOREY) });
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
      this.wall(p[0], p[2], q[0], q[2], p[1] - 1.2, p[1] + h, colour, row, { first, start, eaves: true });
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
        n = Math.max(1, Math.round(long / STOREY));
      for (let i = 0; i < n; i++) {
        const f = (q) => {
          const across = (D + over) * (1 - q);
          return [across * k, h + up * 1.0 - across * pitch + 0.12];
        };
        const [b0, h0] = f(i / n),
          [b1, h1] = f((i + 1) / n),
          e = (W + over) * k;
        this.quad(at(-e, b0, h0), at(e, b0, h0), at(e, b1, h1), at(-e, b1, h1), roof, roofRow, 0, Math.min(25.6, w + over * 2), { low: 0.92 });
      }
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
  // Any shape, painted one colour. For poles, wheels, rocks.
  add(geo, colour, x = 0, y = 0, z = 0, turn = 0, row = 'plaster') {
    const g = geo.index ? geo.toNonIndexed() : geo,
      p = g.attributes.position,
      at = this.spot(x, z, turn, y),
      r = ROWS.indexOf(row),
      v = (r + 0.5) / 16;
    if (typeof colour !== 'function') paint = colourOf(colour);
    for (let i = 0; i < p.count; i++) {
      this.pos.push(...at(p.getX(i), p.getZ(i), p.getY(i)));
      if (i % 3 === 0 && typeof colour === 'function') paint = colourOf(colour(...this.pos.slice(-3)));
      this.uv.push(0.031 + (p.getX(i) + p.getZ(i)) / WIDE, v - ((p.getY(i) % 1) * 0.5) / 16 / 3.2);
      this.col.push(paint.r, paint.g, paint.b);
    }
    g.dispose();
    geo.dispose();
    return this;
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
    g.computeVertexNormals();
    const m = new T.Mesh(g, material);
    m.receiveShadow = true;
    return m;
  }
}

// One material for every building. The sheet's see-through channel says how much paint shows: 1 takes the wall's
// colour, below that it keeps its own, and the lowest is glass, which mirrors the sky.
// tiny: for the map, where a whole wall is a few dots and windows would wash its colour out.
export function buildingMaterial(sheet, light, { top = '#5f93c4', low = '#cfe2ec', tiny = false } = {}) {
  const m = new T.MeshLambertMaterial({ vertexColors: true, side: T.DoubleSide }),
    u = (m.userData.u = {
      tSheet: { value: sheet },
      uTop: { value: new T.Color(top) },
      uLow: { value: new T.Color(low) },
      uSky: light.uniforms.uSky,
    });
  m.onBeforeCompile = (sh) => {
    Object.assign(sh.uniforms, u);
    sh.vertexShader = sh.vertexShader
      .replace('#include <common>', '#include <common>\nvarying vec2 vUv;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvUv = uv;');
    sh.fragmentShader = sh.fragmentShader
      .replace(
        '#include <common>',
        '#include <common>\nvarying vec2 vUv; uniform sampler2D tSheet; uniform vec3 uTop, uLow, uSky; float glass;\n' + HERE,
      )
      .replace(
        '#include <color_fragment>',
        `vec4 s = texture2D(tSheet, vUv);
float painted = smoothstep(.62, .95, s.a); glass = here(tSheet) * (1. - smoothstep(.3, .5, s.a));
diffuseColor.rgb = mix(vColor, s.rgb * mix(vec3(max(vColor.r, max(vColor.g, vColor.b)) * .3 + .7), vColor * 1.25, painted), here(tSheet));
${tiny ? 'diffuseColor.rgb = mix(vColor, vColor * (.55 + s.g * .9), here(tSheet)); glass = 0.;' : ''}`,
      )
      .replace(
        '#include <opaque_fragment>',
        `if (glass > .01) {
  vec3 away = inverseTransformDirection(reflect(-normalize(vViewPosition), normal), viewMatrix);
  float f = .12 + .88 * pow(1. - max(0., dot(normalize(vViewPosition), normal)), 4.);
  outgoingLight += glass * f * mix(uLow, uTop, smoothstep(-.05, .5, away.y)) * uSky.b * .45 * step(-.05, away.y);
}
#include <opaque_fragment>`,
      );
  };
  m.customProgramCacheKey = () => 'building' + tiny;
  return m;
}

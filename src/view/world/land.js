// The shape of the ground around an airfield, and the material everything flat is made of.
//
// Each place has two pictures of its own, both covering all its land:
//   colour   what the ground looks like from above
//   light    red: how much sun gets there, green: how much sky, blue: how rocky it is. Baked in Blender (tools/world/).
// On top of those goes a small tile of fine detail (grass, gravel, asphalt...) that repeats. Until the pictures
// arrive the ground is drawn in plain colours, one for each corner of the mesh.
import * as T from 'three';
import { HERE } from '../../load.js';

export const LAKE = -1.4; // how high the water is in lakes and rivers
export const FAR = 4200; // metres from the strip to the edge of the world
const TAU = Math.PI * 2;

// ---- numbers that look random, but always the same for the same spot ----
const TABLE = new Uint8Array(512);
{
  let s = 9;
  const all = [...Array(256).keys()];
  for (let i = 255; i > 0; i--) {
    s = (s * 16807) % 2147483647;
    const j = s % (i + 1);
    [all[i], all[j]] = [all[j], all[i]];
  }
  for (let i = 0; i < 512; i++) TABLE[i] = all[i & 255];
}
// Smooth bumps between -1 and 1, about one to every whole number
export function bumps(x, y) {
  const X = Math.floor(x),
    Y = Math.floor(y),
    a = x - X,
    b = y - Y,
    u = a * a * a * (a * (a * 6 - 15) + 10),
    v = b * b * b * (b * (b * 6 - 15) + 10),
    i = X & 255,
    j = Y & 255,
    p = TABLE[i] + j,
    q = TABLE[(i + 1) & 255] + j;
  const lean = (h, c, d) => (h & 1 ? c : -c) + (h & 2 ? d : -d) * (h & 4 ? 1 : 0.5);
  const t = lean(TABLE[p], a, b) * (1 - u) + lean(TABLE[q], a - 1, b) * u,
    w = lean(TABLE[p + 1], a, b - 1) * (1 - u) + lean(TABLE[q + 1], a - 1, b - 1) * u;
  return (t * (1 - v) + w * v) * 0.9;
}
export function rough(x, y, times) {
  let h = 0,
    k = 0.5;
  for (let i = 0; i < times; i++) {
    h += k * bumps(x, y);
    k *= 0.5;
    const X = x * 1.7 - y * 1.1 + 7.3;
    y = x * 1.1 + y * 1.7 - 3.1;
    x = X;
  }
  return h;
}
// Like rough(), but with sharp crests: mountains
export function crests(x, y, times) {
  let h = 0,
    k = 0.5,
    last = 1;
  for (let i = 0; i < times; i++) {
    const r = 1 - Math.abs(bumps(x, y)) * 1.4,
      s = r * r * last;
    h += k * s;
    last = Math.min(1, Math.max(0, s * 1.6));
    k *= 0.5;
    const X = x * 1.7 - y * 1.1 + 5.1;
    y = x * 1.1 + y * 1.7 - 8.7;
    x = X;
  }
  return h;
}
export const smooth = (a, b, v) => {
  const k = Math.min(1, Math.max(0, (v - a) / (b - a)));
  return k * k * (3 - 2 * k);
};

// ---- where the pictures of the ground go ----
// They show more of what's close: a point (u, v) of the picture, 0 to 1 each way, is a spot (x, z) in the world.
export function chart(len) {
  const mid = len / 2,
    half = len / 2 + 200,
    share = 0.55, // the middle this much of the width is the strip's own length
    slope = half / share,
    rest = FAR + len / 2 - slope,
    near = 150;
  const toX = (u) => {
    const s = u * 2 - 1,
      q = Math.max(0, (Math.abs(s) - share) / (1 - share));
    return mid + Math.sign(s) * (Math.abs(s) * slope + rest * q * q * q);
  };
  const toZ = (v) => {
    const s = v * 2 - 1;
    return near * s + (FAR - near) * s * s * s;
  };
  // The other way around: solves p*s + q*s*s*s = want
  const back = (p, q, want) => {
    const k = Math.sqrt(p / q / 3);
    return 2 * k * Math.sinh(Math.asinh((want * 1.5) / p / k) / 3);
  };
  const fromX = (x) => {
    const d = Math.abs(x - mid),
      far = d - share * slope;
    // past the middle part it's the same kind of sum, counted from where that part ends
    const s = far <= 0 ? d / slope : share + (1 - share) * back((1 - share) * slope, rest, far);
    return 0.5 + (Math.sign(x - mid) * s) / 2;
  };
  const fromZ = (z) => 0.5 + back(near, FAR - near, z) / 2;
  return { toX, toZ, at: (x, z) => [fromX(x), fromZ(z)] };
}

// ---- height ----
// `land` is part of a place's look:
//   rise     how lumpy it is close by, metres          hills   [lowest, tallest] of the ring of hills far away
//   sharp    true for mountains instead of hills        lakes   [x, z, across, along] each, x from the middle of the strip. A fifth number
//            makes the shore that much steeper: a huge lake is a sea, and wants 6 or so
//   rivers   [width, x, z, x, z...] each
//   frozen   like lakes, but flat ice at height 0
//   shape    (x, z, h, len, fine) gives the height where a place needs land of its own, such as a ridge with a gap in it
//   sea      metres down to the water, for places by it
// Around the strip and its buildings it's dead flat, because planes, crashes and houses all stand at height 0.
export function shapeOf(land, len) {
  const { rise = 9, hills = [60, 200], sharp = false, lakes = [], rivers = [], frozen = [], shape, start = 1500 } = land,
    mid = len / 2,
    seed = land.seed || 0;
  return function height(x, z, fine = 0) {
    const dx = Math.max(0, Math.abs(x - mid) - len / 2 - 230),
      dz = z < 0 ? Math.max(0, -z - 250) : Math.max(0, z - 70),
      off = Math.hypot(dx, dz); // how far outside the flat part
    let h = 0;
    if (off > 0) {
      const k = smooth(0, 420, off);
      h = k * rise * (0.5 + 1.6 * rough(x / 310 + seed, z / 310, 4 + fine));
      const far = smooth(start * 0.75, start * 1.75, off);
      let valley = 1; // hills keep back from rivers, which would cut a slot through them
      if (far > 0) for (const river of rivers) valley = Math.min(valley, 0.03 + 0.97 * smooth(river[0] / 2, 1000, offLine(river, x, z, 1000)));
      if (far > 0)
        h +=
          far *
          valley *
          (hills[0] +
            (hills[1] - hills[0]) *
              (sharp
                ? crests(x / 1500 + seed, z / 1500 + 3, 5 + fine)
                : 0.5 + 0.9 * rough(x / 850 + seed + 9, z / 850, 4 + fine)));
    }
    for (const [lx, lz, a, b, steep = 1] of frozen) {
      const q = Math.hypot((x - mid - lx) / a, (z - lz) / b);
      if (q < 1.7) h *= smooth(0.98, 1.4, 1 + (q - 1) * steep + 0.3 * rough(x / 160 + 4, z / 160 + seed, 3 + fine));
    }
    if (shape) h = shape(x, z, h, len, fine);
    const dig = (shore) => (h = h * smooth(0.95, 1.35, shore) - 7 * (1 - smooth(0.55, 1.12, shore)));
    for (const [lx, lz, a, b, steep = 1] of lakes) {
      const q = Math.hypot((x - mid - lx) / a, (z - lz) / b);
      if (q < 1.7) dig(1 + (q - 1) * steep + 0.32 * rough(x / 130 + 4, z / 130 + seed, 3 + fine));
    }
    for (const river of rivers) {
      const q = offLine(river, x, z, river[0]) / (river[0] / 2);
      if (q < 1.7) dig(q + 0.22 * rough(x / 60 + 4, z / 60 + seed, 2 + fine));
    }
    return h;
  };
}

// Metres from a line [width, x, z, x, z...] to a spot, or `far` if it's further than that
export function offLine(p, x, z, far) {
  let near = far;
  for (let i = 1; i + 3 < p.length; i += 2) {
    const x0 = p[i],
      z0 = p[i + 1],
      dx = p[i + 2] - x0,
      dz = p[i + 3] - z0;
    if ((x < x0 - far && x < x0 + dx - far) || (x > x0 + far && x > x0 + dx + far)) continue;
    if ((z < z0 - far && z < z0 + dz - far) || (z > z0 + far && z > z0 + dz + far)) continue;
    const q = Math.min(1, Math.max(0, ((x - x0) * dx + (z - z0) * dz) / (dx * dx + dz * dz)));
    near = Math.min(near, Math.sqrt((x - x0 - dx * q) ** 2 + (z - z0 - dz * q) ** 2));
  }
  return near;
}

// ---- the mesh ----
// Rings around the strip: close together near it, far apart by the hills. paint(x, y, z, steep) gives a stand-in colour, as a T.Color.
const RINGS = [0, 14, 30, 48, 70, 95, 125, 160, 200, 240, 280, 320, 360, 400, 440, 480, 530, 590, 635, 680, 725, 775, 835, 910, 1010, 1150, 1300, 1460, 1630];
for (let r = 1810; r < FAR; r += 190) RINGS.push(r);
RINGS.push(FAR);
const AROUND = 240;
export function landMesh(height, len, map, paint, material) {
  const n = RINGS.length,
    size = n * (AROUND + 1),
    pos = new Float32Array(size * 3),
    col = new Float32Array(size * 3),
    uv = new Float32Array(size * 2),
    index = [],
    mid = len / 2;
  let k = 0;
  for (let i = 0; i < n; i++)
    for (let j = 0; j <= AROUND; j++, k++) {
      const a = (j / AROUND) * TAU,
        x = mid + Math.cos(a) * (mid + RINGS[i]),
        z = Math.sin(a) * RINGS[i],
        at = map.at(x, z);
      pos[k * 3] = x;
      pos[k * 3 + 1] = height(x, z);
      pos[k * 3 + 2] = z;
      uv[k * 2] = at[0];
      uv[k * 2 + 1] = at[1];
      if (i && j < AROUND) {
        const p = k - AROUND - 1;
        index.push(p, p + 1, k, p + 1, k + 1, k);
      }
    }
  const g = new T.BufferGeometry();
  g.setAttribute('position', new T.BufferAttribute(pos, 3));
  g.setAttribute('uv', new T.BufferAttribute(uv, 2));
  g.setIndex(index);
  g.computeVertexNormals();
  const nor = g.attributes.normal,
    c = new T.Color();
  for (let i = 0; i < size; i++) {
    c.copy(paint(pos[i * 3], pos[i * 3 + 1], pos[i * 3 + 2], 1 - nor.getY(i)));
    col[i * 3] = c.r;
    col[i * 3 + 1] = c.g;
    col[i * 3 + 2] = c.b;
  }
  g.setAttribute('color', new T.BufferAttribute(col, 3));
  const m = new T.Mesh(g, material);
  m.receiveShadow = true;
  return m;
}

// ---- the material ----
const SUN_UP = '.757'; // how squarely the sun hits flat ground, from SUN_FROM in light.js
// tile, tile2: the fine detail, and the one for rocky parts. size: metres each repeat covers.
// colour, light: this place's pictures. ragged: true lets the edges break up, for gravel and worn paint (it needs a
// fourth colour number: 1 inside, 0 at the edge).
export function groundMaterial({ tile, tile2 = tile, size = 5, colour, light, ragged = false, options = {} }) {
  const m = new T.MeshLambertMaterial({ vertexColors: true, alphaToCoverage: ragged, ...options }),
    u = (m.userData.u = {
      tTile: { value: tile },
      tTile2: { value: tile2 },
      tLight: { value: light },
      tColour: { value: colour || light },
      uSize: { value: size },
    });
  m.onBeforeCompile = (sh) => {
    Object.assign(sh.uniforms, u);
    sh.vertexShader = sh.vertexShader
      .replace('#include <common>', '#include <common>\nvarying vec3 vAt; varying vec2 vMap;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvAt = position; vMap = uv;');
    sh.fragmentShader = sh.fragmentShader
      .replace(
        '#include <common>',
        `#include <common>
varying vec3 vAt; varying vec2 vMap;
uniform sampler2D tTile, tTile2, tLight, tColour;
uniform float uSize;
vec3 lit;
${HERE}`,
      )
      .replace(
        '#include <color_fragment>',
        `lit = texture2D(tLight, vMap).rgb;
float away = length(vViewPosition), blend = smoothstep(18., 140., away);
vec2 p = vAt.xz / uSize;
vec3 wide = texture2D(tTile, p * .137 + .31).rgb, fine = wide;
if (blend < 1.) fine = texture2D(tTile, p).rgb; // nobody can see blades of grass from up here
${colour ? 'float rocky = lit.b; if (rocky > .02) { if (blend < 1.) fine = mix(fine, texture2D(tTile2, p * .22).rgb, rocky); wide = mix(wide, texture2D(tTile2, p * .031).rgb, rocky); }' : ''}
vec3 detail = 2. * mix(mix(fine, wide, .35), wide, blend);
${ragged ? 'float worn = vColor.a + (detail.g - 1.) * .55 + (wide.r - .5) * .9 - .5; worn = worn / max(fwidth(worn), .001) + .5; if (worn < .05) discard;' : ''}
diffuseColor.rgb = ${colour ? 'mix(vColor.rgb, texture2D(tColour, vMap).rgb, here(tColour))' : 'vColor.rgb'} * detail;
${ragged ? 'diffuseColor.a = min(1., worn);' : ''}`,
      )
      .replace(
        '#include <lights_fragment_end>',
        `#include <lights_fragment_end>
reflectedLight.directDiffuse *= lit.r * lit.r / ${SUN_UP};
reflectedLight.indirectDiffuse *= lit.g * lit.g;`,
      )
      // the sun's angle is already in the light picture, so every bit of ground is lit as if it lay flat
      .replace('#include <normal_fragment_begin>', 'vec3 normal = normalize((viewMatrix * vec4(0., 1., 0., 0.)).xyz);');
  };
  m.customProgramCacheKey = () => 'ground' + !!colour + ragged;
  return m;
}

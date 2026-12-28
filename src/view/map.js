// The route map: the whole country your airline can grow into, home in the north and everything else a drag away.
// What's on it is in world/country.js. Its colours, light and shadows are one picture, baked in Blender (tools/world/map.py).
import * as T from 'three';
import { HERE, picture } from '../load.js';
import { PLACES } from '../sim/places.js';
import { Baker } from './kit.js';
import { daylight } from './light.js';
import { buildingMaterial } from './world/buildings.js';
import { FLOOR, HOME, LAND, SEA, country, height } from './world/country.js';
import { treeCards } from './world/trees.js';

const EDGE = { x: [-22, 41], z: [-19, 42] }; // how far you can drag
const TILT = Math.atan2(27, 27.6),
  FOV = 40; // the camera always looks down at the same slant
const at = (id) => PLACES.find((p) => p.id === id).map;
const file = (name, options) => picture(`textures/world/${name}.webp`, options);

// The land: close together where there's something to see, and flat where there's water
const STEP = 0.72;
function landShape() {
  const [x0, x1] = LAND.x,
    [z0, z1] = LAND.z,
    nx = Math.round((x1 - x0) / STEP),
    nz = Math.round((z1 - z0) / STEP),
    pos = [],
    uv = [],
    index = [];
  for (let j = 0; j <= nz; j++)
    for (let i = 0; i <= nx; i++) {
      const u = i / nx,
        v = j / nz,
        x = x0 + (x1 - x0) * u,
        z = z0 + (z1 - z0) * v;
      pos.push(x, Math.max(SEA, height(x, z)), z);
      uv.push(u, v);
    }
  const row = nx + 1,
    low = (k) => pos[k * 3 + 1] <= SEA;
  for (let j = 0; j < nz; j++)
    for (let i = 0; i < nx; i++) {
      const a = j * row + i;
      if (low(a) && low(a + 1) && low(a + row) && low(a + row + 1)) continue; // open water, see below
      index.push(a, a + row, a + 1, a + 1, a + row, a + row + 1);
    }
  const g = new T.BufferGeometry();
  g.setAttribute('position', new T.Float32BufferAttribute(pos, 3));
  g.setAttribute('uv', new T.Float32BufferAttribute(uv, 2));
  g.setIndex(index);
  return g;
}

// The slow parts, so play/ready.js can work them out one at a time, and a tap never waits for both
const SLOW = { land: landShape, country };
const made = {};
const slow = (name) => (made[name] ??= SLOW[name]());
export const mapSteps = Object.keys(SLOW).map((name) => () => slow(name));

// The picture has the light in it already, so all of it is lit as if it lay flat. Only the shadows of planes are added,
// some grain for up close, and a shimmer on the water.
function landMaterial(light) {
  const u = {
    tMap: { value: file('map', { soft: true, color: '#5f7f63', sharp: 8 }) },
    tGrain: { value: file('tile-grass', { soft: true, color: '#bcbcbc', repeat: true }) },
    tWaves: { value: file('tile-waves', { color: '#808080', data: true, repeat: true }) },
    uTime: { value: 0 },
    uSunFrom: light.uniforms.uSunFrom,
  };
  const m = new T.MeshLambertMaterial();
  m.userData.u = u;
  m.onBeforeCompile = (sh) => {
    Object.assign(sh.uniforms, u);
    sh.vertexShader = sh.vertexShader
      .replace('#include <common>', '#include <common>\nvarying vec3 vAt;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvAt = (modelMatrix * vec4(position, 1.)).xyz;');
    sh.fragmentShader = sh.fragmentShader
      .replace('#include <common>', `#include <common>
varying vec3 vAt; uniform sampler2D tMap, tGrain, tWaves; uniform float uTime; uniform vec3 uSunFrom;
${HERE}
// Shadows of clouds you can't see, drifting over the country. 0 in the sun, 1 in the shade. Soft blobs of two sizes
float bump(vec2 p) {
  vec2 i = floor(p), f = p - i;
  f = f * f * (3. - 2. * f);
  vec4 h = fract(sin(vec4(dot(i, vec2(127.1, 311.7)), dot(i + vec2(1., 0.), vec2(127.1, 311.7)), dot(i + vec2(0., 1.), vec2(127.1, 311.7)), dot(i + 1., vec2(127.1, 311.7)))) * 437.58);
  return mix(mix(h.x, h.y, f.x), mix(h.z, h.w, f.x), f.y);
}
float shade(vec2 p) {
  p += uTime * vec2(.5, .16);
  return smoothstep(.51, .63, bump(p * .17) * .6 + bump(p * .42 + 7.) * .27 + bump(p * 1.1) * .13);
}`)
      .replace(
        '#include <color_fragment>',
        `vec2 at = vec2((vAt.x - ${LAND.x[0]}.) / ${LAND.x[1] - LAND.x[0]}., (vAt.z - ${LAND.z[0]}.) / ${LAND.z[1] - LAND.z[0]}.);
vec3 paint = texture2D(tMap, at).rgb;
float wet = smoothstep(.02, .07, paint.b - paint.r) * step(paint.r, .3); // blue, and not snow
vec3 grain = texture2D(tGrain, vAt.xz * .45).rgb * 2.;
// until the picture is here: snow in the north, gold in the south
vec3 plain = vAt.y > ${SEA + 0.01} ? mix(mix(vec3(.12, .19, .06), vec3(.7), smoothstep(-9., -14., vAt.z)), vec3(.35, .29, .1), smoothstep(14., 30., vAt.z)) : vec3(.03, .13, .2);
diffuseColor.rgb = mix(plain, paint * mix(grain, vec3(1.), max(wet, .45)), here(tMap));
diffuseColor.rgb *= 1. - vec3(.5, .46, .37) * shade(vAt.xz); // shade is a little blue`,
      )
      .replace('#include <normal_fragment_begin>', 'vec3 normal = normalize((viewMatrix * vec4(0., 1., 0., 0.)).xyz);')
      .replace(
        '#include <opaque_fragment>',
        `if (wet > 0.) {
  vec2 w = texture2D(tWaves, vAt.xz * .33 + uTime * vec2(.02, .012)).rg + texture2D(tWaves, vAt.zx * .13 - uTime * .008).rg - 1.;
  vec3 n = normalize(vec3(w.x, 3.2, w.y)), r = reflect(normalize(vAt - cameraPosition), n);
  outgoingLight += wet * (vec3(.75, .87, 1.) * (.05 + .035 * (w.x + w.y)) + vec3(1., .95, .85) * .25 * pow(max(0., dot(r, uSunFrom)), 40.));
}
#include <opaque_fragment>`,
      );
  };
  return m;
}

export function makeMap() {
  const scene = new T.Scene(),
    o = new T.Object3D(),
    C = new T.Color();
  scene.background = new T.Color('#8fb9cc');
  const light = daylight(scene);
  light.set('day', { fog: '#a9cbd8' });
  const land = landMaterial(light);
  const ground = new T.Mesh(slow('land'), land);
  ground.receiveShadow = true;
  scene.add(ground);
  // open water, out past the edge of the picture
  const sea = new T.Mesh(new T.PlaneGeometry(500, 500).rotateX(-Math.PI / 2), land);
  sea.position.y = SEA - 0.001;
  sea.receiveShadow = true;
  sea.renderOrder = 1;
  scene.add(sea);
  // towns, strips and trees
  const { b, trees } = slow('country'),
    walls = buildingMaterial(file('sheet', { color: '#fff', repeat: true }), light, { tiny: true });
  scene.add(b.mesh(walls));
  const woods = treeCards(trees, 'north', light, {
    colour: file('trees-north', { soft: true, color: '#000', then: () => (woods.visible = true) }),
    turn: file('trees-north-turn', { color: '#8080ff', data: true }),
  });
  woods.material.uniforms.uTint.value.setScalar(1.35);
  woods.visible = false; // nothing to show until their photos come
  scene.add(woods);
  const strips = new Baker(),
    strip = (x, z, long, colour, lines) => {
      strips.box(long + 0.3, 0.03, 0.95, '#8f8f7c', x, z, FLOOR - 0.01);
      strips.box(long, 0.04, 0.72, colour, x, z, FLOOR);
      if (!lines) return;
      for (let k = -2; k < 3; k++) strips.box(0.4, 0.02, 0.06, '#fff', x + k, z, FLOOR + 0.04);
      for (const k of [-1, 1]) for (const j of [-0.21, -0.07, 0.07, 0.21]) strips.box(0.22, 0.02, 0.07, '#fff', x + k * (long / 2 - 0.2), z + j, FLOOR + 0.04);
    };
  for (const r of PLACES) {
    const ice = r.surface === 'ice';
    strip(...r.map, r.strip > 1800 ? 6 : 5, r.soft ? '#b89a72' : ice ? '#8fc3da' : '#43474c', !r.soft && !ice);
  }
  strip(...HOME, 5, '#43474c', true);
  scene.add(strips.mesh());
  // the dotted lines out from home, and a ring under each place you could try
  const DOTS = 700,
    dots = new T.InstancedMesh(new T.BoxGeometry(0.36, 0.03, 0.09), new T.MeshBasicMaterial({ color: '#fff' }), DOTS),
    ringG = new T.RingGeometry(3.1, 3.4, 40);
  ringG.rotateX(-Math.PI / 2);
  dots.frustumCulled = false;
  dots.count = 0;
  scene.add(dots);
  const rings = new T.InstancedMesh(
    ringG,
    new T.MeshBasicMaterial({ color: '#f2c14e', polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -8 }),
    PLACES.length,
  );
  rings.frustumCulled = false;
  rings.count = 0;
  scene.add(rings);

  // ---- looking around ----
  let shown = ['gravel', 'river', 'point'],
    flown = shown,
    pull = [0, 0],
    sought = null, // the place to keep on screen
    view = null,
    goal = { x: 0, z: -2.6, far: 40 },
    asked = '';
  const v = new T.Vector3(),
    sin = Math.sin(TILT),
    cos = Math.cos(TILT);
  // Stand back far enough to see these places in the part of the screen no panel covers.
  function fit(ids, W, H, left, top, bottom) {
    const pts = [HOME, ...ids.map(at)],
      ky = Math.tan(((FOV / 2) * Math.PI) / 180),
      xs = pts.map((q) => q[0]),
      kx = (ky * (W - left - 96)) / H,
      tall = (ky * Math.max(56, H - top - bottom - 50)) / H; // room for the labels
    goal.x = (Math.min(...xs) + Math.max(...xs)) / 2;
    let lo = -30,
      hi = 60;
    // Slide the view north or south until there's as much above the middle as below it, standing just far enough back each time.
    for (let i = 0; i < 18; i++) {
      const z = (goal.z = (lo + hi) / 2),
        up = (c) => (z - c) * sin,
        along = (c) => (c - z) * cos;
      goal.far = 0;
      for (const [a, c] of pts)
        goal.far = Math.max(goal.far, along(c) + Math.abs(a - goal.x) / kx, along(c) + Math.abs(up(c)) / tall);
      const rise = pts.map(([, c]) => up(c) / (goal.far - along(c)));
      if (Math.max(...rise) + Math.min(...rise) > 0) hi = z;
      else lo = z;
    }
    goal.far = Math.max(30, goal.far);
    return goal.far < 140;
  }
  return {
    scene,
    tick: (dt) => (land.userData.u.uTime.value += dt),
    // Which places to join to home. `served` get a white line, the others a faint one and a ring. The view takes in
    // `frame`, or all of them when there's room and only the served ones when there isn't.
    show(ids, served = ids, frame = null) {
      shown = frame || [...ids];
      flown = frame || (served.length ? [...served] : shown);
      asked = '';
      pull = [0, 0];
      sought = null;
      let k = 0,
        m = 0;
      for (const id of ids) {
        const [x, z] = at(id),
          mine = served.includes(id),
          len = Math.hypot(x - HOME[0], z - HOME[1]),
          count = Math.floor(len / 0.8);
        for (let i = 0; i < count && k < DOTS; i++) {
          if (!mine && i % 2) continue;
          const t = (i + 0.5) / count;
          o.position.set(
            HOME[0] + (x - HOME[0]) * t,
            FLOOR + 0.35 + Math.sin(t * Math.PI) * len * 0.14,
            HOME[1] + (z - HOME[1]) * t,
          );
          o.rotation.set(0, Math.atan2(HOME[1] - z, x - HOME[0]), 0);
          o.scale.setScalar(1);
          o.updateMatrix();
          dots.setMatrixAt(k, o.matrix);
          dots.setColorAt(k++, C.set(mine ? '#ffffff' : '#f2c14e'));
        }
        if (!mine) {
          o.position.set(x, FLOOR + 0.06, z);
          o.rotation.set(0, 0, 0);
          o.scale.setScalar(1);
          o.updateMatrix();
          rings.setMatrixAt(m++, o.matrix);
        }
      }
      dots.count = k;
      rings.count = m;
      dots.instanceMatrix.needsUpdate = rings.instanceMatrix.needsUpdate = true;
      if (dots.instanceColor) dots.instanceColor.needsUpdate = true;
    },
    // Point the camera. left, top and bottom are the pixels that panels cover; dt eases it there, and 0 jumps.
    aim(cam, W, H, { left = 0, top = 64, bottom = 0 } = {}, dt = 0) {
      const now = [W, H, left, Math.round(bottom / 24)].join();
      if (now !== asked) {
        // Under a tall panel there isn't room for the whole map, so keep to the places you serve.
        if (!fit(shown, W, H, left, top, bottom)) fit(flown, W, H, left, top, bottom);
        goal.far = Math.min(140, goal.far);
        asked = now;
      }
      if (sought) {
        // slide just far enough that it's on screen, clear of the panel and with room for its name
        const [a, c] = at(sought),
          size = (goal.far * Math.tan(((FOV / 2) * Math.PI) / 180)) / H, // of a pixel, on the ground
          wide = Math.max(0, W - left - 100) * size,
          deep = (Math.max(0, H - top - bottom - 60) * size) / sin;
        pull[0] = Math.min(a - goal.x + wide, Math.max(a - goal.x - wide, pull[0]));
        pull[1] = Math.min(c - goal.z + deep, Math.max(c - goal.z - deep, pull[1]));
      }
      const x = Math.min(EDGE.x[1], Math.max(EDGE.x[0], goal.x + pull[0])),
        z = Math.min(EDGE.z[1], Math.max(EDGE.z[0], goal.z + pull[1]));
      pull = [x - goal.x, z - goal.z];
      const k = view && dt ? 1 - Math.exp(-dt * 7) : 1;
      view ??= { x, z, far: goal.far };
      view.x += (x - view.x) * k;
      view.z += (z - view.z) * k;
      view.far += (goal.far - view.far) * k;
      cam.fov = FOV;
      cam.aspect = W / H;
      cam.clearViewOffset();
      cam.setViewOffset(W, H, -left / 2, (bottom - top - 20) / 2, W, H);
      cam.updateProjectionMatrix();
      cam.position.set(view.x, view.far * sin, view.z + view.far * cos);
      cam.lookAt(view.x, 0, view.z);
      cam.updateMatrixWorld();
      scene.fog.near = view.far * 1.25;
      scene.fog.far = view.far * 3.2;
      light.aim(v.set(view.x, 0, view.z), Math.min(46, view.far * 0.62));
    },
    // Keep this place on screen, until a thumb moves the map
    seek: (id) => (sought = id),
    // A thumb dragged this many pixels
    drag(dx, dy, H) {
      sought = null;
      if (!view) return;
      const k = (2 * view.far * Math.tan(((FOV / 2) * Math.PI) / 180)) / H;
      pull[0] -= dx * k;
      pull[1] -= (dy * k) / sin;
      view.x -= dx * k;
      view.z -= (dy * k) / sin;
    },
    // Which place is under a tap, or null. Any place counts, shown or not.
    pick(x, y, cam, W, H, within = 44) {
      let best = null,
        d = within;
      for (const r of PLACES) {
        v.set(r.map[0], FLOOR, r.map[1] - 0.6).project(cam);
        const k = Math.hypot(((v.x + 1) / 2) * W - x, ((1 - v.y) / 2) * H - y);
        if (k < d) {
          d = k;
          best = r.id;
        }
      }
      return best;
    },
  };
}

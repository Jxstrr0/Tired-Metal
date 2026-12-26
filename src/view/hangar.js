// The hangar at dusk: behind the start page, and where you look a plane over by torchlight.
// tools/world/hangar.py builds it and bakes its light in Blender, so here it's mostly pictures on walls. Until the files
// arrive it's a plain dark hall.
import * as T from 'three';
import { HERE, ahead, drop, parts, picture } from '../load.js';
import { lamplight } from './light.js';

// Its measurements in metres, for a plane 20 m across. They match hangar.py.
const FOR = 20;
const HALL_FILE = 'models/hangar.bin.gz',
  WALL_PICTURE = 'textures/world/hangar.webp',
  FLOOR_PICTURE = 'textures/world/hangar-floor.webp',
  AROUND = 'textures/world/hangar-around.webp';
// Fetch it all quietly, before anyone walks in
export const fetchHangar = () => (ahead([WALL_PICTURE, FLOOR_PICTURE, AROUND]), parts(HALL_FILE).catch(() => {}));

const HALL = { x0: -27, x1: 39, side: 27, eave: 13, door: 15, doorHigh: 10.5 };

// The camera of the start page, and of the still picture on the loading screen (tools/world/still.mjs). It's the same on
// every screen shape, so the two always line up. `size` is the plane's span or length, whichever is bigger.
export function homeView(size) {
  const k = size / FOR;
  return { eye: new T.Vector3(28.5, 5.4, 21).multiplyScalar(k), look: new T.Vector3(0.6, 3.6, 0).multiplyScalar(k), fov: 46 };
}

const HEAD = `varying vec3 vAt; varying vec2 vUv;
uniform sampler2D tPicture; uniform float uLamps; uniform vec3 uTorch, uAim, uPlain; uniform vec2 uCone;
${HERE}
// The torch's light on something at vAt
vec3 torch(vec3 paint) {
  vec3 to = vAt - uTorch;
  return (paint * 2.2 + .02) * uCone.y * smoothstep(uCone.x, mix(uCone.x, 1., .5), dot(normalize(to), uAim)) * vec3(1., .95, .85);
}`;
const VERTEX = `varying vec3 vAt; varying vec2 vUv;
void main() { vAt = position; vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }`;
const FOOT = `
  #include <tonemapping_fragment>
  #include <colorspace_fragment>`;

const WALLS = `${HEAD}
// Steel sheets, for as long as the picture takes: brighter up by the lamps, and each wall a little different
vec3 bare() {
  vec3 way = abs(normalize(cross(dFdx(vAt), dFdy(vAt))));
  float rib = abs(fract((way.x > way.z ? vAt.z : vAt.x) / 1.2) - .5);
  return uPlain * (.45 + .4 * way.z + .75 * smoothstep(1., 11., vAt.y)) * (.86 + .28 * smoothstep(.05, .2, rib));
}
float luck(float n) { return fract(sin(n * 91.17) * 43758.5453); }
float wavy(float x) { float i = floor(x), f = x - i; return mix(luck(i), luck(i + 1.), f * f * (3. - 2. * f)); }
// 1 below a skyline at height h, with an edge as sharp as the screen can show
float below(float y, float h) { float e = max(fwidth(y), .004); return 1. - smoothstep(h - e, h + e, y); }
// How high a row of spruces stands at x. w: how far apart they are
float spruces(float x, float w, float seed) {
  float i = floor(x / w), f = abs(fract(x / w) - .5) * 2., tall = .45 + .75 * luck(i + seed);
  return tall * (1. - pow(f, .75)) + .25 * wavy(x * 9. + seed) * (1. - f);
}
// The evening through the doors, drawn here and not in a picture, so it's never blurred. at: metres across, metres up
vec3 evening(vec2 at) {
  float up = at.y + 1.;
  vec3 c = mix(vec3(.6, .29, .115), vec3(.5, .24, .14), smoothstep(1.4, 3.8, up));
  c = mix(c, vec3(.16, .21, .3), smoothstep(3.2, 8.5, up));
  c = mix(c, vec3(.025, .062, .15), smoothstep(7.5, 18., up));
  c = mix(c, vec3(.006, .013, .036), smoothstep(17., 33., up));
  // thin bars of cloud, lit from under the horizon
  float bar = wavy(at.x * .055 + 3.) * .5 + wavy(at.x * .16 + up * .5) * .3 + wavy(at.x * .5 - up) * .2;
  float layer = wavy(up * 1.15 + bar * 2.4) * smoothstep(3., 5.5, up) * (1. - smoothstep(9., 15., up));
  c = mix(c, mix(vec3(.62, .25, .15), vec3(.1, .1, .17), smoothstep(4.5, 11., up)), smoothstep(.55, .95, layer) * .6);
  c = mix(c, vec3(.075, .075, .1), below(up, 2.7 + 1.5 * wavy(at.x * .045) + .5 * wavy(at.x * .17)));
  c = mix(c, vec3(.022, .028, .038), below(up, 1.75 + .5 * wavy(at.x * .11 + 7.) + .75 * spruces(at.x, .62, 3.)));
  c = mix(c, vec3(.006, .009, .012), below(up, 1.15 + .4 * wavy(at.x * .14) + 1.25 * spruces(at.x + .3, 1.05, 40.)));
  // the lights of the field
  float n = floor(at.x / 4.6), shift = luck(n + 9.) * 2.4 - 1.2;
  vec2 to = vec2((fract(at.x / 4.6) - .5) * 4.6 - shift, up - 1.12);
  float d = dot(to, to);
  vec3 lamp = luck(n) < .62 ? vec3(1., .66, .3) : luck(n) < .85 ? vec3(.25, .5, 1.) : vec3(1., .22, .1);
  return c + lamp * (.9 * smoothstep(.012, .004, d) + .05 * exp(-d * 9.));
}
void main() {
  if (vAt.x < ${HALL.x0 - 25}.) {
    gl_FragColor = vec4(evening(vAt.zy) * mix(.6, 1., uLamps), 1.);${FOOT}
    return;
  }
  vec3 c = here(tPicture) > 0. ? texture2D(tPicture, vUv).rgb : bare();
  gl_FragColor = vec4(c * uLamps + torch(c), 1.);${FOOT}
}`;
// The floor is sealed concrete, so it mirrors the evening in the doorway and the lamps, blurred
const FLOOR = `${HEAD}
uniform vec3 uEye; uniform sampler2D tGrain;
void main() {
  vec3 c = mix(uPlain, texture2D(tPicture, vUv).rgb, here(tPicture)) * mix(1., texture2D(tGrain, vAt.xz / 2.6).g * 2., .55);
  float out_ = max(max(${HALL.x0}. - vAt.x, vAt.x - ${HALL.x1}.), abs(vAt.z) - ${HALL.side}.); // metres past the walls
  c *= 1. - smoothstep(0., 9., out_);
  vec3 look = normalize(vAt - uEye), r = reflect(look, vec3(0., 1., 0.));
  float shine = .035 + .75 * pow(1. - max(0., -look.y), 5.);
  vec3 seen = vec3(.012, .016, .022);
  float far = (${HALL.x0}. - vAt.x) / min(r.x, -.001), soft = .4 + far * .05;
  vec2 hit = vAt.zy + r.zy * far;
  float open = (1. - smoothstep(${HALL.door}. - soft, ${HALL.door}. + soft, abs(hit.x))) * (1. - smoothstep(${HALL.doorHigh} - soft * 2., ${HALL.doorHigh} + soft * 2., hit.y)) * step(r.x, -.01);
  seen += open * mix(vec3(.75, .42, .22), vec3(.16, .27, .46), smoothstep(1., 9., hit.y));
  vec2 up = vAt.xz + r.xz * (11.4 / max(.02, r.y));
  vec2 lamp = vec2(up.x + 20. - 12. * clamp(floor((up.x + 26.) / 12.), 0., 4.), abs(up.y) - 13.5) / (1. + 11.4 / max(.02, r.y) * .06);
  seen += vec3(3.2, 2., 1.) * exp(-dot(lamp, lamp) * 1.1);
  c = c * uLamps + torch(c) + seen * shine * mix(.5, 1., uLamps) * (1. - smoothstep(-2., 4., out_));
  gl_FragColor = vec4(c, 1.);${FOOT}
}`;

// lamps: how bright they burn, 1 on the start page and lower for the inspection.
export function makeHangar(size, { lamps = 1 } = {}) {
  const k = size / FOR,
    scene = new T.Scene(),
    hall = new T.Group(),
    walls = {}, // by name, so the one you're looking through can go
    mine = [];
  let gone = false;
  hall.scale.setScalar(k);
  scene.add(hall);
  scene.background = new T.Color('#05080d');
  const lights = lamplight(scene, size, lamps);

  const shared = {
    uLamps: { value: lamps },
    uTorch: { value: new T.Vector3() },
    uAim: { value: new T.Vector3(0, -1, 0) },
    uCone: { value: new T.Vector2(1, 0) }, // how narrow, how bright
    uEye: { value: new T.Vector3() },
  };
  const paint = (path, plain, fragmentShader) => {
    const m = new T.ShaderMaterial({
      vertexShader: VERTEX,
      fragmentShader,
      uniforms: { ...shared, uPlain: { value: new T.Color(plain) }, tPicture: { value: null } },
    });
    const t = picture(path, { color: plain });
    m.uniforms.tPicture.value = t;
    mine.push(t);
    return m;
  };

  // the floor, a good way past the walls so there's always something to stand on. The part behind the doors is a piece of its
  // own, because the hall's file has the paving out there at the same height, and two things at one height flicker on a phone.
  const floorPaint = paint(FLOOR_PICTURE, '#4d463b', FLOOR);
  const slab = (x0, x1) => {
    const g = new T.PlaneGeometry(x1 - x0, 200).rotateX(-Math.PI / 2).translate((x0 + x1) / 2, 0, 0),
      at = g.attributes.position;
    for (let i = 0; i < at.count; i++)
      g.attributes.uv.setXY(i, (at.getX(i) - HALL.x0) / (HALL.x1 - HALL.x0), (at.getZ(i) + HALL.side) / (2 * HALL.side));
    const mesh = new T.Mesh(g, floorPaint);
    mesh.renderOrder = 1;
    return mesh;
  };
  const floor = slab(HALL.x0, 100),
    yard = slab(-100, HALL.x0);
  floorPaint.uniforms.tGrain = { value: picture('textures/world/tile-asphalt.webp', { soft: true, color: '#bcbcbc', repeat: true }) };
  // what the plane's shadow falls on
  const shade = new T.Mesh(new T.PlaneGeometry(60, 60).rotateX(-Math.PI / 2), new T.ShadowMaterial({ opacity: 0.55 }));
  shade.position.y = 0.02;
  shade.receiveShadow = true;
  hall.add(floor, yard, shade);

  // everything else
  const wallPaint = paint(WALL_PICTURE, '#5b5348', WALLS);
  parts(HALL_FILE)
    .then((file) => {
      if (gone) return;
      for (const [name, g] of Object.entries(readHall(file))) hall.add((walls[name] = new T.Mesh(g, wallPaint)));
    })
    .catch(() => {}); // no signal: a floor and the dark will do
  picture(AROUND, { color: '#2a2622', keep: true, mipmaps: false, then: (t) => gone || lights.reflect(t) });

  const torch = new T.SpotLight('#fff3da', 0, 0, 0.3, 0.55, 0);
  scene.add(torch, torch.target);
  const from = new T.Vector3();
  return {
    scene,
    torch,
    // Call it before each picture. It hides the walls you're looking through, and lights them with the torch.
    show(camera) {
      const e = shared.uEye.value.copy(camera.position).divideScalar(k);
      const inside = { back: e.x > HALL.x0, front: e.x < HALL.x1, left: e.z > -HALL.side, right: e.z < HALL.side, roof: e.y < 11 };
      inside.outside = inside.back && inside.roof;
      for (const name in walls) walls[name].visible = inside[name];
      yard.position.y = inside.outside ? -0.4 : 0; // well under the paving, whenever that's there
      shared.uTorch.value.copy(torch.position).divideScalar(k);
      shared.uAim.value.copy(from.copy(torch.target.position).sub(torch.position).normalize());
      shared.uCone.value.set(Math.cos(torch.angle), torch.intensity * 0.32);
    },
    dispose() {
      gone = true;
      hall.traverse((o) => o.isMesh && (o.geometry.dispose(), o.material.dispose()));
      mine.forEach(drop);
      lights.dispose();
      torch.dispose();
    },
  };
}

// The file: a length, how many faces each part of the hall has in JSON, then where every face's four corners are
// (in 1/500 m), and where they are in the picture.
function readHall(file) {
  const n = new DataView(file).getUint32(0, true),
    counts = JSON.parse(new TextDecoder().decode(new Uint8Array(file, 4, n))),
    all = Object.values(counts).reduce((a, b) => a + b, 0),
    at = new Int16Array(file, 4 + n, all * 12),
    where = new Uint16Array(file, 4 + n + all * 24, all * 8),
    out = {};
  let first = 0;
  for (const name in counts) {
    const faces = counts[name],
      g = new T.BufferGeometry(),
      index = [];
    for (let i = 0; i < faces * 4; i += 4) index.push(i, i + 1, i + 2, i, i + 2, i + 3);
    g.setAttribute('position', new T.BufferAttribute(Float32Array.from(at.subarray(first * 12, (first + faces) * 12), (v) => v / 500), 3));
    g.setAttribute('uv', new T.BufferAttribute(where.slice(first * 8, (first + faces) * 8), 2, true));
    g.setIndex(index);
    out[name] = g;
    first += faces;
  }
  return out;
}

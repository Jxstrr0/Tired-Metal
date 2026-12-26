// Grass that stands up around the strip: thousands of tufts, one thing to draw. They're only near the camera. As it moves,
// the ones it leaves behind turn up again in front. Each takes its colour and its shade from the ground's own pictures, so
// it grows only where the ground is green, and never on a road or an apron.
import * as T from 'three';
import { HERE } from '../../load.js';
import { FAR } from './land.js';

const MANY = 12000,
  FIELD = 120; // metres across, the square of them that moves with you

// A few tufts side by side, drawn once: how light each blade is, and where there's grass at all
let blades;
function picture() {
  if (blades) return blades;
  const c = document.createElement('canvas'),
    g = c.getContext('2d');
  c.width = 256;
  c.height = 64;
  let s = 7;
  const rnd = () => (s = (s * 16807) % 2147483647) / 2147483647;
  for (let i = 0; i < 190; i++) {
    const x = 12 + rnd() * 232,
      tall = (0.35 + 0.65 * rnd()) * (0.55 + 0.45 * Math.sin(x * 0.07 + 1) ** 2) * 62,
      lean = (rnd() - 0.5) * 26,
      wide = 1.1 + rnd() * 1.3,
      light = Math.round(120 + 120 * rnd());
    g.fillStyle = `rgb(${light},${light},${light})`;
    g.beginPath();
    g.moveTo(x - wide, 64);
    g.quadraticCurveTo(x - wide + lean * 0.2, 64 - tall * 0.6, x + lean, 64 - tall);
    g.quadraticCurveTo(x + wide + lean * 0.2, 64 - tall * 0.6, x + wide, 64);
    g.fill();
  }
  blades = new T.CanvasTexture(c);
  blades.anisotropy = 2;
  return blades;
}

let shape;
function tufts() {
  if (shape) return shape;
  const spot = new Float32Array(MANY * 4);
  let s = 11;
  const rnd = () => (s = (s * 16807) % 2147483647) / 2147483647;
  for (let i = 0; i < spot.length; i++) spot[i] = rnd(); // across, along, which way it faces, size
  shape = new T.InstancedBufferGeometry();
  shape.setAttribute('position', new T.Float32BufferAttribute([-0.5, 0, 0, 0.5, 0, 0, 0.5, 1, 0, -0.5, 1, 0], 3));
  shape.setAttribute('normal', new T.Float32BufferAttribute([0, 1, 0, 0, 1, 0, 0, 1, 0, 0, 1, 0], 3)); // lit like the ground under it
  shape.setAttribute('uv', new T.Float32BufferAttribute([0, 0, 1, 0, 1, 1, 0, 1], 2));
  shape.setIndex([0, 1, 2, 0, 2, 3]);
  shape.setAttribute('aSpot', new T.InstancedBufferAttribute(spot, 4));
  shape.instanceCount = MANY;
  return shape;
}

// colour, light: the ground's pictures. ground: the colour of its grass. len: the strip's length. tall: metres
export function makeGrass({ colour, light, ground, len, tall = 0.42 }) {
  const own = new T.Color(ground),
    sum = own.r + own.g + own.b,
    u = {
      tColour: { value: colour },
      tLight: { value: light },
      tBlades: { value: picture() },
      uLike: { value: new T.Vector2(own.r / sum, own.g / sum) },
      uLen: { value: len },
      uTall: { value: tall },
      uAt: { value: new T.Vector2() },
      uTime: { value: 0 },
      uWash: { value: new T.Vector4(0, 0, 0, 1) }, // the propellers' wind: x and z of the plane, how strong, how wide the plane
    },
    m = new T.MeshLambertMaterial({ side: T.DoubleSide, alphaToCoverage: true });
  m.onBeforeCompile = (sh) => {
    Object.assign(sh.uniforms, u);
    sh.vertexShader = sh.vertexShader
      .replace(
        '#include <common>',
        `#include <common>
attribute vec4 aSpot; varying vec2 vTuft; varying vec3 vInk; varying vec3 vLit;
uniform sampler2D tColour, tLight; uniform vec2 uLike, uAt; uniform float uLen, uTall, uTime; uniform vec4 uWash;
${HERE}
// chart() in land.js, the other way around: where in the ground's pictures a spot is
float back(float p, float q, float want) { float k = sqrt(p / q / 3.); return 2. * k * sinh(asinh(want * 1.5 / p / k) / 3.); }
vec2 mapAt(vec2 w) {
  float mid = uLen / 2., slope = (mid + 200.) / .55, d = abs(w.x - mid), far = d - .55 * slope;
  float s = far <= 0. ? d / slope : .55 + .45 * back(.45 * slope, ${FAR}. + mid - slope, far);
  return vec2(.5 + sign(w.x - mid) * s / 2., .5 + back(150., ${FAR - 150}., w.y) / 2.);
}`,
      )
      .replace(
        '#include <begin_vertex>',
        `vec2 w = (aSpot.xy + floor(uAt / ${FIELD}. - aSpot.xy + .5)) * ${FIELD}.; // the copy of it nearest you
vec2 map = mapAt(w);
vInk = textureLod(tColour, map, 0.).rgb; vLit = textureLod(tLight, map, 0.).rgb;
float total = max(.001, vInk.r + vInk.g + vInk.b), alike = 1. - smoothstep(.03, .075, distance(vInk.rg / total, uLike));
float edge = abs(w.y) - 15.6 - 1.6 * aSpot.w, flat_ = step(-225., w.x) * step(w.x, uLen + 225.) * step(-245., w.y) * step(w.y, 66.);
float mown = smoothstep(16., 46., abs(w.y)) * .62 + .38; // short beside the strip, rough past it
float size = here(tColour) * alike * step(0., max(edge, step(uLen + 1., w.x) + step(w.x, -60.) - .5)) * flat_ * (1. - vLit.b) * (1. - smoothstep(${(FIELD * 0.36).toFixed(1)}, ${(FIELD * 0.5).toFixed(1)}, distance(w, uAt)));
size *= .55 + .75 * aSpot.w;
vec3 eye = vec3(viewMatrix[0][2], viewMatrix[1][2], viewMatrix[2][2]); // from the scene toward you
float turn = atan(-eye.x, eye.z) + (aSpot.z - .5) * 2.2, tip = position.y, high = uTall * mown * size;
vec2 wind = vec2(.8, .6) * (sin(uTime * 1.7 + w.x * .22 + w.y * .13) * .5 + sin(uTime * 4.3 + w.x * .9) * .18 + .35) * .32;
vec2 off = w - uWash.xy; // behind the propellers it lies down and shakes
float blown = uWash.z * smoothstep(uWash.w * 1.3, uWash.w * .4, abs(off.y)) * smoothstep(6., -4., off.x) * smoothstep(-60., -8., off.x);
wind = mix(wind, vec2(-1.25 + .25 * sin(uTime * 31. + w.x * 2.), .2 * sin(uTime * 23. + w.y * 3.)), blown);
vec3 transformed = vec3(w.x, 0., w.y) + vec3(cos(turn), 0., sin(turn)) * position.x * 1.5 * step(.01, size);
transformed += vec3(wind.x, 1. - .3 * length(wind), wind.y) * tip * high;
transformed -= vec3(eye.x, 0., eye.z) * eye.y * tip * high * 1.2; // seen from above it leans back, so you see blades and not edges
vTuft = vec2(uv.x + floor(aSpot.z * 7.) * .37, uv.y);`,
      );
    sh.fragmentShader = sh.fragmentShader
      .replace(
        '#include <common>',
        `#include <common>
varying vec2 vTuft; varying vec3 vInk, vLit; uniform sampler2D tBlades;`,
      )
      .replace(
        '#include <color_fragment>',
        `vec4 blade = texture2D(tBlades, vTuft);
vec2 px = fwidth(vTuft) * vec2(256., 64.);
float a = blade.a * (1. + .35 * max(0., log2(max(px.x, px.y)))); // blades thin out in the small copies of the picture
a = (a - .4) / max(fwidth(a), .001) + .5;
if (a < .05) discard;
diffuseColor.a = clamp(a, 0., 1.);
diffuseColor.rgb = vInk * mix(.84, 1.16, vTuft.y) * mix(.84, 1.2, blade.r / max(blade.a, .01)) * vec3(1.03, 1., .9);`,
      )
      .replace(
        '#include <lights_fragment_end>',
        `#include <lights_fragment_end>
reflectedLight.directDiffuse *= vLit.r * vLit.r / .757;
reflectedLight.indirectDiffuse *= vLit.g * vLit.g;`,
      )
      .replace('#include <normal_fragment_begin>', 'vec3 normal = normalize((viewMatrix * vec4(0., 1., 0., 0.)).xyz);');
  };
  m.customProgramCacheKey = () => 'grass';
  const mesh = new T.Mesh(tufts(), m),
    ahead = new T.Vector3();
  mesh.frustumCulled = false;
  mesh.receiveShadow = true;
  return {
    mesh,
    wash: u.uWash.value,
    // Keep it around what the camera looks at, and leave it out when you're too high up to see it
    tick(dt, camera) {
      u.uTime.value += dt;
      const { x, y, z } = camera.position;
      mesh.visible = y < 45;
      camera.getWorldDirection(ahead);
      const k = (FIELD * 0.4) / Math.max(0.2, Math.hypot(ahead.x, ahead.z));
      u.uAt.value.set(x + ahead.x * k, z + ahead.z * k);
    },
  };
}

// Smoke, dust, spray and vapour. Every puff in the air is one thing to draw, lit by the same sun as everything else.
import * as T from 'three';
import { strip } from './stage.js';
import { billows } from '../view/billows.js';

const MOST = 420; // puffs at once; the oldest make way

// A puff: { at, v, size, grow, life, colour, thick, lift, drag }. at and v are Vector3s, in metres and metres a second.
//   grow: how much wider it gets each second   life: seconds   thick: 0 to 1
//   lift: how fast it speeds up on its way up   drag: how quickly the air stops it
let puffs = [];
let cloud; // the mesh

const colours = new Map(); // names to colours, so a busy moment doesn't read the same one 60 times a second
const colourOf = (c) => colours.get(c) || (colours.set(c, new T.Color(c)), colours.get(c));

export function smoke({ at, v, size = 1.5, grow = 3, life = 1.7, colour = '#d8cbb4', thick = 0.8, lift = 0, drag = 1.6 }) {
  if (puffs.length >= MOST) puffs.shift();
  puffs.push({
    p: at.clone(),
    v: v.clone(),
    size,
    grow,
    life,
    c: colourOf(colour),
    thick,
    lift,
    drag,
    age: 0,
    turn: Math.random() * 6.3,
    spin: (Math.random() - 0.5) * 0.8,
    cell: Math.floor(Math.random() * 4),
    floor: strip.heightAt(at.x, at.z),
  });
}

// The quick way: n puffs around a spot. s: how wide, in metres. Dark ones are oily smoke, which hangs about and climbs.
const P = new T.Vector3(),
  V = new T.Vector3();
export function puff(x, y, z, s = 1.5, c = '#d8cbb4', n = 1) {
  const ink = colourOf(c),
    oily = ink.r + ink.g + ink.b < 0.45;
  for (let i = 0; i < n; i++) {
    P.set(x + (Math.random() - 0.5) * s * 2, y + Math.random() * s, z + (Math.random() - 0.5) * s * 2);
    V.set((Math.random() - 0.5) * 4, 1 + Math.random() * 3, (Math.random() - 0.5) * 4);
    smoke({
      at: P,
      v: V,
      size: s * (1.1 + Math.random() * 0.9),
      grow: s * (oily ? 1.1 : 1.7),
      life: (oily ? 2.4 : 1.9) + Math.random() * 0.9,
      colour: c,
      thick: oily ? 0.85 : 0.7,
      lift: oily ? 1.6 : 0,
      drag: 1.1,
    });
  }
}

export const clearSmoke = () => ((puffs = []), cloud && (cloud.visible = false));

export function smokeTick(dt, camera) {
  if (!puffs.length) return void (cloud && (cloud.visible = false));
  puffs = puffs.filter((p) => (p.age += dt) < p.life);
  for (const p of puffs) {
    // one made just now is already where it should be: the plane has had its turn
    if (p.moving) {
      p.v.multiplyScalar(Math.exp(-p.drag * dt));
      p.v.y += p.lift * dt;
      p.p.addScaledVector(p.v, dt);
    }
    p.moving = true;
    p.far = p.p.distanceToSquared(camera.position);
  }
  fill([...puffs].sort((a, b) => b.far - a.far)); // the far ones first, because they show through the near ones
}

// Puts every puff where the graphics chip can see it.
function fill(list) {
  if (!cloud) strip.scene.add((cloud = makeCloud()));
  const { aAt, aInk, aLook } = cloud.geometry.attributes;
  list.forEach((p, i) => {
    const k = p.age / p.life;
    aAt.setXYZW(i, p.p.x, p.p.y, p.p.z, p.size + p.grow * p.age);
    aInk.setXYZW(i, p.c.r, p.c.g, p.c.b, p.thick * Math.min(1, p.age * 14) * (1 - k) ** 0.8);
    aLook.setXYZW(i, p.turn + p.spin * p.age, p.cell, p.floor, k);
  });
  for (const a of [aAt, aInk, aLook]) {
    a.clearUpdateRanges();
    a.addUpdateRange(0, list.length * 4);
    a.needsUpdate = true;
  }
  cloud.geometry.instanceCount = list.length;
  cloud.visible = list.length > 0;
}

export function makeCloud() {
  const g = new T.InstancedBufferGeometry();
  g.setAttribute('position', new T.Float32BufferAttribute([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0], 3));
  g.setIndex([0, 1, 2, 0, 2, 3]);
  for (const name of ['aAt', 'aInk', 'aLook'])
    g.setAttribute(name, new T.InstancedBufferAttribute(new Float32Array(MOST * 4), 4).setUsage(T.DynamicDrawUsage));
  g.instanceCount = 1;
  const { uSun, uSky, uSunFrom } = strip.light.uniforms;
  const m = new T.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    fog: true,
    uniforms: { ...T.UniformsUtils.clone(T.UniformsLib.fog), uSun, uSky, uSunFrom, tBillows: { value: billows() } },
    vertexShader: `
attribute vec4 aAt, aInk, aLook; varying vec2 vUv, vTurn; varying vec4 vInk; varying float vAge, vHigh;
#include <fog_pars_vertex>
void main() {
  vTurn = vec2(cos(aLook.x), sin(aLook.x));
  vec2 flat_ = vec2(position.x * vTurn.x - position.y * vTurn.y, position.x * vTurn.y + position.y * vTurn.x);
  vec4 mvPosition = viewMatrix * vec4(aAt.xyz, 1.);
  mvPosition.xy += flat_ * aAt.w * .5;
  vUv = (position.xy * .5 + .5) * .5 + vec2(mod(aLook.y, 2.), floor(aLook.y / 2.)) * .5;
  vAge = aLook.w;
  // how far off the ground this corner is, for a soft edge where a puff meets it
  float up = aAt.y + flat_.x * aAt.w * .5 * viewMatrix[1][0] + flat_.y * aAt.w * .5 * viewMatrix[1][1];
  vHigh = (up - aLook.z) / max(.5, aAt.w * .22);
  vInk = vec4(aInk.rgb, aInk.a * smoothstep(1.5, 9., -mvPosition.z)); // never a wall of it in your face
  gl_Position = projectionMatrix * mvPosition;
  #include <fog_vertex>
}`,
    fragmentShader: `
varying vec2 vUv, vTurn; varying vec4 vInk; varying float vAge, vHigh;
uniform sampler2D tBillows; uniform vec3 uSun, uSky, uSunFrom;
#include <common>
#include <fog_pars_fragment>
vec3 grey(vec3 c) { return mix(c, vec3(dot(c, vec3(.333))), .65); } // smoke scatters light, so it takes on less of its colour
void main() {
  vec4 b = texture2D(tBillows, vUv);
  // as it gets old it breaks into wisps
  float a = smoothstep(vAge * .4, vAge * .4 + 1., b.a) * vInk.a * clamp(vHigh, 0., 1.);
  if (a < .004) discard;
  vec2 lean = b.rg * 2. - 1.;
  lean = vec2(lean.x * vTurn.x - lean.y * vTurn.y, lean.x * vTurn.y + lean.y * vTurn.x);
  vec3 n = normalize(vec3(lean, .9)), sun = normalize((viewMatrix * vec4(uSunFrom, 0.)).xyz);
  float lit = clamp(dot(n, sun) * .6 + .4, 0., 1.), up = clamp(dot(n, normalize((viewMatrix * vec4(0., 1., 0., 0.)).xyz)) * .5 + .5, 0., 1.);
  gl_FragColor = vec4(vInk.rgb * RECIPROCAL_PI * (grey(uSun) * lit + grey(uSky) * (.45 + .75 * up)), a);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
  #include <fog_fragment>
}`,
  });
  const mesh = new T.Mesh(g, m);
  mesh.frustumCulled = false;
  mesh.renderOrder = 5;
  return mesh;
}

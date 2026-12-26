// Smoke, dust, flying pieces and parachutes.
import { ground, strip } from './stage.js';
import { app } from '../state.js';
import * as THREE from 'three';
import { clamp, lerp } from '../util.js';

export let bits = []; // pieces flying off: each a Body (physics/body.js), or anything else with `object` and `still`

let puffs = []; // smoke and dust

export let chutes = []; // the pilots

const cube = new THREE.BoxGeometry(1, 1, 1);

// Scraps: torn bits of skin, stones, ice. They're all drawn at once, so a hundred cost no more than one.
const MOST = 110;
const scraps = []; // { at, v, turn, w, size, still }
const shard = (() => {
  // a bent, ragged plate
  const g = new THREE.BufferGeometry(),
    p = [[-0.5, 0, -0.42], [0.1, 0.1, -0.5], [0.5, -0.06, -0.1], [0.34, 0.05, 0.46], [-0.3, 0.12, 0.4]],
    fan = [];
  for (let i = 0; i < p.length; i++) fan.push([0, 0.16, 0], p[(i + 1) % p.length], p[i]);
  g.setAttribute('position', new THREE.Float32BufferAttribute(fan.flat(), 3));
  g.computeVertexNormals();
  return g;
})();
const makeHeap = () => {
  const o = new THREE.InstancedMesh(shard, new THREE.MeshStandardMaterial({ side: 2, roughness: 0.6 }), MOST);
  o.setColorAt(0, new THREE.Color());
  o.count = 0;
  o.frustumCulled = false;
  o.castShadow = true;
  return o;
};
let heap = null;

// One soft puff, drawn once: a heap of round blobs, lit from the top left
const puffPicture = (() => {
  const c = document.createElement('canvas'),
    g = c.getContext('2d');
  c.width = c.height = 128;
  for (let i = 0; i < 46; i++) {
    const a = i * 2.4,
      far = Math.sqrt(i / 46) * 34,
      x = 64 + Math.cos(a) * far,
      y = 64 + Math.sin(a) * far,
      r = 26 - far * 0.32,
      light = Math.round(222 - (x + y - 128) * 0.55),
      blob = g.createRadialGradient(x, y, 0, x, y, r);
    blob.addColorStop(0, `rgba(${light},${light},${light},.34)`);
    blob.addColorStop(1, `rgba(${light},${light},${light},0)`);
    g.fillStyle = blob;
    g.fillRect(0, 0, 128, 128);
  }
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
})();

// One of each, never shown, so their paint is ready before the first crash (see ready.js). They're kept, because
// three.js forgets paint nobody uses.
let kept;
export function warmEffects() {
  if (kept) return kept;
  kept = new THREE.Group();
  kept.add(
    new THREE.Sprite(new THREE.SpriteMaterial({ map: puffPicture, transparent: true, depthWrite: false })),
    new THREE.Mesh(cube, new THREE.MeshStandardMaterial()),
    Object.assign(makeHeap(), { count: 1 }),
    new THREE.Mesh(cube, new THREE.MeshStandardMaterial({ side: 2 })), // a parachute
  );
  return kept;
}

export function clearBits() {
  scraps.length = 0;
  if (heap) heap.count = 0;
  [...bits.map((b) => b.object), ...puffs.map((b) => b.o), ...chutes.map((c) => c.o)].forEach((o) => o.removeFromParent());
  bits = [];
  puffs = [];
  chutes = [];
}

export function puff(x, y, z, s = 1.5, c = '#d8cbb4', n = 1) {
  for (let i = 0; i < n; i++) {
    if (puffs.length > 70) {
      puffs.shift().o.removeFromParent();
    }
    const o = new THREE.Sprite(
      new THREE.SpriteMaterial({ map: puffPicture, color: c, transparent: true, depthWrite: false, rotation: Math.random() * 6.3 }),
    );
    o.position.set(x + (Math.random() - 0.5) * s * 2, y + Math.random() * s, z + (Math.random() - 0.5) * s * 2);
    strip.scene.add(o);
    puffs.push({
      o,
      s: s * (0.6 + Math.random() * 0.8),
      a: 0,
      v: new THREE.Vector3((Math.random() - 0.5) * 4, 2 + Math.random() * 3, (Math.random() - 0.5) * 4),
    });
  }
}

// A spray of small scraps from point p.
export function chips(p, v, n = 14, cols = ['#f5f4ef', '#d9352b', '#aeb6bf']) {
  heap ??= makeHeap();
  if (heap.parent !== strip.scene) strip.scene.add(heap);
  for (let i = 0; i < n; i++) {
    const slot = scraps.length < MOST ? scraps.length : Math.floor(Math.random() * MOST),
      big = 0.15 + Math.random() ** 2 * 0.9;
    scraps[slot] = {
      at: p.clone(),
      v: new THREE.Vector3(
        v.x * (0.5 + Math.random() * 0.6) + (Math.random() - 0.5) * 14,
        v.y + Math.random() * 11,
        v.z + (Math.random() - 0.5) * 16,
      ),
      turn: new THREE.Euler(Math.random() * 6, Math.random() * 6, 0),
      w: new THREE.Vector3(Math.random() * 18 - 9, Math.random() * 12 - 6, Math.random() * 18 - 9),
      size: new THREE.Vector3(big, big, big * (0.4 + Math.random() * 0.5)),
      thin: 0.25 + Math.random() * 0.75, // how much the air slows it
      still: false,
    };
    heap.setColorAt(slot, colour.set(cols[i % cols.length]));
  }
  heap.instanceColor.needsUpdate = true;
}
const colour = new THREE.Color(),
  spot = new THREE.Matrix4(),
  facing = new THREE.Quaternion();

function moveScraps(dt) {
  if (!heap || !scraps.length) return;
  scraps.forEach((b, i) => {
    if (!b.still) {
      b.v.y -= 9.8 * dt;
      b.v.multiplyScalar(1 / (1 + b.thin * 0.055 * b.v.length() * dt)); // light things soon only drift down
      b.at.addScaledVector(b.v, dt);
      b.turn.x += b.w.x * dt;
      b.turn.y += b.w.y * dt;
      b.turn.z += b.w.z * dt;
      const ground = strip.heightAt(b.at.x, b.at.z) + 0.06;
      if (b.at.y < ground && b.v.y < 0) {
        b.at.y = ground;
        b.v.set(b.v.x * 0.55, -b.v.y * 0.28, b.v.z * 0.55);
        b.w.multiplyScalar(0.5);
        if (b.v.lengthSq() < 1.2) {
          b.still = true;
          b.turn.x = b.turn.z = 0; // flat on the ground
        }
      }
    }
    heap.setMatrixAt(i, spot.compose(b.at, facing.setFromEuler(b.turn), b.size));
  });
  heap.count = scraps.length;
  heap.instanceMatrix.needsUpdate = true;
}
export const scrapsRest = () => scraps.every((b) => b.still);

export const worldPos = (o) => o.getWorldPosition(new THREE.Vector3());

const canopy = new THREE.SphereGeometry(3.4, 14, 6, 0, 6.283, 0, 1.35),
  silk = ['#fff', '#f28a1e'].map((color) => new THREE.MeshStandardMaterial({ color, side: 2 })),
  pilot = new THREE.MeshStandardMaterial({ color: '#14243a' });
// A pilot jumps, falls for a moment, and the parachute opens.
export function chute(i) {
  const o = new THREE.Group(),
    a = new THREE.Mesh(
      canopy,
      silk[i],
    );
  a.position.y = 5;
  const b = new THREE.Mesh(cube, pilot);
  b.scale.set(0.6, 1.5, 0.6);
  o.add(a, b);
  a.scale.set(0.05, 0.6, 0.05);
  const { pos, vel } = app.flight;
  o.position.copy(pos).add(new THREE.Vector3(0, app.plane.H + app.plane.r + 1 + i * 2, 0));
  strip.scene.add(o);
  chutes.push({ o, open: 0, wait: 0.35 + i * 0.3, v: (vel ? vel.clone().multiplyScalar(0.85) : new THREE.Vector3()).add(new THREE.Vector3(i * 5 - 2, 13, 5 - i * 11)) });
}

function moveChutes(dt) {
  for (const c of chutes) {
    if (c.down) continue;
    const { o, v } = c,
      ground = strip.heightAt(o.position.x, o.position.z);
    c.wait -= dt;
    if (c.wait < 0) c.open = Math.min(1, c.open + dt * 1.6);
    const wide = 1 - (1 - c.open) ** 3,
      drag = 0.004 + 0.27 * wide; // open, it comes down at about 6 metres a second
    v.y -= 9.8 * dt;
    v.multiplyScalar(1 / (1 + drag * v.length() * dt));
    o.position.addScaledVector(v, dt);
    o.children[0].scale.set(0.05 + 0.95 * wide, 1.3 - 0.3 * wide, 0.05 + 0.95 * wide);
    // the pilot swings under it
    o.rotation.z = lerp(o.rotation.z, clamp(v.x * 0.03, -0.9, 0.9) + Math.sin(app.clock * 1.7 + o.position.x * 0.01) * 0.12 * wide, Math.min(1, dt * 3));
    o.rotation.x = lerp(o.rotation.x, clamp(-v.z * 0.03, -0.9, 0.9), Math.min(1, dt * 3));
    if (o.position.y > ground + 0.75) continue;
    o.position.y = ground + 0.75;
    c.down = true;
  }
}

// Move everything loose by dt seconds.
export function effectsTick(dt) {
  for (const b of bits) if (!b.still) b.move(dt, ground);
  moveScraps(dt);
  moveChutes(dt);
  for (let i = puffs.length; i--;) {
    const p = puffs[i];
    p.a += dt;
    p.o.position.addScaledVector(p.v, dt);
    p.o.scale.setScalar(p.s * (1.2 + p.a * 4));
    p.o.material.opacity = 0.85 * (1 - p.a / 1.7) ** 1.5;
    if (p.a > 1.7) {
      p.o.removeFromParent();
      p.o.material.dispose();
      puffs.splice(i, 1);
    }
  }
}

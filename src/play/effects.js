// Smoke, dust, flying pieces and parachutes.
import { strip } from './stage.js';
import { app } from '../state.js';
import * as THREE from 'three';

export let bits = []; // pieces flying off

let puffs = []; // smoke and dust

export let chutes = []; // the pilots

const cube = new THREE.BoxGeometry(1, 1, 1);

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
    new THREE.Mesh(cube, new THREE.MeshStandardMaterial({ side: 2 })), // a parachute
  );
  return kept;
}

export function clearBits() {
  [...bits.map((b) => b.o), ...puffs.map((b) => b.o), ...chutes.map((c) => c.o)].forEach((o) => o.removeFromParent());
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

// A spray of small bits from point p.
export function chips(p, v, n = 14, cols = ['#f5f4ef', '#d9352b', '#aeb6bf']) {
  for (let i = 0; i < n; i++) {
    const o = new THREE.Mesh(cube, new THREE.MeshStandardMaterial({ color: cols[i % cols.length] }));
    o.scale.set(0.2 + Math.random() * 1.1, 0.06 + Math.random() * 0.1, 0.2 + Math.random() * 0.6);
    o.position.copy(p);
    strip.scene.add(o);
    bits.push({
      o,
      v: new THREE.Vector3(
        v.x * (0.5 + Math.random() * 0.6) + (Math.random() - 0.5) * 14,
        v.y + Math.random() * 11,
        v.z + (Math.random() - 0.5) * 16,
      ),
      w: new THREE.Vector3(Math.random() * 12 - 6, Math.random() * 12 - 6, Math.random() * 12 - 6),
      r: 0.15,
    });
  }
}

// Break a real part off the plane and let it fall.
export function throwPart(o, v, w, r = 0.8) {
  strip.scene.attach(o);
  bits.push({ o, v, w, r });
}

export const worldPos = (o) => o.getWorldPosition(new THREE.Vector3());

export function chute(i) {
  const o = new THREE.Group(),
    a = new THREE.Mesh(
      new THREE.SphereGeometry(3.4, 14, 6, 0, 6.283, 0, 1.35),
      new THREE.MeshStandardMaterial({ color: i ? '#f28a1e' : '#fff', side: 2 }),
    );
  a.position.y = 5;
  const b = new THREE.Mesh(cube, new THREE.MeshStandardMaterial({ color: '#14243a' }));
  b.scale.set(0.6, 1.5, 0.6);
  o.add(a, b);
  o.position.copy(app.flight.pos).add(new THREE.Vector3(-12 - i * 13, 8 + i * 6, 6 - i * 12));
  strip.scene.add(o);
  chutes.push({ o });
}

// Move everything loose by dt seconds.
export function effectsTick(dt) {
  for (const b of bits) {
    if (b.still) continue;
    b.v.y -= 19 * dt;
    b.o.position.addScaledVector(b.v, dt);
    b.o.rotation.x += b.w.x * dt;
    b.o.rotation.y += b.w.y * dt;
    b.o.rotation.z += b.w.z * dt;
    if (b.o.position.y < b.r && b.v.y < 0) {
      b.o.position.y = b.r;
      b.v.y *= -0.32;
      b.v.x *= 0.72;
      b.v.z *= 0.72;
      b.w.multiplyScalar(0.6);
      if (b.v.length() < 1.5) b.still = true;
    }
  }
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
  for (const c of chutes)
    if (c.o.position.y > 1 + strip.heightAt(c.o.position.x, c.o.position.z)) {
      c.o.position.y -= 7 * dt;
      c.o.rotation.z = Math.sin(app.clock * 2 + c.o.position.x) * 0.12;
    } else c.down = true;
}

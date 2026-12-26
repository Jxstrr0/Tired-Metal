// A plane in the air: how the pilot's wishes turn into movement. Lift bends its path, turning costs speed, gravity takes
// over when either runs out, and heavy planes take their time over all of it.
import * as THREE from 'three';
import { clamp, lerp } from '../../util.js';
import { handling } from './craft.js';
import { Spring } from './spring.js';

const G = 9.81;
const X = new THREE.Vector3(1, 0, 0),
  Y = new THREE.Vector3(0, 1, 0),
  Z = new THREE.Vector3(0, 0, 1);
const one = new THREE.Quaternion(),
  tall = new THREE.Vector3();

// Get a flight ready to be moved by the functions below. `f` needs d, s, r and pos.
export function airborne(f, { v } = {}) {
  const h = handling(f.d, f.s, f.r);
  return Object.assign(f, {
    h,
    vfly: v || h.speed, // m/s
    path: 0, // how steeply it's going up, radians
    g: 1,
    roll: 0,
    yaw: 0, // which way the nose points off the way it's going
    pull: new Spring(h.pitch, 0.75, 1), // how many g the wings really make
    swing: new Spring(h.pitch * 0.8, 0.3), // the tail swinging from side to side
    tips: [new Spring(h.flap, 0.13), new Spring(h.flap, 0.13)], // the wings: right, left
    vel: new THREE.Vector3(),
    q: new THREE.Quaternion(),
    stick: { pitch: 0, roll: 0, yaw: 0 }, // where the pilot holds the controls, each -1 to 1
  });
}

// Move it on by dt seconds.
//   g       how hard the pilot wants to pull      bank    how far over they want it, radians
//   gust    g the weather adds this moment        yaw     where the nose is being pushed, radians
//   power   0 to 1                                shove   a twist from the weather, radians/s²
//   rush    how many times faster it covers ground: a take-off runs in quick time, and eases out of it
export function fly(f, dt, { g = 1, bank = 0, gust = 0, yaw = 0, power = 1, shove = 0, rush = 1 }) {
  const { h } = f;
  f.g = f.pull.chase(g, dt) + gust;
  const short = g - f.g; // how much more pull the pilot wants than the wings are giving
  const wish = clamp((bank - f.bank) * 2.6, -h.roll, h.roll),
    was = f.roll;
  f.roll = lerp(f.roll, wish, 1 - Math.exp(-dt * (2.2 + 4 * h.roll))) + shove * dt;
  f.bank += f.roll * dt;
  f.yaw = f.swing.chase(yaw, dt);
  hold(f, dt, {
    pitch: 0.1 + (0.75 * (g - 1)) / Math.max(1, f.s.limit - 1) + short * 0.5,
    roll: ((wish - f.roll) / h.roll) * 0.9,
    yaw: -f.yaw * 3.2, // straight again
  });

  // Past the end of the wings' grip, more pulling doesn't turn it any tighter
  const v = f.vfly;
  f.path = clamp(f.path + ((G * (f.g * Math.cos(f.bank) - Math.cos(f.path))) / v) * dt, -0.7, 0.5);
  f.head += ((G * f.g * Math.sin(f.bank)) / (v * Math.cos(f.path))) * dt;
  f.vfly += (h.spare * (power - (v / h.speed) ** 2) - h.cost * (f.g * f.g - 1) - G * Math.sin(f.path)) * dt;
  f.vfly = clamp(f.vfly, h.vl * 0.9, h.speed * 1.35);
  f.vel.set(Math.cos(f.head) * Math.cos(f.path), Math.sin(f.path), Math.sin(f.head) * Math.cos(f.path)).multiplyScalar(f.vfly * rush);
  f.pos.addScaledVector(f.vel, dt);

  // the nose rides above the way it's going: more when slow, and more when pulling
  const lean = clamp(0.135 * (h.vl / v) ** 2 * f.g - 0.035, -0.12, 0.3);
  f.q
    .setFromAxisAngle(Y, -f.head)
    .multiply(one.setFromAxisAngle(Z, f.path))
    .multiply(one.setFromAxisAngle(X, f.bank))
    .multiply(one.setFromAxisAngle(Y, -f.yaw))
    .multiply(one.setFromAxisAngle(Z, lean));
  f.pitch = f.path + lean;
  f.twist = (f.roll - was) / Math.max(dt, 0.001);
}

// Move the stick and the pedals. Nobody's hands are instant.
export function hold(f, dt, want) {
  for (const k in f.stick) f.stick[k] = lerp(f.stick[k], clamp(want[k] || 0, -1, 1), 1 - Math.exp(-dt * 9));
}

// Put the 3D plane where the flight says, turning about its middle rather than its wheels.
export function pose(plane, f) {
  const { root } = plane;
  plane.steer(f.stick);
  plane.plane.position.y = plane.H;
  plane.plane.rotation.set(0, 0, 0);
  root.quaternion.copy(f.q);
  root.position.copy(f.pos).add(tall.set(0, plane.H, 0)).sub(tall.set(0, plane.H, 0).applyQuaternion(f.q));
}

// Bend the wings the way `g` does. They're springs with weight on the end, so they overshoot, ring and settle: slowly on a
// big plane, quickly on a small one. sides: extra g on the right and left wing. Returns how close they are to breaking.
export function bendWings(plane, f, dt, g, sides = [0, 0]) {
  const { h, s } = f,
    half = f.d.span / 2,
    shy = Math.max(0, g / (f.limit || s.limit) - 0.8) * 5; // 0 to 1 over the last fifth before they break
  f.tips.forEach((tip, i) => {
    if (plane.wings[i].snapped) return;
    const load = g + sides[i] - (i ? -1 : 1) * clamp((f.twist || 0) * 0.04, -0.3, 0.3),
      to = half * (h.most * (load / s.limit) - 0.02 * Math.max(0, 1 - load));
    const shiver = shy > 0 ? Math.sin((f.buzz = (f.buzz || 0) + dt * (34 + i * 3)) * 2) * shy * half * h.most * 6 : 0;
    plane.wings[i].set(clamp(tip.chase(to, dt, shiver), -half * 0.12, half * 0.42));
  });
  return g / (f.limit || s.limit);
}

// A plane standing on its wheels: three springs under a heavy body. It rocks on rough ground, sits back when the engines
// pull, dips when the brakes bite, and gets light on its feet as the wings start to carry it.
import { clamp, lerp } from '../../util.js';

const G = 9.81,
  STEP = 1 / 240;

export class Legs {
  constructor(plane, d, big) {
    const { size: m, wheels } = plane;
    this.plane = plane;
    this.wheels = wheels.map((leg) => ({ leg, home: (leg.userData.home ??= leg.position.y), x: leg.position.x, z: leg.position.z, squash: 0, bump: 0 }));
    const [a, , nose] = this.wheels,
      cg = a.x + (nose.x - a.x) * 0.1; // the main wheels carry nine tenths
    for (const w of this.wheels) w.x -= cg;
    this.share = [0.45, 0.45, 0.1];
    this.sag = (d.fat ? 0.3 : 0.22) * m.size; // how far the legs sink when it's parked, and hang down when it isn't
    this.slow = clamp(1 / big ** 0.35, 0.6, 1.1);
    this.turns = [(m.b * 0.27) ** 2, (m.L * 0.24) ** 2]; // how hard it is to roll and to pitch
    Object.assign(this, { y: 0, vy: 0, pitch: 0, vp: 0, bank: 0, vb: 0, late: 0 });
  }

  // lift: how much of the weight the wings carry, 0 to 1 and more. nose: where the pilot wants the nose, radians, and
  // hold: how well the tail can put it there, 0 to 1. ahead: speeding up, m/s² (less than 0 when braking). rough: bumps, m.
  move(dt, { lift = 0, nose = 0, hold = 0, ahead = 0, rough = 0 }) {
    for (const w of this.wheels) w.bump = lerp(w.bump, (Math.random() - 0.5) * 2 * rough, Math.min(1, dt * 26));
    for (this.late += dt; this.late >= STEP; this.late -= STEP) this.step({ lift, nose, hold, ahead });
    this.show();
  }

  step({ lift, nose, hold, ahead }) {
    const { sag, slow } = this,
      stiff = (G / sag) * slow, // the share each leg carries, squashed by `sag`, holds it up
      damp = 2 * 0.42 * Math.sqrt(stiff);
    let up = -G * (1 - lift),
      tip = 0,
      lean = 0,
      down = false;
    this.wheels.forEach((w, i) => {
      const height = this.y + w.x * Math.sin(this.pitch) - w.z * Math.sin(this.bank), // of the hinge, against parked
        squash = sag - height + w.bump * (i === 2 ? 0.8 : 1),
        going = -(this.vy + w.x * this.vp - w.z * this.vb);
      w.squash = Math.max(0, squash);
      const past = Math.max(0, squash - sag * 2.1), // the leg runs out of room
        press = squash > 0 ? Math.max(0, this.share[i] * (squash * (G / sag) + going * damp + past * stiff * 8)) : 0;
      down ||= squash > 0;
      up += press;
      tip += press * w.x;
      lean -= press * w.z;
    });
    // pulling forward pushes the nose up a little, and braking pushes it down, because the wheels are below the weight
    if (down) tip += ahead * this.plane.H * (ahead < 0 ? 0.45 : 0.35) * (1 - Math.min(1, lift) * 0.8);
    const [rollMass, pitchMass] = this.turns;
    this.vy += up * STEP;
    this.vp += (tip / pitchMass + hold * (9 * slow * (nose - this.pitch) - 5 * this.vp)) * STEP;
    this.vb += (lean / rollMass - 1.2 * this.vb - lift * 3 * this.bank) * STEP;
    this.y += this.vy * STEP;
    this.pitch = clamp(this.pitch + this.vp * STEP, -0.2, 0.3);
    this.bank = clamp(this.bank + this.vb * STEP, -0.2, 0.2);
  }

  // Put the plane and its legs where the springs say. `up` is the ground, or how high the plane is flying.
  show() {
    const { plane } = this.plane;
    plane.position.y = this.plane.H + this.y;
    plane.rotation.set(this.bank, 0, this.pitch);
    for (const w of this.wheels) if (w.leg.parent === this.plane.gear) w.leg.position.y = w.home + clamp(w.squash - this.sag, -this.sag * 0.9, this.sag * 1.6);
  }
}

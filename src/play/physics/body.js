// One solid thing that falls, tumbles through the air, and lands. It's a small physics engine of our own: a library would be
// a much bigger download, and pieces of a plane only ever have to hit the ground, never each other.
//
// A Body moves an object of the 3D scene. Its shape is a plain list (see shapes.js), in the object's own space:
//   mass     kg
//   centre   where it balances
//   spread   how far its weight is from the centre along x, y and z, in metres: more means slower to spin
//   points   where it can touch the ground
//   panels   flat plates that feel the air: { at, normal, area, chord: how deep front to back, catch: 1 if it lifts }
//   drag     how much air the rest of it pushes, m²
import * as THREE from 'three';

const AIR = 1.1, // kg in a cubic metre
  GRAVITY = 9.81,
  STEP = 1 / 120; // seconds. Small steps keep fast things from going through the ground

const V = () => new THREE.Vector3();
const arm = V(),
  speed = V(),
  push = V(),
  turn = V(),
  up = V(),
  side = V(),
  ahead = V(),
  flip = new THREE.Quaternion(),
  spin = new THREE.Quaternion();

export class Body {
  // v: metres a second. w: how it spins, radians a second about each axis of the world.
  constructor(object, shape, v, w) {
    const { mass = 500, spread, points, panels = [], drag = 0, grip = 0.7, bounce = 0.12 } = shape;
    Object.assign(this, { object, mass, points, panels, drag, grip, bounce });
    this.centre = shape.centre.clone();
    this.q = object.quaternion.clone();
    this.pos = this.centre.clone().applyQuaternion(this.q).add(object.position);
    this.v = v.clone();
    this.w = w.clone();
    // how easily it starts to spin about its own three axes
    const [x, y, z] = spread;
    this.ease = new THREE.Vector3(1 / (y * y + z * z), 1 / (x * x + z * z), 1 / (x * x + y * y)).divideScalar(mass);
    this.push = null; // an engine still pulling: { at, force } in its own space
    this.still = false;
    this.rest = 0; // how long it has hardly moved
    this.hits = 0; // how hard it's hitting the ground now, m/s
    this.late = 0;
    this.touching = 1; // how many points were on the ground a moment ago
  }

  // Turn a push somewhere on it into movement. r: from the centre, in the world. j: how much, kg m/s.
  knock(r, j) {
    this.v.addScaledVector(j, 1 / this.mass);
    turn.crossVectors(r, j).applyQuaternion(flip.copy(this.q).conjugate()).multiply(this.ease).applyQuaternion(this.q);
    this.w.add(turn);
  }

  // How heavy it feels when pushed at r along n: less out at the ends, where it only spins.
  feels(r, n) {
    turn.crossVectors(r, n).applyQuaternion(flip.copy(this.q).conjugate());
    return 1 / (1 / this.mass + turn.x ** 2 * this.ease.x + turn.y ** 2 * this.ease.y + turn.z ** 2 * this.ease.z);
  }

  // Move it on by dt seconds. heightAt(x, z) is the ground.
  move(dt, heightAt) {
    if (this.still) return;
    this.hits = 0;
    for (this.late += dt; this.late >= STEP; this.late -= STEP) this.step(STEP, heightAt);
    this.place();
  }

  place() {
    this.object.quaternion.copy(this.q);
    this.object.position.copy(this.centre).applyQuaternion(this.q).negate().add(this.pos);
  }

  step(dt, heightAt) {
    this.v.y -= GRAVITY * dt;
    const v = this.v.length();
    this.v.multiplyScalar(1 / (1 + ((0.5 * AIR * this.drag * v) / this.mass) * dt));
    if (this.push) this.knock(arm.copy(this.push.at).applyQuaternion(this.q), push.copy(this.push.force).applyQuaternion(this.q).multiplyScalar(dt));
    for (const p of this.panels) this.feelAir(p, dt);

    this.pos.addScaledVector(this.v, dt);
    const w = this.w.length();
    if (w > 25) this.w.multiplyScalar(25 / w);
    if (w > 0.001) this.q.premultiply(spin.setFromAxisAngle(turn.copy(this.w).divideScalar(w), Math.min(w, 25) * dt)).normalize();
    this.land(dt, heightAt);
  }

  // Air pushes on a flat plate squarely, however it moves. It pushes near the front edge when the plate slices along, and in
  // the middle when it's broadside. That difference is what makes torn metal flutter and tumble instead of dropping.
  feelAir({ at, normal, area, chord = 0, catch: lifts = 0 }, dt) {
    up.copy(normal).applyQuaternion(this.q);
    arm.copy(at).sub(this.centre).applyQuaternion(this.q);
    speed.crossVectors(this.w, arm).add(this.v);
    const fast = speed.length();
    if (fast < 0.5) return;
    const across = speed.dot(up) / fast; // 1 is broadside
    if (chord) {
      ahead.set(1, 0, 0).applyQuaternion(this.q);
      arm.addScaledVector(ahead, Math.sign(speed.dot(ahead)) * chord * 0.25 * (1 - Math.abs(across)));
    }
    // a wing grips the air much harder than a plate at small angles, until it stalls
    const slope = lifts ? 5 : 3.6,
      force = 0.5 * AIR * area * fast * fast * ((across * slope) / (1 + (slope / 1.25 - 1) * Math.abs(across)));
    const most = this.feels(arm, up) * Math.abs(across * fast) * 0.5; // never enough to blow it backwards
    this.knock(arm, up.multiplyScalar(-Math.max(-most, Math.min(most, force * dt))));
  }

  land(dt, heightAt) {
    const { x, z } = this.pos,
      ground = heightAt(x, z);
    if (this.pos.y - ground > this.reach()) return;
    up.set(heightAt(x - 1.5, z) - heightAt(x + 1.5, z), 3, heightAt(x, z - 1.5) - heightAt(x, z + 1.5)).normalize();
    let touching = 0,
      deepest = 0;
    for (const p of this.points) {
      arm.copy(p).sub(this.centre).applyQuaternion(this.q);
      // the ground under it is a slope through the spot below its middle
      const deep = ground - (this.pos.y + arm.y) - (arm.x * up.x + arm.z * up.z) / up.y;
      if (deep <= 0) continue;
      touching++;
      deepest = Math.max(deepest, deep);
      speed.crossVectors(this.w, arm).add(this.v);
      const into = -speed.dot(up);
      if (into > 0) {
        this.hits = Math.max(this.hits, into);
        const j = this.feels(arm, up) * into * (1 + (into > 2 ? this.bounce : 0));
        this.knock(arm, push.copy(up).multiplyScalar(j));
      }
      // then it drags
      speed.crossVectors(this.w, arm).add(this.v);
      side.copy(speed).addScaledVector(up, -speed.dot(up));
      const slip = side.length();
      if (slip < 0.001) continue;
      side.divideScalar(slip);
      const press = Math.max(into, 0) + GRAVITY * dt;
      const j = Math.min(this.feels(arm, side) * slip * 0.6, this.grip * press * this.mass * (into > 0.6 ? 0.5 : 1 / this.touching));
      this.knock(arm, push.copy(side).multiplyScalar(-j));
    }
    this.touching = Math.max(1, touching);
    if (!touching) return;
    this.pos.y += Math.min(deepest * 0.3, 0.12 + deepest * 0.05);
    this.w.multiplyScalar(1 - Math.min(1, dt * 2.5)); // soft ground
    const quiet = this.v.lengthSq() < 0.5 && this.w.lengthSq() < 0.12;
    this.rest = quiet ? this.rest + dt : 0;
    this.down = (this.down || 0) + dt;
    if (this.rest > 0.35 || this.down > 20) this.still = true; // a piece that creeps for ever would keep the view awake
  }

  // The farthest any of it gets from its middle
  reach() {
    return (this.far ??= Math.max(...this.points.map((p) => p.distanceTo(this.centre))));
  }
}

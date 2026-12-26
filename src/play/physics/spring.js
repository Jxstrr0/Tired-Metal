// Things that spring: a value that chases another one, overshoots and settles. Wings, wheel legs and the way a plane
// answers the controls are all made of these.
const STEP = 1 / 240;

export class Spring {
  // often: swings a second. calm: 0 rings for ever, 1 settles without overshooting.
  constructor(often, calm, at = 0) {
    Object.assign(this, { often, calm, at, v: 0, late: 0 });
  }
  // Chase `to` for dt seconds. kick: a push on top, in units a second each second.
  chase(to, dt, kick = 0) {
    const w = this.often * Math.PI * 2;
    for (this.late += dt; this.late >= STEP; this.late -= STEP) {
      this.v += (w * w * (to - this.at) + kick) * STEP;
      this.v *= Math.exp(-2 * this.calm * w * STEP);
      this.at += this.v * STEP;
    }
    return this.at;
  }
}

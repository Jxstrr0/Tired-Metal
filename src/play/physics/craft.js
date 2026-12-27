// How a design handles, worked out from its real numbers. Heavy planes answer slowly, weak ones climb flat and lose speed
// when they turn, and long thin wings bend more than short thick ones. None of it changes what a plane can do: the rules in
// sim/ decide that, and this makes it show.
import { clamp } from '../../util.js';
import { airAt } from '../../sim/places.js';
import { ENGINES } from '../../sim/parts.js';

const G = 9.81;
const SKIN_BENDS = { alu: 1, bonded: 1.03, lithium: 1.08, carbon: 1.35, thermo: 1.3, heal: 1.35 }; // how far a skin stretches before it breaks
const WING_BENDS = { straight: 1, swept: 0.94, slim: 1.2, truss: 0.9 };

// d: the design. s: its stats(). r: the place it's at.
export function handling(d, s, r) {
  const big = Math.cbrt(s.mass / 10000), // 1 for the first plane, about 2.6 for the largest
    vl = s.vl / Math.sqrt(airAt(r)), // lift-off speed here, m/s
    speed = clamp(vl * clamp(Math.sqrt(s.limit) * 1.15, 1.6, 2.3), 62, 135), // for the test flight
    climb = s.climb(r);
  return {
    big,
    vl,
    speed,
    climb,
    ...takeOff(d, s, r, vl),
    pitch: clamp(0.72 / big ** 0.9, 0.24, 0.9), // swings a second, nose up and down
    roll: clamp(11 / d.span, 0.26, 1.3), // the fastest it rolls, radians a second
    // The wings. most: how far the tips have bent when they break, against half the span.
    most: clamp(0.27 * (0.9 / d.frame) ** 0.55 * (d.span / 22) ** 0.2 * (SKIN_BENDS[d.skin] || 1) * (WING_BENDS[d.wing] || 1) * (d.brace ? 0.75 : 1), 0.12, 0.38),
    flap: clamp(3.4 * (18 / d.span) ** 0.8 * d.frame ** 0.3, 0.8, 4.2), // swings a second, up and down
    // Pulling costs speed. What a hard turn takes, for every g squared past level, in metres a second each second.
    cost: (G * s.mass * G) / (0.55 * speed ** 2 * Math.PI * d.span ** 2 * 0.8),
    spare: G * Math.sin((clamp(climb, 0.5, 14) * Math.PI) / 180), // how fast it can speed up again
  };
}

// The run down the strip. Propellers pull hardest standing still, and jets push about the same all the way, so a propeller
// plane leaps off and then gathers speed slowly. Either way it leaves the ground at exactly the distance the rules say.
const LONG = 260; // m/s: how fast the ground may go by when time is sped up
function takeOff(d, s, r, vl) {
  const fade = ENGINES[d.engine]?.kind === 'fan' ? 0.2 : 0.55, // how much of the push is gone at lift-off
    pull = (-(vl ** 2) * Math.log(1 - fade)) / (2 * fade * s.need(r)),
    gain = (v) => pull * Math.max(0.12, 1 - fade * (v / vl) ** 2);
  // A real run takes about half a minute, and nobody should have to wait for it. So time runs faster while the plane is
  // rolling. A sluggish plane still takes longer than a lively one.
  const quick = (v) => 1 / Math.hypot(1 / 6.5, v / LONG);
  let real = 0;
  for (let i = 0; i < 40; i++) real += vl / 40 / gain(((i + 0.5) / 40) * vl) / quick(((i + 0.5) / 40) * vl);
  const watch = clamp(5.6 * Math.sqrt(real / 5.4), 4.4, 8.2), // seconds you see
    k = real / watch;
  return { gain, rush: (v) => k * quick(v) };
}

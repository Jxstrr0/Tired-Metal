// Somebody else's airliner, parked by a terminal: a smooth body with a band of colour and a row of windows, swept wings that
// tip up at the ends, engines you can see into, and the airline's colour on the tail. It's all part of the place's one mesh.
const TAU = Math.PI * 2;
const WHITE = '#f1f0ea',
  METAL = '#c3c9ce',
  BELLY = '#a9b0b6',
  DARK = '#1c2329',
  RUBBER = '#17191b';

// The body, tail to nose: [how far along, how thick, how high its middle is], in shares of its length
const BODY = [
  [-0.5, 0.004, 0.036], [-0.47, 0.012, 0.033], [-0.42, 0.024, 0.026], [-0.35, 0.037, 0.016], [-0.27, 0.048, 0.006], [-0.19, 0.053, 0.001],
  [-0.1, 0.054, 0], [0.1, 0.054, 0], [0.3, 0.054, 0], [0.38, 0.0525, -0.0005], [0.428, 0.047, -0.003], [0.446, 0.043, -0.005], [0.466, 0.035, -0.009],
  [0.484, 0.023, -0.013], [0.496, 0.01, -0.016], [0.5, 0.001, -0.017],
];
const SIDES = 18;
const HIGH = 0.108; // the middle of the body, off the ground

// x, z: where. s: how long it is, metres, nose toward +x. trim: the airline's colour
export function airliner(b, x, z, s, trim, turn = 0) {
  const at = b.spot(x, z, turn);
  const put = (corners, colour, faces) =>
    b.facet(corners.map(([a, up, c]) => at(a * s, c * s, up * s)), colour, faces?.map(([a, up, c]) => turned(a, up, c, turn)));
  body(put, trim, s);
  for (const k of [1, -1]) {
    wing(put, k, trim);
    engine(put, k, trim);
    // the tailplane
    blade(put, [[-0.385, 0.085, 0.012, 0.128], [-0.455, 0.04, 0.165, 0.142]], 0.006, k, METAL);
    leg(put, -0.03, k * 0.046, 0.02);
  }
  leg(put, 0.37, 0, 0.014);
  // the fin
  const fin = [[-0.335, 0.135, 0.02], [-0.37, 0.115, 0.05], [-0.4, 0.092, 0.1], [-0.448, 0.062, 0.182]];
  for (let i = 0; i + 1 < fin.length; i++) slab(put, fin[i], fin[i + 1], trim);
}

const turned = (a, up, c, turn) => [a * Math.cos(turn) + c * Math.sin(turn), up, -a * Math.sin(turn) + c * Math.cos(turn)];

function body(put, trim, s) {
  const ring = ([a, r, up]) =>
    Array.from({ length: SIDES }, (_, i) => {
      const t = ((i + 0.5) / SIDES) * TAU;
      return [a, HIGH + up + Math.cos(t) * r, Math.sin(t) * r];
    });
  const face = (n, i) => {
    const t = ((i + 0.5) / SIDES) * TAU,
      [p, q] = [BODY[Math.max(0, n - 1)], BODY[Math.min(BODY.length - 1, n + 1)]],
      lean = -(q[1] - p[1]) / (q[0] - p[0]),
      k = Math.hypot(1, lean);
    return [lean / k, Math.cos(t) / k, Math.sin(t) / k];
  };
  for (let n = 0; n + 1 < BODY.length; n++) {
    const from = ring(BODY[n]),
      to = ring(BODY[n + 1]),
      along = BODY[n][0];
    for (let i = 0; i < SIDES; i++) {
      const j = (i + 1) % SIDES,
        high = Math.cos(((i + 1) / SIDES) * TAU), // 1 along the top, -1 along the belly
        cockpit = n === 11 && high > 0.25 && high < 0.9;
      const colour = cockpit ? DARK : high < -0.45 ? BELLY : high < -0.08 && along > -0.45 ? trim : WHITE;
      put([from[j], to[j], to[i], from[i]], colour, [face(n, j), face(n + 1, j), face(n + 1, i), face(n, i)]);
    }
  }
  // windows and doors, a hair off the skin
  const step = Math.max(0.0145, 0.75 / s),
    r = 0.0546,
    pane = (a, wide, low, high, colour) => {
      for (const k of [1, -1]) {
        const [p, q] = [low, high].map((t) => [HIGH + Math.sin(t) * r, Math.cos(t) * r * k]),
          four = [[a, ...p], [a + wide, ...p], [a + wide, ...q], [a, ...q]];
        put(k > 0 ? four : four.reverse(), colour);
      }
    };
  for (let a = -0.25; a < 0.36; a += step) pane(a, step * 0.42, 0.24, 0.46, '#39454e');
  for (const a of [-0.275, 0.372]) pane(a, 0.017, -0.05, 0.62, '#c9cbc8');
}

// Four-sided slices joined up, from the middle of the plane outward: [front edge, chord, how far out, how high]
function blade(put, slices, thick, k, colour) {
  const four = ([lead, chord, out, up]) => {
    const t = thick * (chord / slices[0][1]);
    return [[lead, up, out * k], [lead - chord * 0.35, up + t, out * k], [lead - chord, up, out * k], [lead - chord * 0.35, up - t, out * k]];
  };
  for (let n = 0; n + 1 < slices.length; n++) {
    const p = four(slices[n]),
      q = four(slices[n + 1]);
    for (let i = 0; i < 4; i++) {
      const j = (i + 1) % 4,
        side = [p[i], q[i], q[j], p[j]];
      put(k > 0 ? side.reverse() : side, colour);
    }
  }
}

function wing(put, k, trim) {
  const up = HIGH - 0.032;
  blade(put, [[0.135, 0.2, 0.03, up], [0.055, 0.115, 0.17, up + 0.012], [-0.075, 0.045, 0.45, up + 0.04]], 0.011, k, METAL);
  blade(put, [[-0.075, 0.045, 0.45, up + 0.04], [-0.112, 0.022, 0.468, up + 0.085]], 0.003, k, trim); // the winglet
}

// A tube with a bright lip, a dark mouth and a cone at the back
function engine(put, k, trim) {
  const N = 14,
    [y, z] = [HIGH - 0.05, k * 0.152],
    rings = [[0.148, 0.021], [0.152, 0.0245], [0.142, 0.0275], [0.1, 0.0285], [0.06, 0.023], [0.03, 0.011], [0.012, 0.002]],
    inks = [METAL, METAL, trim, trim, '#8b9298', '#5c6266'];
  const spot = ([a, r], i) => [a, y + Math.cos((i / N) * TAU) * r, z + Math.sin((i / N) * TAU) * r],
    face = (i) => [0.15, Math.cos((i / N) * TAU), Math.sin((i / N) * TAU)];
  for (let i = 0; i < N; i++) {
    for (let n = 0; n + 1 < rings.length; n++)
      put([spot(rings[n + 1], i), spot(rings[n], i), spot(rings[n], i + 1), spot(rings[n + 1], i + 1)], inks[n], [face(i), face(i), face(i + 1), face(i + 1)]);
    const mid = [0.135, y, z];
    put([mid, spot([0.146, 0.0215], i + 1), spot([0.146, 0.0215], i), mid], DARK);
  }
  slab(put, [0.1, 0.09, HIGH - 0.026, z], [0.08, 0.09, HIGH - 0.03 + 0.012, z], METAL, true); // what it hangs from
}

// A thin upright piece between two levels: [front edge, chord, how high (above the body's middle, unless `plain`), across]
function slab(put, low, high, colour, plain) {
  const t = 0.004;
  const corners = ([lead, chord, up, z = 0]) => {
    const h = plain ? up : HIGH + up + 0.022;
    return [[lead, h, z], [lead - chord * 0.4, h, z + t], [lead - chord, h, z], [lead - chord * 0.4, h, z - t]];
  };
  const p = corners(low),
    q = corners(high);
  for (let i = 0; i < 4; i++) {
    const j = (i + 1) % 4;
    put([p[j], p[i], q[i], q[j]], colour);
  }
}

function leg(put, a, z, r) {
  const N = 10,
    wide = 0.008;
  slab(put, [a + 0.004, 0.008, r, z], [a + 0.004, 0.008, HIGH - 0.04, z], METAL, true);
  for (const k of [-1, 1])
    for (let i = 0; i < N; i++) {
      const spot = (n, out) => [a + Math.cos((n / N) * TAU) * r, r + Math.sin((n / N) * TAU) * r, z + k * out];
      const tread = [spot(i, 0.003), spot(i + 1, 0.003), spot(i + 1, 0.003 + wide), spot(i, 0.003 + wide)],
        side = [spot(i, 0.003 + wide), spot(i + 1, 0.003 + wide), [a, r, z + k * (0.003 + wide)], [a, r, z + k * (0.003 + wide)]];
      put(k > 0 ? tread.reverse() : tread, RUBBER);
      put(k > 0 ? side : side.reverse(), RUBBER);
    }
}

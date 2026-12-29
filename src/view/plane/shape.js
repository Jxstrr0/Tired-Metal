// Turns a design into real measurements: how long, how wide, where things sit.
// Everything that draws the plane reads its numbers from here, so the parts always meet.
import { curve, lerp, smooth } from './geo.js';

// What each engine looks like. The rules for them live with the simulation; this is only looks.
export const ENGINE_LOOK = {
  piston: { kind: 'prop', blades: 3, blade: 'paddle', flat: true },
  t80: { kind: 'prop', blades: 4, blade: 'paddle' },
  q90: { kind: 'prop', blades: 6, blade: 'scimitar' },
  hybrid: { kind: 'prop', blades: 8, blade: 'scimitar', electric: true },
  jet1: { kind: 'jet', fan: 0.36, long: 5.4, blades: 28 },
  fan2: { kind: 'jet', fan: 0.52, long: 3.1, blades: 26 },
  fan3: { kind: 'jet', fan: 0.6, long: 2.6, blades: 20, chevrons: true },
  gear4: { kind: 'jet', fan: 0.72, long: 2.1, blades: 16 },
  // the years after oil. store: batteries or a cold tank to carry. open: bare blades, with a cover half as wide as the fan behind them
  cell: { kind: 'prop', store: 'cell', blades: 5, blade: 'sail', electric: true },
  solid: { kind: 'prop', store: 'cell', blades: 7, blade: 'sail', electric: true },
  hydro: { kind: 'prop', store: 'cold', blades: 6, blade: 'sail' },
  open: { kind: 'jet', fan: 0.98, long: 2.5, blades: 12, open: true },
  hydrojet: { kind: 'jet', store: 'cold', fan: 0.68, long: 2.5, blades: 18 },
  cold: { kind: 'jet', store: 'cold', fan: 0.76, long: 1.7, blades: 12 },
};

const SEATS = [10, 19, 30, 50, 78, 110, 150, 180, 240, 320];
const radius = curve(SEATS, [0.95, 1.1, 1.22, 1.42, 1.6, 1.78, 1.94, 2.05, 2.5, 2.9]);
const length = curve(SEATS, [11.6, 14.8, 18.6, 25, 30.5, 34.5, 38.5, 42, 51, 62]);

// Height of the body's top and bottom, and its half width, near the nose. Measured in body radii
// against the square root of the distance from the tip, which is what makes the tip round.
const W = [0, 0.1, 0.2, 0.32, 0.45, 0.566, 0.69, 0.79, 0.89, 1];
const NOSES = {
  dials: {
    len: 2.8,
    top: [-0.26, -0.13, -0.03, 0.1, 0.23, 0.37, 0.74, 0.91, 0.98, 1],
    bot: [-0.26, -0.41, -0.53, -0.67, -0.79, -0.88, -0.95, -0.98, -0.995, -1],
  },
  glass: {
    len: 3.15,
    top: [-0.3, -0.16, -0.05, 0.09, 0.25, 0.42, 0.73, 0.89, 0.975, 1],
    bot: [-0.3, -0.45, -0.57, -0.69, -0.81, -0.89, -0.95, -0.98, -0.995, -1],
  },
  wire: {
    len: 3.4,
    top: [-0.34, -0.2, -0.08, 0.09, 0.28, 0.47, 0.72, 0.87, 0.965, 1],
    bot: [-0.34, -0.48, -0.6, -0.72, -0.83, -0.9, -0.955, -0.98, -0.995, -1],
  },
  solo: {
    len: 3.75,
    top: [-0.36, -0.23, -0.11, 0.07, 0.29, 0.5, 0.73, 0.86, 0.955, 1],
    bot: [-0.36, -0.49, -0.61, -0.73, -0.84, -0.905, -0.955, -0.98, -0.995, -1],
  },
};
const noseWide = curve(W, [0, 0.18, 0.33, 0.49, 0.64, 0.76, 0.875, 0.94, 0.98, 1]);
const V = [0, 0.12, 0.3, 0.5, 0.7, 0.88, 1];
const tailTop = curve(V, [1, 0.998, 0.985, 0.95, 0.88, 0.78, 0.7]);
const tailBot = curve(V, [-1, -0.965, -0.78, -0.42, 0, 0.3, 0.44]);
const tailWide = curve(V, [1, 0.985, 0.9, 0.7, 0.44, 0.22, 0.11]);

// Whether a design needs the parts in models/later.bin.gz
export const usesLater = (d, look = ENGINE_LOOK[d.engine] || {}) => !!(look.store || look.open || d.tip === 'fold' || d.deck === 'solo' || d.radar === 2);

// A size that stops growing as it nears `most`, but never quite stops, so the power slider always shows
const upTo = (most, size) => size / (1 + (size / most) ** 3) ** (1 / 3);

// How big each engine looks, and how far out on the wing it hangs (m.es, 0 at the middle of the plane to 1 at the tip).
// Three or four engines share the work, so each is drawn smaller than one of two. Then they're made to fit the wing there is.
function placeEngines(m) {
  const { look, jet, r, b, count, d } = m,
    k = Math.sqrt(d.hp / 2600),
    four = count === 4,
    more = count > 2;
  if (jet) {
    const { open } = look,
      cover = open ? 1 : 1.225, // how wide it is next to its fan
      most = r * (open ? [1.02, 0.78, 0.66] : [0.74, 0.56, 0.48])[count - 2],
      room = four ? (0.76 * b - r - 0.65) / 3 : 0.68 * b - r - 0.35; // half as wide as the widest that fits
    m.er = Math.min(more ? upTo(most, look.fan * k) : Math.min(look.fan * k, most), Math.max(0.3, room / cover)); // fan radius
    m.pod = m.er * (open ? 0.48 : 1.17); // and the cover's
    m.el = m.er * look.long;
    const wide = m.er * cover;
    m.es = [Math.max(four ? 0.3 : 0.33, (r + wide + 0.3) / b)];
    if (four) m.es.push(Math.max(0.56, m.es[0] + (2 * wide + 0.35) / b));
    return;
  }
  const size = more ? upTo(r * (four ? 0.45 : 0.55), 0.72 * k) : 0.72 * k,
    blades = 2.02 * (d.hp / 2600) ** 0.42,
    room = four ? (0.82 * b - r - 0.55) / 3 : 0.82 * b - r - 0.25;
  m.er = size; // half the engine's height
  m.el = 1.7 + 2.1 * (size / 0.72);
  m.pr = Math.min(more ? upTo(r * (four ? 1.35 : 1.7), blades) : blades, Math.max(0.8, room)); // propeller radius
  m.es = [Math.max(four ? 0.26 : 0.34, (r + m.pr + 0.25) / b)];
  if (four) m.es.push(m.es[0] + (2 * m.pr + 0.3) / b);
}

export function measure(d) {
  const engine = ENGINE_LOOK[d.engine] ? d.engine : ['t80', 'q90'][d.eng || 0] || 't80',
    look = ENGINE_LOOK[engine],
    jet = look.kind === 'jet';
  const deck = NOSES[d.deck] ? d.deck : 'dials',
    wing = d.wing || 'straight',
    mount = jet && d.mount === 'tail' ? 'tail' : 'wing',
    truss = wing === 'truss'; // a long thin wing on top, held up by a brace
  const span = d.span,
    b = span / 2,
    S = (span * span) / 11,
    r = radius(d.seats),
    L = length(d.seats);
  const m = {
    d,
    engine,
    look,
    jet,
    deck,
    wing,
    mount,
    span,
    b,
    S,
    r,
    L,
    count: d.count || 2,
    skin: d.skin || 'alu',
    tip: d.tip || 'plain',
    flaps: d.flaps ? 1 : 0,
    living: d.flaps === 2, // the back of the wing bends in one piece
    store: look.store,
    truss,
    build: d.build || 'simple',
    low: jet && !truss,
    tTail: !jet || truss || mount === 'tail',
    strong: d.frame >= 1.2,
    size: Math.sqrt(r / 1.22),
  };

  placeEngines(m);

  // ---- wing ----
  const root = (S / span) * (truss ? 0.86 : wing === 'straight' ? 1.22 : 1.72);
  const chordK =
    wing === 'straight'
      ? curve([0, 0.3, 1], [1, 0.96, 0.56])
      : truss
        ? curve([0, 0.52, 1], [1, 0.94, 0.42])
      : wing === 'swept'
        ? curve([0, 0.37, 1], [1, 0.6, 0.24])
        : curve([0, 0.35, 0.88, 1], [1, 0.56, 0.27, 0.07]);
  const sweep = { straight: 0.05, truss: 0.17, swept: 0.53, slim: 0.56 }[wing];
  m.root = root;
  m.chord = (s) => root * chordK(s);
  // where the leading edge is, forward of the wing's own centre
  m.lead = (s) => root * 0.42 - sweep * s * b - (wing === 'slim' ? Math.max(0, s - 0.88) ** 1.5 * b * 2.2 : 0);
  m.rise = (s) => (m.low ? 0.085 : wing === 'straight' ? 0.0 : truss ? 0.012 : 0.02) * s * b; // low wings tilt up toward the tips
  m.thick = (s) =>
    0.125 * (0.68 + 0.42 * d.frame) * (wing === 'slim' ? 0.84 : truss ? 0.86 : wing === 'swept' ? 0.9 : 1.08) * lerp(1.12, 0.74, s);
  // the bend: how far up the wing sits at s (0 root, 1 tip) when the tip is up by B
  m.lift = (B, s) => B * s * s * (1.25 - 0.25 * s);
  m.slope = (B, s) => (B / b) * (2.5 * s - 0.75 * s * s);
  m.wx = jet ? (mount === 'tail' ? -L * 0.075 : L * 0.03) : L * 0.035;
  m.wy = m.low ? -r * 0.6 : r * 0.93;

  // ---- how high it stands ----
  const fat = !!d.fat;
  m.wheel = (fat ? 0.56 : 0.36) * m.size ** 0.9;
  m.wheelW = (fat ? 0.4 : 0.19) * m.size;
  let H = r + 0.5 * m.size + m.wheel;
  if (jet && mount === 'wing') {
    // big fans hang low, so the legs get longer
    m.drop = m.er * (look.open ? 0.62 : 1.12) + root * 0.05;
    H = Math.max(H, 0.42 + m.er * 1.2 + m.drop - m.wy - m.rise(m.es[0]));
  }
  if (!jet) H = Math.max(H, 0.5 + m.pr - m.wy + m.er * 0.55);
  m.H = H;

  // ---- body ----
  const nose = NOSES[deck],
    nl = nose.len * r,
    tl = r * (jet ? 5.4 : 4.7),
    top = curve(W, nose.top),
    bot = curve(W, nose.bot);
  m.nl = nl;
  m.tl = tl;
  // body section at x: centre height, half height, half width
  m.section = (x) => {
    const a = L / 2 - x,
      z = x + L / 2;
    if (a < nl) {
      const w = Math.sqrt(Math.max(0, a / nl)),
        t = top(w) * r,
        u = bot(w) * r;
      return [(t + u) / 2, (t - u) / 2, noseWide(w) * r];
    }
    if (z < tl) {
      const v = 1 - z / tl,
        t = tailTop(v) * r,
        u = tailBot(v) * r;
      return [(t + u) / 2, (t - u) / 2, tailWide(v) * r];
    }
    return [0, r, r];
  };
  m.cuts = [m.wx + root * 0.62 + r * 0.7, Math.max(-L / 2 + tl * 0.95, m.wx - root - r * 0.6)]; // where a hard crash breaks it
  // a point on the skin: angle 0 is straight up, positive toward +z
  m.skinAt = (x, a) => {
    const [c, h, w] = m.section(x);
    return [x, c + Math.cos(a) * h, Math.sin(a) * w];
  };

  // ---- tail ----
  const th = (m.th = 1.45 + S * 0.02 + r * 0.95); // fin height
  m.finRoot = th * (jet ? 0.98 : 0.86);
  m.finTip = th * (m.tTail ? 0.56 : 0.36);
  m.finLean = jet ? 0.78 : 0.5; // how far it leans back
  m.finX = -L / 2 + r * (jet ? 0.75 : 0.55) + m.finRoot; // front of the fin, at the body
  m.sb = b * (jet ? 0.33 : 0.31); // tailplane half span
  m.sc = m.sb * (jet ? 0.62 : 0.5);
  m.finY = m.section(m.finX - m.finRoot * 0.5)[0] + m.section(m.finX - m.finRoot * 0.5)[1] - r * 0.16;
  if (m.count === 3) thirdEngine(m);
  return m;
}

// Where the engine at the back goes. m.third is its middle, and how much longer than the others its cover is (more).
function thirdEngine(m) {
  const { er, el, r, L, look } = m;
  // bare blades and propellers turn in front of the fin, not through it
  if (look.open) m.third = { x: m.finX - er * (1.1 * m.finLean - 0.15), y: m.finY + er * 1.1, more: 0 };
  else if (!m.jet) {
    m.th = Math.max(m.th, m.pr + 0.3 + m.er * 2.2); // tall enough to hold the engine clear of the body
    m.third = { x: m.finX - m.th * m.finLean * 0.5 + el * 0.1, y: m.finY + m.pr + 0.3, more: 0 };
  } else {
    // A jet sits on the body in a long cover, and a shorter fin stands on top of it. The fin starts behind the fan and stops
    // before the exhaust, so you never see it through either end.
    m.th *= 0.78;
    m.finRoot = m.th * 0.86;
    m.finTip = m.th * (m.tTail ? 0.5 : 0.34);
    const long = Math.max(el, (m.finRoot + er) / 0.84),
      back = -L / 2 + r * 0.55,
      front = back + long,
      [cy, high] = m.section(front);
    m.third = { x: back + long / 2, y: cy + high + r * 0.1 + er * 1.2, more: long - el, front, back };
    m.finX = front - er;
    m.finY = m.third.y + er * 0.8;
  }
}

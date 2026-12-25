// Turns a design into real measurements: how long, how wide, where things sit.
// Everything that draws the plane reads its numbers from here, so the parts always meet.
import { curve, lerp, smooth } from './geo.js';

// What each engine looks like. The rules for them live with the simulation; this is only looks.
export const ENGINE_LOOK = {
  piston: { kind: 'prop', blades: 3, blade: 'paddle', flat: true },
  t80: { kind: 'prop', blades: 4, blade: 'paddle' },
  q90: { kind: 'prop', blades: 6, blade: 'scimitar' },
  hybrid: { kind: 'prop', blades: 8, blade: 'scimitar', electric: true },
  jet1: { kind: 'jet', fan: .36, long: 5.4, blades: 28 },
  fan2: { kind: 'jet', fan: .52, long: 3.1, blades: 26 },
  fan3: { kind: 'jet', fan: .6, long: 2.6, blades: 20, chevrons: true },
  gear4: { kind: 'jet', fan: .72, long: 2.1, blades: 16 },
};

const SEATS = [10, 19, 30, 50, 78, 110, 150, 180, 240, 320];
const radius = curve(SEATS, [.95, 1.1, 1.22, 1.42, 1.6, 1.78, 1.94, 2.05, 2.5, 2.9]);
const length = curve(SEATS, [11.6, 14.8, 18.6, 25, 30.5, 34.5, 38.5, 42, 51, 62]);

// Height of the body's top and bottom, and its half width, near the nose. Measured in body radii
// against the square root of the distance from the tip, which is what makes the tip round.
const W = [0, .1, .2, .32, .45, .566, .69, .79, .89, 1];
const NOSES = {
  dials: { len: 2.8, top: [-.26, -.13, -.03, .10, .23, .37, .74, .91, .98, 1], bot: [-.26, -.41, -.53, -.67, -.79, -.88, -.95, -.98, -.995, -1] },
  glass: { len: 3.15, top: [-.30, -.16, -.05, .09, .25, .42, .73, .89, .975, 1], bot: [-.30, -.45, -.57, -.69, -.81, -.89, -.95, -.98, -.995, -1] },
  wire: { len: 3.4, top: [-.34, -.20, -.08, .09, .28, .47, .72, .87, .965, 1], bot: [-.34, -.48, -.60, -.72, -.83, -.90, -.955, -.98, -.995, -1] },
};
const noseWide = curve(W, [0, .18, .33, .49, .64, .76, .875, .94, .98, 1]);
const V = [0, .12, .3, .5, .7, .88, 1];
const tailTop = curve(V, [1, .998, .985, .95, .88, .78, .70]);
const tailBot = curve(V, [-1, -.965, -.78, -.42, 0, .30, .44]);
const tailWide = curve(V, [1, .985, .90, .70, .44, .22, .11]);

export function measure(d) {
  const engine = ENGINE_LOOK[d.engine] ? d.engine : ['t80', 'q90'][d.eng || 0] || 't80', look = ENGINE_LOOK[engine], jet = look.kind === 'jet';
  const deck = NOSES[d.deck] ? d.deck : 'dials', wing = d.wing || 'straight', mount = jet && d.mount === 'tail' ? 'tail' : 'wing';
  const span = d.span, b = span / 2, S = span * span / 11, r = radius(d.seats), L = length(d.seats), hp = d.hp;
  const m = {
    d, engine, look, jet, deck, wing, mount, span, b, S, r, L,
    count: d.count || 2, skin: d.skin || 'alu', tip: d.tip || 'plain', flaps: d.flaps ? 1 : 0, build: d.build || 'simple',
    low: jet, tTail: !jet || mount === 'tail', strong: d.frame >= 1.2, size: Math.sqrt(r / 1.22),
  };

  // ---- engines ----
  const k = Math.sqrt(hp / 2600);
  if (jet) {
    m.er = Math.min(look.fan * k, r * .74);               // fan radius
    m.el = m.er * look.long;
  } else {
    m.er = .72 * k;                                       // half the engine's height
    m.el = 1.7 + 2.1 * k;
    m.pr = 2.02 * (hp / 2600) ** .42;                     // propeller radius
  }
  m.es = jet ? (m.count === 4 ? [.3, .56] : [.33]) : [Math.max(m.count === 4 ? .26 : .34, (r + m.pr + .25) / b)];
  if (!jet && m.count === 4) m.es.push(Math.min(.8, m.es[0] + (2 * m.pr + .3) / b));

  // ---- wing ----
  const root = S / span * (wing === 'straight' ? 1.22 : 1.72);
  const chordK = wing === 'straight' ? curve([0, .3, 1], [1, .96, .56]) : wing === 'swept' ? curve([0, .37, 1], [1, .6, .24]) : curve([0, .35, .88, 1], [1, .56, .27, .07]);
  const sweep = { straight: .05, swept: .53, slim: .56 }[wing];
  m.root = root;
  m.chord = s => root * chordK(s);
  // where the leading edge is, forward of the wing's own centre
  m.lead = s => root * .42 - sweep * s * b - (wing === 'slim' ? Math.max(0, s - .88) ** 1.5 * b * 2.2 : 0);
  m.rise = s => (m.low ? .085 : wing === 'straight' ? .0 : .02) * s * b;   // low wings tilt up toward the tips
  m.thick = s => .125 * (.68 + .42 * d.frame) * (wing === 'slim' ? .84 : wing === 'swept' ? .9 : 1.08) * lerp(1.12, .74, s);
  // the bend: how far up the wing sits at s (0 root, 1 tip) when the tip is up by B
  m.lift = (B, s) => B * s * s * (1.25 - .25 * s);
  m.slope = (B, s) => B / b * (2.5 * s - .75 * s * s);
  m.wx = jet ? (mount === 'tail' ? -L * .075 : L * .03) : L * .035;
  m.wy = m.low ? -r * .6 : r * .93;

  // ---- how high it stands ----
  const fat = !!d.fat;
  m.wheel = (fat ? .56 : .36) * m.size ** .9;
  m.wheelW = (fat ? .4 : .19) * m.size;
  let H = r + .5 * m.size + m.wheel;
  if (jet && mount === 'wing') {                          // big fans hang low, so the legs get longer
    m.drop = m.er * 1.12 + root * .05;
    H = Math.max(H, .42 + m.er * 1.2 + m.drop - m.wy - m.rise(m.es[0]));
  }
  if (!jet) H = Math.max(H, .5 + m.pr - m.wy + m.er * .55);
  m.H = H;

  // ---- body ----
  const nose = NOSES[deck], nl = nose.len * r, tl = r * (jet ? 5.4 : 4.7), top = curve(W, nose.top), bot = curve(W, nose.bot);
  m.nl = nl; m.tl = tl;
  // body section at x: centre height, half height, half width
  m.section = x => {
    const a = L / 2 - x, z = x + L / 2;
    if (a < nl) { const w = Math.sqrt(Math.max(0, a / nl)), t = top(w) * r, u = bot(w) * r; return [(t + u) / 2, (t - u) / 2, noseWide(w) * r]; }
    if (z < tl) { const v = 1 - z / tl, t = tailTop(v) * r, u = tailBot(v) * r; return [(t + u) / 2, (t - u) / 2, tailWide(v) * r]; }
    return [0, r, r];
  };
  m.cuts = [m.wx + root * .62 + r * .7, Math.max(-L / 2 + tl * .95, m.wx - root - r * .6)];   // where a hard crash breaks it
  // a point on the skin: angle 0 is straight up, positive toward +z
  m.skinAt = (x, a) => { const [c, h, w] = m.section(x); return [x, c + Math.cos(a) * h, Math.sin(a) * w]; };

  // ---- tail ----
  const th = m.th = 1.45 + S * .02 + r * .95;                              // fin height
  m.finRoot = th * (jet ? .98 : .86);
  m.finTip = th * (m.tTail ? .56 : .36);
  m.finLean = jet ? .78 : .5;                                              // how far it leans back
  m.finX = -L / 2 + r * (jet ? .75 : .55) + m.finRoot;                     // front of the fin, at the body
  m.sb = b * (jet ? .33 : .31);                                            // tailplane half span
  m.sc = m.sb * (jet ? .62 : .5);
  m.finY = m.section(m.finX - m.finRoot * .5)[0] + m.section(m.finX - m.finRoot * .5)[1] - r * .16;
  return m;
}

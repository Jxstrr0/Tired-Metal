// A plane is never quite the one you drew. It comes out a bit heavy, or the wings are weaker than
// the sums said, or it drinks more. This file decides by how much, and keeps track of what you know.
//
// A "family" is one basic plane and every version of it. What a test flight teaches is true for the
// whole family, so a new version is cheap and safe, and a clean sheet is dear and full of surprises.
//
//   family = { id, first, last, off: { heavy, strong, thirst: { [engine]: k } }, know: same shape, each [low, high] }
//   design.fam is the family's id, and design.off is the truth that stats() reads.
import { stats, checks, partsOf } from './design.js';

// How far off a new plane can be. Real ones come out heavy and thirsty far more often than light.
const SPREAD = { heavy: [.97, 1.08], strong: [.87, 1.09], thirst: [.96, 1.12] };
const FIRST_OFF = { heavy: 1.03, strong: .96, thirst: 1.05 };   // the plane the game opens on, the same for everyone
const engineOf = d => d.engine || 't80';

// New, unproven parts can go further wrong. Only the bad side grows.
const risk = d => Math.max(0, ...Object.values(partsOf(d)).map(p => p.risk || 0));
function spread(what, r) {
  const [lo, hi] = SPREAD[what];
  return what === 'strong' ? [1 - (1 - lo) * (1 + r), hi] : [lo, 1 + (hi - 1) * (1 + r)];
}
const within = ([lo, hi], x) => lo + (hi - lo) * x;

export function newFamily(S, d, roll) {
  S.projects ||= [];
  const r = risk(d), opening = !S.projects.length, f = { id: S.projects.reduce((n, f) => Math.max(n, f.id), 0) + 1, first: null, last: null, off: { thirst: {} }, know: { thirst: {} } };
  for (const k of ['heavy', 'strong']) { f.know[k] = spread(k, r); f.off[k] = opening ? FIRST_OFF[k] : within(f.know[k], roll()); }
  S.projects.push(f);
  meetEngine(f, d, roll, opening);
  return f;
}
// Each engine drinks differently on each airframe
function meetEngine(f, d, roll, opening) {
  const e = engineOf(d);
  if (f.off.thirst[e]) return;
  f.know.thirst[e] = spread('thirst', partsOf(d).engine.risk || 0);
  f.off.thirst[e] = opening ? FIRST_OFF.thirst : within(f.know.thirst[e], roll());
}
export const familyOf = (S, d) => S.projects?.find(f => f.id === d.fam);

// Is this still the same plane, or a new one? Returns the reason it's new, or '' if it isn't.
// Always measured from the family's first version, so a plane can't creep into something else.
export function whyNew(f, d) {
  const a = f?.first;
  if (!a) return '';
  if (d.seats > a.seats * 1.5 || d.seats < a.seats * .65) return d.seats > a.seats ? 'This body is too long to be a stretch' : 'This body is too short to be the same plane';
  if (d.span > a.span * 1.18 || d.span < a.span * .84) return 'These wings are too different';
  if ((d.wing || 'straight') !== (a.wing || 'straight')) return 'This is a new kind of wing';
  if ((d.skin || 'alu') !== (a.skin || 'alu')) return 'This is a new kind of metal';
  if ((d.count || 2) !== (a.count || 2) || (d.mount || 'wing') !== (a.mount || 'wing')) return 'The engines are laid out differently';
  return '';
}

// Put a design in the right family and give it that family's true numbers. Call it after every change.
// home is the family you started redesigning from. A clean sheet that's never built is kept as S.sheet,
// so dragging a slider back and forth can't be used to roll for a better plane.
export function settle(S, d, home, roll) {
  let f = home && !whyNew(home, d) ? home : S.projects?.find(f => f.id === S.sheet && !f.first);
  if (!f) { f = newFamily(S, d, roll); S.sheet = f.id; }
  meetEngine(f, d, roll);
  return { ...d, fam: f.id, sized: f.first?.seats || d.seats, off: { heavy: f.off.heavy, strong: f.off.strong, thirst: f.off.thirst[engineOf(d)] } };
}

// What it costs to engineer this version, on top of building the planes, in $M
export function engineering(S, d) {
  const f = familyOf(S, d), price = stats({ ...d, off: undefined }).price, a = f?.last;
  if (!S.projects?.some(f => f.first)) return 0;                                  // your savings already paid for the first one
  if (!a) return .5 + .22 * price;
  const moved = (k, w) => Math.abs(d[k] / a[k] - 1) * w, other = (k, w) => (d[k] || '') === (a[k] || '') ? 0 : w;
  const work = moved('seats', .5) + moved('span', .6) + moved('frame', .3) + moved('hp', .15) + moved('fuel', .05)
    + other('engine', .08) + other('build', .1) + other('tip', .03) + other('flaps', .04) + other('deck', .04) + (!!d.fat === !!a.fat ? 0 : .02);
  return work ? .05 + price * Math.min(.2, work) : 0;
}
// Call when planes of this design are actually built
export function built(S, d) { const f = familyOf(S, d); if (!f) return; f.first ||= bare(d); f.last = bare(d); if (S.sheet === f.id) S.sheet = null; }
const bare = ({ off, ...d }) => ({ ...d });

// ---- what you know ----
const exact = v => [v, v];
const sure = ([lo, hi]) => hi - lo < 1e-6;
export function known(S, d) { const k = familyOf(S, d)?.know; return k && { heavy: k.heavy, strong: k.strong, thirst: k.thirst[engineOf(d)] || SPREAD.thirst }; }

// Every way the plane could still turn out
function outcomes(S, d) {
  const k = known(S, d); if (!k) return [d];
  const ends = r => sure(r) ? [r[0]] : r, out = [];
  for (const heavy of ends(k.heavy)) for (const strong of ends(k.strong)) for (const thirst of ends(k.thirst)) out.push({ ...d, off: { heavy, strong, thirst } });
  return out;
}
// The lowest and highest a number could be, going by what you know: guess(S, d, s => s.limit)
export function guess(S, d, of) {
  let lo = Infinity, hi = -Infinity;
  for (const o of outcomes(S, d)) { const v = of(stats(o)); lo = Math.min(lo, v); hi = Math.max(hi, v); }
  return [lo, hi];
}
// The checks for a place, going by what you know. state: 'yes', 'no', or 'maybe' until you test.
export function outlook(S, d, r, extra) {
  const runs = outcomes(S, d).map(o => { const s = stats(o); return extra ? [...checks(o, r, s), ...extra(o, s)] : checks(o, r, s); });
  return runs[0].map((c, i) => {
    const all = runs.map(x => x[i]), v = all.map(x => x.value), good = all.filter(x => x.ok).length;
    const l = all.map(x => x.limit);
    return { ...c, ok: good === all.length, state: good === all.length ? 'yes' : good ? 'maybe' : 'no', lo: Math.min(...v), hi: Math.max(...v), limit: c.less ? Math.min(...l) : Math.max(...l) };
  });
}

// ---- what a test teaches ----
// Each returns what changed, in words, or '' if you knew it already.
const pct = k => Math.round(Math.abs(k - 1) * 100);
export function learnWeight(S, d) {
  const f = familyOf(S, d); if (!f || sure(f.know.heavy)) return '';
  f.know.heavy = exact(f.off.heavy);
  return pct(f.off.heavy) < 1 ? 'It weighs just what you drew.' : `It came out ${pct(f.off.heavy)}% ${f.off.heavy > 1 ? 'heavier' : 'lighter'} than you drew.`;
}
export function learnThirst(S, d) {
  const f = familyOf(S, d), e = engineOf(d); if (!f || sure(f.know.thirst[e])) return '';
  const t = f.off.thirst[e]; f.know.thirst[e] = exact(t);
  return pct(t) < 1 ? 'It burns just what you planned.' : `It burns ${pct(t)}% ${t > 1 ? 'more' : 'less'} fuel than planned.`;
}
// Pulling to g without breaking proves the wings that far. The closer you got to the limit, the
// better the strain gauges can say where it is. Breaking it tells you exactly.
export function learnStrength(S, d, g, broke) {
  const f = familyOf(S, d); if (!f || sure(f.know.strong)) return '';
  const real = f.off.strong, limit = stats(d).limit, was = f.know.strong;
  if (broke) f.know.strong = exact(real);
  else { const blur = Math.max(.02, .5 * (1 - g / limit)); f.know.strong = [Math.max(was[0], real * g / limit, real * (1 - blur)), Math.min(was[1], real * (1 + blur))]; }
  if (broke) return pct(real) < 1 ? 'The wings are as strong as you drew.' : `The wings came out ${pct(real)}% ${real > 1 ? 'stronger' : 'weaker'} than you drew.`;
  return f.know.strong[1] - f.know.strong[0] < (was[1] - was[0]) * .97 ? 'Now you know more about the wings.' : '';
}
// A year in service teaches what a test flight would, minus the breaking
export function learnService(S, d, worst) { learnWeight(S, d); learnThirst(S, d); if (worst) learnStrength(S, d, Math.min(worst, stats(d).limit * .999)); }

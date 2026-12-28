// A plane is never quite the one you drew. It comes out a bit heavy, or the wings are weaker than
// the sums said, or it drinks more. This file decides by how much, and keeps track of what you know.
//
// A "family" is one basic plane and every version of it. What a test flight teaches is true for the
// whole family, so a new version is cheap and safe, and a clean sheet is dear and full of surprises.
//
//   family = { id, luck, base, first, last, off: { heavy, strong, thirst: { [engine]: k } }, know }
//     base    the design you first tested or built. Versions are measured against the first built, or this until then.
//     first   the first one built, and last, the newest built       luck   decides how it turns out
//     know    the same shape as off, but each is [low, high]: what you know so far
//   design.fam is the family's id, and design.off is the truth that stats() reads.
import { stats } from './design.js';
import { checks } from './fit.js';
import { smallShare } from './manage.js';
import { has, risk, TECH } from './tech.js';

// How far off a new plane can be. Real ones come out heavy and thirsty far more often than light.
const SPREAD = { heavy: [0.97, 1.08], strong: [0.87, 1.09], thirst: [0.96, 1.12] };
const FIRST_OFF = { heavy: 1.03, strong: 0.96, thirst: 1.05 }; // the plane the game opens on, the same for everyone
const engineId = (d) => d.engine || 't80';

// New, unproven parts can go further wrong. Only the bad side grows. It fades as the world gets used to them.
const unproven = (S, d, slots) =>
  Math.max(
    0,
    ...TECH.filter((t) => t.gives?.some((g) => slots.includes(g.split(':')[0]) && g === given(g, d))).map((t) =>
      risk(t, S.year),
    ),
  );
const given = (g, d) => `${g.split(':')[0]}:${d[g.split(':')[0]]}`;
const AIRFRAME = ['wing', 'tip', 'skin', 'deck'];
// `twin`: with a copy of the plane in the computer, the real one comes out closer to the drawing
function spread(what, r, twin) {
  const [lo, hi] = SPREAD[what].map((v) => 1 + (v - 1) * (twin ? 0.5 : 1));
  return what === 'strong' ? [1 - (1 - lo) * (1 + r), hi] : [lo, 1 + (hi - 1) * (1 + r)];
}
const within = ([lo, hi], x) => lo + (hi - lo) * x;

// Always the same answer for the same family and question, so nothing you drag or reload changes your luck.
function luckOf(f, what) {
  let h = f.luck;
  for (const c of what) h = Math.imul(h ^ c.charCodeAt(0), 16777619) >>> 0;
  return ((h ^ (h >>> 15)) >>> 0) / 4294967296;
}

function newFamily(S, d) {
  const built = S.projects.filter((f) => f.first).length,
    f = {
      id: Math.max(0, ...S.projects.map((f) => f.id)) + 1,
      luck: Math.imul((S.luck ??= S.seed || 7) + built * 7919, 2654435761) >>> 0,
      opening: !built,
      base: null,
      first: null,
      last: null,
      off: { thirst: {} },
      know: { thirst: {} },
    };
  for (const k of ['heavy', 'strong']) {
    f.know[k] = spread(k, unproven(S, d, AIRFRAME), has(S, 'twin'));
    f.off[k] = f.opening ? FIRST_OFF[k] : within(f.know[k], luckOf(f, k));
  }
  return f;
}
// Each engine drinks differently on each airframe
function meetEngine(S, f, d) {
  const e = engineId(d);
  if (f.off.thirst[e]) return;
  f.know.thirst[e] = spread('thirst', unproven(S, d, ['engine']), has(S, 'twin'));
  f.off.thirst[e] = f.opening && !f.first ? FIRST_OFF.thirst : within(f.know.thirst[e], luckOf(f, e));
}
export const familyOf = (S, d) => S.projects?.find((f) => f.id === d.fam);

// Is this still the same plane, or a new one? Returns the reason it's new, or '' if it isn't.
// Always measured from where the family started, so a plane can't creep into something else.
export function whyNew(f, d) {
  const a = f?.first || f?.base; // once one is built, it's measured from that one, so it's always in its own family
  if (!a) return '';
  const give = f.first ? 1 : 2; // nothing's been built yet, so there's more room to change your mind
  const off = (k, most) => Math.abs(Math.log(d[k] / a[k])) > Math.log(most) * give;
  if (off('seats', 1.5))
    return d.seats > a.seats ? 'This body is too long to be a stretch' : 'This body is too short to be the same plane';
  if (off('span', 1.18)) return 'These wings are too different';
  if ((d.wing || 'straight') !== (a.wing || 'straight')) return 'This is a new kind of wing';
  if ((d.skin || 'alu') !== (a.skin || 'alu')) return 'This is a new kind of metal';
  if ((d.count || 2) !== (a.count || 2) || (d.mount || 'wing') !== (a.mount || 'wing'))
    return 'The engines are laid out differently';
  return '';
}

// Put a design in the right family and give it that family's true numbers. Call it after every change.
// home is the family you started redesigning from. Drag too far from it and you're on a clean sheet.
// There's one clean sheet at a time, S.sheet, until you build it. The last one you tested is kept too (S.tested),
// so looking at another part and back doesn't throw its results away.
export function joinFamily(S, d, home) {
  S.projects ||= [];
  const sheet = S.projects.find((f) => f.id === S.sheet),
    tested = S.projects.find((f) => f.id === S.tested && !f.first);
  // an untested sheet takes any design, so the tested ones are asked first
  let f = [home, sheet?.base && sheet, tested, sheet].find((f) => f && !whyNew(f, d));
  if (!f) {
    f = newFamily(S, d);
    const drop = sheet?.base ? tested : sheet; // a tested sheet is set aside, in place of the one set aside before
    if (sheet?.base) S.tested = sheet.id;
    S.projects = [...S.projects.filter((x) => x !== drop), f];
    S.sheet = f.id;
  } else if (f === tested && f !== sheet) {
    // back to the one you tested: it's the clean sheet again
    if (sheet && !sheet.base) S.projects = S.projects.filter((x) => x !== sheet);
    S.tested = sheet?.base ? sheet.id : null;
    S.sheet = f.id;
  }
  return trueTo(S, { ...d, fam: f.id, sized: f.first?.seats || d.seats });
}
// The same design with its family's true numbers. Call it if you change a real plane, such as its engine.
export function trueTo(S, d) {
  const f = familyOf(S, d);
  if (!f) return d;
  meetEngine(S, f, d);
  return { ...d, off: { heavy: f.off.heavy, strong: f.off.strong, thirst: f.off.thirst[engineId(d)] } };
}

// Engineering a plane from a clean sheet, before anything takes some off. The drawings for a small one cost far less.
const fullSheet = (price) => 0.5 + 0.22 * price;
const sheetFor = (price) => Math.min(fullSheet(price), 0.03 * price ** 2);
// A copy of the plane in the computer saves a third, and a small airline pays half
const paid = (S) => (has(S, 'twin') ? 0.65 : 1) * smallShare(S);
// One plane from a clean sheet, engineering and all
export const newSheet = (price, S = {}) => price + sheetFor(price) * paid(S);
// What it costs to engineer this version, on top of building the planes, in $M
export const engineering = (S, d) => drawings(S, d) * paid(S);
function drawings(S, d) {
  const f = familyOf(S, d),
    price = stats({ ...d, off: undefined }).price,
    a = f?.last;
  if (!S.projects?.some((f) => f.first)) return 0; // your savings already paid for the first one
  const sheet = sheetFor(price),
    small = sheet / fullSheet(price); // a small plane is quick to draw: this is 1 from about $9M a plane
  if (!a) return sheet;
  const moved = (k, w) => Math.abs(d[k] / a[k] - 1) * w,
    other = (k, w) => ((d[k] || '') === (a[k] || '') ? 0 : w);
  const work =
    moved('seats', 0.5) +
    moved('span', 0.6) +
    moved('frame', 0.3) +
    moved('hp', 0.15) +
    moved('fuel', 0.05) +
    other('engine', 0.08) +
    other('build', 0.1) +
    other('tip', 0.03) +
    other('flaps', 0.04) +
    other('deck', 0.04) +
    other('radar', 0.02) +
    other('sensors', 0.02) +
    (!!d.fat === !!a.fat ? 0 : 0.02);
  return work ? 0.05 + price * Math.min(0.2, work) * small : 0;
}
// What changing `from` into `to` would cost to engineer if that's a clean sheet, or 0 if it's still the same plane.
// Tried on a copy, so asking changes nothing.
export function newSheetCost(S, from, to) {
  const copy = structuredClone({ ...S, projects: S.projects || [] }),
    next = joinFamily(copy, to, familyOf(copy, from));
  return next.fam === from.fam ? 0 : engineering(copy, next);
}
// What a wrecked test plane costs, in $M. Nothing while you own no planes, or crashing could use up all the money before
// there's any way to earn more.
export const testCost = (S, d) => (S.planes.length ? Math.max(0.2, stats(d).price * 0.04) : 0);
// Call when planes of this design are actually built
export function built(S, d) {
  const f = familyOf(S, d);
  if (!f) return;
  f.first ||= bare(d);
  f.base ||= bare(d);
  f.last = bare(d);
  if (S.sheet === f.id) S.sheet = null;
  if (S.tested === f.id) S.tested = null;
}
const bare = ({ off, ...d }) => ({ ...d });

// ---- what you know ----
const exact = (v) => [v, v];
const sure = ([lo, hi]) => hi - lo < 1e-6;
export function known(S, d) {
  const k = familyOf(S, d)?.know;
  return k && { heavy: k.heavy, strong: k.strong, thirst: k.thirst[engineId(d)] || SPREAD.thirst };
}

// Every way the plane could still turn out
function outcomes(S, d) {
  const k = known(S, d);
  if (!k) return [d];
  const ends = (r) => (sure(r) ? [r[0]] : r),
    out = [];
  for (const heavy of ends(k.heavy))
    for (const strong of ends(k.strong))
      for (const thirst of ends(k.thirst)) out.push({ ...d, off: { heavy, strong, thirst } });
  return out;
}
// The lowest and highest a number could be, going by what you know: guess(S, d, s => s.limit)
export function guess(S, d, of) {
  let lo = Infinity,
    hi = -Infinity;
  for (const o of outcomes(S, d)) {
    const v = of(stats(o));
    lo = Math.min(lo, v);
    hi = Math.max(hi, v);
  }
  return [lo, hi];
}
// The checks for a place, going by what you know. state: 'yes', 'no', or 'maybe' until you test.
export function likely(S, d, r, extra) {
  const runs = outcomes(S, d).map((o) => {
    const s = stats(o);
    return [...checks(o, r, s), ...(extra ? extra(o, s) : [])];
  });
  return runs[0].map((c, i) => {
    const all = runs.map((x) => x[i]),
      v = all.map((x) => x.value),
      good = all.filter((x) => x.ok).length;
    const l = all.map((x) => x.limit);
    return {
      ...c,
      ok: good === all.length,
      state: good === all.length ? 'yes' : good ? 'maybe' : 'no',
      lo: Math.min(...v),
      hi: Math.max(...v),
      limit: c.less ? Math.min(...l) : Math.max(...l),
    };
  });
}

// ---- what a test teaches ----
// Each returns what changed, in words, or '' if you knew it already.
const pct = (k) => Math.round(Math.abs(k - 1) * 100);
export function learnWeight(S, d) {
  const f = familyOf(S, d);
  if (!f || sure(f.know.heavy)) return '';
  f.base ||= bare(d);
  f.know.heavy = exact(f.off.heavy);
  return pct(f.off.heavy) < 1
    ? 'It weighs just what you drew.'
    : `It came out ${pct(f.off.heavy)}% ${f.off.heavy > 1 ? 'heavier' : 'lighter'} than you drew.`;
}
export function learnThirst(S, d) {
  const f = familyOf(S, d),
    e = engineId(d);
  if (!f || !f.know.thirst[e] || sure(f.know.thirst[e])) return '';
  const t = f.off.thirst[e];
  f.know.thirst[e] = exact(t);
  return pct(t) < 1
    ? 'It burns just what you planned.'
    : `It burns ${pct(t)}% ${t > 1 ? 'more' : 'less'} fuel than planned.`;
}
// Pulling to g without breaking proves the wings that far. The closer you got to the limit, the
// better the strain gauges can say where it is. Breaking it tells you exactly.
export function learnStrength(S, d, g, broke) {
  const f = familyOf(S, d);
  if (!f || sure(f.know.strong)) return '';
  const real = f.off.strong,
    limit = stats(d).limit,
    was = f.know.strong;
  if (broke) f.know.strong = exact(real);
  else {
    const blur = Math.max(0.02, 0.5 * (1 - g / limit));
    f.know.strong = [Math.max(was[0], (real * g) / limit, real * (1 - blur)), Math.min(was[1], real * (1 + blur))];
  }
  if (broke)
    return pct(real) < 1
      ? 'The wings are as strong as you drew.'
      : `The wings came out ${pct(real)}% ${real > 1 ? 'stronger' : 'weaker'} than you drew.`;
  return f.know.strong[1] - f.know.strong[0] < (was[1] - was[0]) * 0.97 ? 'Now you know more about the wings.' : '';
}
// A year in service teaches what a test flight would, minus the breaking
export function learnService(S, d, worst) {
  learnWeight(S, d);
  learnThirst(S, d);
  if (worst) learnStrength(S, d, Math.min(worst, stats(d).limit * 0.999));
}

// Where a design can go, going by what you know: { sure: [...], maybe: [...] }
export function reach(S, d, routes) {
  const out = { sure: [], maybe: [] };
  for (const r of routes) {
    const must = likely(S, d, r).filter((c) => !c.worry);
    if (must.every((c) => c.state === 'yes')) out.sure.push(r);
    else if (must.every((c) => c.state !== 'no')) out.maybe.push(r);
  }
  return out;
}

// The price on the order form. Weight doesn't change what a plane costs, so this one's never a guess.
export const drawnPrice = (d) => stats(d).price;

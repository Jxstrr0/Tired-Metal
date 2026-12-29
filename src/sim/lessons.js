// Why a plane let you down, and the smallest changes that would fix it.
//
// Nothing in here knows special cases. It moves one part of the design at a time until the problem
// goes away, then says what that cost you somewhere else. So a new kind of check works by itself.
import { stats } from './design.js';
import { engineOf, ENGINES, FLAPS, storeOf, TIPS } from './parts.js';
import { checks } from './fit.js';

// Things you could change. Sliders go one step at a time, choices go straight there.
const MOVES = [
  { part: 'span', dir: 1 },
  { part: 'span', dir: -1 },
  { part: 'hp', dir: 1 },
  { part: 'hp', dir: -1 },
  { part: 'frame', dir: 1 },
  { part: 'seats', dir: -1 },
  { part: 'seats', dir: 1 },
  { part: 'fuel', dir: 1 },
  { part: 'fuel', dir: -1 },
  { part: 'fat', to: true },
  { part: 'fat', to: false },
  { part: 'build', to: 'spare' },
  { part: 'flaps', to: 1 },
  { part: 'flaps', to: 2 },
  ...Object.keys(ENGINES).map((to) => ({ part: 'engine', to })),
  { part: 'tip', to: 'winglet' },
  { part: 'tip', to: 'raked' },
  { part: 'tip', to: 'fold' },
  { part: 'count', to: 2 },
  { part: 'count', to: 3 },
  { part: 'count', to: 4 },
];
const near = (v, step) => +(Math.round(v / step) * step).toFixed(4);

// Everything one move could do, smallest first
function* tries(d, m, limits, can) {
  if ('to' in m) {
    if (
      (d[m.part] ?? '') !== m.to &&
      !(m.part === 'fat' && !!d.fat === m.to) &&
      (m.part === 'fat' || m.part === 'build' || can(m.part, m.to))
    )
      yield { ...d, [m.part]: m.to };
    return;
  }
  const [lo, hi, step] = limits[m.part],
    big = Math.max(step, near((hi - lo) / 80, step));
  for (let v = d[m.part] + m.dir * big; v >= lo - 1e-9 && v <= hi + 1e-9; v += m.dir * big)
    yield { ...d, [m.part]: near(v, step) };
}

// Find up to `most` ways to make `solved(design)` true.
//   route: used to notice when a fix breaks something else.  can(part, choice): is it unlocked?
//   judge(design): the list of checks; pass one that uses only what the player knows.
export function fixes(
  d,
  route,
  solved,
  { limits, can = () => false, judge = (x) => checks(x, route), most = 3, keep = () => true },
) {
  const fine = new Set(
      judge(d)
        .filter((c) => c.ok)
        .map((c) => c.id),
    ),
    found = [];
  const weigh = (x, parts) => {
    const broken = judge(x).filter((c) => !c.ok && fine.has(c.id)),
      a = stats(d),
      b = stats(x);
    const cost =
      Math.max(0, b.price - a.price) / a.price +
      Math.max(0, 1 - x.seats / d.seats) * 1.2 +
      Math.max(0, 1 - b.kmh / a.kmh) * 0.6 +
      Math.max(0, b.burn / b.kmh / (a.burn / a.kmh) - 1) * 0.5;
    // a new reason to be kept away is a bad fix; a new worry is one you might choose
    const bad = broken.some((c) => !c.worry);
    const score = (bad ? 10 : 0) + broken.length * 0.4 + cost + (parts.length - 1) * 0.2;
    return { d: x, broken: broken.map((c) => c.id), bad, score };
  };
  for (const m of MOVES)
    for (const x of tries(d, m, limits, can))
      if (keep(x) && solved(x)) {
        found.push({ parts: [m.part], ...weigh(x, [m.part]) });
        break;
      }
  // Few single changes work without breaking something else: try changing two things
  if (found.filter((f) => !f.broken.length).length < Math.min(2, most)) {
    const sliders = MOVES.filter((m) => m.dir),
      steps = [0.06, 0.12, 0.2, 0.3, 0.45];
    for (let i = 0; i < sliders.length; i++)
      for (let j = i + 1; j < sliders.length; j++) {
        const A = sliders[i],
          B = sliders[j];
        if (A.part === B.part) continue;
        let best = null;
        for (const p of steps)
          for (const q of steps) {
            const x = { ...d };
            for (const [m, k] of [
              [A, p],
              [B, q],
            ]) {
              const [lo, hi, st] = limits[m.part];
              x[m.part] = near(Math.max(lo, Math.min(hi, d[m.part] * (1 + m.dir * k))), st);
            }
            if (x[A.part] === d[A.part] || x[B.part] === d[B.part] || !keep(x) || !solved(x)) continue;
            const w = weigh(x, [A.part, B.part]);
            if (!best || w.score < best.score) best = { parts: [A.part, B.part], ...w };
          }
        if (best) found.push(best);
      }
  }
  // Best first, but never three versions of the same idea
  const out = [],
    used = new Set();
  for (const f of found.sort((a, b) => a.score - b.score)) {
    if (f.parts.every((p) => used.has(p)) || (f.bad && out.length)) continue;
    f.parts.forEach((p) => used.add(p));
    out.push(f);
    if (out.length >= most) break;
  }
  return out.map(({ score, bad, ...f }) => ({ ...f, ...tradeOff(d, f.d, route), warn: BREAKS[f.broken[0]] || '' }));
}

// ---- in words ----
const n0 = (v) => Math.round(v).toLocaleString('en-CA'),
  money = (v) => `$${v.toFixed(1)}M`;
// What to say when a fix gives you a new problem
const BREAKS = {
  runway: 'it might run out of runway',
  range: 'it might not have the range',
  wings: 'a big storm might break the wings',
  engine: 'it might not stay up if an engine quits',
  stop: 'it might not stop on the ice',
  ice: 'it might go through the ice',
  climb: 'it might not clear the ridge',
  noise: 'it might be too loud',
  gate: "it won't fit the gate",
  ask: "it won't be what they asked for",
  ask1: "it won't be what they asked for",
};
const CHANGE = {
  span: (a, b) => `Wings ${+Math.abs(b.span - a.span).toFixed(1)} m ${b.span > a.span ? 'longer' : 'shorter'}`,
  hp: (a, b) => `${n0(Math.abs(b.hp - a.hp))} hp ${b.hp > a.hp ? 'more' : 'less'} per engine`,
  frame: (a, b) => (b.frame / a.frame > 1.25 ? 'A much stronger frame' : 'A stronger frame'),
  seats: (a, b) =>
    `${Math.abs(b.seats - a.seats)} ${b.seats > a.seats ? 'more' : 'fewer'} seat${Math.abs(b.seats - a.seats) === 1 ? '' : 's'}`,
  fuel: (a, b) => `${n0(Math.abs(b.fuel - a.fuel))} kg ${b.fuel > a.fuel ? 'more' : 'less'} ${storeOf(b)?.word || 'fuel'}`,
  fat: (a, b) => (b.fat ? 'Fat tires' : 'Skinny tires'),
  build: () => 'A second spar',
  flaps: (a, b) => FLAPS[+b.flaps].name,
  engine: (a, b) => `${engineOf(b).name} engines`,
  tip: (a, b) => TIPS[b.tip].name,
  count: (a, b) => (b.count < (a.count || 2) ? `Only ${b.count === 2 ? 'two' : 'three'} engines` : b.count === 3 ? 'A third engine' : 'Four engines'),
};
// { title, costs: [...], gains: [...] }: what the change is, and what it does to everything else
export function tradeOff(a, b, route) {
  const parts = Object.keys(CHANGE).filter((k) => k in b && b[k] !== a[k] && !(k === 'fat' && !!a.fat === !!b.fat)),
    A = stats(a),
    B = stats(b);
  const title = parts
    .map((k, i) => {
      const t = CHANGE[k](a, b);
      return i ? t[0].toLowerCase() + t.slice(1) : t;
    })
    .join(' and ');
  const at = route || {},
    list = [
      [
        'runway',
        A.need(at),
        B.need(at),
        -1,
        (d) => `${n0(d)} m ${B.need(at) > A.need(at) ? 'more' : 'less'} runway`,
        25,
      ],
      [
        'limit',
        A.limit,
        B.limit,
        1,
        (d) => `wings ${B.limit > A.limit ? 'stronger' : 'weaker'} by ${d.toFixed(1)} g`,
        0.1,
      ],
      ['range', A.range, B.range, 1, (d) => `${n0(d)} km ${B.range > A.range ? 'more' : 'less'} range`, 40],
      ['kmh', A.kmh, B.kmh, 1, (d) => `${n0(d)} km/h ${B.kmh > A.kmh ? 'faster' : 'slower'}`, 8],
      ['price', A.price, B.price, -1, (d) => `${money(d)} ${B.price > A.price ? 'more' : 'less'} each`, 0.1],
    ]
      .map(([id, x, y, good, words, least]) => ({
        id,
        by: ((y - x) / x) * good,
        text: Math.abs(y - x) >= least ? words(Math.abs(y - x)) : '',
      }))
      .filter((c) => c.text)
      .sort((p, q) => Math.abs(q.by) - Math.abs(p.by));
  return {
    title,
    gains: list.filter((c) => c.by > 0).map((c) => c.text),
    costs: list.filter((c) => c.by < 0).map((c) => c.text),
  };
}

// The one-line reason behind a failed check. Compares the design with a sound one of its size and
// names whatever is furthest out.
export function why(d, id, r) {
  const s = stats(d),
    engine = engineOf(d),
    big = Math.max(1, d.seats / 50);
  if (id === 'tires')
    return engine.soft === false ? 'These engines would swallow the gravel.' : 'Skinny tires dig into gravel.';
  if (id === 'runway') {
    const wing = s.mass / s.S / (240 * big ** 0.45),
      power = s.mass / (d.hp * (d.count || 2) * engine.pull) / (big > 1 ? 4 : 5.4);
    return wing > power ? "There's too little wing for the weight." : "There's too little power for the weight.";
  }
  if (id === 'range')
    if (storeOf(d)?.pay === 'power')
      return r?.noFuel ? 'There is nowhere to charge there, so the batteries have to do both ways.' : 'The batteries run flat before it gets there.';
  if (id === 'range')
    return r?.noFuel ? 'It has to carry fuel for the trip home too.' : 'The tanks run dry before it gets there.';
  if (id === 'wings') {
    const out = { long: d.span / (22 * big ** 0.3), weak: 1 / d.frame, heavy: (s.mass / (12000 * big ** 1.4)) ** 0.65 };
    const top = Object.keys(out).reduce((a, b) => (out[a] >= out[b] ? a : b));
    return {
      long: 'Long wings bend more than short ones.',
      weak: 'The frame is built light.',
      heavy: "There's a lot of weight hanging on those wings.",
    }[top];
  }
  if (id === 'engine')
    return (d.count || 2) > 2
      ? "Even with the others running, it's short of power."
      : "One engine alone can't hold up this much weight.";
  if (id === 'stop') return 'Brakes do little on ice. Bigger wings or less weight would let it land slower.';
  if (id === 'climb') return 'It climbs too slowly to clear the ridge.';
  if (id === 'ice') return "It's too heavy for the ice.";
  if (id === 'noise') return "It's too loud for the neighbours.";
  if (id === 'gate') return 'The wings are too wide for the gate.';
  return '';
}

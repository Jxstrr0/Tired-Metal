// Which engines are current: when each one comes out, when the other airlines fly it, and when that makes yours look old.
// The years are on the engines themselves (`until` and `next` in parts.js), and what an old engine costs is fashion() in economy.js,
// so what the screens warn about is always what happens.
import { planeBooks } from './books.js';
import { fashion } from './economy.js';
import { BASIC, ENGINES } from './parts.js';
import { place } from './places.js';
import { refit, TECH } from './tech.js';

// The engine a shop item unlocks, if it does
export const engineFrom = (t) => t.gives?.find((g) => g.startsWith('engine:'))?.slice(7);
const itemFor = (id) => TECH.find((t) => engineFrom(t) === id);
const outBy = (id, year) => (itemFor(id)?.year ?? 0) <= year; // the first two engines were always there

// The first year the other airlines fly this engine, or undefined for one that never takes over from another
export const currentSince = (id) => {
  const years = Object.values(ENGINES).filter((e) => e.next?.includes(id)).map((e) => e.until);
  return years.length ? Math.min(...years) : undefined;
};
// When an engine's seats start selling for less: { from (a year), now (has it begun?) }. Nothing until what replaces it is out.
export function goesOld(id, year) {
  const { until, next } = ENGINES[id];
  return next?.some((n) => outBy(n, year)) ? { from: until + 1, now: year > until } : null;
}
export const newEngines = (year) => TECH.filter((t) => t.year === year && engineFrom(t));

// ---- the other airlines ----
// Hotfoot buys an engine the year it comes out. The others wait until everybody has it.
const FIRST = 'sundog';
// The engine in a rival's planes at one of your places, or null where we'd rather not say: no jet would be on gravel.
export function rivalEngine(s, year) {
  const jet = s.kmh > 640; // faster than any propeller
  if (s.sold || (jet && place(s.place).soft)) return null;
  const has = (id) => (s.who === FIRST && itemFor(id) ? itemFor(id).year : (currentSince(id) ?? Infinity)) <= year,
    all = Object.keys(ENGINES).filter((id) => (ENGINES[id].kind === 'fan') === jet && has(id));
  return all.sort((a, b) => ENGINES[b].gen - ENGINES[a].gen)[0] ?? (jet ? 'jet1' : 't80');
}

// ---- the start of the year ----
// What the others switched to this year, the last one before older engines cost you anything. One for each engine they left behind, and
// only if you fly the old one or the new one: { old, next (ids), behind (your planes with the old one), loses ($ millions of tickets
// next year), fits (how many could take a new one in an overhaul), rivals (the ones at your places that fly it) }
export function nowCurrent(game, year = game.year) {
  const engine = (p) => p.d.engine ?? BASIC.engine,
    mine = new Set(game.planes.map((p) => p.route));
  return Object.keys(ENGINES)
    .filter((old) => ENGINES[old].next && ENGINES[old].until === year)
    .map((old) => {
      const { next } = ENGINES[old],
        behind = game.planes.filter((p) => engine(p) === old);
      return {
        ...{ old, next, behind },
        loses: planeBooks(game).filter((b) => behind.includes(b.p)).reduce((a, b) => a + b.income * (1 - fashion(b.p.d, year + 1)), 0),
        fits: behind.filter((p) => next.some((id) => refit(game, p.d, 'engine', id).ok)).length,
        rivals: (game.rivals || []).filter((s) => s.from <= year && mine.has(s.place) && next.includes(rivalEngine(s, year))),
      };
    })
    .filter((x) => x.behind.length || (x.next.some(itemFor) && game.planes.some((p) => x.next.includes(engine(p)))));
}

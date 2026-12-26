// Every design you've built, kept in the factory even after its planes are gone, so you can order more or draw a new version.
// It's read from the planes you own and from game.hall (career.js), so airlines from before there was a shelf have one too.
import { completeDesign, stats } from './design.js';
import { trueTo } from './project.js';

// Put a new design on the shelf the day it's built. It joins the ending once it has carried somebody.
export function shelve(game, { off, ...d }, mk) {
  if (!game.hall.some((h) => h.mk === mk)) game.hall.push({ mk, d, from: game.year, to: game.year, people: 0, route: null });
}

// One for each design, newest first: { mk, d, from (the year it was built), people (carried so far), planes (the ones you own) }.
// `d` has the newest parts that any plane of it has been given, but not the braces from a repair.
export function shelf(game) {
  const by = new Map(game.hall.map((h) => [h.mk, { ...h, planes: [] }]));
  for (const p of game.planes) {
    if (!by.has(p.mk)) by.set(p.mk, { mk: p.mk, d: p.d, from: p.built, people: 0, planes: [] });
    const s = by.get(p.mk);
    s.planes.push(p);
    if ((p.d.grown || 0) >= (s.d.grown || 0)) s.d = p.d;
  }
  return [...by.values()]
    .map((s) => ({ ...s, d: trueTo(game, { ...completeDesign(s.d), brace: 0 }) }))
    .filter((s) => Number.isFinite(stats(s.d).price)) // a bent backup code could hold anything
    .sort((a, b) => b.mk - a.mk);
}

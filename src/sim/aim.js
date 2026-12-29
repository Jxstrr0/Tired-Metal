// What the player is saving for. The next step (step.js) looks at everything afresh each time, and two planes can be nearly as good,
// so without this it changed its mind while you saved. It's plain data, so it goes in the save as game.aim:
//   { next (game.nextId when it was picked: buying any plane ends it), r (a place's id), d (a sketch) or mk (a design you have),
//     more (inventions to get first), old (the plane it takes over from), p and to (a plane, and the engine to put in it) }
import { ENGINES } from './parts.js';
import { place } from './places.js';
import { tech } from './tech.js';

export const aimOf = (game, { s, r, d, more = [], old, p, to, t }) =>
  p ? { next: game.nextId, p: p.id, to, more: t ? [t.id] : [] } : { next: game.nextId, r: r.id, ...(s ? { mk: s.mk } : { d }), more, ...(old && { old: old.id }) };

// Is it whole? A save can come from anywhere.
export function goodAim(a) {
  if (!a || typeof a !== 'object' || !Number.isFinite(a.next) || !Array.isArray(a.more) || !a.more.every((id) => tech(id))) return false;
  if (a.p != null) return Number.isFinite(a.p) && Object.hasOwn(ENGINES, a.to);
  const { d } = a;
  return !!place(a.r) && (Number.isFinite(a.mk) || (!!d && Object.hasOwn(ENGINES, d.engine) && ['seats', 'span', 'hp', 'fuel', 'frame'].every((k) => Number.isFinite(d[k]))));
}

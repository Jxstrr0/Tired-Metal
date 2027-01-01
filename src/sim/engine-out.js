// Engines quit. Whether that's a shrug or a field full of wheat was decided on the drawing board.
import { roll } from './airline.js';
import { awayFor, isFall } from './calendar.js';
import { stats } from './design.js';
import { routeOf } from './manage.js';
import { flyingIn } from './places.js';

const QUITS = 0.05; // chance a year, for each engine

// Returns { p, r, down, bill } for each plane that lost an engine. `part` is how much of a year they flew.
// down is true if the engines it had left couldn't hold it up. Everyone walks away, but the plane needs a lot of work.
export function engineTrouble(game, part = 1) {
  const out = [];
  for (const p of game.planes) {
    const dice = roll(game);
    if (p.route == null || dice > QUITS * part * flyingIn(routeOf(p), isFall(game)) * (p.d.count || 2) * (1 - awayFor(p))) continue;
    const s = stats(p.d),
      down = s.climb1 < 0;
    if (down) {
      p.out = Math.min(0.9, (p.out || 0) + 0.4);
      game.name *= 0.92;
    }
    out.push({ p, r: routeOf(p), down, bill: s.price * (down ? 0.25 : 0.02) });
  }
  return out;
}

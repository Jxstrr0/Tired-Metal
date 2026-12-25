// Running the fleet: who flies where, and what the year should bring.
// Owned by the airline management work.
import { planeYear } from './economy.js';
import { demand, market } from './eras.js';
import { fit } from './fit.js';
import { place, ROUTES } from './places.js';

export const OFFICE = 0.3; // what the airline costs to run each year, whatever it flies
export const PARKED = 0.15; // a parked plane, each year

export const fleetRoom = (_game) => 6; // the most planes you can own
export const routeOf = (p) => place(p.route);

// What each route would do this year with the planes on it now:
// { r, want, carried, profit, planes: [[plane, its year]] }
export function forecast(game, year = game.year) {
  const m = market(game, year);
  return ROUTES.map((r) => {
    let left = demand(r, year, game);
    const t = { r, want: left, carried: 0, profit: 0, planes: [] };
    for (const p of game.planes.filter((p) => p.route === r.id && fit(p.d, r).ok)) {
      const y = planeYear(p, r, year, left, m);
      left -= y.carried;
      t.carried += y.carried;
      t.profit += y.profit;
      t.planes.push([p, y]);
    }
    return t;
  });
}
export const routeProfit = (game) => forecast(game).reduce((a, t) => a + t.profit, 0);

// Put parked planes where they earn the most. With `all`, park every plane first.
export function assign(game, all) {
  if (all) game.planes.forEach((p) => (p.route = null));
  for (const p of game.planes) {
    if (p.route != null) continue;
    const base = routeProfit(game);
    let best = 0,
      at = null;
    for (const r of ROUTES) {
      if (!fit(p.d, r).ok) continue;
      p.route = r.id;
      const gain = routeProfit(game) - base;
      if (gain > best || at == null) {
        best = gain;
        at = r.id;
      }
    }
    p.route = at;
  }
}

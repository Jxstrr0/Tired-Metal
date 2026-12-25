// Every engine in the game, by id. `from` is the year it goes on sale.
//   pull   how hard it pulls for its horsepower
//   burn   fuel used, kg per horsepower-hour
//   kg     weight per horsepower
//   cost   $ millions per horsepower
// Owned by the tech tree and eras work.
export const ENGINES = {
  t80: { name: 'T-80 turboprop', from: 1980, kind: 'prop', pull: 1, burn: 0.165, kg: 0.24, cost: 0.0004 },
  q90: { name: 'Q-90 quiet turboprop', from: 1991, kind: 'prop', pull: 1.2, burn: 0.106, kg: 0.27, cost: 0.00052 },
};

export const engineOf = (d) => ENGINES[d.engine] || ENGINES.t80;

// The newest engine you could buy in a given year.
export function newestEngine(year) {
  const ids = Object.keys(ENGINES).filter((id) => ENGINES[id].from <= year);
  return ids.sort((a, b) => ENGINES[b].from - ENGINES[a].from)[0] || 't80';
}

// True once a newer engine has been out for more than a year, so rivals are flying it and yours sounds old.
export const isOutdated = (d, year) => ENGINES[newestEngine(year - 1)].from > engineOf(d).from;

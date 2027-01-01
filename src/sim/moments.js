// What comes along in each year for everybody: inventions, places, engines going out of date, and the news. It's how to see whether the
// big moments are spread out. Two or three in one year crowd each other, and a few years with none feel like waiting.
//   node -e "import('./src/sim/index.js').then((sim) => { for (let y = 1980; y <= 2050; y++) console.log(y, sim.moments(y).join(', ')) })"
import { market } from './eras.js';
import { ENGINES } from './parts.js';
import { PLACES } from './places.js';
import { TECH } from './tech.js';

export const moments = (year, game = null) => [
  ...TECH.filter((t) => t.year === year).map((t) => t.name),
  ...PLACES.filter((r) => r.opens === year).map((r) => r.name),
  ...Object.values(ENGINES).filter((e) => e.next && e.until === year).map((e) => `${e.name} goes out of date`),
  ...market(game, year).news.map((n) => n.title),
];
export const quietYear = (game, year) => !moments(year, game).length;

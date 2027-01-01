// Licences: other airlines pay to use what you've invented, while it's still new. It's what makes putting your money into inventions a way
// to run an airline, even with one or two planes. It goes by the invention's own first year, so buying early earns more than waiting for it
// to get cheap, and nothing has to be saved.
import { TECH } from './tech.js';

const SHARE = 0.05; // of its price when it was new, in its first year. A small airline pays half that price, so it gets most of it back
export const NEW_FOR = 15; // years until everybody has their own, a bit less each year

// What one invention brings in a year, whether it's yours yet or not
export const licenceFor = (t, year) => (year < (t.was ?? t.year) ? 0 : SHARE * t.cost * Math.max(0, 1 - (year - t.year) / NEW_FOR));
export const licenceEnds = (t) => t.year + NEW_FOR;
export const licences = (game) => TECH.reduce((a, t) => a + (game.tech?.includes(t.id) ? licenceFor(t, game.year) : 0), 0);

// Two flights a year: spring (January to June) and fall (July to December), with a stop at the airline before each.
// Every price, wage and forecast in the game is still for a whole year. One flight brings its share of that.
export const FLIGHT = 0.5; // how much of a year one flight covers

// game.spring is what this year's first flight brought (see year.js), so it's only there before the second one
export const isFall = (game) => !!game.spring;
export const when = (game) => game.year + (isFall(game) ? FLIGHT : 0); // 1987 in spring, 1987.5 in fall
export const flightName = (game) => (isFall(game) ? 'fall' : 'spring');

// The share of the next flight a plane spends in the shop. p.out is in years, so a long job can run into the flight after.
// Is a new plane still at the factory? Then it isn't in the hangar for anything.
export const beingBuilt = (p) => p.making > 0 && p.out > 0 && p.out <= p.making + 0.001;
export const awayFor = (p) => Math.min(1, (p.out || 0) / FLIGHT);

// Is the spring in this save really from this year, with a number on every line? If not, the whole year is flown again.
const numbers = (table) => !!table && typeof table === 'object' && Object.values(table).every(Number.isFinite);
export const goodSpring = ({ spring, year }) =>
  spring?.year === year && Number.isFinite(spring.people) && numbers(spring.lines) && numbers(spring.routes);

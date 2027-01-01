// Where a year's money comes from and where it goes, for the whole airline and for each plane. Every screen that says what
// something earns or costs reads it here, so the numbers always add up to the one on the Fly button.
import { interest } from './bank.js';
import { FLIGHT, isFall } from './calendar.js';
import { standing } from './contracts.js';
import { licences } from './licences.js';
import { forecast, grant, overheads, PARKED } from './manage.js';
import { place } from './places.js';

// What flying a plane costs, in the order the screens list it. `id` is the field on a plane's year (economy.js).
export const RUNNING = [
  { id: 'fuel', name: 'Fuel' },
  { id: 'crew', name: 'Crews' },
  { id: 'care', name: 'Upkeep' },
  { id: 'fees', name: 'Airport fees' },
];

// One for each plane you own: { p, r (null on the ground), income, fuel, crew, care, fees, cost, profit }.
// A plane on standby, or one whose strip has melted, earns what it brings in while it steps in for others, and costs what it takes to keep it ready.
export function planeBooks(game, routes = forecast(game)) {
  const flying = new Map(routes.flatMap((t) => t.planes.map(([p, y]) => [p, { p, r: t.r, ...y }]))),
    covers = routes.flatMap((t) => t.cover);
  return game.planes.map((p) => {
    const b = flying.get(p) || { p, r: null, income: 0, fuel: 0, crew: 0, care: 0, fees: 0, cost: PARKED };
    for (const c of covers.filter((c) => c.p === p)) {
      for (const k of ['income', 'fuel', 'fees']) b[k] += c[k];
      b.cost += c.fuel + c.fees;
    }
    return { ...b, profit: b.income - b.cost };
  });
}

// The year as things stand, if no storm breaks anything, or `part` of one:
//   { tickets, jobs (what contracts pay), fees (licences.js), help (the small airline grant), costs: [{ id, name, amount }] biggest first, left }
export function yearAhead(game, part = 1) {
  // a whole year is flown in two halves, and a plane can be in the shop for only the first
  if (part === 1) {
    const [a, b] = [game, { ...game, spring: isFall(game) ? null : {}, planes: game.planes.map((p) => ({ ...p, out: Math.max(0, (p.out || 0) - FLIGHT) })) }].map((g) => yearAhead(g, FLIGHT));
    const costs = a.costs.map((c) => ({ ...c, amount: c.amount + b.costs.find((d) => d.id === c.id).amount })).sort((x, y) => y.amount - x.amount);
    return { tickets: a.tickets + b.tickets, jobs: a.jobs + b.jobs, fees: a.fees + b.fees, help: a.help + b.help, costs, left: a.left + b.left };
  }
  const routes = forecast(game, game.year, undefined, part);
  const over = overheads(game, routes, part),
    planes = planeBooks(game, routes),
    total = (k) => planes.reduce((a, b) => a + b[k], 0),
    deals = (game.deals || []).filter((o) => game.year >= o.from).map((o) => ({ o, ok: standing(game, o, routes).ok })),
    tickets = total('income'),
    help = grant(routes, part, game.year),
    fees = licences(game) * part,
    jobs = deals.reduce((a, x) => a + (x.ok ? x.o.pay : 0), 0) * part;
  const costs = [
    ...RUNNING.map(({ id, name }) => ({ id, name, amount: total(id) })),
    { id: 'office', name: 'Office', amount: over.office },
    { id: 'types', name: 'Extra designs', amount: over.types },
    { id: 'loan', name: 'Interest', amount: interest(game) * part },
    { id: 'parked', name: 'Parked planes', amount: over.parked },
    { id: 'fines', name: 'Missed contracts', amount: deals.reduce((a, x) => a + (x.ok ? 0 : x.o.fine), 0) * part },
  ].sort((a, b) => b.amount - a.amount);
  return { tickets, jobs, fees, help, costs, left: tickets + jobs + fees + help - costs.reduce((a, c) => a + c.amount, 0) };
}

// What contracts at a place bring in a year on top of its tickets, or cost when you miss them. `routes` is a forecast with that place in it.
// Easing off is a different pace in each half of the year, and contracts are judged by the flight, so then it's worked out for both.
export function jobsAt(game, id, routes) {
  if (game.pace?.[id] !== 'ease') return jobsIn(game, id, routes);
  return [null, {}].reduce((a, spring) => a + jobsIn(game, id, forecast({ ...game, spring }, game.year, [place(id)], FLIGHT)) / 2, 0);
}
const jobsIn = (game, id, routes) =>
  (game.deals || []).filter((o) => o.place === id && game.year >= o.from).reduce((a, o) => a + (standing(game, o, routes).ok ? o.pay : -o.fine), 0);

// What a year should bring, or just the next flight, when `part` is FLIGHT
export const expected = (game, part = 1) => yearAhead(game, part).left;

// What the airline would gain in a year without this plane: its flying, the office, spare parts and contracts all count. Time it's
// spending in the hangar doesn't, or a plane that's being fixed would look like one to be rid of.
export function sellGain(game, p) {
  const well = { ...game, planes: game.planes.map((q) => (q === p ? { ...q, out: 0 } : q)) };
  return expected({ ...game, planes: game.planes.filter((q) => q !== p) }) - expected(well);
}

// What the whole airline would gain in a year with this plane somewhere else. `id` is a place, or null for standby.
// It works out the airline before and after, so planes that cover for each other, contracts and the office all count.
export function moveGain(game, p, id) {
  const { route } = p,
    before = expected(game);
  p.route = id;
  const gain = expected(game) - before;
  p.route = route;
  return gain;
}

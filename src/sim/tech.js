// The tech tree: what you can buy into, when, and what it opens up on the design screen.
// Buying one gives you new choices, never a bonus on the planes you have. Owned by the tech tree and eras work.
//
//   gives   the parts it unlocks, as 'slot:id' (see parts.js)      seats   the biggest plane the hall can build
//   needs   what you must own first                                risk    how unproven it is when new, 0 to 1
//   was     its year in an older version of the game, if that was earlier: an airline that could have it then still can (game.early)
//   cost    $ millions in its first year. It gets cheaper as everyone else learns how.
import { stats } from './design.js';
import { addParts, age } from './economy.js';
import { when } from './calendar.js';
import { START_YEAR } from './eras.js';
import { sendToShop, shop, smallShare } from './manage.js';
import { BASIC, engineOf, ENGINES, SLOTS, WINGS } from './parts.js';
import { fit } from './fit.js';
import { place } from './places.js';
import { trueTo } from './project.js';
import { PARTS } from './spent.js';
import { startsAt, workOn } from './works.js';

export const BRANCHES = [
  { id: 'engines', name: 'Engines' },
  { id: 'wings', name: 'Wings' },
  { id: 'skin', name: 'Metal' },
  { id: 'deck', name: 'Cockpit' },
  { id: 'hangar', name: 'Hangar' },
];
export const TECH = [
  {
    id: 'jet1',
    branch: 'engines',
    name: 'J-30 jet',
    year: 1984,
    cost: 1.5,
    gives: ['engine:jet1'],
    risk: 0.5,
    what: 'Nearly twice the speed of a prop.',
    catch: 'Loud and thirsty, and gravel wrecks it.',
  },
  {
    id: 'q90',
    branch: 'engines',
    name: 'Q-90 quiet turboprop',
    year: 1991,
    cost: 1.5,
    gives: ['engine:q90'],
    risk: 0.3,
    what: 'Pulls 20% harder on a third less fuel.',
    catch: 'Too strong for a light frame.',
  },
  {
    id: 'fan2',
    branch: 'engines',
    name: 'F-50 big fan',
    year: 1992,
    cost: 7,
    needs: ['jet1'],
    gives: ['engine:fan2'],
    risk: 0.4,
    what: 'A jet that sips, and lets the neighbours sleep.',
    catch: 'Heavier, so it wants more wing.',
  },
  {
    id: 'fan3',
    branch: 'engines',
    name: 'F-70 wide fan',
    year: 2002,
    cost: 18,
    needs: ['fan2'],
    gives: ['engine:fan3'],
    risk: 0.4,
    what: 'Quieter and thriftier again.',
    catch: "So wide it needs tall legs. It won't go on just any old jet.",
  },
  {
    id: 'gear4',
    branch: 'engines',
    name: 'G-90 geared fan',
    year: 2015,
    cost: 40,
    needs: ['fan3'],
    gives: ['engine:gear4'],
    risk: 0.8,
    what: 'Less fuel than any jet before it.',
    catch: 'The gearbox needs a lot of fixing.',
  },
  {
    id: 'hybrid',
    branch: 'engines',
    name: 'H-5 hybrid',
    year: 2021,
    cost: 24,
    needs: ['q90'],
    gives: ['engine:hybrid'],
    risk: 0.8,
    what: 'Short hops for next to nothing.',
    catch: "Batteries weigh as much empty as full. It can't go past 700 km.",
  },
  {
    id: 'cell',
    branch: 'engines',
    name: 'E-20 electric',
    year: 2027,
    cost: 12,
    gives: ['engine:cell'],
    risk: 0.7,
    what: 'No fuel, barely a sound, and the cheapest short hop there is.',
    catch: 'Heavy, so every kilometre costs. The bay swells with each charge.',
  },
  {
    id: 'hydro',
    branch: 'engines',
    name: 'C-40 fuel cell',
    year: 2031,
    cost: 18,
    gives: ['engine:hydro'],
    risk: 0.7,
    what: 'Hydrogen in, water out. A quiet prop that goes as far as the old ones.',
    catch: 'The tank fills the back of the body, and the cold tires the metal around it.',
  },
  {
    id: 'open',
    branch: 'engines',
    name: 'O-30 open fan',
    year: 2034,
    cost: 22,
    needs: ['gear4'],
    gives: ['engine:open'],
    risk: 0.6,
    what: 'A jet with nothing around its blades. A quarter less fuel than a G-90.',
    catch: 'Louder and a little slower, and the bare blades shake the tail.',
  },
  {
    id: 'solid',
    branch: 'engines',
    name: 'E-60 solid cell',
    year: 2038,
    cost: 18,
    needs: ['cell'],
    gives: ['engine:solid'],
    risk: 0.6,
    what: 'Batteries that hold twice as much, so electric planes get real range.',
    catch: 'More charge in the same bay works the metal harder.',
  },
  {
    id: 'hydrojet',
    branch: 'engines',
    name: 'Y-80 hydrogen jet',
    year: 2039,
    cost: 34,
    needs: ['hydro'],
    gives: ['engine:hydrojet'],
    risk: 0.7,
    what: 'A jet that crosses the ocean without a drop of oil.',
    catch: 'A tank as long as ten rows of seats, frozen and thawed on every trip.',
  },
  {
    id: 'cold',
    branch: 'engines',
    name: 'S-10 cold motor',
    year: 2045,
    cost: 44,
    needs: ['hydrojet'],
    gives: ['engine:cold'],
    risk: 0.8,
    what: 'Motors so cold they lose nothing. The quietest, thriftiest jet yet.',
    catch: 'The dearest engine of all, and nobody knows how it ages.',
  },

  {
    id: 'swept',
    branch: 'wings',
    name: 'Swept wing',
    year: 1983,
    cost: 1,
    gives: ['wing:swept'],
    risk: 0.3,
    what: 'Lets a jet go as fast as it wants to.',
    catch: 'Needs more runway, and twists at the root.',
  },
  {
    id: 'flaps',
    branch: 'wings',
    name: 'Big flaps',
    year: 1985,
    cost: 0.8,
    gives: ['flaps:1'],
    risk: 0.2,
    what: 'Lifts off a fifth sooner without a wider wing.',
    catch: 'More hinges to look after.',
  },
  {
    id: 'winglet',
    branch: 'wings',
    name: 'Winglets',
    year: 1989,
    cost: 1,
    gives: ['tip:winglet'],
    risk: 0.2,
    what: 'Farther on the same fuel. Bolts onto old planes too.',
    catch: 'Pulls harder on the wing, so the metal tires sooner.',
  },
  {
    id: 'slim',
    branch: 'wings',
    name: 'Long slim wing',
    year: 2011,
    cost: 26,
    needs: ['carbon'],
    gives: ['wing:slim', 'tip:raked'],
    risk: 0.6,
    what: 'Slides through the air on a quarter less fuel.',
    catch: 'Bends like a fishing rod, and only carbon can take it.',
  },
  {
    id: 'fold',
    branch: 'wings',
    name: 'Folding tips',
    year: 2019,
    cost: 8,
    needs: ['winglet'],
    gives: ['tip:fold'],
    risk: 0.4,
    what: 'Wide wings in the air, narrow ones at the gate. A fifth narrower once parked.',
    catch: 'A hinge near the end of the wing. It has to be built in from the start.',
  },
  {
    id: 'truss',
    branch: 'wings',
    name: 'Braced wing',
    year: 2033,
    cost: 20,
    gives: ['wing:truss'],
    risk: 0.6,
    what: 'A strut holds up a long thin wing, so it can be light and strong at once.',
    catch: 'It tops out at 790 km/h, and needs wide gates.',
  },
  {
    id: 'morph',
    branch: 'wings',
    name: 'Living wing',
    year: 2040,
    cost: 24,
    needs: ['flaps', 'wire'],
    gives: ['flaps:2'],
    risk: 0.6,
    what: 'The back of the wing bends instead of hinging. More lift, less drag.',
    catch: 'A thousand small motors to look after.',
  },

  {
    id: 'bonded',
    branch: 'skin',
    name: 'Bonded panels',
    year: 1982,
    cost: 0.8,
    gives: ['skin:bonded'],
    risk: 0.5,
    what: 'Glue for rivets. Lighter, and slower to tire.',
    catch: 'When it goes, it goes in a lot of places at once.',
  },
  {
    id: 'lithium',
    branch: 'skin',
    name: 'Lithium alloy',
    year: 1993,
    cost: 4,
    gives: ['skin:lithium'],
    risk: 0.4,
    what: 'A tenth lighter than aluminum.',
    catch: 'Once a crack starts, it runs.',
  },
  {
    id: 'carbon',
    branch: 'skin',
    name: 'Carbon',
    year: 2005,
    cost: 24,
    gives: ['skin:carbon'],
    risk: 0.7,
    what: 'A fifth lighter, and it hardly tires.',
    catch: "It hides its damage inside, and you can't bolt a brace to it.",
  },
  {
    id: 'print',
    branch: 'skin',
    name: 'Printed joints',
    year: 2014,
    was: 2013,
    cost: 6,
    risk: 0.1,
    what: 'New joints printed to fit. Rebuilding one costs 40% less.',
    catch: 'Only for rebuilds. A patch costs what it always did.',
  },
  {
    id: 'thermo',
    branch: 'skin',
    name: 'Welded carbon',
    year: 2029,
    cost: 18,
    needs: ['carbon'],
    gives: ['skin:thermo'],
    risk: 0.5,
    what: 'Carbon you can melt and weld, so you can patch it too. Lighter again.',
    catch: 'When a weld lets go, the ones beside it do too.',
  },
  {
    id: 'heal',
    branch: 'skin',
    name: 'Healing skin',
    year: 2043,
    was: 2042,
    cost: 32,
    needs: ['thermo'],
    gives: ['skin:heal'],
    risk: 0.7,
    what: 'It closes small cracks by itself.',
    catch: 'Only twice in one place. After that it cracks like anything else, out of sight.',
  },

  {
    id: 'radar',
    branch: 'deck',
    name: 'Storm radar',
    year: 1981,
    cost: 0.5,
    gives: ['radar:1'],
    risk: 0.1,
    what: 'See the worst of a storm and go around it.',
    catch: 'Going around takes longer.',
  },
  {
    id: 'glass',
    branch: 'deck',
    name: 'Screens',
    year: 1986,
    cost: 1.2,
    gives: ['deck:glass'],
    risk: 0.2,
    what: 'Two pilots can do what took three.',
    catch: 'Pilots trained on dials have to learn it all again.',
  },
  {
    id: 'wire',
    branch: 'deck',
    name: 'Fly-by-wire',
    year: 1995,
    cost: 10,
    needs: ['glass'],
    gives: ['deck:wire'],
    risk: 0.6,
    what: 'A computer eases the wings through storms, so a light frame can be enough.',
    catch: 'Has to be built in from the start.',
  },
  {
    id: 'sensors',
    branch: 'deck',
    name: 'Crack sensors',
    year: 2012,
    was: 2009,
    cost: 6,
    needs: ['glass'],
    gives: ['sensors:1'],
    risk: 0.3,
    what: 'The plane tells you roughly where it hurts.',
    catch: 'One more thing to look after.',
  },
  {
    id: 'solo',
    branch: 'deck',
    name: 'One-seat cockpit',
    year: 2028,
    cost: 16,
    needs: ['wire'],
    gives: ['deck:solo'],
    risk: 0.4,
    what: 'The computer is the second pilot. Crews cost far less.',
    catch: 'With one pair of ears up front, you hear about cracks later.',
  },
  {
    id: 'gust',
    branch: 'deck',
    name: 'Gust lasers',
    year: 2035,
    cost: 14,
    needs: ['radar', 'wire'],
    gives: ['radar:2'],
    risk: 0.3,
    what: 'Feels a gust before it hits and eases the wings. No more going around.',
    catch: 'Lenses to clean and line up after every storm.',
  },

  {
    id: 'mid',
    branch: 'hangar',
    name: 'Bigger hall',
    year: 1983,
    cost: 3.5,
    seats: 110,
    what: 'Room to build planes up to 110 seats.',
    catch: 'Big planes need crowds.',
  },
  {
    id: 'big',
    branch: 'hangar',
    name: 'Long hall',
    year: 1991,
    cost: 14,
    needs: ['mid'],
    seats: 200,
    what: 'Up to 200 seats.',
    catch: 'Empty seats still burn fuel.',
  },
  {
    id: 'wide',
    branch: 'hangar',
    name: 'The big shed',
    year: 2000,
    cost: 45,
    needs: ['big'],
    seats: 320,
    what: 'Two aisles, up to 320 seats.',
    catch: 'Few places have the runway, or the people.',
  },
  {
    id: 'probe',
    branch: 'hangar',
    name: 'Crack probe',
    year: 1987,
    cost: 0.7,
    what: 'Finds cracks too small to see.',
    catch: "Can't see into carbon.",
  },
  {
    id: 'shop',
    branch: 'hangar',
    name: 'Overhaul bay',
    year: 1988,
    cost: 1.5,
    what: 'New parts go on in half the time.',
    catch: 'Only worth it if you keep your planes.',
  },
  {
    id: 'line',
    branch: 'hangar',
    name: 'Production line',
    year: 1990,
    cost: 2,
    what: 'Three or more of one design cost 12% less each.',
    catch: 'Only worth it if you build a lot of them.',
  },
  {
    id: 'patch',
    branch: 'hangar',
    name: 'Bonded patch',
    year: 1998,
    was: 1995,
    cost: 2,
    what: 'A repair that holds as long as the metal around it. Works on carbon.',
    catch: 'Takes a clean hangar and more time.',
  },
  {
    id: 'scan',
    branch: 'hangar',
    name: 'Sound scanner',
    year: 2007,
    was: 1999,
    cost: 3,
    needs: ['probe'],
    what: 'Hears damage inside carbon.',
    catch: "It finds things you'd have to fix.",
  },
  {
    id: 'roster',
    branch: 'hangar',
    name: 'Self-running office',
    year: 2017,
    was: 2016,
    cost: 14,
    what: 'Computers place the crews and rebook the late. Each plane you fly adds half as much to the office bill.',
    catch: 'It only pays once you have a dozen planes or so.',
  },
  {
    id: 'twin',
    branch: 'hangar',
    name: 'Computer twin',
    year: 2024,
    cost: 12,
    risk: 0.2,
    what: 'Every new plane flies in the computer first. It comes out closer to the drawing, and drawing it costs a third less.',
    catch: 'It does nothing for planes you already fly.',
  },
];
// Not for sale until the part of the game they belong to is built, so nobody can buy a dud. Put a new item's id in here,
// and take it out to switch it on.
const WAITING = [];
const ON = TECH.filter((t) => !WAITING.includes(t.id));
export const tree = (branch) => ON.filter((t) => !branch || t.branch === branch);
export const tech = (id) => TECH.find((t) => t.id === id);
export const has = (game, id) => !!game.tech?.includes(id);
// Being first costs the most. The price slides to 40% over about twelve years.
// A small airline pays less than half: with little coming in, the year or two it takes to get one (works.js) hurts it most.
const smallPrice = (game) => smallShare(game) - 0.15 * (1 - smallShare(game));
export const techCost = (t, year, game) => Math.round(t.cost * Math.max(0.4, 0.93 ** Math.max(0, year - t.year)) * (game ? smallPrice(game) : 1) * 10) / 10;
export const cheapest = (t, year) => 0.93 ** (year - t.year) <= 0.4; // it won't get any cheaper than this
export const risk = (t, year) => (t.risk || 0) * Math.max(0, 1 - Math.max(0, year - t.year) / 8);
// Where one stands: 'owned', 'working' (see works.js), 'ready' to start on, 'later' (nobody knows how yet), 'needs' (something else first)
export const techState = (game, t) =>
  has(game, t.id)
    ? 'owned'
    : workOn(game, t.id)
      ? 'working'
      : when(game) < startsAt(t, game)
        ? 'later'
        : (t.needs || []).some((n) => !has(game, n))
          ? 'needs'
          : 'ready';
// What you could start on that you couldn't when you last opened the shop (game.seen.shop is when that was)
export const newInShop = (game) =>
  ON.filter((t) => startsAt(t, game) > (game.seen.shop ?? START_YEAR) && techState(game, t) === 'ready');
// ---- what you may build ----
const FREE = {
  engine: ['piston', 't80'],
  wing: ['straight'],
  tip: ['plain', 'tank'],
  skin: ['alu'],
  deck: ['dials'],
  flaps: [0],
  radar: [0],
  sensors: [0],
};
export function choices(game, slot) {
  const own = TECH.filter((t) => has(game, t.id))
    .flatMap((t) => t.gives || [])
    .filter((g) => g.startsWith(slot + ':'))
    .map((g) => g.slice(slot.length + 1));
  return [...FREE[slot], ...own.map((v) => (['flaps', 'radar', 'sensors'].includes(slot) ? +v : v))];
}
// Rivals have moved on from this engine, and you own a newer one of the same kind. It isn't offered any more, unless it's the one on (`now`).
// With no planes left every engine is offered: the oldest may be all you can pay for, and one tap mustn't take it away (sim/cheapest.js).
export function outgrown(game, id, now) {
  if (!game.planes.length) return false;
  const old = ENGINES[id];
  return id !== now && old.until < game.year && choices(game, 'engine').some((k) => ENGINES[k].kind === old.kind && ENGINES[k].store === old.store && !ENGINES[k].reach && ENGINES[k].gen > old.gen);
}
// Why a design can't be built yet, or '' if it can
export function blocked(game, d) {
  for (const slot in FREE)
    if (!choices(game, slot).includes(d[slot] ?? BASIC[slot])) {
      const t = TECH.find((t) => t.gives?.includes(`${slot}:${d[slot]}`));
      return `You haven't bought ${t?.name || 'that'} yet.`;
    }
  const w = WINGS[d.wing ?? BASIC.wing];
  if (w.needs?.skin && !w.needs.skin.includes(d.skin ?? BASIC.skin)) return 'That wing only works in carbon.';
  if (w.needs?.kind && engineOf(d).kind !== w.needs.kind)
    return 'A swept wing is for jets. Props never go fast enough to need one.';
  return '';
}
// How far each dial on the design screen goes. A bigger hall builds bigger planes.
const HALLS = {
  small: { seats: [10, 50, 1], span: [14, 34, 0.5], hp: [600, 2600, 50], fuel: [300, 3200, 50] },
  mid: { seats: [10, 110, 1], span: [14, 40, 0.5], hp: [600, 9000, 100], fuel: [300, 11000, 100] },
  big: { seats: [10, 200, 2], span: [14, 48, 0.5], hp: [600, 19000, 200], fuel: [300, 28000, 200] },
  wide: { seats: [10, 320, 2], span: [14, 65, 0.5], hp: [600, 38000, 200], fuel: [300, 90000, 500] },
};
export function limits(game = {}, d) {
  const h = HALLS[['wide', 'big', 'mid'].find((id) => has(game, id)) || 'small'],
    jet = d && engineOf(d).kind === 'fan';
  return { ...h, hp: jet && h === HALLS.small ? [600, 5500, 50] : h.hp, frame: [0.6, 1.8, 0.05] };
}
// ---- putting new parts on an old plane ----
// A frame has room to grow, and every refit uses some up. Strong frames take several; light ones barely take one.
const USES = 0.12,
  BOLTS = { engine: 1, deck: 0.5, tip: 0.5, flaps: 0.8, radar: 0.2, sensors: 0.2 };
export const frameRoom = (d) => d.frame - (d.grown || 0) * USES;
export const roomLevel = (d) => (frameRoom(d) >= 1.2 ? 2 : frameRoom(d) >= 0.9 ? 1 : 0);
export function refit(game, d, slot, to, price = stats(d).price) {
  const from = d[slot] ?? BASIC[slot],
    part = SLOTS[slot][to],
    level = roomLevel(d),
    no = (why) => ({ ok: false, why });
  if (from === to) return no('It already has that.');
  if (!(slot in BOLTS)) return no(slot === 'wing' ? 'A new wing means a new plane.' : 'New metal means a new plane.');
  if (slot === 'tip' && to === 'fold') return no('Folding tips need a wing made for them.');
  if (slot === 'deck' && to === 'solo' && from !== 'wire') return no('It only works with fly-by-wire.');
  if (['flaps', 'radar'].includes(slot) && to < from) return no("That's a step backwards.");
  if (slot === 'deck' && to === 'glass' && from !== 'dials') return no("That's a step backwards.");
  if (slot === 'deck' && to === 'wire') return no('Fly-by-wire has to be built in from the start.');
  let hp = d.hp;
  if (slot === 'engine') {
    const a = ENGINES[from],
      b = part;
    if (a.kind !== b.kind) return no('Jets and props need different wings.');
    if (b.store !== a.store) return no(b.store === 'cell' ? 'Batteries need a plane built around them.' : 'Hydrogen needs a plane built around its tank.');
    if (b.gen <= a.gen) return no("That's a step backwards.");
    if (b.legs && !a.legs && level < 2)
      return no("The fan would scrape the ground, and this frame can't take taller legs.");
    hp = Math.round(d.hp * [0.86, 0.93, 1][level]);
  }
  const use = BOLTS[slot],
    cost =
      (slot === 'engine' ? hp * (d.count || 2) * part.price : 0) +
      ([0.09, 0.05, 0.02][level] * use + 0.01) * price +
      0.2 * use;
  return {
    ok: true,
    level,
    cost,
    out: [0.6, 0.4, 0.2][level] * use * (has(game, 'shop') ? 0.5 : 1),
    d: { ...d, [slot]: to, hp, grown: (d.grown || 0) + use },
  };
}
// Everything worth offering for one plane right now
export const refits = (game, d, price = stats(d).price) =>
  Object.keys(BOLTS)
    .flatMap((slot) =>
      choices(game, slot)
        .filter((v) => !FREE[slot].includes(v) && v !== (d[slot] ?? BASIC[slot]))
        .map((to) => ({ slot, to, name: SLOTS[slot][to].name, ...refit(game, d, slot, to, price) })),
    )
    .filter((r) => r.ok);
// Do a refit from the list above. The plane comes out younger, but not new.
export function doRefit(game, planes, slot, to) {
  for (const p of planes) {
    const f = refit(game, p.d, slot, to, stats(p.d).price);
    if (!f.ok || game.cash < f.cost * shop(game).k) continue;
    fitPart(game, p, { slot, ...f });
    parkIfStuck(p);
  }
}
// New parts can leave it unable to fly its route any more. Then it's parked, so "Needs you" says so.
export function parkIfStuck(p) {
  if (p.route && !fit(p.d, place(p.route)).ok) p.route = null;
}
// One part on one plane. `f` is what refit() said about it, with its slot.
export function fitPart(game, p, f, k) {
  sendToShop(game, p, f.cost, f.out, PARTS, k);
  addParts(p, game.year, f.cost);
  p.young = (p.young || 0) + (f.slot === 'engine' ? 0.5 : 0.1) * age(p, game.year);
  p.d = trueTo(game, f.d);
}
// A starting point for the next plane: the old design with the newest engine of its kind you own, and screens.
export function newest(game, d) {
  const mine = engineOf(d),
    better = choices(game, 'engine').filter(
      (id) => ENGINES[id].kind === mine.kind && ENGINES[id].store === mine.store && !ENGINES[id].reach && ENGINES[id].gen > mine.gen,
    );
  const deck = (d.deck ?? BASIC.deck) === 'dials' && has(game, 'glass') ? 'glass' : d.deck;
  return { ...d, brace: 0, grown: 0, deck, engine: better.sort((a, b) => ENGINES[b].gen - ENGINES[a].gen)[0] || d.engine };
}

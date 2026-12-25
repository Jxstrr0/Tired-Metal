// The tech tree: what you can buy into, when, and what it opens up on the design screen.
// Buying one gives you new choices, never a bonus on the planes you have. `gives` lists parts as 'slot:id'.
import { BASIC, ENGINES, SLOTS, WINGS } from './parts.js';

export const BRANCHES = [
  { id: 'engines', name: 'Engines' }, { id: 'wings', name: 'Wings' }, { id: 'skin', name: 'Metal' },
  { id: 'deck', name: 'Cockpit' }, { id: 'hangar', name: 'Hangar' },
];
// cost is $ millions in its first year; it gets cheaper as everyone else learns how. risk: how unproven it is, 0 to 1.
export const TECH = [
  { id: 'jet1', branch: 'engines', name: 'J-30 jet', year: 1984, cost: 1.5, gives: ['engine:jet1'], risk: .5, what: 'Nearly twice the speed of a prop.', catch: 'Loud and thirsty, and gravel wrecks it.' },
  { id: 'q90', branch: 'engines', name: 'Q-90 quiet turboprop', year: 1991, cost: 1.5, gives: ['engine:q90'], risk: .3, what: 'Pulls 20% harder on a third less fuel.', catch: 'Too strong for a light frame.' },
  { id: 'fan2', branch: 'engines', name: 'F-50 big fan', year: 1992, cost: 4, needs: ['jet1'], gives: ['engine:fan2'], risk: .4, what: 'A jet that sips, and lets the neighbours sleep.', catch: 'Heavier, so it wants more wing.' },
  { id: 'fan3', branch: 'engines', name: 'F-70 wide fan', year: 2002, cost: 10, needs: ['fan2'], gives: ['engine:fan3'], risk: .4, what: 'Quieter and thriftier again.', catch: "So wide it needs tall legs. It won't go on just any old jet." },
  { id: 'gear4', branch: 'engines', name: 'G-90 geared fan', year: 2015, cost: 22, needs: ['fan3'], gives: ['engine:gear4'], risk: .8, what: 'The least fuel of any jet.', catch: 'The gearbox spends a lot of time in the shop.' },
  { id: 'hybrid', branch: 'engines', name: 'H-5 hybrid', year: 2021, cost: 14, needs: ['q90'], gives: ['engine:hybrid'], risk: .8, what: 'Short hops for next to nothing.', catch: "Batteries weigh as much empty as full. It can't go past 700 km." },

  { id: 'swept', branch: 'wings', name: 'Swept wing', year: 1983, cost: 1, gives: ['wing:swept'], risk: .3, what: 'Lets a jet go as fast as it wants to.', catch: 'Needs more runway, and twists at the root.' },
  { id: 'flaps', branch: 'wings', name: 'Big flaps', year: 1985, cost: .8, gives: ['flaps:1'], risk: .2, what: 'Lifts off a fifth sooner without a wider wing.', catch: 'More hinges to look after.' },
  { id: 'winglet', branch: 'wings', name: 'Winglets', year: 1989, cost: 1, gives: ['tip:winglet'], risk: .2, what: 'Farther on the same fuel. Bolts onto old planes too.', catch: 'Pulls harder on the wing, so the metal tires sooner.' },
  { id: 'slim', branch: 'wings', name: 'Long slim wing', year: 2011, cost: 16, needs: ['carbon'], gives: ['wing:slim', 'tip:raked'], risk: .6, what: 'Slides through the air on a quarter less fuel.', catch: 'Bends like a fishing rod, and only carbon can take it.' },

  { id: 'bonded', branch: 'skin', name: 'Bonded panels', year: 1982, cost: .8, gives: ['skin:bonded'], risk: .5, what: 'Glue for rivets. Lighter, and slower to tire.', catch: 'When it goes, it goes in a lot of places at once.' },
  { id: 'lithium', branch: 'skin', name: 'Lithium alloy', year: 1993, cost: 3, gives: ['skin:lithium'], risk: .4, what: 'A tenth lighter than aluminum.', catch: 'Once a crack starts, it runs.' },
  { id: 'carbon', branch: 'skin', name: 'Carbon', year: 2005, cost: 12, gives: ['skin:carbon'], risk: .7, what: 'A fifth lighter, and it hardly tires.', catch: "It hides its damage inside, and you can't bolt a brace to it." },

  { id: 'radar', branch: 'deck', name: 'Storm radar', year: 1981, cost: .5, gives: ['radar:1'], risk: .1, what: 'See the worst of a storm and go around it.', catch: 'Going around takes longer.' },
  { id: 'glass', branch: 'deck', name: 'Screens', year: 1986, cost: 1.2, gives: ['deck:glass'], risk: .2, what: 'Two pilots can do what took three.', catch: 'Pilots trained on dials have to learn it all again.' },
  { id: 'wire', branch: 'deck', name: 'Fly-by-wire', year: 1995, cost: 6, needs: ['glass'], gives: ['deck:wire'], risk: .6, what: 'A computer eases the wings through storms, so a light frame can be enough.', catch: 'Has to be built in from the start.' },
  { id: 'sensors', branch: 'deck', name: 'Crack sensors', year: 2009, cost: 6, needs: ['glass'], gives: ['sensors:1'], risk: .3, what: 'The plane tells you roughly where it hurts.', catch: 'One more thing to look after.' },

  { id: 'mid', branch: 'hangar', name: 'Bigger hall', year: 1983, cost: 3, seats: 110, what: 'Room to build planes up to 110 seats.', catch: 'Big planes need crowds.' },
  { id: 'big', branch: 'hangar', name: 'Long hall', year: 1991, cost: 9, needs: ['mid'], seats: 200, what: 'Up to 200 seats.', catch: 'Empty seats still burn fuel.' },
  { id: 'wide', branch: 'hangar', name: 'The big shed', year: 2000, cost: 28, needs: ['big'], seats: 320, what: 'Two aisles, up to 320 seats.', catch: 'Few places have the runway, or the people.' },
  { id: 'probe', branch: 'hangar', name: 'Crack probe', year: 1987, cost: .7, what: 'Finds cracks too small to see.', catch: "Can't see into carbon." },
  { id: 'shop', branch: 'hangar', name: 'Overhaul shop', year: 1988, cost: 1.5, what: 'New parts go on in half the time.', catch: 'Only worth it if you keep your planes.' },
  { id: 'line', branch: 'hangar', name: 'Production line', year: 1990, cost: 2, what: 'Three or more of one design cost 12% less each.', catch: 'Only worth it if you build a lot of them.' },
  { id: 'patch', branch: 'hangar', name: 'Bonded patch', year: 1995, cost: 2, what: 'A repair that holds as long as the metal around it. Works on carbon.', catch: 'Takes a clean shop and more time.' },
  { id: 'scan', branch: 'hangar', name: 'Sound scanner', year: 1999, cost: 3, needs: ['probe'], what: 'Hears damage inside carbon.', catch: "It finds things you'd have to fix." },
];
export const tech = id => TECH.find(t => t.id === id);
export const has = (S, id) => !!S.tech?.includes(id);
// Being first costs the most. The price slides to 40% over about twelve years.
export const techCost = (t, year) => Math.round(t.cost * Math.max(.4, .93 ** Math.max(0, year - t.year)) * 10) / 10;
export const risk = (t, year) => (t.risk || 0) * Math.max(0, 1 - Math.max(0, year - t.year) / 8);
// Where one stands: 'owned', 'ready', 'later' (not invented yet), 'needs' (something else first)
export const techState = (S, t) => has(S, t.id) ? 'owned' : S.year < t.year ? 'later' : (t.needs || []).some(n => !has(S, n)) ? 'needs' : 'ready';
export const newThisYear = S => TECH.filter(t => t.year === S.year && techState(S, t) === 'ready');
export function buyTech(S, id) {
  const t = tech(id), c = techCost(t, S.year);
  if (techState(S, t) !== 'ready' || S.cash < c) return false;
  S.cash -= c; (S.tech ??= []).push(id); return true;
}
// ---- what you may build ----
const FREE = { engine: ['piston', 't80'], wing: ['straight'], tip: ['plain', 'tank'], skin: ['alu'], deck: ['dials'], flaps: [0], radar: [0], sensors: [0] };
export function choices(S, slot) {
  const own = TECH.filter(t => has(S, t.id)).flatMap(t => t.gives || []).filter(g => g.startsWith(slot + ':')).map(g => g.slice(slot.length + 1));
  return [...FREE[slot], ...own.map(v => ['flaps', 'radar', 'sensors'].includes(slot) ? +v : v)];
}
// Why a design can't be built yet, or '' if it can
export function blocked(S, d) {
  for (const slot in FREE) if (!choices(S, slot).includes(d[slot] ?? BASIC[slot])) { const t = TECH.find(t => t.gives?.includes(`${slot}:${d[slot]}`)); return `You haven't bought ${t?.name || 'that'} yet.`; }
  const w = WINGS[d.wing ?? BASIC.wing]; if (w.needs?.skin && (d.skin ?? BASIC.skin) !== w.needs.skin) return 'That wing only works in carbon.';
  if (w.needs?.kind && ENGINES[d.engine ?? BASIC.engine].kind !== w.needs.kind) return 'A swept wing is for jets. Props never go fast enough to need one.';
  return '';
}
// How far each dial on the design screen goes. A bigger hall builds bigger planes.
const HALLS = { small: { seats: [10, 50, 1], span: [14, 34, .5], hp: [600, 2600, 50], fuel: [300, 3200, 50] }, mid: { seats: [10, 110, 1], span: [14, 40, .5], hp: [600, 9000, 100], fuel: [300, 11000, 100] }, big: { seats: [10, 200, 2], span: [14, 48, .5], hp: [600, 19000, 200], fuel: [300, 28000, 200] }, wide: { seats: [10, 320, 2], span: [14, 65, .5], hp: [600, 38000, 200], fuel: [300, 90000, 500] } };
export function limits(S, d) {
  const h = HALLS[['wide', 'big', 'mid'].find(id => has(S, id)) || 'small'], jet = d && ENGINES[d.engine]?.kind === 'fan';
  return { ...h, hp: jet && h === HALLS.small ? [600, 5500, 50] : h.hp, frame: [.6, 1.8, .05] };
}
// ---- putting new parts on an old plane ----
// A frame has room to grow, and every refit uses some up. Strong frames take several; light ones barely take one.
const USES = .12, BOLTS = { engine: 1, deck: .5, tip: .5, flaps: .8, radar: .2, sensors: .2 };
export const roomLeft = d => d.frame - (d.grown || 0) * USES;
export function refit(S, d, slot, to, price) {
  const from = d[slot] ?? BASIC[slot], part = SLOTS[slot][to], room = roomLeft(d), level = room >= 1.2 ? 2 : room >= .9 ? 1 : 0, no = why => ({ ok: false, why });
  if (from === to) return no('It already has that.');
  if (!(slot in BOLTS)) return no(slot === 'wing' ? 'A new wing means a new plane.' : 'New metal means a new plane.');
  if (slot === 'deck' && to === 'wire') return no('Fly-by-wire has to be built in from the start.');
  let hp = d.hp;
  if (slot === 'engine') {
    const a = ENGINES[from], b = part;
    if (a.kind !== b.kind) return no('Jets and props need different wings.');
    if (b.gen <= a.gen) return no("That's a step backwards.");
    if (b.legs && !a.legs && level < 2) return no("The fan would scrape the ground, and this frame can't take taller legs.");
    hp = Math.round(d.hp * [.86, .93, 1][level]);
  }
  const use = BOLTS[slot], cost = (slot === 'engine' ? hp * (d.count || 2) * part.price : 0) + ([.09, .05, .02][level] * use + .01) * price + .2 * use;
  return { ok: true, level, cost, out: [.6, .4, .2][level] * use * (has(S, 'shop') ? .5 : 1), d: { ...d, [slot]: to, hp, grown: (d.grown || 0) + use } };
}
// Everything worth offering for one plane right now
export const refits = (S, d, price) => Object.keys(BOLTS).flatMap(slot => choices(S, slot).filter(v => v && v !== (d[slot] ?? BASIC[slot])).map(to => ({ slot, to, name: SLOTS[slot][to].name, ...refit(S, d, slot, to, price) }))).filter(r => r.ok);

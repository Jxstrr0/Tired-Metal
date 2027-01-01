// Overhauling a plane you own: new metal, new parts, or both in one visit. You see the cost and the time away before you say yes.
// New metal is upkeep and new parts are extras, so each has a heading of its own and only the parts wear a price tag.
import * as sim from '../sim/index.js';
import * as sound from '../sound.js';
import { goToMap } from '../play/fleet.js';
import { save } from '../save.js';
import { redesign } from './bench.js';
import { showKnownCrack } from './cracks.js';
import { app } from '../state.js';
import { priceTag, wearBar } from '../ui/stripes.js';
import { onTap, sheet, show } from '../ui/sheet.js';
import { money, plural } from '../util.js';
import { months } from './plane.js';
import { hangarTime } from './season.js';
import { goBack, stopAt } from './trail.js';

const HOW = ['A tight squeeze', 'Fits with some bracing', 'Bolts right on'];
const ROOM = [
  'This frame is full, so new parts cost more to fit.',
  'There is a little room left in this frame, and every new part uses some up.',
  'There is plenty of room in this frame, and every new part uses some up.',
];

// The line under the Overhaul button on a plane's own screen: what it could have, or why there's nothing to do
export function overhaulWords(p) {
  const { game } = app,
    no = sim.whyNoMetal(game, p),
    parts = sim.refits(game, p.d).length,
    metal = `New metal for ${money(sim.overhaulBill(game, [p], { metal: true }).cost)}`;
  if (no) return parts ? `Newer parts fit it. ${no}` : `Nothing to do yet. ${no}`;
  return `${metal}${parts ? ', newer parts, or both' : ''}. You keep the plane.`;
}

// `back` is where to go once it's done. It gets a line about what was done.
// `all` starts with the parts going on every plane of this design, and `parts` is what's already picked.
export function showOverhaul(p, back, { all = false, parts = [] } = {}) {
  const sisters = app.game.planes.filter((q) => q !== p && q.mk === p.mk);
  choose({ p, sisters, back, all: all && sisters.length > 0, metal: false, parts });
}

// `o` is what's been picked so far
function choose(o) {
  const { game } = app,
    { p, sisters, back, all, metal, parts } = o,
    planes = all ? [p, ...sisters] : [p],
    bill = (picked, metal = o.metal) => sim.overhaulBill(game, planes, { metal, parts: picked }),
    total = bill(parts),
    no = sim.whyNoMetal(game, p),
    crack = sim.hasKnownCrack(p),
    short = total.cost > game.cash,
    // a newer part makes the plane worth more, so the bank may lend the rest. Metal alone is upkeep.
    { ok, lend } = short && parts.length ? sim.payForParts(game, total.cost) : { ok: !short, lend: 0 };
  // What a part adds to the bill, after the ones picked before it. Two of a kind can't go on together, so one takes the other's place.
  const offers = sim.refits(game, p.d).map((f) => {
    const i = parts.findIndex((x) => x.slot === f.slot && x.to === f.to),
      before = i < 0 ? parts.filter((x) => x.slot !== f.slot) : parts.slice(0, i),
      after = bill([...before, f]),
      fits = after.parts.find((x) => x.slot === f.slot);
    return { ...f, on: i >= 0, before, fits, cost: after.cost - bill(before).cost };
  });
  const part = (f, i) => {
    const about = sim.TECH.find((t) => t.gives?.includes(`${f.slot}:${f.to}`))?.what ?? '',
      power = f.slot === 'engine' && f.fits?.d.hp < p.d.hp ? ` Turned down to ${Math.round((f.fits.d.hp / p.d.hp) * 100)}% power.` : '';
    return `<button class="opt ${f.on ? 'on' : ''}" data-part="${i}" aria-pressed="${f.on}" ${f.fits ? '' : 'disabled'}>${f.fits ? priceTag(f.cost) : ''}${f.on ? '✓ ' : ''}${f.name}<small>${about} ${f.fits ? `${HOW[f.fits.level]}, about ${plural(Math.max(1, Math.round(f.fits.out * 52)), 'week')}.${power}` : 'No room for it with the others.'}</small></button>`;
  };
  const metalRow = crack
    ? `<button class="opt" id="crack">Look at the crack first<small>${sim.worry(game, p).words}</small></button>`
    : no
      ? `<p>${no}</p>`
      : `<button class="opt ${metal ? 'on' : ''}" id="metal" aria-pressed="${metal}">${metal ? '✓ ' : ''}New metal, ${money(bill([], true).cost)}<small>Goes where it's most worn, takes 3 months, and brings its upkeep down. Patching a crack when it comes costs less.</small></button>`;
  const cant = sim.wontFit(game, p.d);
  const notes = [
    hangarTime(sim.routeOf(p)),
    total.away &&
      `Your hangar is full this year, so another company does ${total.n === 1 ? 'it' : `${total.away} of them`} for half as much again.`,
    total.lost.length && `<b class="bad">It couldn't fly to ${total.lost.join(' or ')} after that.</b>`,
    lend && ok && `The bank would lend ${money(lend)} for it, at ${Math.round(sim.rate(game) * 100)}% a year.`,
  ].filter(Boolean);
  stopAt('haul', () => choose(o));
  const down = sheet.scrollTop,
    again = app.view === 'haul';
  show(
    'haul',
    `<h1>Overhaul ${sim.planeName(p)}</h1><p>It stays your plane${p.route && !total.lost.length ? ', and it goes back to the same route' : ''}. Pick what you want done.</p>${wearBar([p])}
    <h2 class="sub">Worn metal</h2>${metalRow}
    <h2 class="sub">New parts, if you like</h2>
    ${offers.length ? `<p>${ROOM[sim.roomLevel(p.d)]}</p>` : '<p>No newer part you own fits it. They come from the shop.</p>'}
    ${offers.length && sisters.length ? `<div class="tabs two"><button data-all="" class="${all ? '' : 'on'}" aria-pressed="${!all}">Just this one</button><button data-all="1" class="${all ? 'on' : ''}" aria-pressed="${all}">All ${sisters.length + 1} of this design</button></div>` : ''}
    ${offers.map(part).join('')}
    <h2 class="sub">What needs a new plane</h2>
    <p>A bigger body, new wings or a different metal can't be added later.${cant.length ? ` ${cant.map((c) => `<b>${c.name}:</b> ${c.why}`).join(' ')}` : ''}</p>
    <button class="opt" id="next">Draw a new version of it<small>This plane keeps flying while you do.</small></button>
    <div class="row pay">${notes.length ? `<p>${notes.join(' ')}</p>` : ''}<button class="go" id="do" ${total.n && ok ? '' : 'disabled'}>${total.n ? (lend && ok ? `Borrow ${money(lend)}` : total.n > 1 ? `Overhaul all ${total.n}` : 'Overhaul it') : 'Nothing picked'}<small>${total.n ? (!ok ? `${money(total.cost)}, and you have ${money(game.cash)}` : `${money(total.cost)}, away ${months(total.out)}`) : 'Cost and time show here'}</small></button><button id="back">Back</button></div>`,
  );
  if (again) sheet.scrollTop = down;
  onTap('#metal', () => choose({ ...o, metal: !metal }));
  onTap('[data-all]', (b) => choose({ ...o, all: !!b.dataset.all }));
  onTap('[data-part]', (b) => {
    const { slot, to, on, before } = offers[+b.dataset.part];
    choose({ ...o, parts: on ? parts.filter((x) => x.slot !== slot) : [...before, { slot, to }] });
  });
  onTap('#crack', () => showKnownCrack(p, undefined, () => choose(o)));
  onTap('#next', () => redesign('', null, p.route, p.d));
  onTap('#do', () => {
    if (lend) sim.borrow(game, lend + 1e-6, Infinity); // a hair more, so rounding can't leave it short
    if (!sim.overhaul(game, planes, { metal, parts })) return;
    sound.good();
    save();
    goToMap();
    back(`${total.n > 1 ? `${total.n} planes are` : `${sim.planeName(p)} is`} in the hangar.`);
  });
  onTap('#back', goBack);
}

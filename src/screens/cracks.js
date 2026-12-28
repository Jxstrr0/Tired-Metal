// A crack has been found: the plane in the hangar with the damage up close, and what to do about it.
// Owned by the metal fatigue work.
import * as sim from '../sim/index.js';
import * as sound from '../sound.js';
import { save } from '../save.js';
import { goToHangar, hangar, leanIn, leaveHangar, showMarks } from '../play/hangar.js';
import { showAirline } from './airline.js';
import { redesign } from './bench.js';
import { bindFixes, findFixes, fixButtons } from './lesson.js';
import { app } from '../state.js';
import { onTap, show } from '../ui/sheet.js';
import { money, plural, yearsText } from '../util.js';

const crackLength = (mm) => (mm < 10 ? `${Math.round(mm)} mm` : `${Math.round(mm / 10)} cm`);
const cheap = (v) => (v < 0.095 ? `$${v.toFixed(2)}M` : money(v)); // a drilled hole costs less than $0.1M

// How long a crack has, in words. Never a promise, because the weather decides.
export function timeLeft(p, id) {
  const r = sim.routeOf(p);
  if (!r) return "It's parked, so it isn't getting any worse.";
  const [bad, kind] = sim.yearsFor(app.game, p, id);
  if (bad < 1) return kind < 2 ? 'It could give out any time now.' : 'One bad storm could finish it.';
  if (bad >= 12) return 'It should hold for a long time yet.';
  return `It should hold ${bad === kind ? 'about' : 'at least'} ${plural(Math.floor(bad), 'more year')}.`;
}

const lifeText = (y) => (y >= 20 ? 'more than 20 years' : yearsText(y));
// Did the design do this, or is the metal just old? One line each.
const life = (p, id) => (sim.routeOf(p) ? sim.jointLasts(p.d, sim.routeOf(p), id) : 0);
const blame = (p, id) => (life(p, id) < 20 ? sim.because(p.d, sim.routeOf(p), id) : '');
function moral(p, id) {
  const years = life(p, id);
  if (!years) return '';
  return years < 20
    ? `This design cracks here after ${lifeText(years)}.`
    : "The design isn't to blame. This metal is just old.";
}
// Versions of this plane that wouldn't crack there, as buttons, or '' if there aren't any.
export function betterVersions(p, id, r = sim.routeOf(p)) {
  if (!r) return { list: [], html: '' };
  const d = { ...p.d, brace: 0, grown: 0 },
    list = findFixes(d, r, id, sim.cured(d, r, id)).slice(0, 2);
  for (const f of list) f.gain = `lasts ${lifeText(sim.jointLasts(f.d, r, id))}`;
  return { list, html: list.length ? `<h2 class="or">Or build a version that wouldn't</h2>${fixButtons(list)}` : '' };
}
export const bindVersions = (p, list, before, later) =>
  bindFixes(
    list,
    () => {
      before?.();
      if (p.route) app.route = p.route; // the place that broke it is the one to design for
      app.game.home = p.d.fam ?? null;
    },
    later,
  );

const shopTime = (out) =>
  out < 0.02 ? 'Back by morning' : out < 0.12 ? 'A month in the hangar' : 'Three months in the hangar';
const notes = (t, far) => ({
  drill: `Stops it growing for about ${sim.HOLD_YEARS} years.${far ? ' It is long enough that a bad storm could still finish it.' : ''}`,
  patch: t.glue ? 'As strong as before.' : 'Strong, but it tires sooner.',
  rebuild: 'Stronger than new.',
});

// `planes` are of one design and all cracked at the same joint. The longest crack is the one you see, unless you're
// already in the hangar with one of them. `then` is where to go afterwards.
let then;
export function showCracks(id, planes, next = back) {
  then = next;
  const here = (p) => (p === hangar.p ? 1000 : sim.metal(p)[id].crack),
    sorted = [...planes].sort((a, b) => here(b) - here(a)),
    p = sorted[0],
    g = sim.metal(p)[id];
  if (hangar.p === p) showMarks();
  else goToHangar(p, g.spot);
  hangar.onTap = null;
  leanIn(g.spot, 0.5); // the sheet covers most of the screen, so get close
  choose(id, sorted, true);
}

// The crack you know about on this plane, with any others of its design that have one in the same place
export function showKnownCrack(p, id = sim.worry(app.game, p).id, next) {
  const known = (q, id) => sim.metal(q)[id].crack && sim.metal(q)[id].found;
  id ??= sim.IDS.find((id) => known(p, id));
  showCracks(id, [p, ...app.game.planes.filter((q) => q !== p && q.mk === p.mk && known(q, id))], next);
}

function choose(id, planes, all) {
  const [p] = planes,
    g = sim.metal(p)[id],
    t = sim.ageing(app.game, p.d),
    group = all ? planes : [p],
    jobs = sim.repairs(app.game, group, id, t),
    // would it break even without growing?
    far = p.route && sim.drilledYears(app.game, p, id) < sim.HOLD_YEARS,
    note = notes(t, far),
    others = planes.length - 1,
    sisters =
      others === 1 ? 'Another plane of this design has one too.' : `${others} more of this design have one too.`,
    purse = app.game.cash + sim.credit(app.game), // the most you can pay, borrowing included
    dear = (j) => j.cost > purse + 0.005,
    full = jobs.some((j) => j.away) ? 'Your hangar is short of room, so another company does it for more.' : '';
  show(
    'crack',
    `<h1>${crackLength(g.crack)} crack at the ${sim.placeName(g.spot)}</h1>
    <p><b>${sim.planeName(p)}${p.route ? ` at ${sim.routeOf(p).name}` : ''}.</b> ${timeLeft(p, id)} ${blame(p, id)}</p>
    ${others ? `<p><b class="bad">${sisters}</b> ${full}</p><div class="tabs"><button data-all="1" class="${all ? 'on' : ''}">Fix all ${planes.length}</button><button data-all="" class="${all ? '' : 'on'}">Just this one</button></div>` : full && `<p>${full}</p>`}
    ${jobs.map((j) => `<button class="opt" data-how="${j.how}" ${dear(j) ? 'disabled' : ''}>${j.name}, ${cheap(j.cost)}<small>${shopTime(j.out)}. ${note[j.how]}${dear(j) ? " You can't pay for it, even with the bank's help." : ''}</small></button>`).join('')}
    <p style="margin:10px 0 0">${moral(p, id)}</p>
    <div class="row"><button id="fly">Keep flying</button><button class="go" id="bench">Redesign it</button></div>`,
  );
  onTap('[data-all]', (b) => choose(id, planes, !!b.dataset.all));
  onTap('[data-how]', (b) => {
    sim.mend(app.game, group, id, b.dataset.how, t);
    save();
    sound.good();
    showMarks();
    mended(b.dataset.how);
  });
  onTap('#fly', () => then());
  onTap('#bench', () => showVersions(id, planes, all));
}

// The planes you have can be mended. This is about the next ones.
function showVersions(id, planes, all) {
  const [p] = planes,
    { list } = betterVersions(p, id),
    why = `${blame(p, id)} ${moral(p, id)}`;
  show(
    'versions',
    `<h1>Build one that won't crack there</h1><p>${why} ${list.length ? '' : 'No single change fixes that.'}</p>
    ${fixButtons(list)}<button class="opt" id="self">Change it myself</button>
    <button class="wide" id="back">Back to the crack</button>`,
  );
  bindVersions(p, list, leaveHangar);
  onTap('#self', () => {
    leaveHangar();
    redesign(why, null, p.route, p.d); // this plane, not the newest one
  });
  onTap('#back', () => choose(id, planes, all));
}

// A look at the finished repair before you go back.
function mended(how) {
  const words = {
    drill: ['Drilled, for now', 'A round hole stops a sharp crack. It will find a way around in a couple of years.'],
    patch: ['Patched', 'The patch stays on the plane, so you can see what it has been through.'],
    rebuild: ['Rebuilt', 'New metal in that joint, and more of it than before.'],
  }[how];
  show(
    'mended',
    `<h1>${words[0]}</h1><p>${words[1]}</p><button class="go wide" id="ok">${then === back ? 'Back to the airline' : 'Carry on'}</button>`,
  );
  onTap('#ok', () => then());
}

function back() {
  leaveHangar();
  app.mode = ''; // so the airline screen brings the map back
  showAirline();
}

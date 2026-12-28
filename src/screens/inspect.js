// Looking a plane over yourself. Walk around it, tap to lean in, then use your eyes and your knuckles.
// You only get a few close looks, so it pays to remember where you pushed the design hardest.
// Owned by the metal fatigue work.
import * as sim from '../sim/index.js';
import * as sound from '../sound.js';
import {
  goToHangar,
  hangar,
  leanInAt,
  leaveHangar,
  nearestSpot,
  ripple,
  showMarks,
  soonDo,
  stepBack,
} from '../play/hangar.js';
import { save } from '../save.js';
import { showAirline } from './airline.js';
import { showCracks } from './cracks.js';
import { app, lens } from '../state.js';
import { onTap, say, sheet, show } from '../ui/sheet.js';
import { money, plural } from '../util.js';
import { axes } from '../view/cracks.js';

const LOOKS = 4; // close looks in one inspection. A frame that opens up gives you more.
let p, // the plane
  t, // how its metal ages, and what your tools can see
  looks, // close looks left
  seen, // names of the places you've checked
  hits, // cracks found this time
  crewLooked; // you paid the mechanics to do it

// Something feels wrong. The crew says what, and you decide whether to go and look.
export function showComplaint(plane) {
  const [felt] = sim.complaints(app.game, plane);
  show(
    'complaint',
    `<h1>${sim.planeName(plane)} at ${sim.routeOf(plane).name}</h1>
    <p>${sim.complaintOf(plane.d, felt)} Nobody knows why yet.</p>
    <div class="row"><button id="fly">Keep flying</button><button class="go" id="look">Look it over</button></div>`,
  );
  onTap('#fly', showAirline);
  onTap('#look', () => showInspect(plane));
}

// `next` is where to go when you're done.
let next;
export function showInspect(plane, then = home) {
  next = then;
  app.asking = true; // nothing else until you've finished looking
  const game = app.game;
  p = plane;
  t = sim.ageing(game, p.d);
  looks = LOOKS + t.look;
  seen = new Set();
  hits = 0;
  crewLooked = false;
  lens.orbit = 2.3;
  lens.tilt = 0.3;
  goToHangar(p);
  hangar.scuffs = scratches();
  showMarks();
  walk();
}

// Harmless scratches on a few healthy places, different every year
function scratches() {
  const hurt = Object.values(sim.metal(p))
    .filter((g) => g.crack || g.patched || g.strong)
    .map((g) => g.spot);
  return hangar.spots
    .map((s) => s.id)
    .filter((id, i) => !hurt.includes(id) && (i * 7 + p.id * 5 + app.game.year) % 4 === 0);
}

// What you built, in a few words. It's the best clue there is.
const BUILT = {
  frame: [0.9, 1.2, 'a light frame', 'a strong frame'],
  span: [20, 25, 'short wings', 'long wings'],
  hp: [0, 1500, '', 'big engines'],
  fuel: [0, 1800, '', 'a lot of fuel'],
  seats: [0, 32, '', 'a packed cabin'],
};
const list = (words) => words.join(', ').replace(/, ([^,]*)$/, ' and $1');
function recap(d) {
  const store = sim.storeOf(d);
  const said = Object.entries(BUILT)
    .map(([part, [low, high, less, more]]) => (part === 'fuel' && store ? store.built : d[part] < low ? less : d[part] >= high ? more : ''))
    .filter(Boolean);
  return said.length ? `You built it with ${list(said)}.` : 'You built it with nothing pushed too far.';
}

// Walking around the plane
function walk() {
  say('');
  if (looks < 1) return finish();
  stepBack();
  hangar.onTap = leanIn;
  const [felt] = sim.complaints(app.game, p),
    price = sim.lookCost(p);
  show(
    'inspect',
    `<h1>Look it over</h1><p>${recap(p.d)} ${felt ? sim.complaintOf(p.d, felt) : 'The crew has no complaints.'}</p>
    <p>Drag to walk around it. Tap the plane to lean in. <b class="note">${plural(looks, 'close look')} left.</b></p>
    <button class="opt" id="crew" ${app.game.cash < price ? 'disabled' : ''}>Pay the mechanics, ${money(price)}<small>Dear, and they only find cracks they can see.</small></button>
    <button class="wide" id="done">Done looking</button>`,
  );
  onTap('#done', finish);
  onTap('#crew', () => {
    if (crewLooked) return; // paid already: the screen stays up for a moment after they find something
    crewLooked = true;
    sim.spend(app.game, sim.FIXING, price);
    begin();
    theyLook();
  });
}
// The first close look uses up the inspection before this flight.
function begin() {
  if (p.looked === sim.when(app.game)) return;
  p.looked = sim.when(app.game);
  save();
}

function leanIn(hit) {
  begin();
  looks--;
  const spot = leanInAt(hit);
  if (spot) seen.add(sim.placeName(spot.id));
  hangar.onTap = knock;
  sound.tick();
  show(
    'lean',
    `<h2>${spot ? spot.name : 'Plain skin'}</h2>
    <p>Drag to look around. Tap the metal to knock on it.</p>
    <button class="wide" id="back">Step back${looks ? `, ${plural(looks, 'look')} left` : ''}</button>`,
  );
  onTap('#back', walk);
}

function knock(hit) {
  const m = sim.metal(p),
    near = nearestSpot(hit.point);
  const id = sim.IDS.find((id) => {
    const spot = hangar.spots.find((s) => s.id === m[id].spot);
    return spot && !m[id].found && sim.crackShows(m[id], t) && axes(spot).at.distanceTo(hit.point) < spot.size * 0.8;
  });
  ripple(hit.point, !!id);
  sound.knock(!!id);
  if (!id) {
    const scratch = near && hangar.scuffs.includes(near.spot.id) && near.gap < near.spot.size * 0.8;
    return say('Ring', scratch ? 'Just a scratch' : 'Sounds solid');
  }
  say('Thud', sim.crackShows(m[id], t) === 'hear' ? 'That sounded hollow' : "That's a crack");
  hangar.onTap = null;
  found([id]);
}

// Your mechanics check the same place on every plane of the design, then you choose what to do about each crack.
function found(ids) {
  const cards = ids.map((id) => [id, [p, ...sim.markFound(app.game, p, id)]]);
  hits += ids.length;
  save(); // a find stays found
  for (const b of sheet.querySelectorAll('button')) b.disabled = true; // until the card about it comes
  showMarks();
  const more = () => {
    say('');
    const card = cards.shift();
    if (!card) return walk();
    sim.asked(app.game, card[1], card[0]);
    showCracks(...card, more);
  };
  soonDo(0.9, more);
}

function theyLook() {
  const ids = sim.mechanicsSee(app.game, p);
  looks = 0;
  hangar.onTap = null;
  ids.length ? found(ids) : finish();
}

function finish() {
  hangar.onTap = null;
  stepBack();
  say('');
  const places = [...seen],
    where = crewLooked
      ? 'The mechanics went over the whole plane. A crack too small to see could still be in there.'
      : `${places.length ? `You checked the ${list(places)}. ` : ''}If something is hiding anywhere else, it will keep growing.`;
  show(
    'looked',
    `<h1>${hits ? "That's it for this one" : 'Nothing found'}</h1>
    <p>${where}</p>
    <button class="go wide" id="ok">Send it back out</button>`,
  );
  onTap('#ok', () => next());
}
function home() {
  leaveHangar();
  app.mode = '';
  showAirline();
}

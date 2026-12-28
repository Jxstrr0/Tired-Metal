// Selling your designs to other airlines: what they're looking for, how long you dare to promise, and what happens
// when the metal gives out before that.
import * as sim from '../sim/index.js';
import * as sound from '../sound.js';
import { goToMap, showPlaces } from '../play/fleet.js';
import { goToHangar, leanIn, leaveHangar } from '../play/hangar.js';
import { save } from '../save.js';
import { showAirline } from './airline.js';
import { redesign } from './bench.js';
import { payFor } from './end.js';
import { showFactory } from './factory.js';
import { goBack, stopAt } from './trail.js';
import { app } from '../state.js';
import { onTap, show } from '../ui/sheet.js';
import { money, plural, whole } from '../util.js';

export function showOrder(id) {
  const { game } = app,
    o = game.orders.find((o) => o.id === id);
  if (!o) return showFactory();
  const r = sim.place(o.place),
    who = sim.rivalOf(o),
    room = sim.showroom(game).map((p) => ({ p, ...sim.answers(o, p.d) })),
    good = room.filter((x) => x.ok).slice(0, 3),
    fail = room[0];
  stopAt('order', () => showOrder(id));
  if (app.mode !== 'map') goToMap();
  showPlaces(o.place);
  show(
    'order',
    `<h1>${who.name} wants ${plural(o.n, 'plane')}</h1><p>${who.what} These are for ${r.name}${flying(o.place) ? ', where you fly too' : ''}.</p>
    <p class="ask">${upper(sim.askWords(o))}</p>
    ${good.map(({ p }, i) => `<button class="opt ${i ? '' : 'go'}" data-p="${p.id}">Show them ${sim.planeName(p)}<small>They'd pay you ${money(sim.promiseFee(o, p.d, sim.PROMISES[0]))} or more, and build their own.</small></button>`).join('')}
    ${good.length ? '' : `<p class="lead">${fail ? `Your ${sim.planeName(fail.p)} won't do: ${fail.why}. ` : ''}They want to see one flying before they buy.</p>`}
    <button class="opt" id="des">Design one for them<small>They'll wait until the end of ${o.until - 1}. Opens the bench at ${r.name}.</small></button>
    <div class="row way"><button id="back">Decide later</button><button id="no">Turn them down</button></div>`,
  );
  onTap('[data-p]', (b) =>
    showPromise(
      o,
      game.planes.find((p) => p.id === +b.dataset.p),
    ),
  );
  onTap('#des', () => {
    redesign(`${who.name} wants: ${sim.askWords(o)}.`, sim.orderBrief(o));
  });
  onTap('#no', () => {
    game.orders = game.orders.filter((x) => x !== o);
    showFactory();
  });
  onTap('#back', goBack);
  save();
}
const upper = (s) => s[0].toUpperCase() + s.slice(1);
const flying = (id) => app.game.planes.some((p) => p.route === id);

// The part that makes you think: a longer promise pays more, and you may be wrong about your own metal.
function showPromise(o, p) {
  const { game } = app,
    r = sim.place(o.place),
    who = sim.rivalOf(o),
    [low, high] = sim.theirYears(game, o, p.d),
    bill = sim.troubleBill({ d: p.d, n: o.n });
  const risk = (years) =>
    years <= low ? 'Safe, as far as you know.' : years <= high ? 'It could go either way.' : "It won't last that long.";
  show(
    'promise',
    `<h1>How long will ${sim.designName(p)} last?</h1>
    <p>Flown their way at ${r.name}, the metal should crack in ${range(low, high)}. If that's sooner than you promise, putting it right costs ${money(bill)}.</p>
    ${sim.PROMISES.map((x, i) => `<button class="opt" data-i="${i}">Promise ${x.years} years, ${money(sim.promiseFee(o, p.d, x))}<small>${risk(x.years)}</small></button>`).join('')}
    ${flying(o.place) ? `<p class="lead">You fly to ${r.name} too. With your own design, ${who.name} would take about ${sim.inTen(theirShare(o, p))} people there.</p>` : ''}
    <div class="row way"><button id="back">Back</button></div>`,
  );
  onTap('[data-i]', (b) => {
    const promise = sim.PROMISES[b.dataset.i],
      fee = sim.sellTo(game, o, p, promise);
    sound.coin();
    goToMap(); // so their planes show up on the map
    showPlaces(o.place);
    show(
      'sold',
      `<h1>Sold, for ${money(fee)}</h1><p>${who.name} is building ${o.n} of your ${sim.designName(p)}. If the metal holds until ${game.year + promise.years}, people will hear about it.</p><button class="go wide" id="ok">Back to the factory</button>`,
    );
    onTap('#ok', showFactory);
    save();
  });
  onTap('#back', () => showOrder(o.id));
}
const range = (low, high) => {
  const [a, b] = [low, high].map((y) => Math.max(1, Math.round(y)));
  return a > 25
    ? 'more than 25 years'
    : a === b
      ? `about ${plural(a, 'year')}`
      : `${a} to ${b > 25 ? 'more than 25' : b} years`;
};
// What they'd take from you there, flying your design
function theirShare(o, p) {
  const { game } = app,
    [line] = sim.forecast(game, game.year, [sim.place(o.place)]);
  return sim.contest(game, line, sim.bought(game, o, p.d)).share;
}

// It cracked before the promise was up. You see it in their colours, in your own hangar.
export function showTrouble(x) {
  const { game } = app,
    who = sim.rivalOf(x),
    p = sim.soldPlane(x),
    joint = sim.jointOf(x.d, x.trouble),
    bill = sim.troubleBill(x),
    mine = game.planes.filter((q) => q.mk === x.mk).length,
    purse = game.cash + sim.credit(game), // the bank lends for this too
    loan = (share) => (bill * share > game.cash + 0.005 ? ' The bank lends what you lack.' : ''),
    names = `Mk\u00a0${x.mk}`;
  sim.metal(p)[x.trouble].found = true;
  goToHangar(p, sim.metal(p)[x.trouble].spot);
  leanIn(sim.metal(p)[x.trouble].spot, 0.6);
  show(
    'trouble',
    `<h1>${who.name}'s ${names}s are cracking</h1><p>All ${x.n} at the ${joint.name}, after ${plural(Math.max(1, game.year - x.sold), 'year')}. You promised ${x.until - x.sold}. ${joint.why}</p>
    ${mine ? `<p><b>Yours are built the same way.</b> Your mechanics know where to look now.</p>` : ''}
    <button class="opt" data-how="all" ${purse < bill ? 'disabled' : ''}>Put them right, ${money(bill)}<small>You keep your word, and they'll buy from you again.${loan(1)}</small></button>
    <button class="opt" data-how="half" ${purse < bill / 2 ? 'disabled' : ''}>Split the bill, ${money(bill / 2)}<small>They won't be happy, and a few passengers will hear about it.${loan(0.5)}</small></button>
    <button class="opt" data-how="none">Say it's their problem<small>Free. It makes the papers, and ${whole((1 - sim.ANSWERS.none.name) * 100)}% fewer people want to fly with you.</small></button>`,
  );
  onTap('[data-how]', (b) =>
    payFor(
      (g) => {
        sim.answerFor(g, sim.troubled(g), b.dataset.how);
        sim.overdraft(g);
      },
      () => {
        sound.tick();
        leaveHangar();
        app.mode = ''; // so the airline screen brings the map back
        save();
        showAirline();
      },
      () => showTrouble(x),
    ),
  );
}

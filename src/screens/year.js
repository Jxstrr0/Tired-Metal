// Watching a flight, half a year long, with its storms. After the spring one you're back at the airline, and after the fall one
// there's a report on the whole year.
import * as sim from '../sim/index.js';
import * as sound from '../sound.js';
import { clearBits } from '../play/effects.js';
import { fleet, FLIGHT_TIME, goToMap, placeFleet } from '../play/fleet.js';
import { setPlane, strip } from '../play/stage.js';
import { save } from '../save.js';
import { showAirline, signed } from './airline.js';
import { redesign } from './bench.js';
import { betterVersions, bindVersions } from './cracks.js';
import { bindFixes, findFixes, fixButtons } from './lesson.js';
import { rankReport } from './ranks.js';
import { runStrip, showRun } from './run.js';
import { cutEngine } from '../play/flight.js';
import { airborne } from '../play/physics/air.js';
import { howItRan } from '../play/smooth.js';
import { track } from '../site/analytics.js';
import { whatChanged } from './why.js';
import { app, lens } from '../state.js';
import * as THREE from 'three';
import { pullBar, shareBar, side, stripe } from '../ui/stripes.js';
import { icon } from '../ui/icons.js';
import { $, hud, onTap, paintHud, say, sheet, show, tags, turnTo } from '../ui/sheet.js';
import { clamp, money, tiny, whole } from '../util.js';

const FAST = 3; // how much quicker a flight goes with the button at the top on
const SKIPPING = 2.5; // and how much quicker each one goes when you skip ahead

const SEASONS = { spring: ['Winter', 'Spring'], fall: ['Summer', 'Fall'] };

// `run` is a run of quiet seasons, flown one after another until something matters (sim/matters.js)
export function startFlight(run = null) {
  sheet.innerHTML = '';
  app.run = run;
  app.mode = 'year';
  app.view = 'year';
  app.clock = 0;
  app.report = null;
  picked = null;
  app.flight.cash = app.game.cash;
  app.flight.run = sim.expected(app.game, sim.FLIGHT); // what the cash counter climbs by
  app.flight.seasons = SEASONS[sim.flightName(app.game)];
  app.flight.fall = sim.isFall(app.game);
  fleet.forEach((f) => (f.tr = null));
  paintHud();
  if (run) runStrip(run);
}

export function yearTick(dt) {
  if (app.fast) dt *= FAST;
  if (app.run) dt *= SKIPPING;
  app.clock += dt;
  placeFleet(dt, true);
  const k = clamp(app.clock / FLIGHT_TIME, 0, 1),
    season = $('#season');
  turnTo('cash', money(app.flight.cash + app.flight.run * k));
  turnTo('when', `${app.report?.year ?? app.game.year}`);
  if (season) season.textContent = app.flight.seasons[k < 0.5 ? 0 : 1];
  if (k > 0.55 && !app.report) {
    app.report = sim.fly(app.game);
    const bad = app.report.ev[0],
      w = app.game.planes
        .filter((p) => p.route != null && p.worst)
        .sort((a, b) => b.worst / sim.stats(b.d).limit - a.worst / sim.stats(a.d).limit)[0];
    if (bad && !IN_THE_AIR.includes(bad.joint)) return showBroken(bad);
    if (bad || (!app.stormSeen && w && !app.run)) {
      app.stormSeen = true;
      startStorm(bad || { p: w, r: sim.routeOf(w), hit: w.worst, limit: sim.stats(w.d).limit, type: 'held' });
      return;
    }
  }
  if (k > 0.8 && app.report) {
    const down = app.report.quits.find((q) => q.down && !q.shown);
    if (down) return startQuit(down);
  }
  if (k >= 1) landed();
}

// Everyone's home. Halfway through a year that means straight back to the airline, so a quiet spring is one tap.
function landed() {
  if (app.run) return nextOrStop();
  if (!sim.isFall(app.game)) return showReport();
  settle();
  showAirline();
}
// On a run: the next flight takes off by itself, unless there's a reason to stop
function nextOrStop() {
  const { game, run } = app,
    stop = sim.timeToStop(game, run, app.report);
  if (!stop && !run.halt && !over()) {
    save();
    return startFlight(run);
  }
  app.run = null;
  settle();
  showRun(run);
}
function settle() {
  if (app.mode !== 'map') app.mode = 'map';
  say('');
  sound.engine(0);
}

// Past a result card: an engine that brought down another plane on the same flight gets its scene, then everyone's home.
function onward() {
  const down = app.report.quits.find((q) => q.down && !q.shown);
  if (down) return startQuit(down);
  const next = picked;
  picked = null;
  if (next && sim.isFall(app.game)) return next.change(); // after the spring flight, straight to the drawing board
  if (app.mode !== 'map') goToMap();
  if (next) return showReport(next); // after the fall one the year's report comes first, and the new version waits on its button
  landed();
}
// A new version picked on a result card, as { words, change }. It waits until everything on this flight has been shown.
let picked = null;
function versionLater(change, fix) {
  picked = { words: fix.title, change };
  onward();
}
const over = () => app.game.year > sim.lastYear(app.game); // after the last flight there's nothing left to build

// The line on the airline screen between the two flights: how the year is going, and anything you didn't see happen
export function halfway() {
  const { game, report } = app;
  if (!sim.isFall(game)) return '';
  const made = Object.values(game.spring.lines).reduce((a, v) => a + v, 0),
    limped = report?.year === game.year && report.quits.find((q) => !q.down);
  return `<p class="lead">Halfway through ${game.year}, you've ${made >= 0 ? 'made' : 'lost'} ${money(Math.abs(made))}. ${limped ? flewHome(limped) : ''}</p>`;
}
const flewHome = (q) => `An engine quit on ${sim.planeName(q.p)}, on the way to ${q.r.name}. The plane flew home on what was left, just as you designed it.`;

// Joints whose failure you see happen, in the storm. The others are told in words.
const IN_THE_AIR = ['wing', 'engine', 'tank'];

function showBroken(e) {
  const { list, html } = over() ? { list: [], html: '' } : betterVersions(e.p, e.joint, e.r);
  sound.crash();
  show(
    'stormdone',
    `<h1>${sim.jointOf(e.p.d, e.joint).breaks}</h1><p>${brokenText(e)}${alsoBroke(e)}</p><button class="go wide" id="ok">Keep going</button>${html}`,
    'map',
  );
  onTap('#ok', onward);
  bindVersions(e.p, list, undefined, versionLater);
}
const brokenText = (e) =>
  `A crack nobody fixed gave out on ${sim.planeName(e.p)} at ${e.r.name}. Everyone walked away. The repair costs ${money(e.bill)}, and fewer people want to fly with you.`;
// Only one breakage gets the scene, so name any others
const alsoBroke = (e) =>
  app.report.ev
    .filter((x) => x !== e)
    .map((x) => ` ${sim.planeName(x.p)} at ${x.r.name} was broken too, for ${money(x.bill)}.`)
    .join('');
// All that a flight keeps from the one before: the money you had, for the counter at the top, and what time of year it is
const counter = () => ({ cash: app.flight.cash, run: app.flight.run, seasons: app.flight.seasons, fall: app.flight.fall });

// An engine quit, and the other one couldn't hold it up.
function startQuit(e) {
  e.shown = true;
  tags.innerHTML = '';
  clearBits();
  strip.set(e.r);
  strip.weather(false);
  setPlane(e.p.d, e.p.mk, e.p.tired);
  app.plane.gearUp(0);
  app.flight = {
    ...counter(),
    ...{ d: e.p.d, r: e.r, s: sim.stats(e.p.d), ev: e, service: true },
    ...{ head: 0.4, bank: 0, pos: new THREE.Vector3(-300, 90, -200) },
  };
  airborne(app.flight);
  cutEngine();
  lens.snap = true;
  hud.innerHTML = '';
}

export function showQuitResult() {
  const e = app.flight.ev,
    d = e.p.d,
    list = over() ? [] : findFixes(d, e.r, 'engine');
  say('');
  show(
    'quit',
    `<h1>An engine quit on the way to ${e.r.name}</h1><p>The other one couldn't hold ${sim.planeName(e.p)} up. They put it down in a field and everyone walked away. ${sim.why(d, 'engine', e.r)} The repair costs ${money(e.bill)}, and fewer people want to fly with you.</p><button class="go wide" id="ok">Keep going</button>${list.length ? `<h2 class="or">Or build a version that wouldn't</h2>${fixButtons(list.slice(0, 2))}` : ''}`,
    'over',
  );
  onTap('#ok', onward);
  bindFixes(
    list,
    () => {
      app.game.home = d.fam ?? null;
      app.route = e.r.id;
    },
    versionLater,
  );
}

export function startStorm(e) {
  const d = { ...e.p.d };
  if (e.type !== 'held') d.brace = 0;
  tags.innerHTML = '';
  clearBits();
  strip.set(e.r);
  setPlane(d, e.p.mk, e.type === 'held' ? e.p.tired : 1);
  strip.weather(true);
  app.plane.gearUp(0);
  app.flight = {
    ...counter(),
    d,
    r: e.r,
    s: sim.stats(d),
    limit: e.limit,
    peak: e.hit,
    fail: e.type !== 'held',
    ev: e,
    head: 0.4,
    bank: 0,
    pos: new THREE.Vector3(-400, 160, -300),
  };
  airborne(app.flight);
  app.clock = 0;
  lens.snap = true;
  sound.thunder();
  const top = (app.flight.top = Math.max(5, e.hit * 1.1, e.limit * 1.1));
  const held = e.type === 'held';
  show(
    'storm',
    `<h2>Storm over ${e.r.name}</h2>${pullBar({ top, red: held && e.limit }, held ? '<span></span><span class="bad">Wings break in the red</span>' : '')}`,
    'storm',
  );
  hud.innerHTML = '';
}

export function showStormResult() {
  const e = app.flight.ev,
    H = {
      held: [
        `It held ${e.hit.toFixed(1)}\u00a0g`,
        `The wings are good for ${e.limit.toFixed(1)}. Everyone clapped when it landed.`,
      ],
      torn: [
        `The storm hit ${e.hit.toFixed(1)}\u00a0g`,
        `The wings were only good for ${e.limit.toFixed(1)}. The crew got it down and everyone walked away. The repair costs ${money(e.bill || 0)}, with braces added.`,
      ],
      failed: [sim.jointOf(e.p.d, e.joint || 'wing').breaks, brokenText(e)],
    }[e.type],
    { list, html } = e.type === 'failed' && !over() ? betterVersions(e.p, e.joint, e.r) : { list: [], html: '' };
  say('');
  show('stormdone', `<h1>${H[0]}</h1><p>${H[1]}${alsoBroke(e)}</p><button class="go wide" id="ok">Keep going</button>${html}`, 'over');
  bindVersions(e.p, list, undefined, versionLater);
  onTap('#ok', onward);
}

// `next`: a new version picked on the flight's result card, as { words, change }
export function showReport(next) {
  settle();
  const r = app.report,
    y = r.year,
    tips = [];
  const left = r.routes
      .map((x) => ({ r: x.r, n: x.want - x.carried, x }))
      .filter((x) => x.x.planes.length && x.n > 15)
      .sort((a, b) => b.n - a.n)[0],
    empty = r.routes
      .flatMap((x) => x.planes.map(([p, q]) => ({ x, f: q.carried / q.room })))
      .filter((a) => a.f < 0.55)
      .sort((a, b) => a.f - b.f)[0],
    un = r.routes.find((x) => !x.planes.length),
    closest = app.game.planes
      .filter((p) => p.route != null)
      .map((p) => ({ p, m: p.worst / sim.stats(p.d).limit }))
      .sort((a, b) => b.m - a.m)[0];
  if (r.called) tips.push(`The bank took back ${money(r.called)}. Your planes are worth less than they were.`);
  for (const x of r.deals)
    if (!x.ok)
      tips.push(
        `${sim.KINDS[x.o.kind].who} at ${sim.place(x.o.place).name} ${x.lost ? 'gave up on you' : "isn't happy"}. ${x.why}.`,
      );
  for (const who of sim.overtaken(app.game).passedBy) tips.push(`${sim.nameOf(who)} is bigger than you now.`);
  tips.push(...rivalTips(r.rivals.filter((n) => n.type === 'left' || n.type === 'kept')));
  if (r.ev[0]?.type === 'failed')
    tips.push('Cracks only grow. Fix them early, or design the next plane so they never start.');
  else if (r.ev.length) tips.push('A stronger frame or shorter wings would have ridden that storm out.');
  else if (closest && closest.m > 0.88)
    tips.push(
      `A storm used ${Math.round(closest.m * 100)}% of what your wings can take. Every one of those tires the metal.`,
    );
  const limped = r.quits.find((q) => !q.down);
  if (limped) tips.push(flewHome(limped));
  if (left)
    tips.push(
      `${whole(left.n)} people a day were left behind at ${left.r.name}. More seats or another plane would catch them.`,
    );
  if (empty) tips.push(`You flew a lot of empty seats to ${empty.x.r.name}. A smaller plane would do.`);
  tips.push(...rivalTips(r.rivals.filter((n) => n.type === 'grew' || n.type === 'new')));
  const changed = whatChanged(app.game);
  if (un && tips.length < 2) tips.push(`Nobody flies ${un.r.name} yet.`);
  show(
    'report',
    `<p class="made">In ${y} you ${r.net >= 0 ? 'made' : 'lost'}</p><h1 class="sum${r.net < 0 ? ' bad' : ''}">${money(Math.abs(r.net))}</h1>${against(r)}
    ${reached(r)}
    ${best(r) ? side(best(r)) : ''}${earned(r)}${costs(r)}${changed}${tips
      .slice(0, changed ? 1 : 2)
      .map((x) => `<p>${x}</p>`)
      .join('')}
    ${rankReport()}
    <div class="row"><button class="go" id="nx">${over() ? 'See how you did' : 'On to ' + app.game.year}</button><button id="re">${next ? next.words : 'Redesign'}</button></div>`,
  );
  if (over()) $('#re').remove();
  track('year_flown', { year: y, planes: app.game.planes.length, places: r.routes.filter((x) => x.planes.length).length, made_money: r.net >= 0, ...howItRan(true) });
  if (r.goals.length || sim.overtaken(app.game).passed.length) sound.fanfare();
  else sound.tally(r.net >= 0);
  onTap('#nx', showAirline);
  onTap('#re', () => (next ? next.change() : redesign()));
  save();
}

// What made the biggest difference to a year, where the line's own name isn't enough
const MAIN = { Routes: 'Mostly the routes', Repairs: 'Mostly repairs', 'Engine failures': 'Mostly engine failures', Contracts: 'Mostly contracts' };

// This year beside the ones before it
function against(r) {
  const before = app.game.log.slice(0, -1);
  if (!before.length) return '';
  const change = r.net - before.at(-1).net,
    record = r.net > 0 && before.every((y) => r.net > y.net);
  const words = record ? 'Your best year yet' : tiny(change) ? `The same as ${r.year - 1}` : `${money(Math.abs(change))} ${change > 0 ? 'more' : 'less'} than ${r.year - 1}`;
  const main = sim.mainChange(app.game);
  return `<p class="against">${words}${main && !tiny(change) ? `<small>${MAIN[main.what] ?? main.what}: ${signed(main.change)}</small>` : ''}</p>`;
}

// What you got to this year, for the first time
const reached = (r) =>
  [...r.goals.map((g) => g.won), ...sim.overtaken(app.game).passed.map((who) => `You're bigger than ${sim.nameOf(who)}`)]
    .map((words) => `<p class="won">${icon('flag')}${words}</p>`)
    .join('');

// The plane that flies your best route
const best = (r) => flownRoutes(r).filter((x) => x.planes.length).sort((a, b) => b.profit - a.profit)[0]?.planes[0][0];
const flownRoutes = (r) => r.routes.filter((x) => x.flown); // in either half of the year

// Routes that made money, as bars from the edge of the screen
function earned(r) {
  const list = flownRoutes(r)
      .filter((x) => x.profit >= 0)
      .sort((a, b) => b.profit - a.profit),
    top = Math.max(0.1, list[0]?.profit);
  const bar = ({ r, profit, planes }, i) => `<li>${stripe({ name: `<span class="at">${r.name}<i>${planes.length ? sim.mkNames(planes.map(([p]) => p), 3) : ''}</i></span>`, v: profit / top, i, of: list.length, words: money(profit) })}</li>`;
  return list.length ? `<ul class="earned" style="--tall:${list.length > 9 ? 36 : 40}px">${list.map(bar).join('')}</ul>` : '';
}

// Where the rest went, and anything else that came in
function costs(r) {
  const lost = flownRoutes(r)
      .filter((x) => x.profit < 0)
      .map((x) => ({ what: x.r.name, amount: x.profit })),
    list = [...lost, ...r.lines.filter((l) => l.what !== 'Routes')].filter((l) => !tiny(l.amount));
  return list.length
    ? `<ul class="costs">${list.map((l) => `<li><span>${l.what}</span><b class="${l.amount < 0 ? 'neg' : ''}">${money(l.amount)}</b></li>`).join('')}</ul>`
    : '';
}

// What the other airlines did this year, only where it touches you
function rivalTips(news) {
  const flown = (n) => app.game.planes.some((p) => p.route === (n.s || n.x).place);
  const say = {
    left: (who, at) => `${who} gave up on ${at}. Its passengers are yours again.`,
    grew: (who, at) => `${who} sent another plane to ${at}.`,
    new: (who, at, s) => `${who} has newer planes at ${at}. They do ${whole(s.kmh)} km/h.`,
    kept: (who, at, x) => `The planes you sold ${who} lasted as long as you promised. People noticed.`,
  };
  return news
    .filter((n) => n.type === 'kept' || flown(n))
    .map((n) => say[n.type](sim.rivalOf(n.s || n.x).name, sim.place((n.s || n.x).place).name, n.s || n.x));
}

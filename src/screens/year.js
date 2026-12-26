// Watching a flight, half a year long, with its storms. After the spring one you're back at the airline, and after the fall one
// there's a report on the whole year.
import * as sim from '../sim/index.js';
import * as sound from '../sound.js';
import { clearBits } from '../play/effects.js';
import { fleet, FLIGHT_TIME, goToMap, placeFleet } from '../play/fleet.js';
import { setPlane, strip } from '../play/stage.js';
import { bestWorth, save } from '../save.js';
import { showAirline } from './airline.js';
import { redesign } from './bench.js';
import { betterVersions, bindVersions } from './cracks.js';
import { bindFixes, findFixes, fixButtons } from './lesson.js';
import { cutEngine } from '../play/flight.js';
import { airborne } from '../play/physics/air.js';
import { track } from '../site/analytics.js';
import { app, lens } from '../state.js';
import * as THREE from 'three';
import { pullBar, shareBar, side } from '../ui/stripes.js';
import { icon } from '../ui/icons.js';
import { $, hud, onTap, paintHud, say, sheet, show, tags, turnTo } from '../ui/sheet.js';
import { clamp, money, tiny, whole } from '../util.js';

const FAST = 3; // how much quicker a flight goes with the button at the top on

const SEASONS = { spring: ['Winter', 'Spring'], fall: ['Summer', 'Fall'] };

export function startFlight() {
  sheet.innerHTML = '';
  app.mode = 'year';
  app.view = 'year';
  app.clock = 0;
  app.report = null;
  app.flight.cash = app.game.cash;
  app.flight.run = sim.expected(app.game, sim.FLIGHT); // what the cash counter climbs by
  app.flight.seasons = SEASONS[sim.flightName(app.game)];
  fleet.forEach((f) => (f.tr = null));
  paintHud();
}

export function yearTick(dt) {
  if (app.fast) dt *= FAST;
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
    if (bad || (!app.stormSeen && w)) {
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
  if (!sim.isFall(app.game)) return showReport();
  settle();
  showAirline();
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
  if (app.mode !== 'map') goToMap();
  landed();
}
// After the fall flight the year's report comes first, and the new version waits on its button.
function versionLater(change, fix) {
  if (sim.isFall(app.game)) return change();
  if (app.mode !== 'map') goToMap();
  showReport({ words: fix.title, change });
}
const over = () => app.game.year > sim.END_YEAR; // after the last flight there's nothing left to build

// The line on the airline screen between the two flights: how the year is going, and anything you didn't see happen
export function halfway() {
  const { game, report } = app;
  if (!sim.isFall(game)) return '';
  const made = Object.values(game.spring.lines).reduce((a, v) => a + v, 0),
    limped = report?.year === game.year && report.quits.find((q) => !q.down);
  return `<p class="lead">Halfway through ${game.year}, you've ${made >= 0 ? 'made' : 'lost'} ${money(Math.abs(made))}. ${limped ? flewHome(limped) : ''}</p>`;
}
const flewHome = (q) => `An engine quit on the way to ${q.r.name}. The plane flew home on what was left, just as you designed it.`;

// Joints whose failure you see happen, in the storm. The others are told in words.
const IN_THE_AIR = ['wing', 'engine', 'tank'];

function showBroken(e) {
  const { list, html } = over() ? { list: [], html: '' } : betterVersions(e.p, e.joint, e.r);
  sound.crash();
  show(
    'stormdone',
    `<h1>${sim.JOINTS[e.joint].breaks}</h1><p>${brokenText(e)}${alsoBroke(e)}</p><button class="go wide" id="ok">Keep going</button>${html}`,
    'map',
  );
  onTap('#ok', onward);
  bindVersions(e.p, list, undefined, versionLater);
}
const brokenText = (e) =>
  `A crack nobody fixed gave out at ${e.r.name}. Everyone walked away. The repair costs ${money(e.bill)}, and fewer people want to fly with you.`;
// Only one breakage gets the scene, so name any others
const alsoBroke = (e) =>
  app.report.ev
    .filter((x) => x !== e)
    .map((x) => ` ${sim.planeName(x.p)} at ${x.r.name} was broken too, for ${money(x.bill)}.`)
    .join('');
// All that a flight keeps from the one before: the money you had, for the counter at the top, and what time of year it is
const counter = () => ({ cash: app.flight.cash, run: app.flight.run, seasons: app.flight.seasons });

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
    `<h1>An engine quit on the way to ${e.r.name}</h1><p>The other one couldn't hold it up. They put it down in a field and everyone walked away. ${sim.why(d, 'engine', e.r)} The repair costs ${money(e.bill)}, and fewer people want to fly with you.</p><button class="go wide" id="ok">Keep going</button>${list.length ? `<h2 class="or">Or build a version that wouldn't</h2>${fixButtons(list.slice(0, 2))}` : ''}`,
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
      failed: [sim.JOINTS[e.joint || 'wing'].breaks, brokenText(e)],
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
  if (un && tips.length < 2) tips.push(`Nobody flies ${un.r.name} yet.`);
  show(
    'report',
    `<p class="made">In ${y} you ${r.net >= 0 ? 'made' : 'lost'}</p><h1 class="sum${r.net < 0 ? ' bad' : ''}">${money(Math.abs(r.net))}</h1>${against(r)}
    ${reached(r)}
    ${best(r) ? side(best(r)) : ''}${earned(r)}${costs(r)}${tips
      .slice(0, 2)
      .map((x) => `<p>${x}</p>`)
      .join('')}
    ${worthLine()}
    <div class="row"><button class="go" id="nx">${app.game.year > sim.END_YEAR ? 'See how you did' : 'On to ' + app.game.year}</button><button id="re">${next ? next.words : 'Redesign'}</button></div>`,
  );
  if (app.game.year > sim.END_YEAR) $('#re').remove();
  track('year_flown', { year: y, planes: app.game.planes.length, places: r.routes.filter((x) => x.planes.length).length, made_money: r.net >= 0 });
  if (r.goals.length) sound.fanfare();
  else sound.tally(r.net >= 0);
  onTap('#nx', showAirline);
  onTap('#re', () => (next ? next.change() : redesign()));
  save();
}

// This year beside the ones before it
function against(r) {
  const before = app.game.log.slice(0, -1);
  if (!before.length) return '';
  const change = r.net - before.at(-1).net,
    record = r.net > 0 && before.every((y) => r.net > y.net);
  const words = record ? 'Your best year yet' : tiny(change) ? `The same as ${r.year - 1}` : `${money(Math.abs(change))} ${change > 0 ? 'more' : 'less'} than ${r.year - 1}`;
  return `<p class="against">${words}</p>`;
}

// What you got to this year, for the first time
const reached = (r) => r.goals.map((g) => `<p class="won">${icon('flag')}${g.won}</p>`).join('');

// What the airline is worth, and how far it is to the next thing people would call it. Past the last one, your best to beat.
function worthLine() {
  const worth = sim.worth(app.game),
    next = sim.nextRank(worth),
    top = bestWorth(-Infinity),
    aim = next ? [next.least, `${money(next.least).replace('.0', '')} makes it ${next.next}`] : top > worth && [top, `Your best airline ended at ${money(top)}`];
  return `<div class="worth"><b>Your airline is worth ${money(worth)}</b>${aim ? `${shareBar(worth / aim[0])}<small>${aim[1]}</small>` : ''}</div>`;
}

// The plane that flies your best route
const best = (r) => flownRoutes(r).filter((x) => x.planes.length).sort((a, b) => b.profit - a.profit)[0]?.planes[0][0];
const flownRoutes = (r) => r.routes.filter((x) => x.flown); // in either half of the year

// Routes that made money, as bars from the edge of the screen. The stripes' own colours run down the list, amber to maroon.
const PAINT = ['#f6a01a', '#ef7f1a', '#dd5215', '#d93a16', '#bf2f1d', '#a92629', '#8b1c31', '#6d1539'];
function earned(r) {
  const list = flownRoutes(r)
      .filter((x) => x.profit >= 0)
      .sort((a, b) => b.profit - a.profit),
    top = Math.max(0.1, list[0]?.profit);
  const bar = ({ r, profit }, i) => {
    const v = profit / top,
      name = v > 0.6 ? [r.name, ''] : ['', `<span>${r.name}</span>`], // a short bar has its name beside it
      paint = Math.round((i * (PAINT.length - 1)) / Math.max(PAINT.length - 1, list.length - 1));
    return `<li><u style="--v:${v.toFixed(3)};background:${PAINT[paint]};color:${paint < 2 ? 'var(--ink)' : '#fff'}">${name[0]}</u>${name[1]}<b>${money(profit)}</b></li>`;
  };
  return list.length ? `<ul class="earned" style="--tall:${list.length > 9 ? 30 : 36}px">${list.map(bar).join('')}</ul>` : '';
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

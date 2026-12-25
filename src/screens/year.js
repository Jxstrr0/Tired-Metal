// Watching the year go by, its storms, and the report at the end.
import * as sim from '../sim/index.js';
import * as sound from '../sound.js';
import { clearBits } from '../play/effects.js';
import { fleet, goToMap, placeFleet } from '../play/fleet.js';
import { setPlane, strip } from '../play/stage.js';
import { save } from '../save.js';
import { showAirline } from './airline.js';
import { redesign } from './bench.js';
import { app, lens } from '../state.js';
import * as THREE from 'three';
import { $, hud, onTap, paintHud, say, sheet, show, tags } from '../ui/sheet.js';
import { clamp, money, whole } from '../util.js';

export function startYear() {
  sheet.innerHTML = '';
  app.mode = 'year';
  app.view = 'year';
  app.clock = 0;
  app.report = null;
  app.flight.cash = app.game.cash;
  app.flight.run = sim.expected(app.game); // what the cash counter climbs by
  fleet.forEach((f) => (f.tr = null));
  paintHud();
  hud.querySelector('.pill').textContent = app.game.year;
}

export function yearTick(dt) {
  app.clock += dt;
  placeFleet(dt, true);
  const k = clamp(app.clock / 6.5, 0, 1),
    c = $('#cash');
  if (c) c.textContent = money(app.flight.cash + app.flight.run * k);
  const pill = hud.querySelector('.pill');
  if (pill)
    pill.textContent =
      ['Winter', 'Spring', 'Summer', 'Fall'][Math.min(3, Math.floor(k * 4))] +
      ' ' +
      (app.game.year - (app.report ? 1 : 0));
  if (k > 0.55 && !app.report) {
    app.report = sim.flyYear(app.game);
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
  if (k >= 1) showReport();
}

// Joints whose failure you see happen, in the storm. The others are told in words.
const IN_THE_AIR = ['wing', 'engine', 'tank'];

function showBroken(e) {
  sound.crash();
  show(
    'stormdone',
    `<h1>${sim.JOINTS[e.joint].breaks}</h1><p>${brokenText(e)}</p><button class="go" style="width:100%" id="ok">Keep going</button>`,
    'map',
  );
  onTap('#ok', showReport);
}
const brokenText = (e) =>
  `A crack nobody fixed gave out at ${e.r.name}. Everyone walked away. The repair costs ${money(e.bill)}, and fewer people want to fly with you.`;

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
    ...app.flight,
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
    vfly: 80,
    g: 1,
    torn: false,
    last: null,
  };
  app.mode = 'storm';
  app.view = 'storm';
  app.clock = 0;
  lens.snap = true;
  sound.thunder();
  hud.innerHTML = '';
  sheet.innerHTML = `<h2>Storm over ${e.r.name}</h2>`;
}

export function showStormResult() {
  const e = app.flight.ev,
    H = {
      held: [
        `It held ${e.hit.toFixed(1)} g`,
        `The wings are good for ${e.limit.toFixed(1)}. Everyone clapped when it landed.`,
      ],
      torn: [
        `The storm hit ${e.hit.toFixed(1)} g`,
        `The wings were only good for ${e.limit.toFixed(1)}. The crew got it down and everyone walked away. The repair costs ${money(e.bill || 0)}, with braces added.`,
      ],
      failed: [sim.JOINTS[e.joint || 'wing'].breaks, brokenText(e)],
    }[e.type];
  say('');
  show(
    'stormdone',
    `<h1>${H[0]}</h1><p>${H[1]}</p><button class="go" style="width:100%" id="ok">Keep going</button>`,
    'over',
  );
  onTap('#ok', () => {
    goToMap();
    showReport();
  });
}

export function showReport() {
  if (app.mode !== 'map') app.mode = 'map';
  say('');
  sound.engine(0);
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
  if (r.ev[0]?.type === 'failed')
    tips.push('Cracks only grow. Fix them early, or design the next plane so they never start.');
  else if (r.ev.length) tips.push('A stronger frame or shorter wings would have ridden that storm out.');
  else if (closest && closest.m > 0.88)
    tips.push(
      `A storm used ${Math.round(closest.m * 100)}% of what your wings can take. Every one of those tires the metal.`,
    );
  if (left)
    tips.push(
      `${whole(left.n)} people a day were left behind at ${left.r.name}. More seats or another plane would catch them.`,
    );
  if (empty) tips.push(`You flew a lot of empty seats to ${empty.x.r.name}. A smaller plane would do.`);
  if (un && tips.length < 2) tips.push(`Nobody flies ${un.r.name} yet.`);
  show(
    'report',
    `<h1>${y}: ${r.net >= 0 ? 'you made' : 'you lost'} ${money(Math.abs(r.net))}</h1><ul class="lines">${r.routes
      .filter((x) => x.planes.length)
      .map((x) => `<li><span>${x.r.name}</span><b class="${x.profit < 0 ? 'neg' : ''}">${money(x.profit)}</b></li>`)
      .join('')}${r.lines
      .filter((l) => l.what !== 'Routes' && Math.abs(l.amount) >= 0.05)
      .map((l) => `<li><span>${l.what}</span><b class="${l.amount < 0 ? 'neg' : ''}">${money(l.amount)}</b></li>`)
      .join('')}</ul>${tips
      .slice(0, 2)
      .map((x) => `<p>${x}</p>`)
      .join(
        '',
      )}<div class="row"><button class="alt" id="re">Redesign</button><button class="go" id="nx">${app.game.year > sim.END_YEAR ? 'See how you did' : 'On to ' + app.game.year}</button></div>`,
  );
  if (app.game.year > sim.END_YEAR) $('#re').remove();
  onTap('#nx', showAirline);
  onTap('#re', () => redesign());
  save();
}

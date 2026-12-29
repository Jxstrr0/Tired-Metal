// The design screen. Owned by the plane engineering work.
//
// Everything on it goes by what you know, not by the truth. A plane you haven't flown shows a range,
// and a test flight narrows it. See sim/project.js.
import * as sim from '../sim/index.js';
import * as sound from '../sound.js';
import { showPart } from '../play/camera.js';
import { takeoff } from '../play/flight.js';
import { leaveHangar } from '../play/hangar.js';
import { changePicture } from '../play/portrait.js';
import { goToStrip, setPlaneSoon, strip } from '../play/stage.js';
import { save } from '../save.js';
import { firstBill, showBuild } from './build.js';
import { showEnd } from './end.js';
import { catchOf, findFixes, knownChecks } from './lesson.js';
import { stopAt } from './trail.js';
import { app } from '../state.js';
import { checkBar, follow, slider } from '../ui/stripes.js';
import { icon } from '../ui/icons.js';
import { $, onTap, sheet, show } from '../ui/sheet.js';
import { clamp, money, whole, yearsText } from '../util.js';

// Each part: its name, how to read it out, and what changing it does.
export const PARTS = {
  seats: ['Body', (d) => `${Math.round(d.seats)} seats`, 'More seats earn more, but every one adds weight.'],
  span: ['Wings', (d) => `${+d.span.toFixed(1)} m wide`, 'Bigger wings lift off sooner. They bend more and fly slower.'],
  hp: ['Engines', (d) => `${d.count} × ${whole(d.hp)} hp`, 'More power, shorter take-off. Costs more and drinks fuel.'],
  fuel: ['Fuel', (d) => `${whole(d.fuel)} kg`, 'Goes farther, weighs more.'], // or batteries, or hydrogen: see labels()
  frame: [
    'Frame',
    (d) => (d.frame < 0.9 ? 'Built light' : d.frame < 1.2 ? 'Built solid' : 'Room to grow'),
    'A stronger frame costs more now. It survives storms and takes new engines later.',
  ],
  fat: [
    'Tires',
    (d) => (d.fat ? 'Fat tires' : 'Skinny tires'),
    'Fat tires handle gravel. Skinny ones are faster and cheaper.',
  ],
};

// The same, for the plane on the drawing board
function labels(part) {
  const [name, say, about] = PARTS[part],
    store = part === 'fuel' && sim.storeOf(app.design);
  return store ? [store.name, say, store.what] : [name, say, about];
}

// Choices that sit under a part's slider. Each option is { to, name, what }. A list with one option isn't shown.
// They come from the parts you've unlocked in the shop.
const parts = (slot) => ({
  field: slot,
  options: () =>
    sim
      .choices(app.game, slot)
      .filter((to) => !sim.blocked(app.game, { ...app.design, [slot]: to }))
      .filter((to) => slot !== 'engine' || !sim.outgrown(app.game, to, app.design.engine))
      .map((to) => {
        const t = sim.TECH.find((t) => t.gives?.includes(`${slot}:${to}`)),
          part = sim.SLOTS[slot][to],
          old = slot === 'engine' && sim.goesOld(to, app.game.year),
          what = t ? `${t.what} ${t.catch}` : BASICS[to];
        return {
          to,
          name: SHORT[to] || (typeof to === 'number' ? (to ? part.name : NOT[slot]) : part.name),
          what: old ? `${what ?? ''} Out of date ${old.now ? 'since' : 'from'} ${old.from}, so its seats ${old.now ? 'sell' : 'will sell'} for less.`.trim() : what,
        };
      }),
});
const SHORT = {
  piston: 'Piston',
  t80: 'T-80',
  q90: 'Q-90',
  jet1: 'J-30 jet',
  fan2: 'F-50 fan',
  fan3: 'F-70 fan',
  gear4: 'G-90',
  hybrid: 'Hybrid',
  cell: 'E-20 electric',
  solid: 'E-60 electric',
  hydro: 'C-40 fuel cell',
  open: 'O-30 open fan',
  hydrojet: 'Y-80 hydrogen',
  cold: 'S-10 cold motor',
  straight: 'Straight',
  swept: 'Swept',
  slim: 'Slim',
  truss: 'Braced',
  fold: 'Folding',
  alu: 'Aluminum',
  lithium: 'Lithium',
  bonded: 'Bonded',
  thermo: 'Welded',
  heal: 'Healing',
};
const NOT = { flaps: 'Plain flaps', radar: 'No radar', sensors: 'No sensors' };
const BASICS = {
  piston: 'Cheap to buy. Slow, thirsty and often being fixed.',
  tank: 'Weight at the tips makes the wings stronger. A bit more drag.',
};
const COUNTS = { 2: 'Two', 3: 'Three', 4: 'Four' };
export const CHOICES = {
  seats: [parts('deck'), parts('radar'), parts('sensors')],
  span: [parts('wing'), parts('tip'), parts('flaps')],
  hp: [
    parts('engine'),
    {
      field: 'count',
      // more engines only make sense once planes get big
      options: () =>
        (sim.limits(app.game, app.design).seats[1] > 110 ? [2, 3, 4] : [2]).map((to) => ({ to, name: COUNTS[to] })),
    },
  ],
  frame: [
    { field: 'build', options: () => Object.entries(sim.BUILDS).map(([to, b]) => ({ to, ...b })) },
    parts('skin'),
  ],
  fat: [
    {
      field: 'fat',
      options: () => [
        { to: true, name: 'Fat' },
        { to: false, name: 'Skinny' },
      ],
    },
  ],
};

// Put the design in its family, so it carries that family's true numbers. Call it after any change.
const home = () => app.game.projects.find((f) => f.id === app.game.home);
export function tune(d = app.design) {
  app.design = sim.joinFamily(app.game, sim.completeDesign(d), home());
}

const outlook = (r) => knownChecks(app.design, r);

// What the route button says under its name.
export const routeStatus = (d, r) => {
  const bad = sim.likely(app.game, d, r).filter((c) => !c.worry && c.state !== 'yes');
  return bad.find((c) => c.state === 'no')?.short || (bad.length ? 'might make it' : 'can fly it');
};

// ---- the checks ----
// How to read each check out. `big` gets the check and its number or range as text; `small` says what the place asks.
const g1 = (v) => v.toFixed(1);
const GAUGES = {
  tires: { big: (c) => (c.gulps ? 'Engines' : 'Wrong tires'), small: (c) => (c.gulps ? 'swallow gravel' : 'for gravel') },
  runway: { say: whole, big: (c, v) => `${v} m`, small: (c) => `to lift off, of ${whole(c.limit)}` },
  stop: { say: whole, big: (c, v) => `${v} m`, small: (c) => `to stop on ice, of ${whole(c.limit)}` },
  range: {
    say: whole,
    big: (c, v) => `${v} km`,
    small: (c, r) => (r.noFuel ? `range, ${whole(c.limit)} both ways` : `range, needs ${whole(c.limit)}`),
  },
  climb: { say: g1, big: (c, v) => `${v}°`, small: (c) => `climb, ridge needs ${c.limit}°` },
  ice: { say: g1, big: (c, v) => `${v} t`, small: (c) => `the ice holds ${c.limit}` },
  noise: { say: whole, big: (c, v) => `${v} dB`, small: (c) => `noise, ${c.limit} allowed` },
  gate: { say: g1, big: (c, v) => `${v} m`, small: (c) => `wide, gates fit ${c.limit}` },
  wings: { say: g1, big: (c, v) => `${v} g`, small: (c) => `wings, storms hit ${g1(c.limit)}` },
  engine: {
    big: (c) => ({ yes: 'Climbs', maybe: 'Might sink', no: 'Sinks' })[c.state],
    small: () => 'with an engine out',
    // this one is in degrees either side of level, so its bar runs from -3 to 3
    at: (v) => (v + 3) / 6,
  },
};
// What a customer asked for reads differently for each thing they can ask
const ASKS = {
  kmh: {
    say: whole,
    big: (c, v) => `${v} km/h`,
    small: (c) => (app.brief?.beat ? `${whole(c.limit)} beats ${app.brief.beat}` : `they asked for ${whole(c.limit)}`),
  },
  seats: { say: whole, big: (c, v) => `${v} seats`, small: (c) => `they asked for ${c.limit}` },
  lasts: { say: whole, big: (c, v) => `${v} years`, small: (c) => `of metal, they want ${c.limit}` },
  price: { say: g1, big: (c, v) => `$${v}M`, small: (c) => `each, they'll pay ${money(c.limit)}` },
  limit: {
    say: (v) => v.toFixed(2),
    big: (c, v) => `${v} times`,
    small: (c) => `the worst storm, they want ${c.limit}`,
  },
};
const TONE = { yes: '', maybe: 'maybe', no: 'bad' };

function gauge(c, r, before) {
  const g = GAUGES[c.id] || ASKS[c.key];
  if (!g || (c.id === 'tires' && c.ok)) return '';
  const lo = g.say?.(c.lo),
    hi = g.say?.(c.hi),
    at = (v) => clamp(g.at ? g.at(v) : v / (c.limit * 1.8), 0, 1);
  const bar =
    c.id === 'tires'
      ? checkBar({ from: 1, to: 1, limit: 1 }) // nothing to measure: they're wrong or they aren't
      : checkBar({ from: at(c.lo), to: at(c.hi), limit: at(c.limit), was: before && at((before.lo + before.hi) / 2) });
  return `<button class="ck ${TONE[c.state]}" data-c="${c.id}">${bar}<b>${g.big(c, lo === hi ? lo : `${lo} to ${hi}`)}</b>${g.small(c, r)}</button>`;
}

function gauges() {
  const r = sim.place(app.route),
    last = home()?.last,
    old = last && knownChecks(last, r);
  return outlook(r)
    .map((c) =>
      gauge(
        c,
        r,
        old?.find((o) => o.id === c.id),
      ),
    )
    .join('');
}

// The places you can fly to, and the one you're designing for even if it isn't open yet
const places = () => sim.PLACES.filter((r) => sim.isOpen(app.game, r) || r.id === app.route);

// The line under the checks: more about the one you tapped.
function aboutCheck() {
  const r = sim.place(app.route),
    c = outlook(r).find((c) => c.id === app.asked);
  if (!c) return '';
  if (c.key) {
    if (c.state === 'yes')
      return app.brief.beat ? `Fast enough to beat ${app.brief.beat}.` : "That's what they asked for.";
    const [f] = findFixes(app.design, r, c.id);
    return f ? `${f.title} would do it, ${catchOf(f)}.` : 'No single change gets there. Try a few at once.';
  }
  if (c.state === 'no') return sim.why(app.design, c.id, r);
  if (c.state === 'maybe') return 'Too close to call from the drawing. A test flight would tell you.';
  if (c.id === 'wings') {
    const [sad, glad] = sim
      .guess(app.game, app.design, (s) => sim.jointLasts(app.design, r, 'wing', undefined, s))
      .map((y) => yearsText(y));
    return `On this route the wings should last ${sad === glad ? sad : `${sad}, maybe ${glad.replace('about ', '')}`}.`;
  }
  return c.id === 'engine' ? 'If one quits, the rest will bring everyone home.' : 'Room to spare.';
}

// Is this a new version of a plane you know, or a clean sheet?
function versionLine() {
  const cost = sim.engineering(app.game, app.design),
    from = home();
  if (!from?.first || !cost) return '';
  const fresh = sim.whyNew(from, app.design);
  return fresh
    ? `<b>${fresh}.</b> Starts from scratch, ${money(cost)} to engineer.`
    : `New version of a plane you know, ${money(cost)} to engineer.`;
}

// A big plane that has far more than it needs here: what to take off, and what that saves. Worked out in a pause, because it tries
// a few hundred planes.
let trimSoon = 0;
function offerTrim() {
  clearTimeout(trimSoon);
  $('#trim').innerHTML = '';
  trimSoon = setTimeout(() => {
    const box = app.view === 'bench' && $('#trim');
    if (!box) return;
    const { design: d, game } = app,
      r = sim.place(app.route),
      fails = knownChecks(d, r).some((c) => c.state === 'no'),
      t = sim.trim(d, r, (x) => knownChecks(x, r), sim.limits(game, d));
    if (!t) return;
    const { count, hp } = t.d,
      parts = [(t.hp || t.count) && `${count} × ${whole(hp)} hp`, t.frame && 'a lighter frame'].filter(Boolean).join(' and '),
      gets = fails ? `, and it gets to ${r.name}` : ` and still gets to ${r.name}`;
    box.innerHTML = `<button class="opt">Trim it: ${parts || 'less fuel'}<small>Saves ${money(t.saves)} a plane${gets}.${t.frame ? ' Less room for new parts later.' : ''}</small></button>`;
    onTap('#trim button', () => {
      Object.assign(app.design, t.d);
      sound.good();
      setPlaneSoon();
      showBench();
    });
  }, 350);
}

// The plane on the drawing board, for the slider's handle. While you change it, wait for a pause before taking its picture.
const drawing = () => ({ d: app.design, mk: app.game.mk + 1 });
let pause = 0;
function redrawHandle() {
  clearTimeout(pause);
  pause = setTimeout(() => $('.slide .side') && app.view === 'bench' && changePicture($('.slide .side'), drawing()), 350);
}

const choicesFor = (part) =>
  (CHOICES[part] || []).map((c) => ({ ...c, options: c.options() })).filter((c) => c.options.length > 1);

// What the choice you just tapped does, or else the first one worth explaining
let picked = '';
const aboutChoice = (choices) =>
  [...choices]
    .sort((a, b) => (b.field === picked) - (a.field === picked))
    .map((c) => c.options.find((o) => o.to === app.design[c.field])?.what)
    .find(Boolean);

export function showBench(msg) {
  tune();
  if (sim.noWayBack(app.game, app.design)) return showEnd(true);
  if (app.mode !== 'bench' || !app.plane) {
    app.mode = 'bench';
    leaveHangar();
    goToStrip();
    showPart(app.part, true);
  }
  stopAt('bench', () => showBench());
  const [name, , about] = labels(app.part),
    lim = sim.limits(app.game, app.design)[app.part],
    choices = choicesFor(app.part),
    pickRow = (c) =>
      `<div class="picks${c.options.length > 4 ? ' many' : ''}">${c.options.map((o, i) => `<button data-f="${c.field}" data-i="${i}" class="${app.design[c.field] === o.to ? 'on' : ''}">${o.name}</button>`).join('')}</div>`;
  const down = app.view === 'bench' ? sheet.scrollTop : 0; // a choice repaints the screen, so stay where you were
  show(
    'bench',
    `${msg ? `<p class="note">${msg}</p>` : ''}<div class="tabs">${places()
      .map((r) => `<button data-r="${r.id}" class="${r.id === app.route ? 'on' : ''}">${r.name}<i></i></button>`)
      .join('')}</div>
  <div class="checks"></div><p id="about"></p>
  <div class="parts">${Object.keys(PARTS)
    .map((k) => `<button data-p="${k}" class="${k === app.part ? 'on' : ''}">${icon(k)}${labels(k)[0]}</button>`)
    .join('')}</div>
  <div class="dial"><b class="num" id="val"></b><span>${aboutChoice(choices) || about}</span></div>
  ${lim ? `${slider('sl', name, lim, app.design[app.part], drawing())}` : ''}${choices.map(pickRow).join('')}
  <div id="trim"></div><p id="version"></p><div class="row"><button id="test">Test fly</button><button id="build"></button></div>`,
    'bench',
  );
  repaint();
  $('.tabs .on')?.scrollIntoView({ block: 'nearest', inline: 'center' });
  sheet.scrollTop = down;
  let last = app.design[app.part];
  const change = (field, v) => {
    const d = { ...app.design, [field]: v };
    if (field === 'engine') d.fuel = sim.swapFuel(app.design, v); // batteries weigh far more than fuel, and hydrogen less
    if (sim.blocked(app.game, d)) d.wing = 'straight'; // a prop can't use a swept wing
    for (const [k, [min, max]] of Object.entries(sim.limits(app.game, d))) d[k] = clamp(d[k], min, max);
    tune(d);
    repaint();
    setPlaneSoon();
    redrawHandle();
    if (v !== last) {
      sound.tick();
      last = v;
    }
  };
  if ($('#sl')) {
    let q;
    $('#sl').oninput = () => {
      sound.wake();
      // at most one new plane per frame, however fast the thumb moves
      q ??= requestAnimationFrame(() => {
        q = null;
        if (app.view === 'bench' && $('#sl')) {
          follow($('#sl'));
          change(app.part, +$('#sl').value);
        }
      });
    };
  }
  onTap('[data-f]', (b) => {
    const field = (picked = b.dataset.f);
    change(field, choices.find((c) => c.field === field).options[b.dataset.i].to);
    showBench();
  });
  onTap('[data-p]', (b) => {
    app.part = b.dataset.p;
    showPart(app.part);
    showBench();
  });
  onTap('[data-r]', (b) => {
    app.route = b.dataset.r;
    strip.set(sim.place(app.route));
    showBench();
  });
  onTap('#test', () => takeoff({ ...app.design }, sim.place(app.route)));
  onTap('#build', () => showBuild());
  save();
}

// Everything on the sheet that changes while a slider moves.
function repaint() {
  $('.checks').innerHTML = gauges();
  onTap('[data-c]', (b) => {
    app.asked = app.asked === b.dataset.c ? null : b.dataset.c;
    repaint();
  });
  $('#about').textContent = aboutCheck();
  $('#val').textContent = PARTS[app.part][1](app.design);
  sheet.querySelectorAll('[data-r] i').forEach((i, j) => (i.textContent = routeStatus(app.design, places()[j])));
  $('#version').innerHTML = versionLine();
  offerTrim();
  const { price, work, pays } = firstBill(app.design);
  $('#build').textContent = `Build, ${money(price + work + pays)}`; // the same as on the next page
  const proven = isProven();
  $('#test').className = proven ? '' : 'go';
  $('#build').className = proven ? 'go' : '';
}

// True once testing it again wouldn't tell you much.
export function isProven() {
  const [lo, hi] = sim.known(app.game, app.design).strong;
  return hi - lo < 0.09 && outlook(sim.place(app.route)).every((c) => c.state !== 'maybe');
}

// The newest design you built, as a starting point for the next one.
export const lastDesign = () => sim.shelf(app.game)[0]?.d || app.design;

// Back to the drawing board with a plane you fly, or one you've started changing.
// `brief` is what a customer wants from it, if one does. `at` is the place to design for, or else where that plane flies.
// `from` is the design to start from, or else your newest.
export function redesign(msg, brief = null, at = brief?.place ?? app.game.planes.at(-1)?.route, from = lastDesign()) {
  const d = sim.newest(app.game, from);
  // an overhaul can leave odd numbers, so bring them back inside the sliders
  for (const [k, [min, max]] of Object.entries(sim.limits(app.game, d))) d[k] = clamp(d[k], min, max);
  app.game.home = sim.familyOf(app.game, from)?.id ?? null;
  app.asked = null;
  app.brief = brief;
  if (at) app.route = at;
  app.design = d;
  app.mode = '';
  showBench(msg);
}

// The design screen. Owned by the plane engineering work.
import * as sim from '../sim/index.js';
import * as sound from '../sound.js';
import { takeoff } from '../play/flight.js';
import { goToStrip, setPlane, strip } from '../play/stage.js';
import { save } from '../save.js';
import { showBuild } from './build.js';
import { app } from '../state.js';
import { $, onTap, sheet, show } from '../ui/sheet.js';
import { clamp, money, whole, yearsText } from '../util.js';

// Each part: its name, how to read it out, and what changing it does.
export const PARTS = {
  seats: ['Body', (d) => `${d.seats} seats`, 'More seats earn more, but every one adds weight.'],
  span: ['Wings', (d) => `${d.span} m wide`, 'Bigger wings lift off sooner. They bend more and fly slower.'],
  hp: ['Engines', (d) => `2 × ${whole(d.hp)} hp`, 'More power, shorter take-off. Costs more and drinks fuel.'],
  fuel: ['Fuel', (d) => `${whole(d.fuel)} kg`, 'Goes farther, weighs more.'],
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

// What the route button says under its name.
export const routeStatus = (d, r) => sim.fit(d, r).why?.short || 'can fly it';

// The three tiles under the route names. Each returns { tone, big, small }:
// tone is '' for fine, 'bad' for a problem, 'q' for not known yet.
export const TILES = [
  function runway({ d, r, s }) {
    if (r.soft && !d.fat) return { tone: 'bad', big: 'Fat tires', small: 'needed on gravel' };
    const need = s.need(r);
    return {
      tone: need <= r.strip ? '' : 'bad',
      big: `${whole(need)} m`,
      small: `to lift off, of ${whole(r.strip)} m`,
    };
  },
  function range({ r, s }) {
    const need = sim.rangeNeed(r);
    return {
      tone: s.range >= need ? '' : 'bad',
      big: `${whole(s.range)} km`,
      small: `range, needs ${whole(need)}${r.noFuel ? ' (no fuel there)' : ''}`,
    };
  },
  function wings({ d, r, s }) {
    const storm = sim.storm(s, r),
      t = app.tested,
      storms = `storms hit ${storm.toFixed(1)} g`;
    if (!t) return { tone: 'q', big: 'Not tested', small: storms };
    if (!t.exact) return { tone: t.safe < storm ? 'q' : '', big: `Held ${t.safe.toFixed(1)} g`, small: storms };
    if (t.exact < storm) return { tone: 'bad', big: `Snaps at ${t.exact.toFixed(1)} g`, small: storms };
    return {
      tone: '',
      big: `Snaps at ${t.exact.toFixed(1)} g`,
      small: `metal lasts ${yearsText(sim.jointLasts(d, r, 'wing'))}`,
    };
  },
];

function tiles() {
  const about = { d: app.design, r: sim.place(app.route), s: sim.stats(app.design) };
  return TILES.map((tile) => tile(about))
    .map((t) => `<div class="ck ${t.tone}"><b>${t.big}</b>${t.small}</div>`)
    .join('');
}

// The places you can fly to, and the one you're designing for even if it isn't open yet
const places = () => sim.PLACES.filter((r) => sim.isOpen(app.game, r) || r.id === app.route);

export function showBench(msg) {
  if (app.mode !== 'bench' || !app.plane) {
    app.mode = 'bench';
    goToStrip();
  }
  const lim = sim.limits(app.game)[app.part];
  show(
    'bench',
    `${msg ? `<p style="color:var(--ink);font-weight:600">${msg}</p>` : ''}<div class="tabs">${places()
      .map((r) => `<button data-r="${r.id}" class="${r.id === app.route ? 'on' : ''}">${r.name}<i></i></button>`)
      .join('')}</div><div class="checks"></div>
  <div class="parts">${Object.entries(PARTS)
    .map(([k, v]) => `<button data-p="${k}" class="${k === app.part ? 'on' : ''}">${v[0]}</button>`)
    .join('')}</div>
  <div class="dial"><b class="num" id="val"></b><span>${PARTS[app.part][2]}</span></div>
  ${app.part === 'fat' ? `<div class="row" style="margin:6px 0"><button class="${app.design.fat ? '' : 'alt'}" data-fat="1">Fat</button><button class="${app.design.fat ? 'alt' : ''}" data-fat="">Skinny</button></div>` : `<input type="range" id="sl" aria-label="${PARTS[app.part][0]}" min="${lim[0]}" max="${lim[1]}" step="${lim[2]}" value="${app.design[app.part]}">`}
  <div class="row" style="margin-top:4px"><button class="${app.tested ? 'alt' : 'go'}" id="test">Test fly</button><button class="${app.tested ? 'go' : 'alt'}" id="build"></button></div>`,
    'bench',
  );
  const repaint = () => {
    $('.checks').innerHTML = tiles();
    $('#val').textContent = PARTS[app.part][1](app.design);
    sheet.querySelectorAll('[data-r] i').forEach((i, j) => (i.textContent = routeStatus(app.design, places()[j])));
    $('#build').textContent = `Build, ${money(sim.stats(app.design).price)}`;
  };
  repaint();
  $('.tabs .on')?.scrollIntoView({ block: 'nearest', inline: 'center' });
  let last = app.design[app.part];
  const change = (v) => {
    app.design[app.part] = v;
    app.tested = null;
    repaint();
    setPlane();
    if (v !== last) {
      sound.tick();
      last = v;
    }
    $('#test').className = 'go';
    $('#build').className = 'alt';
  };
  if ($('#sl')) {
    let q;
    $('#sl').oninput = () => {
      sound.wake();
      // at most one new plane per frame, however fast the thumb moves
      q ??= requestAnimationFrame(() => {
        q = null;
        if (app.view === 'bench' && $('#sl')) change(+$('#sl').value);
      });
    };
  }
  onTap('[data-fat]', (b) => {
    change(!!b.dataset.fat);
    showBench();
  });
  onTap('[data-p]', (b) => {
    app.part = b.dataset.p;
    showBench();
  });
  onTap('[data-r]', (b) => {
    app.route = b.dataset.r;
    strip.set(sim.place(app.route));
    showBench();
  });
  onTap('#test', () => takeoff({ ...app.design }, sim.place(app.route)));
  onTap('#build', showBuild);
  save();
}

// The newest plane you bought, as a starting point for the next one.
export const lastDesign = () => app.game.planes.at(-1)?.d || app.design;

export function redesign(msg) {
  const d = { ...lastDesign(), engine: sim.newestEngine(app.game.year), brace: 0 };
  // an overhaul can leave odd numbers, so bring them back inside the sliders
  for (const [k, [min, max]] of Object.entries(sim.limits(app.game))) d[k] = clamp(d[k], min, max);
  app.design = d;
  app.tested = null;
  app.mode = '';
  showBench(msg);
}

// The test flight: finding out how strong it is, and what the test taught you.
// Owned by the plane engineering work.
import * as sim from '../sim/index.js';
import * as sound from '../sound.js';
import { overshoots } from '../play/endings.js';
import { save } from '../save.js';
import { cutEngine } from '../play/flight.js';
import { comeIn } from '../play/landing.js';
import { showBench } from './bench.js';
import { bindFixes, findFixes, fixButtons } from './lesson.js';
import { track } from '../site/analytics.js';
import { app } from '../state.js';
import { pullBar, readPull } from '../ui/stripes.js';
import { $, onTap, say, show } from '../ui/sheet.js';
import { money, whole, yearsText } from '../util.js';

// The hold button and the g-meter. The red part is where the wings might let go, as far as you know.
export function showPull() {
  const f = app.flight,
    [lo, hi] = sim.guess(app.game, f.d, (s) => s.limit),
    top = (f.top = Math.max(5, hi * 1.1));
  f.limit = f.s.limit;
  f.hold = false;
  f.st = sim.storm(f.s, f.r);
  if (!f.max) f.max = 1;
  const title = !f.cut
    ? 'Now find out how strong it is'
    : f.s.climb1 >= 0
      ? 'It climbs on one engine. Now the wings'
      : "It can't stay up on one engine. Now the wings";
  show(
    'pull',
    `<h2>${title}</h2>${app.tries < 2 ? '<p>1 g is level flight. At 2 g, everything on board weighs twice as much.</p>' : ''}${pullBar({ top, red: lo, storm: f.st }, `<span>Storms here reach ${f.st.toFixed(1)} g</span><span class="bad">Might break in the red</span>`)}<button class="go" id="hold">Hold to pull harder</button><div class="row">${f.cut ? '' : '<button id="cut">Cut an engine</button>'}<button id="land">Land it</button></div>`,
    'pull',
  );
  onTap('#cut', cutEngine);
  const h = $('#hold');
  h.onpointerdown = (e) => {
    e.preventDefault();
    try {
      h.setPointerCapture(e.pointerId);
    } catch {}
    sound.wake();
    f.hold = true;
  };
  h.onpointerup = h.onpointercancel = h.onlostpointercapture = () => (f.hold = false);
  h.oncontextmenu = (e) => e.preventDefault();
  h.onkeydown = (e) => {
    if (e.key === ' ' || e.key === 'Enter') {
      e.preventDefault();
      f.hold = true;
    }
  };
  h.onkeyup = () => (f.hold = false);
  onTap('#land', () => {
    if (overshoots(f)) return;
    comeIn(f);
  });
}

export function gauge() {
  const f = app.flight;
  readPull($('#gauge'), f.g, f.top);
  say(
    '',
    f.max > f.st ? 'Stronger than the storms here' : f.hold ? '' : 'Bend it until you trust it, or until it breaks',
  );
}

// What the flight taught you, and what to do about it.
const TESTS = 0.2; // the least a wrecked test plane costs, $ millions
export function showTestResult() {
  const f = app.flight,
    { d, r, s } = f,
    game = app.game,
    broke = f.why === 'wings',
    first = !app.tries++;
  say('');
  track('test_flight', { result: f.result, place: r.id, tries: app.tries });

  // Any flight weighs it. Landing it again measures the fuel. Pulling measures the wings.
  const news = [sim.learnWeight(game, d)];
  if (f.result === 'landed' || f.cut || f.why === 'stop') news.push(sim.learnThirst(game, d));
  if (f.result === 'landed' || broke) news.push(sim.learnStrength(game, d, f.max, broke));

  const { title, text, bad } = verdict(f);
  const list = bad ? findFixes(d, r, bad.id, bad.solved) : [];
  if (bad?.gain) for (const f of list) f.gain = bad.gain(f.d);
  let bill = '';
  if (f.result !== 'landed' && !(first && !game.planes.length)) {
    const cost = Math.max(TESTS, s.price * 0.04);
    sim.spend(game, sim.DRAWING, cost);
    bill = `A new test plane costs ${money(cost)}.`;
  }
  if (bad) app.part = { tires: 'fat', wings: 'frame' }[bad.id] || 'span';
  show(
    'result',
    `<h1>${title}</h1><p>${[...news, text, bill].filter(Boolean).join(' ')}</p>${fixButtons(list)}<button class="${list.length ? 'opt' : 'go wide'}" id="fix">${list.length ? 'Change it myself' : 'Back to the plane'}</button>`,
    'over',
  );
  bindFixes(list);
  onTap('#fix', () => {
    app.mode = '';
    showBench();
  });
  save();
}

// How a place says no, by check: [title, what happened]
const t1 = (v) => v.toFixed(1);
const TURNED_AWAY = {
  tires: (c) => [
    c.gulps ? "These engines can't use gravel" : "Skinny tires won't do on gravel",
    "You got away with it once. In service it can't fly there.",
  ],
  runway: (c, r) => [
    `It needs ${whole(c.value)}\u00a0m. ${r.name} has ${whole(c.limit)}`,
    "You got off with nothing to spare. In service it can't fly there.",
  ],
  ice: (c) => [
    `The ice holds ${c.limit}\u00a0t. Your plane weighs\u00a0${t1(c.value)}`,
    'It cracked underneath, and everyone got out before it settled.',
  ],
  climb: (c) => [
    `The ridge needs ${c.limit}°. It climbs at ${t1(c.value)}°`,
    'It clipped the top. Both pilots landed safely.',
  ],
  stop: (c) => [`It needed ${whole(c.value)}\u00a0m to stop. You had ${whole(c.limit)}`, 'Everyone walked away.'],
  noise: (c, r) => [`${r.name} won't have it`, `It makes ${whole(c.value)} dB and they allow ${whole(c.limit)}.`],
  gate: (c) => ["It doesn't fit the gate", `It's ${t1(c.value)} m wide and the gates fit ${whole(c.limit)}.`],
  range: (c, r) => [`It can't reach ${r.name}`, `It flies ${whole(c.value)} km and needs ${whole(c.limit)}.`],
};

// { title, text, bad }: bad is the check that needs fixing, if any
function verdict(f) {
  const { d, r, s, st } = f;
  if (f.why === 'tires')
    return { title: 'Skinny tires, soft gravel', text: 'They dug in and tore the wheels off.', bad: { id: 'tires' } };
  if (f.why === 'runway')
    return {
      title: `It needed ${whole(f.need)}\u00a0m. You had ${whole(r.strip)}`,
      text: `Everyone walked away. ${sim.why(d, 'runway', r)}`,
      bad: { id: 'runway' },
    };
  // A place turned it away. Some of these end the flight, and some you only hear about after landing.
  const no = f.why === 'wings' ? null : f.why || (f.result === 'landed' && f.fit.why?.id),
    c = no && TURNED_AWAY[no] && f.fit.checks.find((x) => x.id === no);
  if (c) {
    const [title, text] = TURNED_AWAY[no](c, r);
    return { title, text: ['tires', 'runway', 'stop', 'range'].includes(no) ? `${text} ${sim.why(d, no, r)}` : text, bad: { id: no } };
  }
  const lasts = (x, q) => sim.jointLasts(x, r, 'wing', undefined, q),
    life = lasts(d, s),
    longer = {
      id: 'wings',
      gain: (x) => `lasts ${yearsText(sim.guess(app.game, x, (q) => lasts(x, q))[0])}`,
      solved: (x) => sim.guess(app.game, x, (q) => lasts(x, q))[0] >= Math.max(6, life * 2),
    },
    sinks = f.cut && s.climb1 < 0 && { id: 'engine' };
  if (f.why === 'wings') {
    const title = `The wings let go at ${s.limit.toFixed(1)}\u00a0g`;
    if (s.limit < st)
      return {
        title,
        text: `Storms at ${r.name} reach ${st.toFixed(1)}. In service, that would have been full of people. ${sim.why(d, 'wings', r)}`,
        bad: { id: 'wings' },
      };
    const text = `Storms at ${r.name} reach ${st.toFixed(1)} g, so the wings should last ${yearsText(life)} there.`;
    return { title, text: `${text} Both pilots landed safely.`, bad: life < 4 ? longer : sinks };
  }
  if (sinks)
    return { title: "It can't stay up on one engine", text: `Engines do quit. ${sim.why(d, 'engine', r)}`, bad: sinks };
  if (f.max >= st)
    return {
      title: 'It can take the weather',
      text: `You pulled ${f.max.toFixed(1)} g, and storms at ${r.name} reach about ${st.toFixed(1)}. Whatever it has past that is room to grow.`,
    };
  return {
    title: `It held ${f.max.toFixed(1)}\u00a0g`,
    text: `Storms at ${r.name} reach about ${st.toFixed(1)} g, so you don't know yet. Pull harder next time, or build it stronger.`,
  };
}

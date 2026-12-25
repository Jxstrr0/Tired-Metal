// The test flight: finding out how strong it is, and what the test taught you.
// Owned by the plane engineering work.
import * as sim from '../sim/index.js';
import * as sound from '../sound.js';
import { overshoots } from '../play/endings.js';
import { save } from '../save.js';
import { showBench } from './bench.js';
import { app } from '../state.js';
import { $, onTap, say, show } from '../ui/sheet.js';
import { clamp, whole, yearsText } from '../util.js';

// The hold button and the strength gauge.
export function showPull() {
  const f = app.flight;
  f.limit = f.s.limit;
  f.hold = false;
  const st = sim.storm(f.s, f.r);
  f.st = st;
  show(
    'pull',
    `<h2>Now find out how strong it is</h2><div id="gauge"><i></i><em style="left:${(st / 6) * 100}%"><span>Storms at ${f.r.name}, ${st.toFixed(1)} g</span></em></div><button class="go" id="hold">Hold to pull harder</button><button class="alt" style="width:100%;margin-top:8px" id="land">That's enough, land it</button>`,
    'pull',
  );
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
    app.tested = app.tested?.exact ? app.tested : { safe: f.max };
    if (overshoots(f)) return;
    sound.good();
    app.mode = 'over';
    f.result = 'landed';
    showTestResult();
  });
}

export function gauge() {
  const f = app.flight;
  const i = $('#gauge i');
  if (i) {
    i.style.width = clamp((f.g / 6) * 100, 2, 100) + '%';
    const s = f.g / f.limit;
    i.style.background = s > 0.85 ? 'var(--red)' : s > 0.65 ? '#f28a1e' : '';
  }
  say(
    f.g.toFixed(1) + ' g',
    f.max > f.st ? 'Stronger than the storms here' : f.hold ? '' : 'Bend it until you trust it, or until it breaks',
  );
}

export function showTestResult() {
  const f = app.flight,
    { r, s, why } = f;
  app.tries++;
  let h, p;
  say('');
  if (f.result === 'landed') {
    const okS = f.max >= f.st;
    h = okS ? 'It can take the weather' : `It held ${f.max.toFixed(1)} g`;
    p = okS
      ? `You pulled ${f.max.toFixed(1)} g and storms at ${r.name} reach about ${f.st.toFixed(1)}. Whatever it has past that is room to grow.`
      : `Storms at ${r.name} reach about ${f.st.toFixed(1)} g, so you don't know yet. Pull harder next time, or build it stronger.`;
  } else if (why === 'wings') {
    const m = s.limit - f.st;
    h = `The wings let go at ${s.limit.toFixed(1)} g`;
    p =
      m < 0
        ? `Storms at ${r.name} reach ${f.st.toFixed(1)} g. In service, that would have been full of people. Shorter wings or a stronger frame would fix it.`
        : m < 0.35
          ? `That's only just past the ${f.st.toFixed(1)} g storms at ${r.name}. Every flight will tire the metal, and it'll crack in ${yearsText(sim.jointLasts(f.d, r, 'wing'))}.`
          : `Storms at ${r.name} only reach ${f.st.toFixed(1)} g, so the metal should last ${yearsText(sim.jointLasts(f.d, r, 'wing'))} there. Both pilots landed safely.`;
  } else if (why === 'tires') {
    h = 'Skinny tires, soft gravel';
    p = 'They dug in and tore the wheels off. Gravel needs fat tires.';
    app.part = 'fat';
  } else {
    h = `It needed ${whole(f.need)} m. You had ${whole(r.strip)}.`;
    p =
      app.tries === 1
        ? 'Everyone walked away. Bigger wings would lift it sooner. So would stronger engines, or less weight.'
        : 'Bigger wings, more power or less weight. Pick one.';
    app.part = 'span';
  }
  if (app.game.planes.length + app.tries > 1 && f.result !== 'landed') {
    app.game.cash -= 0.2;
    p += ' A new test plane costs $0.2M.';
  }
  show(
    'result',
    `<h1>${h}</h1><p>${p}</p><button class="go" style="width:100%" id="fix">${f.result === 'landed' || (why === 'wings' && s.limit > f.st + 0.35) ? 'Back to the plane' : 'Fix the plane'}</button>`,
    'over',
  );
  onTap('#fix', () => {
    app.mode = '';
    showBench();
  });
  save();
}

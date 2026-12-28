// Another airline at one of your places: how it's doing against you, and what you can do about it.
import * as sim from '../sim/index.js';
import * as sound from '../sound.js';
import { showPlaces } from '../play/fleet.js';
import { save } from '../save.js';
import { signed } from './airline.js';
import { redesign } from './bench.js';
import { showPlace } from './place.js';
import { goBack, stopAt } from './trail.js';
import { app } from '../state.js';
import { icon } from '../ui/icons.js';
import { onTap, show } from '../ui/sheet.js';
import { plural, whole } from '../util.js';

const lineFor = (id) => sim.forecast(app.game, app.game.year, [sim.place(id)])[0];

// For the place screen: who else flies there, in one line. Tap it for more. `line` is that place's line from forecast().
export function rivalButton(line) {
  const c = sim.contest(app.game, line);
  if (!c) return '';
  const { name, colors } = sim.rivalOf(c.s);
  return `<button class="opt rival" id="rival"><i class="who" style="background:${colors[0]}"></i><span>${name} ${c.coming ? `is coming in ${c.s.from}` : `takes ${sim.inTen(c.share)} people`}<small>${edge(c)}</small></span>${icon('go', 16)}</button>`;
}
// The main reason people pick one airline over the other
const edge = (c) =>
  !c.yours.daily
    ? "You don't fly there."
    : c.slower
      ? 'Its planes are faster than yours.'
      : c.fewer
        ? 'It flies more often than you.'
        : (app.game.name ?? 1) < sim.rivalOf(c.s).trust
          ? 'People trust it more than you.'
          : 'You have the better planes.';

export function showRival(id) {
  const { game } = app,
    line = lineFor(id),
    c = sim.contest(game, line);
  if (!c) return showPlace(id);
  const { r } = line,
    { name, what } = sim.rivalOf(c.s),
    mine = c.yours.daily > 0,
    sale = game.sold.find((x) => x.id === c.s.sold),
    engine = sim.rivalEngine(c.s, Math.max(game.year, c.s.from)),
    harder = mine && flatOut(id, c);
  showPlaces(id);
  stopAt('rival', () => showRival(id));
  show(
    'rival',
    `<h1>${name} at ${r.name}</h1><p>${what}${sale ? ` It flies your Mk ${sale.mk} here.` : engine ? ` Its planes here have the ${sim.ENGINES[engine].name}.` : ''}</p>
    <p class="ask">${c.coming ? `Starts in ${c.s.from}, and could take` : 'Takes'} ${sim.inTen(c.share)} people</p>
    ${mine ? `<ul class="lines"><li><span>Speed</span><b class="${c.slower ? 'neg' : ''}">${whole(c.yours.kmh)} to its ${whole(c.theirs.kmh)} km/h</b></li><li><span>Round trips a day</span><b class="${c.fewer ? 'neg' : ''}">${c.yours.daily.toFixed(1)} to its ${c.theirs.daily.toFixed(1)}</b></li></ul>` : ''}
    <p class="lead">${outlook(c, mine)}</p>
    ${mine && fastest(r) > c.s.kmh ? `<button class="opt ${c.slower ? 'go' : ''}" id="fast">Design something faster<small>Opens the bench at ${r.name}, with ${whole(target(c, r))} km/h to beat.</small></button>` : mine && c.slower ? `<p class="aside">Nothing you can build yet is faster than its planes. The Shop may have something one day.</p>` : ''}
    ${harder ? `<button class="opt" id="flat">Fly it flat out<small>${name} would take ${sim.inTen(harder.share)}. ${signed(harder.gain)} a year for you, and the metal tires faster.</small></button>` : ''}
    <button class="opt" id="place">${mine ? `See your planes at ${r.name}` : `See ${r.name}`}<small>${mine ? 'Another plane means more flights, and people like that.' : 'What it asks of a plane, and which of yours could go.'}</small></button>
    <div class="row way"><button id="back">Back</button></div>`,
  );
  onTap('#fast', () => {
    const ask = { key: 'kmh', min: target(c, r), words: `${whole(target(c, r))} km/h` };
    redesign(`${name} does ${whole(c.s.kmh)} km/h here. Beat that and people come back to you.`, {
      place: id,
      asks: [ask],
      beat: name,
    });
  });
  onTap('#flat', () => {
    sim.setPace(game, id, 'flat');
    sound.good();
    showRival(id);
  });
  onTap('#place', () => showPlace(id));
  onTap('#back', goBack);
  save();
}
// A bit faster than the better of the two, but never more than anything you could draw for there
const target = (c, r) => Math.min(fastest(r), Math.ceil((Math.max(c.s.kmh, c.yours.kmh) * 1.05) / 10) * 10);
// The top speed of the best engine and wing you own that can use that strip
function fastest(r) {
  const { game } = app,
    engines = sim.choices(game, 'engine').filter((id) => !r.soft || sim.ENGINES[id].soft !== false);
  return Math.max(
    ...engines.flatMap((engine) =>
      sim
        .choices(game, 'wing')
        .filter((wing) => !sim.blocked(game, { ...app.design, engine, wing }))
        .map((wing) => Math.min(sim.ENGINES[engine].top || 620, sim.SLOTS.wing[wing].top || Infinity)),
    ),
  );
}

// How it's going, and how it ends if nothing changes
function outlook(c, mine) {
  const { name } = sim.rivalOf(c.s);
  if (!mine) return `Nobody is standing in its way. If you came, you'd share the crowd.`;
  if (c.coming) return c.drift < 0 ? "You're ready. It won't last long here." : 'You have a year to get ready.';
  if (c.drift < 0)
    return `It's losing money here. Keep this up and ${name} leaves in about ${plural(Math.ceil(c.s.hold / -c.drift), 'year')}.`;
  return c.drift > 0 ? "It's doing well here, and it will send more planes." : 'Neither of you is winning.';
}

// What flying flat out would do, or null if you already are
function flatOut(id, now) {
  const { game } = app,
    was = game.pace[id] || 'steady';
  if (was === 'flat') return null;
  const before = lineFor(id).profit;
  sim.setPace(game, id, 'flat');
  const line = lineFor(id),
    c = sim.contest(game, line);
  sim.setPace(game, id, was);
  return c.share < now.share - 0.005 ? { share: c.share, gain: line.profit - before } : null;
}

// The whole route map, with a small panel so it can be seen. The Map button opens it from the airline and from the design
// screen, to see where every route goes before you pick one.
import * as sim from '../sim/index.js';
import { goToMap, pickOut, showPlaces } from '../play/fleet.js';
import { routeStatus } from './bench.js';
import { showPlace } from './place.js';
import { goBack, stopAt } from './trail.js';
import { app } from '../state.js';
import { $, onTap, show } from '../ui/sheet.js';
import { money, whole } from '../util.js';

let designing = false; // you came from the design screen, so picking a place is picking what to design for

export function openMap(from) {
  designing = from === 'bench';
  if (app.mode !== 'map') goToMap();
  showMap(designing ? app.route : (app.game.planes.find((p) => p.route)?.route ?? app.route));
}

// `id` is the place the panel tells you about
export function showMap(id) {
  const { game } = app,
    r = sim.place(id),
    places = sim.PLACES.filter((p) => sim.canOpen(game, p)),
    later = !sim.canOpen(game, r), // its year hasn't come
    [t] = sim.forecast(game, game.year, [r]);
  stopAt(designing ? 'pick' : 'map', () => {
    if (app.mode !== 'map') goToMap();
    showMap(id);
  });
  showPlaces(null, places);
  pickOut(id);
  show(
    designing ? 'pick' : 'map', // two names, so a game closed here opens on the screen you came from (see save.js)
    `<div class="tabs">${places.map((p) => `<button data-r="${p.id}" class="${p === r ? 'on' : ''}" aria-pressed="${p === r}">${p.name}<i>${status(p)}</i></button>`).join('')}</div>
    <h1>${r.name}</h1><p>${r.what}, ${whole(r.dist)} km away. ${later ? `You can't fly here until ${r.opens}.` : `${whole(t.want)} people a day want to go.${sim.isOpen(game, r) ? '' : ` Costs ${money(r.setup)} to open.`}`}</p>
    <p class="asks">${sim
      .asks(r)
      .filter((a) => !a.text.endsWith('km away'))
      .slice(0, 3)
      .map((a) => `<span>${a.text}</span>`)
      .join('')}</p>
    <div class="row way"><button id="back">Back</button>${designing && later ? '' : `<button class="go" id="go">${designing ? 'Design for here' : 'See this route'}</button>`}</div>`,
  );
  $('.tabs .on')?.scrollIntoView({ block: 'nearest', inline: 'center' });
  onTap('[data-r]', (b) => showMap(b.dataset.r));
  onTap('#back', goBack);
  onTap('#go', () => {
    if (!designing) return showPlace(id);
    app.route = id;
    goBack(); // to the design screen, with this place picked
  });
}

// The small words under a place's name: can the plane on the drawing board go there, or who flies there now?
function status(r) {
  if (designing) return routeStatus(app.design, r);
  const planes = app.game.planes.filter((p) => p.route === r.id);
  if (planes.length) return sim.mkNames(planes, 2);
  return sim.isOpen(app.game, r) ? 'no planes yet' : `${money(r.setup)} to open`;
}

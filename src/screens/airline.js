// The airline: which planes fly where. Owned by the airline management work.
import * as sim from '../sim/index.js';
import { goToMap } from '../play/fleet.js';
import { save } from '../save.js';
import { lastDesign, redesign, routeStatus } from './bench.js';
import { showNextCard } from './cards.js';
import { showEnd } from './end.js';
import { canBuyTech, showTech } from './tech.js';
import { startYear } from './year.js';
import { app } from '../state.js';
import { onTap, show } from '../ui/sheet.js';
import { clamp, money, plural, whole } from '../util.js';

export function showAirline() {
  if (app.game.cash < -3) return showEnd(true);
  if (app.game.year > sim.END_YEAR) return showEnd();
  if (app.mode !== 'map') goToMap();
  if (showNextCard()) return;
  const fc = sim.forecast(app.game),
    free = app.game.planes.filter((p) => p.route == null);
  show(
    'air',
    `${app.game.mk && !app.game.log.length ? '<p style="color:var(--ink);font-weight:600">Your planes are on the routes that suit them. Move them if you know better.</p>' : ''}${fc
      .map((x) => {
        const n = app.game.planes.filter((p) => p.route === x.r.id).length,
          fits = app.game.planes.some((p) => sim.fit(p.d, x.r).ok),
          left = x.want - x.carried;
        return `<div class="rt"><h2>${x.r.name}</h2><div class="step"><button data-m="${x.r.id}" aria-label="One less at ${x.r.name}" ${n ? '' : 'disabled'}>−</button><span class="num">${n}</span><button data-a="${x.r.id}" aria-label="One more at ${x.r.name}" ${fits && free.some((p) => sim.fit(p.d, x.r).ok) ? '' : 'disabled'}>+</button></div><small>${n ? `${whole(x.carried)} of ${whole(x.want)} people a day${left > 12 ? `, <span class="bad">${whole(left)} left behind</span>` : ''}. ${x.profit < 0 ? 'Loses' : 'Makes'} about ${money(Math.abs(x.profit))} a year` : fits ? `${whole(x.want)} people a day are waiting` : `Your plane: ${routeStatus(app.game.planes[0]?.d || app.design, x.r)}`}${n ? wearBar(app.game.planes.filter((p) => p.route === x.r.id)) : ''}</small></div>`;
      })
      .join('')}
  ${free.length ? `<p style="margin:8px 0 0"><b style="color:var(--red)">${plural(free.length, 'plane')} parked.</b> Tap + to send one out.</p>` : ''}<div class="row"><button class="alt" id="des">Design a plane</button><button class="alt" id="shop">Workshop${canBuyTech(app.game) ? ' •' : ''}</button></div><div class="row"><button class="go" id="yr">Fly ${app.game.year}</button></div>${app.game.planes.length && app.game.planes.length < sim.fleetRoom(app.game) && app.game.cash >= sim.stats(lastDesign()).price ? `<button class="alt" style="width:100%;margin-top:8px" id="more">Buy another like the last, ${money(sim.stats(lastDesign()).price)}</button>` : ''}`,
  );
  onTap('[data-m]', (b) => {
    app.game.planes.find((p) => p.route === b.dataset.m).route = null;
    showAirline();
  });
  onTap('[data-a]', (b) => {
    const r = b.dataset.a;
    free.find((p) => sim.fit(p.d, sim.place(r)).ok).route = r;
    showAirline();
  });
  onTap('#des', () => redesign());
  onTap('#shop', () => showTech());
  onTap('#more', () => {
    const l = app.game.planes.at(-1);
    sim.buy(app.game, lastDesign(), 1, l.mk);
    sim.assign(app.game);
    goToMap();
    showAirline();
  });
  onTap('#yr', startYear);
  save();
}

// How worn the most tired of these planes is.
export const wearBar = (ps) => {
  const w = Math.max(...ps.map((p) => p.tired || 0));
  return `<span class="wear"><u><i style="width:${clamp(w * 100, 3, 100)}%"></i></u>${ps.some((p) => p.cracked) ? '<span class="bad">Cracked, still flying</span>' : w < 0.05 ? 'Fresh metal' : `Metal ${Math.round(Math.min(1, w) * 100)}% worn`}</span>`;
};

// What to aim for next: the line on the airline screen, and the whole list behind it. The goals are in sim/goals.js.
import * as sim from '../sim/index.js';
import { showAirline } from './airline.js';
import { app } from '../state.js';
import { onTap, show } from '../ui/sheet.js';
import { shareBar } from '../ui/stripes.js';

// The next goal as one line you can tap, with a bar for how far along it is
export function goalLine() {
  const goal = sim.nextGoal(app.game);
  if (!goal) return '';
  const { share, words } = sim.progress(app.game, goal);
  return `<button class="goal" id="goal"><span><small>Next goal</small><b>${goal.ask}</b></span><small>${words}</small>${words ? shareBar(share) : ''}</button>`;
}

// What a tiny airline could do next. It stands in the goal's place until there are three planes (sim/step.js)
export const stepLine = (step) =>
  `<button class="goal step" id="step"><span><small>Next step</small><b>${step.title}</b></span><small>${step.words}</small>${step.share == null ? '' : shareBar(step.share)}</button>`;

export function showGoals() {
  const { game } = app,
    done = sim.GOALS.filter((g) => game.goals[g.id]).sort((a, b) => game.goals[b.id] - game.goals[a.id]),
    left = sim.GOALS.filter((g) => !game.goals[g.id]),
    row = (name, note) => `<li><span>${name}</span><small>${note}</small></li>`;
  show(
    'goals',
    `<h1>${done.length} of ${sim.GOALS.length} goals</h1><p>You have until the end of ${sim.END_YEAR} to build the best airline you can.</p>
    ${left.length ? `<h2>Still to do</h2><ul class="lines">${left.map((g) => row(g.ask, sim.progress(game, g).words)).join('')}</ul>` : ''}
    ${done.length ? `<h2>Done</h2><ul class="lines">${done.map((g) => row(g.won, game.goals[g.id] > 1 ? game.goals[g.id] : '')).join('')}</ul>` : ''}
    <div class="row done"><button class="go" id="back">Back to the airline</button></div>`,
  );
  onTap('#back', showAirline);
}

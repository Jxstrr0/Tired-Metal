// The saved game, in this browser. An older save still loads: completeGame and completeDesign fill in the gaps.
import { completeDesign, completeGame, END_YEAR } from './sim/index.js';
import { app } from './state.js';

const KEY = 'tired-metal-1';

export function save() {
  const { game, design, tries, stormSeen } = app;
  try {
    localStorage.setItem(KEY, JSON.stringify({ game, design, tries, stormSeen }));
  } catch {} // private browsing can refuse; the game still plays
}

// Loads the saved airline. Returns false if there isn't one worth going back to.
export function load() {
  try {
    const old = JSON.parse(localStorage.getItem(KEY));
    if (!old?.game?.planes?.length || old.game.year > END_YEAR) return false;
    app.game = completeGame(old.game);
    app.design = completeDesign(old.design);
    app.tries = old.tries || 0;
    app.stormSeen = !!old.stormSeen;
    return true;
  } catch {
    return false;
  }
}

// Your best airline so far, in $ millions. Returns the best before this one, or this one if it's better.
export function bestWorth(worth) {
  try {
    const best = +localStorage.getItem(KEY + '-best') || 0;
    if (worth > best) localStorage.setItem(KEY + '-best', worth);
    return Math.max(best, worth);
  } catch {
    return worth;
  }
}

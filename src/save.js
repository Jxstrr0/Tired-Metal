// The saved game. It's kept in this browser, and in your Claude account too when the page has that (see cloud.js),
// because iPhones sometimes clear what a page has stored.
//
// It only saves when a screen has settled, never in the middle of a flight: closing the game then flies it again.
// An older save still loads: completeGame and completeDesign fill in the gaps.
import { cloudWorks, findCloudSave, flushCloud, releaseCloud, sendToCloud } from './cloud.js';
import { completeDesign, completeGame, FIRST_DESIGN, forecast, newGame, place, ROUTES, stats } from './sim/index.js';
import { app } from './state.js';
import { offer } from './ui/notice.js';

const KEY = 'tired-metal-1';
const DESIGNING = ['bench', 'pick', 'build', 'trade', 'result'];
const UNTOUCHED = ['start', 'intro', 'air', 'bench', 'news', 'crack']; // the screens a game can open on

let last = ''; // the last thing saved, without its time
let openedAt = 0; // when the save we opened with was made
let keptYear = 0; // the year of the save in this browser, if it's a good one
let seen = null; // the save in this browser as this tab last read or wrote it

const watchers = []; // told about every save, with its text: the site's cloud backup and Passport (src/site/)
export const onSave = (fn) => watchers.push(fn);

// ---- this browser's storage. It can refuse, in private browsing or when it's full. ----
function read(key) {
  try {
    return localStorage.getItem(key);
  } catch {
    return null;
  }
}
function write(key, text) {
  try {
    localStorage.setItem(key, text);
    if (key === KEY) seen = text;
    return true;
  } catch {
    return false;
  }
}

// ---- packing and unpacking ----
function pack() {
  const { game, design, tries, stormSeen, route, brief, view } = app;
  const screen = (!game.mk && !game.planes.length) || DESIGNING.includes(view) ? 'bench' : 'air'; // mk: it has built something
  return { game, design, tries, stormSeen, route, brief, screen, best: +read(KEY + '-best') || 0 };
}

// Is every field the kind of thing a new game has there: a list, a number, or a table? A bent backup code can say otherwise,
// and a screen that trips on one would stop the game from opening at all. (A null in a new game can become anything.)
const kind = (x) => (Array.isArray(x) ? 'list' : x === null ? 'nothing' : typeof x);
const rightShape = (game) =>
  Object.entries(newGame()).every(([k, v]) => v === null || kind(game[k]) === kind(v)) &&
  game.planes.every((p) => Number.isFinite(p.mk));

// Turns saved text back into a game, or null if it's missing or broken.
export function unpack(text) {
  try {
    const old = JSON.parse(text);
    if (old.game?.year >= 3000) return null; // filling in the gaps and the forecast both count up to it
    const game = completeGame(old.game),
      design = completeDesign(old.design);
    if (!rightShape(game)) return null;
    // play a bit of it, so a broken one is caught here and not on screen
    const numbers = [game.cash, game.year, stats(design).price, ...forecast(game).map((t) => t.profit)];
    if (!numbers.every(Number.isFinite)) return null;
    const screen = old.screen || (game.planes.length ? 'air' : old.tries ? 'bench' : '');
    return { ...old, game, design, screen: screen === 'air' && !game.planes.length && !game.mk ? 'bench' : screen };
  } catch {
    return null;
  }
}

function open(save) {
  app.game = save.game;
  app.design = save.design;
  app.tries = save.tries || 0;
  app.stormSeen = !!save.stormSeen;
  app.brief = save.brief || null;
  app.report = null; // the last flight's, which belonged to the airline before this one
  if (place(save.route)) app.route = save.route;
  if (save.best > (+read(KEY + '-best') || 0)) write(KEY + '-best', save.best);
  openedAt = save.at || 0;
  keptYear = save.game.year;
  last = JSON.stringify({ ...pack(), screen: save.screen });
  return save.screen;
}

// ---- saving ----
// Has the game been played in another tab since this one last looked? Then this one is behind.
function behind() {
  const there = read(KEY);
  return there !== null && there !== seen;
}

export function save() {
  const now = pack(),
    text = JSON.stringify(now);
  if (text === last) return;
  if (behind())
    return offer('This airline was played in another tab, so nothing here is saved.', 'Reload', () => location.reload());
  if (keptYear && keptYear !== app.game.year) write(KEY + '-before', read(KEY)); // last year's, just in case
  keptYear = app.game.year;
  last = text;
  const at = Date.now(),
    whole = JSON.stringify({ ...now, at });
  write(KEY, whole);
  sendToCloud({ at, year: app.game.year, save: whole });
  for (const tell of watchers) tell(whole);
}

// The airline as text, for a backup code.
export const savedText = () => JSON.stringify({ ...pack(), at: Date.now() });

// ---- the airline you had before this one ----
const REPLACED = KEY + '-replaced';
// Has it bought a plane yet? Before that there's nothing to lose.
export const underway = (game) => game.planes.length > 0 || game.log.length > 0;

// Keep this airline beside the next one, so changing your mind is free. If another tab has played on, keep that one.
const putAside = () => {
  const newer = behind() && unpack(read(KEY));
  seen = read(KEY); // whatever comes next replaces it on purpose
  if (newer) return underway(newer.game) && write(REPLACED, seen);
  return underway(app.game) && write(REPLACED, savedText());
};

// The airline that was put aside: { text, game, at }, or null.
export function setAside() {
  const text = read(REPLACED),
    old = unpack(text);
  return old && underway(old.game) ? { text, game: old.game, at: old.at } : null;
}

// A new airline from 1980. The old one is put aside.
export function startOver() {
  putAside();
  app.game = newGame();
  app.game.seed = app.game.era = 1 + Math.floor(Math.random() * 1e6);
  app.design = { ...FIRST_DESIGN };
  app.route = ROUTES[0].id;
  app.brief = app.report = null;
  app.stormSeen = false;
  app.tries = 1; // they've seen the first plane hit the trees
  app.part = 'span';
  app.mode = '';
  save();
}

// Puts a backup in place of this airline, and keeps the one it replaces beside it.
// Returns the screen to go to, or null if the backup is broken.
export function restore(text) {
  const found = unpack(text);
  if (!found) return null;
  if (!putAside() && text === read(REPLACED)) localStorage.removeItem(REPLACED); // it's back, so it isn't aside any more
  const screen = open(found);
  last = '';
  save();
  return screen || 'bench';
}

// The design screen changes with every slider, so it's saved as you leave.
document.addEventListener('visibilitychange', () => {
  if (!document.hidden) return;
  if (app.view === 'bench') save();
  flushCloud();
});

// ---- loading ----
// Opens the saved game. Returns the screen to go to: 'air', 'bench', or '' if there's nothing saved.
// `restart` is called if a newer save turns up in your Claude account later on.
export async function load(restart) {
  const kept = (seen = read(KEY));
  let mine = unpack(kept);
  if (kept && !mine) {
    write(KEY + '-broken', kept); // keep it, so it can be fixed
    mine = unpack(read(KEY + '-before'));
  }
  let screen = mine ? open(mine) : '',
    waiting = !screen;
  const started = JSON.stringify(pack());

  const looking = findCloudSave().then((found) => {
    const theirs = found && unpack(found.save);
    if (!theirs || theirs.at <= openedAt) return releaseCloud();
    const take = () => {
      const to = open(theirs);
      write(KEY, found.save);
      releaseCloud();
      return to;
    };
    if (waiting) screen = take();
    else if (JSON.stringify(pack()) === started && UNTOUCHED.includes(app.view)) restart(take());
    else offer(`Your airline from ${theirs.game.year} is here too.`, 'Go back to it', () => restart(take()));
  });
  // nothing in this browser: give the account a few seconds before calling it a new game
  if (waiting) await Promise.race([looking, new Promise((done) => setTimeout(done, 6000))]);
  waiting = false;
  looking.then(() => {
    if (!write(KEY + '-try', '1') && !cloudWorks())
      offer("This browser won't keep your airline once you close the page.", 'OK');
  });
  return screen;
}

// Your best airline so far, in $ millions. Returns the best before this one, or this one if it's better.
export function bestWorth(worth) {
  const best = +read(KEY + '-best') || 0;
  if (worth > best) write(KEY + '-best', worth);
  return Math.max(best, worth);
}

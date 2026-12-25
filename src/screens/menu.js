// The start screen, Settings and Help. Saves has its own file.
// Every Longlight game has these in the same order: carry on, then Saves, Settings and Help, then the studio line.
import * as sim from '../sim/index.js';
import * as sound from '../sound.js';
import { goToStrip } from '../play/stage.js';
import { playCountsPref, setPlayCounts, track } from '../site/analytics.js';
import { canStamp, openPassport } from '../site/passport.js';
import { SIGN_IN_URL, supporter } from '../site/supporter.js';
import { app, lens } from '../state.js';
import { onTap, paintHud, show } from '../ui/sheet.js';
import { money, plural } from '../util.js';
import { VERSION } from '../version.js';
import { showIntro } from './intro.js';
import { backupDue, showSaves } from './saves.js';

export const link = (href, words) => `<a href="${href}" target="_blank" rel="noopener">${words}</a>`;
const SUPPORT = link('https://longlight.games/support.html', 'Support Longlight');

// The three buttons and the studio line, under the first screen and the start screen
export const menuRow = () => `<div class="row trio"><button class="alt" id="saves">Saves</button><button class="alt" id="settings">Settings</button><button class="alt" id="help">Help</button></div>
  <p class="foot">${supporter.yes() ? '★ Longlight Supporter, thank you<br>' : ''}A ${link('https://longlight.games/', 'Longlight Interactive')} game, made in Canada</p>`;
export function bindMenuRow() {
  onTap('#saves', showSaves);
  onTap('#settings', showSettings);
  onTap('#help', showHelp);
}

// main.js fills this in: it opens the saved game on a screen, 'air' or 'bench'.
export const resume = { go() {} };
let where = ''; // the screen to carry on from, or '' for someone who has only seen the first screen

export function showStart(screen = where) {
  where = screen;
  if (!where) return showIntro();
  const { game } = app,
    p = game.planes.at(-1);
  p ? goToStrip(p.d, p.mk, p.tired) : goToStrip();
  lens.orbit = 2.2;
  show(
    'start',
    `<h1>Tired Metal</h1><p>${summary(game)}</p>
    <button class="go wide" id="on">Continue</button>
    ${backupDue() ? '<button class="need" id="due"><span></span><span>Back up your airline<small>Then a lost phone can\'t take it with it.</small></span></button>' : ''}
    ${menuRow()}`,
    'bench',
  );
  onTap('#on', () => {
    track('game_started', { how: 'continue', year: game.year, planes: game.planes.length });
    app.mode = '';
    resume.go(where);
  });
  onTap('#due', showSaves);
  bindMenuRow();
}

// An airline in one line: "1994, 6 planes, $12.4M"
export const summary = (game) =>
  game.planes.length || game.log.length
    ? `${Math.min(game.year, sim.END_YEAR)}, ${plural(game.planes.length, 'plane')}, ${money(game.cash)}`
    : `${game.year}, and your first plane is still on the drawing board`;

export function showSettings() {
  const counts = playCountsPref() === 'on';
  show(
    'settings',
    `<h1>Settings</h1>
    <button class="opt" id="sound" aria-pressed="${sound.on}">Sound: ${sound.on ? 'on' : 'off'}<small>It stays quiet when your phone is on silent.</small></button>
    <button class="opt" id="counts" aria-pressed="${counts}">Play counts: ${counts ? 'on' : 'off'}<small>Counts which parts of the game get played. No cookies, nothing about who you are, and never your save.</small></button>
    ${canStamp() ? '<button class="opt" id="stamp">Add to Longlight Passport<small>One stamp for every Longlight game you play.</small></button>' : ''}
    <p class="foot">${supporter.yes() ? '★ Longlight Supporter, thank you' : link(SIGN_IN_URL, 'Longlight Supporter? Sign in')}<br>
    ${SUPPORT} · ${link('https://longlight.games/privacy.html', 'Privacy')} · Version ${VERSION}<br>
    ${link('https://longlight.games/', '<img src="icons/longlight.svg" alt="Longlight Interactive" width="150" height="48">')}<br>
    © 2026 Kelbo / Longlight Interactive</p>
    <div class="row"><button class="go" id="back">Done</button></div>`,
  );
  onTap('#sound', () => {
    sound.setOn(!sound.on);
    paintHud();
    showSettings();
  });
  onTap('#counts', () => {
    setPlayCounts(!counts);
    showSettings();
  });
  onTap('#stamp', openPassport);
  onTap('#back', () => showStart());
}

function showHelp() {
  show(
    'help',
    `<h1>How it works</h1>
    <p><b>Design a plane for a place.</b> Each place asks for something different: a short runway, a long trip, thin ice. The bars on the design screen show what your plane can do, and the dark mark is what the place needs.</p>
    <p><b>Test it before you build it.</b> A striped bar means you're not sure yet. Test flights turn guesses into numbers, and only cost you a test plane if you break one.</p>
    <p><b>Fly a year at a time.</b> Tap a place on the map to send planes there and set how hard they work.</p>
    <p><b>Watch the metal.</b> Every storm wears a plane out, and cracks grow until somebody finds them. Look your planes over, then drill, patch or rebuild. If the same joint keeps cracking, change the design.</p>
    <p>You have until ${sim.END_YEAR} to build the best airline you can.</p>
    <div class="row"><button class="go" id="back">Got it</button></div>`,
  );
  onTap('#back', () => showStart());
}

// The line under the ending
export const endRow = () => `<p class="foot">${canStamp() ? '<button class="alt" id="stamp">Add to Longlight Passport</button><br>' : ''}${SUPPORT}</p>`;
export const bindEndRow = () => onTap('#stamp', openPassport);

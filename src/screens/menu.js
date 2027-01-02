// The start page, Settings and Help. Saves has its own file.
// Every Longlight game has these in the same order: carry on, the game's own extra, then Saves, Settings and Help, then the studio line.
import * as sim from '../sim/index.js';
import * as sound from '../sound.js';
import { parkInHangar } from '../play/start.js';
import { prefs, setPref } from '../prefs.js';
import { startOver, underway } from '../save.js';
import { playCountsPref, setPlayCounts, track } from '../site/analytics.js';
import { canStamp, openPassport } from '../site/passport.js';
import { SIGN_IN_URL, supporter } from '../site/supporter.js';
import { app } from '../state.js';
import { $, onTap, panel, sheet, show } from '../ui/sheet.js';
import { calm, money, plural } from '../util.js';
import { VERSION } from '../version.js';
import { backupDue, showSaves } from './saves.js';

export const link = (href, words) => `<a href="${href}" target="_blank" rel="noopener">${words}</a>`;
const SUPPORT = link('https://longlight.games/support.html', 'Support Longlight');

const thanks = () => (supporter.yes() ? '★ Longlight Supporter, thank you' : '');

// main.js fills this in: it opens the saved game on a screen, 'air' or 'bench'. '' is the first take-off.
export const resume = { go() {} };
let where = ''; // the screen to carry on from, or '' for someone who hasn't played yet

export function showStart(screen = where) {
  where = screen;
  parkInHangar();
  show(
    'start',
    `<div class="title"><h1>Tired Metal</h1><p>Run an airline. Design its planes. Keep them in one piece.</p></div>
    <div id="doors">
      ${backupDue() ? '<button id="due">Back up your airline<small>Then a lost phone can\'t take it with it.</small></button>' : ''}
      <div class="band amber"><button class="big" id="on">${where ? `Continue<small>${summary(app.game)}</small>` : `First flight<small>It's ${app.game.year}, and you have $${sim.START_CASH}M</small>`}</button></div>
      ${underway(app.game) || app.game.cash < sim.START_CASH ? '<div class="band red"><button class="big" id="fresh">New airline</button></div>' : '<div class="band red thin"></div>'}
      <div class="band maroon">
        <div class="trio"><button id="saves">Saves</button><button id="settings">Settings</button><button id="help">Help</button></div>
        <p class="foot">${thanks() ? thanks() + '<br>' : ''}A ${link('https://longlight.games/', 'Longlight Interactive')} game, made in Canada</p>
      </div>
    </div>`,
    'start',
  );
  rise();
  onTap('#on', () => {
    if (where) track('game_started', { how: 'continue', year: app.game.year, planes: app.game.planes.length });
    else track('first_flight'); // a new player got past this page. game_started comes a screen later, at Take off
    app.mode = '';
    resume.go(where);
  });
  onTap('#fresh', showFresh);
  onTap('#due', showSaves);
  onTap('#saves', showSaves);
  onTap('#settings', () => showSettings());
  onTap('#help', showHelp);
}

// Loading is over: its three stripes rise into the buttons.
function rise() {
  panel.getAnimations().forEach((a) => a.cancel()); // this page covers the screen, so it doesn't slide up like a panel
  const low = $('#boot .bands');
  if (!low || calm) return;
  low.style.visibility = 'hidden'; // these take over from the same spot
  $('#doors').getAnimations().forEach((a) => a.cancel());
  sheet.querySelectorAll('.band').forEach((band, i) => {
    const up = low.children[i].getBoundingClientRect().top - band.getBoundingClientRect().top;
    band.animate({ transform: [`translateY(${up}px)`, 'none'] }, { duration: 650, easing: 'cubic-bezier(0.3, 0, 0.1, 1)' });
  });
}

// An airline in one line: "1994, 6 planes, $12.4M"
export const summary = (game) =>
  underway(game)
    ? `${Math.min(game.year, sim.lastYear(game))}, ${plural(game.planes.length, 'plane')}, ${money(game.cash)}`
    : `${game.year}, and your first plane is still on the drawing board`;

function showFresh() {
  show(
    'fresh',
    `<h1>Start a new airline?</h1><p>It's 1980 again, with $10M and one plane that can't clear the trees.</p>
    <p>${underway(app.game) ? `The airline you have now (${summary(app.game)}) is put aside. You can bring it back from Saves until you start another.` : 'This one has no planes yet, so it goes.'}</p>
    <div class="row"><button id="back">Keep flying</button><button class="go" id="new">Start in 1980</button></div>`,
  );
  onTap('#back', () => showStart());
  onTap('#new', () => {
    startOver();
    track('game_started', { how: 'again' });
    resume.go('bench');
  });
}

// ---- Settings ----
// One setting: its name, a line about the choice that's on, and the choices as { value: words }.
const setting = (id, name, about, choices, now) =>
  `<div class="set" role="group" aria-label="${name}"><b>${name}</b><small>${about}</small><div class="picks">${Object.entries(choices)
    .map(([v, words]) => `<button data-set="${id}" data-v="${v}" aria-pressed="${v === now}" class="${v === now ? 'on' : ''}">${words}</button>`)
    .join('')}</div></div>`;

const GRAPHICS = {
  auto: 'As sharp as your phone can keep smooth.',
  sharp: 'Always at its sharpest, even if that makes it slower.',
  saver: 'A softer picture at 30 frames a second. Good for an older or a warm phone.',
};
const MOTION = {
  phone: "Follows your phone's Reduce Motion setting.",
  full: 'The view shakes, and smoke and dust fly.',
  less: 'No shaking view, less smoke and dust.',
};
// What each choice does when it's tapped
const SET = {
  sound(v) {
    if (v !== 'off') setPref('volume', v);
    sound.setOn(v !== 'off');
  },
  music: (v) => setPref('music', v),
  text: (v) => setPref('text', v),
  graphics: (v) => setPref('graphics', v),
  motion: (v) => setPref('motion', v),
  counts: (v) => setPlayCounts(v === 'on'),
};

function showSettings() {
  show(
    'settings',
    `<div class="long"><h1>Settings</h1>
    ${setting('sound', 'Sound', 'It stays quiet when your phone is on silent.', { off: 'Off', low: 'Low', full: 'Full' }, sound.on ? prefs.volume : 'off')}
    ${setting('music', 'Music', 'Quiet tunes in the hangar and over the map. Turn it off to play your own.', { off: 'Off', on: 'On' }, prefs.music)}
    ${setting('text', 'Text size', 'Large makes the small words bigger. Long screens scroll a little more.', { normal: 'Normal', large: 'Large' }, prefs.text)}
    ${setting('graphics', 'Graphics', GRAPHICS[prefs.graphics], { auto: 'Auto', sharp: 'Sharp', saver: 'Battery saver' }, prefs.graphics)}
    ${setting('motion', 'Shake and smoke', MOTION[prefs.motion], { phone: 'Auto', full: 'Full', less: 'Less' }, prefs.motion)}
    ${setting('counts', 'Play counts', 'Counts which parts of the game get played and how smoothly it ran. No cookies, nothing about who you are, and never your save.', { off: 'Off', on: 'On' }, playCountsPref())}
    ${canStamp() ? '<button class="opt" id="stamp">Add to Longlight Passport<small>One stamp for every Longlight game you play.</small></button>' : ''}
    <div class="foot credits">
      <p>${thanks() || link(SIGN_IN_URL, 'Longlight Supporter? Sign in')}</p>
      <p>${SUPPORT} · ${link('https://longlight.games/privacy.html', 'Privacy')}</p>
      <p>${link('https://longlight.games/', '<img src="icons/longlight.svg" alt="Longlight Interactive" width="150" height="48">')}</p>
      <p>Tired Metal ${VERSION}<br>© 2026 Kelbo / Longlight Interactive<br>Made with three.js, Righteous and Outfit<br>Music made with ElevenLabs</p>
    </div></div>
    <div class="row done"><button class="go" id="back">Done</button></div>`,
  );
  onTap('[data-set]', (b) => {
    const { set, v } = b.dataset,
      down = $('.long').scrollTop;
    SET[set](v);
    showSettings(); // paint it again, and stay where you were
    $('.long').scrollTop = down;
    sheet.querySelector(`[data-set="${set}"][data-v="${v}"]`).focus({ preventScroll: true });
  });
  onTap('#stamp', openPassport);
  onTap('#back', () => showStart());
}

// ---- Help ----
const TOPICS = [
  ['Two sides to it', "The Airline has your planes, routes and money. The Factory is where you design and test planes, buy new parts and sell your designs. The switch at the top of the screen shows which one you're in. Tap Airline from anywhere to get back to your routes and the Fly button, and Factory to get to your designs. Back goes to the screen you came from."],
  ['Design a plane for a place', "Each place asks for something different: a short runway, a long trip, thin ice. The bars on the design screen show what your plane can do, and the dark mark is what the place needs."],
  ['Test it before you build it', "The pale end of a bar means you're not sure yet. Test flights turn guesses into numbers, and only cost you a test plane if you break one."],
  ['Fly twice a year', 'Every year has a spring flight and a fall flight, and you can fix, move or buy planes before each. The Map button shows every route before you pick one. Tap a place on the map to send planes there and set how hard they work. The further a plane is along its line, the more of the crowd it carries. Tap the map while they fly to hurry them along.'],
  ['Know the seasons', "Most places have a busy half of the year and a quiet one. Islands and cities fill up in summer and fall, beaches and ski towns in winter and spring. In the busy half more people go, and they pay more. So do your hangar work in the quiet half, move planes to where the crowds are, or have a route ease off every year when it's quiet, which is kinder to the metal. Icebound's strip melts in July."],
  ['Skip the quiet years', "Skip ahead flies one season after another by itself. It stops when something needs you: a crack that could soon give out, a job you could do, a rival on the way, news, a new engine, or enough money for what you've been saving for. Nothing you already knew about stops it, and you can stop it yourself any time."],
  ['Watch the metal', 'Every storm wears a plane out, and cracks grow until somebody finds them. A break in the stripes behind a plane is a crack you know about. Look your planes over, then drill, patch or rebuild. If the same joint keeps cracking, change the design.'],
  ['Put money into inventions', `The Shop, in the Factory, has new engines, wings and more to work on, two at a time. You pay a part before each flight, and it's ready in a year or two. New planes can have them, and other airlines pay you a licence to use each one while it's new. So a small airline with a lot of ideas can make a good living.`],
  ['Be the biggest', `At the end of ${sim.END_YEAR}, every airline is ranked by its size: money, planes, places, people carried and planes sold. Tap Biggest airlines, above your routes, to see where you stand and what would help. Afterwards you can play on.`],
];

function showHelp() {
  show(
    'help',
    `<div class="long"><h1>How it works</h1>
    ${TOPICS.map(([name, words]) => `<h2>${name}</h2><p>${words}</p>`).join('')}</div>
    <div class="row done"><button class="go" id="back">Got it</button></div>`,
  );
  onTap('#back', () => showStart());
}

// The line under the ending
export const endRow = () => `<p class="foot">${canStamp() ? '<button id="stamp">Add to Longlight Passport</button><br>' : ''}${SUPPORT}</p>`;
export const bindEndRow = () => onTap('#stamp', openPassport);

// Who's the biggest: the line on the airline screen, the list behind it, and the pieces the report and the ending share.
// How size is worked out is in sim/companies.js.
import * as sim from '../sim/index.js';
import { showAirline } from './airline.js';
import { goBack, stopAt } from './trail.js';
import { app } from '../state.js';
import { icon } from '../ui/icons.js';
import { onTap, show } from '../ui/sheet.js';
import { shareBar, stripe } from '../ui/stripes.js';
import { money, plural, whole } from '../util.js';

export const placeWords = ({ place, of }) => `${ordinal(place)} of ${of}`;
const ordinal = (n) => n + (['', 'st', 'nd', 'rd'][n] || 'th'); // there are never more than a few
const YOU = '#d93a16';
const paintOf = (who) => (who === 'you' ? YOU : sim.RIVALS[who].colors[0]);

// How far it is to the next airline up, or how far ahead you are
export function gapWords({ me, above, below }) {
  if (above) return `${whole(above.size - me.size + 1)} more to pass ${sim.nameOf(above.who)}`;
  return below ? `${whole(me.size - below.size)} ahead of ${sim.nameOf(below.who)}` : '';
}

// Where you stand, as one line you can tap
export function rankLine() {
  const rank = sim.yourRank(app.game);
  return `<button class="goal" id="rank"><span><small>Biggest airlines</small><b>You're ${placeWords(rank)}</b></span><small>${gapWords(rank)}</small></button>`;
}

// The same for the yearly report, with a bar for how close you are to the next one up
export function rankReport() {
  const rank = sim.yourRank(app.game),
    { me, above } = rank;
  return `<div class="worth"><b>Your size is ${whole(me.size)}, ${placeWords(rank)}</b>${shareBar(above ? me.size / above.size : 1)}<small>${gapWords(rank)}. Your airline is worth ${money(me.facts.worth)}.</small></div>`;
}

// Every airline as a bar, the biggest first. With `on`, each of the others can be tapped, and that one is the one picked.
export function sizeBars(list, on) {
  const top = Math.max(1, list[0].size);
  return list
    .map(({ who, size }, i) => {
      const bar = stripe({ name: sim.nameOf(who), v: size / top, i, of: list.length, words: whole(size), color: paintOf(who) });
      return on && who !== 'you' ? `<button class="sink" data-who="${who}" aria-pressed="${who === on}">${bar}${icon('go', 16)}</button>` : `<div class="sink">${bar}</div>`;
    })
    .join('');
}

// Everyone's size over the years, a line each in the colours of the bars
export function sizeGraph(game) {
  const years = game.sizes;
  if (years.length < 2) return '';
  const W = 340,
    H = 110,
    first = years[0].year,
    span = years.at(-1).year - first,
    all = ['tamarack', 'nickel', 'sundog', 'you'], // yours last, so it's drawn on top
    top = Math.max(1, ...years.flatMap((y) => all.map((who) => y[who] || 0)));
  const line = (who, list, look = '') => {
    const points = list.map((y) => `${(((y.year - first) / span) * W).toFixed(1)},${(H - (y[who] / top) * (H - 4)).toFixed(1)}`);
    return points.length > 1 ? `<polyline points="${points.join(' ')}" stroke="${paintOf(who)}" class="${who === 'you' ? 'you' : ''} ${look}"/>` : '';
  };
  const guessed = years.findLastIndex((y) => y.guess),
    lines = all.map((who) =>
      who === 'you' ? line(who, years.slice(0, guessed + 1), 'guess') + line(who, years.slice(Math.max(0, guessed))) : line(who, years.filter((y) => y[who] != null)),
    );
  return `<figure class="sizes"><svg viewBox="0 -2 ${W} ${H + 4}" role="img" aria-label="Everyone's size, from ${first} to ${years.at(-1).year}">${lines.join('')}</svg><figcaption><span>${first}</span>${guessed > 0 ? `<span>Your dotted years are a good guess</span>` : ''}<span>${years.at(-1).year}</span></figcaption></figure>`;
}

// What each part of your size is, in words
const people = (n) => (n >= 1e6 ? `${(n / 1e6).toFixed(1)} million` : whole(Math.round(n / 1000) * 1000));
const PART_WORDS = {
  worth: (v) => `${money(v)} in money and planes`,
  planes: (v) => `${plural(v, 'plane')} flying`,
  places: (v) => plural(v, 'place'),
  people: (v) => `${people(v)} people last year`,
  sold: (v) => `${plural(v, 'plane')} sold to others`,
};
const SHORT = { worth: money, planes: whole, places: whole, people, sold: whole };

// `who`: the airline to put yours beside. To begin with, the next one up.
export function showRanks(who) {
  const { game } = app,
    rank = sim.yourRank(game),
    { list, me } = rank,
    other = list.find((x) => x.who === who) || rank.above || rank.below,
    name = sim.nameOf(other.who),
    last = sim.lastYear(game);
  stopAt('ranks', () => showRanks(who));
  show(
    'ranks',
    `<h1>You're ${placeWords(rank)}</h1><p>${game.on ? `You're playing on, until ${last}.` : `Whoever is biggest at the end of ${last} comes out on top.`} ${gapWords(rank)}.</p>
    <div class="sinks">${sizeBars(list, other.who)}</div>
    <h2 class="sub">What makes up your ${whole(me.size)}</h2>
    <ul class="lines points">${sim.SIZE_PARTS.map(({ id }) => `<li><span>${PART_WORDS[id](me.facts[id])}<small class="${other.parts[id] > me.parts[id] ? 'bad' : ''}">${name}: ${SHORT[id](other.facts[id])}</small></span><b>${whole(me.parts[id])}</b></li>`).join('')}</ul>
    <p class="aside">You get 1 for each $1M, 3 for a plane, 5 for a place, 1 for every 10,000 people, and 2 for each plane you sell to another airline. A rival that gives up on one of your places shrinks.</p>
    ${game.sizes.length > 1 ? `<h2 class="sub">Over the years</h2>${sizeGraph(game)}` : ''}
    <div class="row way"><button id="back">Back</button></div>`,
  );
  onTap('[data-who]', (b) => showRanks(b.dataset.who));
  onTap('#back', goBack);
}

// Once, for an airline that began when the game still ended in 2025
export function showLonger() {
  const { game } = app,
    rank = sim.yourRank(game);
  show(
    'longer',
    `<h1>The game goes on to ${sim.END_YEAR} now</h1><p>Your airline carries on right where it was. At the end, whoever is biggest comes out on top, and you're ${placeWords(rank)} today.</p>
    <div class="sinks">${sizeBars(rank.list)}</div>
    <div class="row"><button class="go wide" id="ok">Carry on</button></div>`,
  );
  onTap('#ok', () => {
    game.seen.longer = true;
    showAirline();
  });
}

// Why a route makes more or less than it did, in plain words, and what to do about it. The sums are in sim/change.js.
import * as sim from '../sim/index.js';
import { money, plural, tiny } from '../util.js';

const months = (years) => plural(Math.max(1, Math.round(years * 12)), 'month');
const list = (names) => (names.length > 3 ? `${names.length} planes` : names.join(', ').replace(/, ([^,]*)$/, ' and $1'));

// One reason: [when it went down, when it went up]. `x` is the reason, and `now` is true for the year ahead, false for one that's over.
const WORDS = {
  more: (x, now) => {
    const them = list(x.names);
    return x.fresh ? [`${them} joined and hasn't paid off yet`.replace("hasn't", x.names.length > 1 ? "haven't" : "hasn't"), `${them} joined`] : Array(2).fill(`${them} ${now ? 'will fly' : 'flew'} for more of the year`);
  },
  less: (x, now) => Array(2).fill(x.gone ? `${list(x.names)} left` : `${list(x.names)} ${now ? 'will fly' : 'flew'} for less of the year`),
  half: (x) => [`you flew there for only half the year`, x.first ? 'you flew there all year' : 'you flew there for only half the year'],
  away: (x, now) => [`${x.plane} ${now ? 'is' : 'was'} in the hangar for ${months(x.share)}`, `${x.plane} spends less time in the hangar`.replace('spends', now ? 'spends' : 'spent')],
  fuel: (x, now) => [`fuel ${now ? 'costs' : 'cost'} ${percent(x.by)} more`, `fuel ${now ? 'costs' : 'cost'} ${percent(-x.by)} less`],
  care: (x, now) => [`looking after older planes ${now ? 'costs' : 'cost'} more`, `looking after the planes ${now ? 'costs' : 'cost'} less`],
  people: (x, now) => [`fewer people ${now ? 'want' : 'wanted'} to fly`, `more people ${now ? 'want' : 'wanted'} to fly`],
  rival: (x, now) => [`another airline ${now ? 'takes' : 'took'} more of the people`, `the other airline ${now ? 'takes' : 'took'} fewer of the people`],
  trust: (x, now) => [`fewer people ${now ? 'trust' : 'trusted'} you after a plane broke`, `people ${now ? 'trust' : 'trusted'} you more again`],
  pace: () => ['the planes flew less often', 'the planes flew more often'],
  fares: (x, now) => [`tickets ${now ? 'sell' : 'sold'} for less everywhere`, `tickets ${now ? 'sell' : 'sold'} for more everywhere`],
  style: (x, now) => [`the engines are out of date, so seats ${now ? 'sell' : 'sold'} for less`, `newer engines ${now ? 'sell' : 'sold'} seats for more`],
  slow: (x, now) => [`people ${now ? 'pay' : 'paid'} less for slow planes`, `faster planes ${now ? 'sell' : 'sold'} seats for more`],
};
const percent = (share) => `${Math.max(1, Math.round(share * 100))}%`;

// What helps, when it went down
const HELPS = {
  away: 'It earns nothing in the hangar, but its crew still gets paid. A plane on standby would step in.',
  fuel: 'On the Money screen you can fix the fuel price for three years.',
  care: 'A newer plane costs less to look after.',
  people: 'Flying with fewer empty seats helps until they come back.',
  rival: 'More flights or a faster plane would win some back.',
  trust: 'They forgive you a little every year, as long as nothing else breaks.',
  pace: 'You can change how hard you fly it below.',
  fares: 'Full planes that are cheap to run get through this best.',
  style: 'An overhaul can put in newer ones, once the Shop has them.',
  slow: 'A faster plane would earn more here.',
};

// "fuel cost 18% more, and Mk 3A was in the hangar for 5 months", or nothing when it was a bit of everything
export const reasons = (c, now = false) => c.reasons.map((x) => WORDS[x.id](x, now)[c.change < 0 ? 0 : 1]).join(', and ');
export const upFirst = (s) => s[0].toUpperCase() + s.slice(1);

// A short line for a route on the airline screen: only when it's bad news, and only the main reason
export function warning(c) {
  if (!c || c.change > 0) return '';
  const why = reasons({ ...c, reasons: c.reasons.slice(0, 1) }, true) || 'a bit of everything';
  return `<small class="why"><b class="bad">${money(-c.change)} less than last year:</b> ${why}</small>`;
}

// The whole story, for the page of one route: what it made last year, what's different, and what helps
export function story(c, year) {
  if (!c) return '';
  const why = reasons(c, true),
    help = c.change < 0 && HELPS[c.reasons[0]?.id],
    made = tiny(c.was) ? 'about broke even' : `${c.was < 0 ? 'lost' : 'made'} ${money(Math.abs(c.was))}`;
  return `<p class="why">In ${year} it ${made}. ${year + 1} should bring ${money(Math.abs(c.change))} ${c.change < 0 ? '<b class="bad">less</b>' : '<b>more</b>'}${why ? `, because ${why}` : ', from a bit of everything'}.${help ? ` ${help}` : ''}</p>`;
}

// For the year's report: the routes that changed the most, and why
export function whatChanged(game) {
  const all = sim.changes(game).slice(0, 3);
  if (!all.length) return '';
  const row = (c) =>
    `<li><b>${sim.place(c.id).name}</b><b class="${c.change < 0 ? 'neg' : ''}">${c.change < 0 ? '' : '+'}${money(c.change)}</b><small>${upFirst(reasons(c) || 'a bit of everything')}</small></li>`;
  return `<h2 class="sub">What changed since ${game.year - 2}</h2><ul class="changed">${all.map(row).join('')}</ul>`;
}

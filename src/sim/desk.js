// What needs you this year. The airline runs itself as you left it, so this list is short on
// purpose: the three things most worth a decision, each with somewhere to go and do it.
import { credit, short, strain } from './bank.js';
import { KINDS, standing } from './contracts.js';
import { worry } from './finding.js';
import { bestPlace, bother, forecast, roomLeft, saleValue, typeCosts, yearsLeft } from './manage.js';
import { place } from './places.js';
import { contest, rivalOf } from './rivals.js';
import { answers, askWords, showroom } from './sales.js';

const M = (v) => `$${Math.abs(v).toFixed(1)}M`,
  n0 = (v) => Math.round(v).toLocaleString('en-CA');
const count = (n) => ['No', 'One', 'Two', 'Three'][n] || String(n);
export const inTen = (share) => `${Math.max(1, Math.round(share * 10))} in 10`;
export const planeName = (p) => `Mk\u00a0${p.mk || 1}`; // a space that never ends a line

// Each item is { key, rank, title, words, go: [screen, what], offer }, highest rank first. `offer` marks what you can turn down. Only the first one shows its words, so
// a title has to make sense without them.
export function desk(game, { max = 3 } = {}) {
  const out = [],
    add = (rank, key, title, words, go, offer = false) => out.push({ rank, key, title, words, go, offer });
  const fc = forecast(game),
    need = short(game);
  if (need)
    add(
      100,
      'short',
      `You're ${M(need)} short`,
      credit(game) > 0.05
        ? 'Borrow against the planes, or sell one.'
        : 'The bank has lent all it will. Sell a plane to keep flying.',
      ['bank'],
    );
  else if (strain(game) > 0.9)
    add(
      70,
      'loan',
      'The bank is getting nervous',
      `You owe ${M(game.loan)} and your planes are worth less every year. Pay some back before they ask.`,
      ['bank'],
    );

  for (const o of game.deals || []) {
    const st = standing(game, o, fc),
      r = place(o.place),
      now = game.year >= o.from;
    if (st.ok) continue;
    const cost = !now
      ? `It starts in ${o.from}.`
      : o.strikes
        ? 'Miss again and you lose the contract.'
        : `It costs ${M(o.fine)} a year until it's fixed.`;
    add(!now ? 55 : o.strikes ? 90 : 80, 'deal' + o.id, `${KINDS[o.kind].who} ${now ? "isn't happy" : 'is waiting'}`, `${r.name}: ${st.why}. ${cost}`, [
      'deal',
      o.id,
    ]);
  }
  for (const o of game.offers || []) {
    const st = standing(game, o, fc),
      state = st.ok ? 'You already do it.' : st.have.length ? `${st.why}.` : "You'd need a new plane for it, so it's up to you.";
    add(
      48,
      'offer' + o.id,
      `${KINDS[o.kind].who} has a job for you`,
      `At ${place(o.place).name}, ${M(o.pay)} a year for ${o.years} years. ${state}`,
      ['deal', o.id],
      true,
    );
  }
  for (const o of game.orders || []) {
    const p = showroom(game).find((p) => answers(o, p.d).ok);
    add(
      47,
      'order' + o.id,
      `${rivalOf(o).name} wants ${o.n} planes`,
      `For ${place(o.place).name}: ${askWords(o)}. ${p ? `Your ${planeName(p)} would do.` : "You don't have one like that."}`,
      ['order', o.id],
      true,
    );
  }
  for (const t of fc) {
    if (!t.planes.length) continue;
    const c = contest(game, t);
    if (!c || (!c.coming && c.drift < 1)) continue;
    const name = rivalOf(c.s).name;
    add(
      c.coming ? 58 : 30,
      'rival' + t.r.id,
      c.coming ? `${name} is coming to ${t.r.name}` : `${name} is winning at ${t.r.name}`,
      c.coming
        ? `In ${c.s.from}, with a plane that does ${n0(c.s.kmh)} km/h. Yours ${c.slower ? `does ${n0(c.yours.kmh)}` : 'is as fast'}.`
        : `It takes ${inTen(c.share)} people. ${c.slower ? 'Its planes are faster.' : c.fewer ? 'It flies more often.' : 'People trust it more.'}`,
      ['rival', t.r.id],
    );
  }
  for (const p of game.planes) {
    const w = worry(game, p); // from what the player knows, never the hidden truth
    if (w.level)
      add(
        w.level > 1 ? 75 : 40,
        'metal' + p.id,
        `${planeName(p)} ${w.id ? 'is cracked' : 'needs a look'}`,
        `${p.route ? `At ${place(p.route).name}. ` : ''}${w.words}`,
        ['plane', p.id],
      );
  }

  for (const t of fc) {
    if (!t.planes.length) continue;
    const full = t.room ? t.carried / t.room : 1,
      left = t.want - t.carried;
    const tired = t.planes.map(([p]) => ({ p, y: yearsLeft(game, p, t.r) })).sort((a, b) => a.y - b.y)[0];
    if (tired.y < 1.5 && !(tired.p.tired >= 1))
      add(
        60,
        'worn' + tired.p.id,
        `${t.r.name} is wearing out ${planeName(tired.p)}`,
        `The metal cracks in about ${tired.y < 0.75 ? 'a season' : 'a year'} there. Move it, rest it or bring it in.`,
        ['plane', tired.p.id],
      );
    if (t.profit < -0.05)
      add(
        50 + Math.min(10, -t.profit * 5),
        'loss' + t.r.id,
        `${t.r.name} loses ${M(t.profit)} a year`,
        full < 0.6
          ? `${n0((1 - full) * 100)}% of the seats fly empty. A smaller plane would do.`
          : 'The plane costs more to run than the tickets bring in.',
        ['place', t.r.id],
      );
    else if (left > Math.max(15, t.want * 0.35) && roomLeft(game) > 0)
      add(
        20 + (left / t.want) * 15,
        'left' + t.r.id,
        `${n0(left)} left behind at ${t.r.name}`,
        "That's how many people a day couldn't get a seat.",
        ['place', t.r.id],
      );
  }

  // Small earners stop paying their way once the airline is big
  const small = fc
    .flatMap((t) => t.planes.map(([p, y]) => ({ p, r: t.r, earns: y.profit })))
    .filter((x) => x.earns > 0 && x.earns < bother(fc))
    .sort((a, b) => a.earns - b.earns)[0];
  if (small)
    add(
      30,
      'small' + small.p.id,
      `${planeName(small.p)} at ${small.r.name} isn't worth the trouble`,
      `It earns ${M(small.earns)} a year, and one more plane in the air costs the office ${M(bother(fc))}.`,
      ['plane', small.p.id],
    );

  // p.standby means the player parked it on purpose
  const idle = game.planes.filter((p) => p.route == null && !p.standby);
  if (idle.length) {
    const one = idle.length === 1,
      b = bestPlace(game, idle[0]),
      work = b && b.worth > Math.max(0.1, bother(fc));
    add(
      work ? 52 : 22,
      'idle',
      `${count(idle.length)} ${one ? 'plane has' : 'planes have'} nothing to do`,
      work
        ? `${planeName(idle[0])} would earn about ${M(b.adds)} a year at ${place(b.id).name}.`
        : `Keep ${one ? 'it' : 'them'} on standby, or sell for ${M(idle.reduce((a, p) => a + saleValue(game, p), 0))}.`,
      ['plane', idle[0].id],
    );
  }
  const types = typeCosts(game),
    cost = types.reduce((a, t) => a + t.cost, 0);
  if (types.length > 1 && cost > 0.5)
    add(
      18,
      'types',
      `${types.length + 1} different designs`,
      `Parts and training for the extra ones cost ${M(cost)} a year.`,
      ['fleet'],
    );

  // one line for each place or plane is enough, and the most serious one wins
  const seen = new Set();
  return out
    .sort((a, b) => b.rank - a.rank)
    .filter((x) => {
      const k = x.go.join();
      return !seen.has(k) && seen.add(k);
    })
    .slice(0, max);
}

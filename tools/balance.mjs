// Plays the airline by formula: random designs, sorted into "one good plane" and "three cheap ones".
import * as M from '../sim.js';
const R = (a, b, s) => Math.round((a + Math.random() * (b - a)) / s) * s;
const rnd = eng => { const d = { fat: Math.random() < .75, eng }; for (const k in M.LIMITS) d[k] = R(...M.LIMITS[k]); return d; };
export function play(d0, n, how, buyMore = true, fix = true) {
  const S = M.newGame(); S.seed = 1 + Math.floor(Math.random() * 1e6); let d = d0, out = { torn: 0, crack: 0, nets: [] };
  M.buy(S, d, n, 1); if (S.planes.length < n) return null; M.assign(S);
  while (S.year <= M.YEARS[1]) {
    const c = M.newlyCracked(S); if (c.length) { out.crack++; if (fix) M.repair(S, c); }
    if (S.year === M.NEW_ENGINE) { if (how === 'overhaul') M.doOverhaul(S, S.planes); if (how === 'replace') { S.cash += S.planes.reduce((a, p) => a + M.resale(p, S.year), 0); S.planes = []; d = { ...d, eng: 1 }; M.buy(S, d, n, 2); } else if (how === 'overhaul') d = M.overhaul(d).d; }
    if (buyMore && S.cash > M.stats(d).price + .5 && S.planes.length < 7) { const base = M.forecast(S).reduce((a, t) => a + t.profit, 0); M.buy(S, d, 1, 1); M.assign(S); const g = M.forecast(S).reduce((a, t) => a + t.profit, 0) - base, p = S.planes.at(-1), left = M.YEARS[1] - S.year + 1; if (g * left < M.stats(d).price * .5) { S.planes.pop(); S.cash += M.stats(d).price; } }
    M.assign(S, true); const r = M.flyYear(S); out.torn += r.ev.length; out.nets.push(+r.net.toFixed(1));
  }
  out.worth = M.worth(S); out.planes = S.planes.length; return out;
}
if (process.argv[1].endsWith('balance.mjs')) {
  const f = d => `${d.seats} seats, span ${d.span}, ${d.hp} hp, ${d.fuel} kg, frame ${d.frame.toFixed(2)}, ${d.fat ? 'fat' : 'skinny'}`;
  const avg = (d, n, how, a, b) => { let t = 0, o; for (let i = 0; i < 12; i++) { o = play(d, n, how, a, b); if (!o) return null; t += o.worth; } return { ...o, worth: t / 12 }; };
  const only = process.argv[2];   // ONE, TWO or THREE runs just that group
  for (const [label, n, lo, hi] of [['ONE GOOD', 1, 6.2, 10], ['TWO', 2, 4, 5], ['THREE CHEAP', 3, 0, 3.33]].filter(x => !only || x[0].startsWith(only))) {
    let L = []; for (let i = 0; i < 60000 && L.length < 1500; i++) { const d = rnd(0), p = M.stats(d).price; if (p < lo || p > hi) continue; const ok = M.ROUTES.filter(r => M.fit(d, r).ok).length; if (!ok) continue; const o = play(d, n, 'overhaul'); L.push([o.worth, d, ok]); }
    L.sort((a, b) => b[0] - a[0]);
    console.log(`\n${label}: median ${L[L.length >> 1][0].toFixed(1)}, top 10% ${L[Math.floor(L.length * .1)][0].toFixed(1)}`);
    for (const [, d, ok] of L.slice(0, 3)) { const s = M.stats(d); console.log(f(d), `| $${s.price.toFixed(1)}M ${s.limit.toFixed(1)}g ${s.kmh | 0} km/h need ${s.need(true) | 0} range ${s.range | 0} fits ${ok}`); for (const h of ['overhaul', 'replace', 'asis']) { const o = avg(d, n, h); console.log('   ', h, o.worth.toFixed(1), 'planes', o.planes, 'cracks', o.crack, 'torn', o.torn, o.nets.join(' ')); } }
  }
}

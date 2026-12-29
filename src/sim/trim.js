// The same plane without what it doesn't need. A big jet is easy to overdo: engines that could lift it twice, or a frame built for
// refits it will never have, can double its price, and the fuel for them keeps it from getting anywhere.
// It only touches the engines, the fuel and the frame. The body, the wings and every part you picked stay.
import { stats } from './design.js';
import { lasts } from './fatigue.js';

const WORTH = { least: 2, share: 0.12 }; // say nothing unless it saves this much: $M a plane, and a share of the price
const LASTS = 25; // years of metal is plenty

// { d, saves ($M a plane), hp, count, frame (true for the ones that changed) }, or null when there's little to gain.
// `judge(design)` is the list of checks at `r`, from what the player knows. `limits` are the sliders' ends.
export function trim(d, r, judge, limits) {
  const now = stats(d),
    years = Math.min(LASTS, lasts(d, r)),
    least = 0.97 * now.kmh; // no slower than you'd notice
  const good = (x) => stats(x).kmh >= least && lasts(x, r) >= years && judge(x).every((c) => c.ok);
  let best = null;
  for (let count = 2; count <= (d.count || 2); count++)
    for (const frame of frames(d.frame)) {
      // the least power that does it: the price only climbs from there
      const at = (hp) => fuelled({ ...d, count, frame, hp }, judge, limits.fuel);
      let [lo, hi] = [limits.hp[0], d.hp];
      if (!good(at(hi))) continue;
      while (hi - lo > (limits.hp[1] - limits.hp[0]) / 60) {
        const hp = Math.ceil((lo + hi) / 2 / limits.hp[2]) * limits.hp[2];
        if (hp >= hi) break;
        if (good(at(hp))) hi = hp;
        else lo = hp;
      }
      const x = at(hi),
        { price } = stats(x);
      if (!best || price < best.price) best = { x, price };
    }
  const saves = best ? now.price - best.price : 0;
  if (saves < Math.max(WORTH.least, now.price * WORTH.share)) return null;
  const { x } = best;
  return { d: x, saves, hp: x.hp !== d.hp, count: x.count !== (d.count || 2), frame: x.frame !== d.frame };
}
// From light to what it has now
const frames = (most) => [0.9, 1.1, 1.3, 1.5].filter((f) => f < most - 0.05).concat(most);

// With enough fuel to get there and a little over, and no more
function fuelled(x, judge, [least, most, step]) {
  for (let i = 0; i < 2; i++) {
    const c = judge(x).find((c) => c.id === 'range');
    if (!c) return x;
    x = { ...x, fuel: Math.min(most, Math.max(least, Math.ceil((x.fuel * c.limit * 1.04) / Math.max(1, c.lo) / step) * step)) };
  }
  return x;
}

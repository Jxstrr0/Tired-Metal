// Small helpers for numbers and words.
export const money = (v) => (v < 0 ? '−' : '') + '$' + Math.abs(v).toFixed(1) + 'M';
export const tiny = (v) => Math.abs(v) < 0.05; // would read as $0.0M, so say it in words or leave it out

const commas = new Intl.NumberFormat('en-CA'); // made once: making one is slow, and sliders ask for a lot of numbers
export const whole = (v) => commas.format(Math.round(v));

export const clamp = (v, a, b) => Math.max(a, Math.min(b, v));

// True when the panel stands beside the 3D view instead of under it. css/style.css has the same rule.
const onItsSide = matchMedia('(min-width: 900px), (orientation: landscape) and (max-height: 500px)');
export const beside = () => onItsSide.matches;
// A phone held sideways, where the view is wide and very short
const phoneSideways = matchMedia('(orientation: landscape) and (max-height: 500px)');
export const sideways = () => phoneSideways.matches;

export const lerp = (a, b, t) => a + (b - a) * t;

export const plural = (n, w) => `${n} ${w}${n === 1 ? '' : 's'}`;

// True if the person asked for less motion, on their phone or in Settings. It can change while you play.
const lessMotion = matchMedia('(prefers-reduced-motion: reduce)');
let chosen = null; // true or false from Settings, or null to do as the phone says
export let calm = lessMotion.matches;
export function setCalm(v) {
  chosen = v;
  calm = v ?? lessMotion.matches;
}
lessMotion.addEventListener('change', () => setCalm(chosen));

export const yearsText = (y) => (y > 20 ? '20+ years' : y < 0.75 ? 'about half a year' : y < 1.5 ? 'about a year' : `about ${Math.round(y)} years`);

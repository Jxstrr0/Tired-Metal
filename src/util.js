// Small helpers for numbers and words.
export const money = (v) => (v < 0 ? '−' : '') + '$' + Math.abs(v).toFixed(1) + 'M';

export const whole = (v) => Math.round(v).toLocaleString('en-CA');

export const clamp = (v, a, b) => Math.max(a, Math.min(b, v));

export const lerp = (a, b, t) => a + (b - a) * t;

export const plural = (n, w) => `${n} ${w}${n === 1 ? '' : 's'}`;

// True if the person asked their phone for less motion.
export const calm = matchMedia('(prefers-reduced-motion: reduce)').matches;

export const yearsText = (y) => (y > 20 ? '20+ years' : y < 1.5 ? 'about a year' : `about ${Math.round(y)} years`);

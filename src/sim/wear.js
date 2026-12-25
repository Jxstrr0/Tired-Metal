// Storms. What they do to the metal over the years is in fatigue.js. Owned by the metal fatigue work.

// How many g a storm puts on the wings. Big, light, fast planes get thrown about more.
export const storm = (s, r, k = 1) => 1 + r.gust * k * (s.kmh / 450) * (255 / (s.mass / s.S)) * (s.trim || 1);

// Sea air eats metal however gently you fly. A thicker frame lasts longer. This is a share of the metal's life a year.
export const saltYear = (d, r) => (r.salt || 0) / d.frame;

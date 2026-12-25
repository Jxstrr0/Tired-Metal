// STAND-IN until the tech tree's own numbers land. Same ids, same trait names.
export const ENGINES = {
  piston: { kind: 'prop', pull: .82, burn: .2, kg: .34, price: .00028, noise: 1, top: 420 },
  t80: { kind: 'prop', pull: 1, burn: .165, kg: .24, price: .0004, noise: 0 },
  q90: { kind: 'prop', pull: 1.2, burn: .106, kg: .27, price: .00052, noise: -5 },
  jet1: { kind: 'fan', pull: .95, burn: .2, kg: .12, price: .0004, noise: 8, top: 860, soft: false },
  fan2: { kind: 'fan', pull: 1, burn: .14, kg: .16, price: .0005, noise: -2, top: 860, soft: false },
  fan3: { kind: 'fan', pull: 1, burn: .125, kg: .17, price: .00055, noise: -5, top: 880, soft: false },
  gear4: { kind: 'fan', pull: 1.05, burn: .105, kg: .19, price: .00065, noise: -10, top: 870, soft: false },
  hybrid: { kind: 'prop', pull: 1.25, burn: .07, kg: .5, price: .0009, noise: -10, top: 480 },
};
export const WINGS = { straight: {}, swept: { lift: .9, weight: 1.05, drag: .85, top: 900, price: 1.05 }, slim: { drag: .7, strong: .85, price: 1.15, top: 880 } };
export const TIPS = { tank: {}, plain: {}, winglet: { drag: .93 }, raked: { drag: .9 } };
export const FLAPS = [{}, { lift: 1.2, weight: 1.02, price: 1.03 }];
export const SKINS = { alu: {}, bonded: { weight: .96 }, lithium: { weight: .92, price: 1.1 }, carbon: { weight: .82, price: 1.25 } };
export const DECKS = { dials: {}, glass: {}, wire: { trim: .74, price: 1.05 } };
export const RADAR = [{}, { trim: .85, price: 1.008 }];
export const SENSORS = [{}, { price: 1.015 }];

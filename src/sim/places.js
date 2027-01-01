// The places you can fly to, and what each one asks of a plane. No drawing in here.
//
// Every place has the basics: dist (km), strip (m), want (people a day each way) and fare ($ one way),
// both for the opening year (the market moves them from there), gust, and who lives there (people).
// The rest are demands. A place only lists the ones it has, and two are plenty: each should be
// something you can see at the airfield and answer by changing the plane.
//   surface  'gravel' (needs fat tires; also soft: true), 'ice' (slow to stop on) or 'paved'
//   noFuel   carry enough to get home
//   high     metres above sea level: thin air, so weaker engines and a longer run
//   climb    degrees, to clear what's past the end of the strip
//   ice      tonnes the ice holds
//   quiet    loudest take-off allowed, dB
//   gate     widest wings that fit, m
//   slots    landings a day the airport lets you have, all your planes together
//   often    flights a day people expect: fewer, and some go another way
//   hurry    how much more people pay for speed
//   salt     wear a year from sea air, however gently you fly
//   season   share of the year it's open, and thaw: how much of that is lost each year after 1995. It's all in the spring flight, because
//            that one is January to June: nobody lands on a frozen bay in summer
//   swing    how much busier the busy half of the year is, and how much quieter the other one. Above 0 is busy in summer, below 0 in winter
//   grow     how fast it fills up, against 1 for everywhere else
//            The rich places down south grow slowly, so they never crowd out the small ones up north. Before changing one,
//            run tools/balance.mjs: no place should make more than about a third of the money.
// opens = the first year you can go there, setup = what it costs to start ($ millions), map = its spot on the map.
// was = an earlier first year from an older version of the game, so an airline that could already go there still can (game.early).
// The years are spread out on purpose, with the inventions: see sim/moments.js before changing one.
export const PLACES = [
  {
    id: 'gravel',
    name: 'Gravel Lake',
    what: 'Mining camp',
    people: ['mine'],
    map: [-10, 0.8],
    opens: 0,
    setup: 0,
    dist: 450,
    strip: 800,
    surface: 'gravel',
    soft: true,
    noFuel: true,
    grow: 1.35,
    want: 78,
    fare: 98,
    gust: 1.15,
  },
  {
    id: 'river',
    name: 'Rivertown',
    what: 'Busy city hop',
    people: ['town'],
    map: [10, 1.5],
    opens: 0,
    setup: 0,
    dist: 300,
    strip: 1500,
    surface: 'paved',
    grow: 1.2,
    want: 190,
    swing: 0.15,
    fare: 43,
    gust: 0.95,
  },
  {
    id: 'point',
    name: 'North Point',
    what: 'Far, few people',
    people: ['clinic', 'mail'],
    map: [3.5, -16.5],
    opens: 0,
    setup: 0,
    dist: 1400,
    strip: 1200,
    surface: 'paved',
    grow: 1.35,
    want: 44,
    swing: 0.25,
    fare: 168,
    gust: 1.6,
  },
  {
    id: 'ice',
    name: 'Icebound',
    what: 'Runway on a frozen bay',
    people: ['mine', 'mail'],
    map: [-9.5, -13.5],
    opens: 1981,
    setup: 0.4,
    dist: 700,
    strip: 1100,
    surface: 'ice',
    ice: 9,
    season: 0.5,
    thaw: 0.008,
    grow: 1.35,
    want: 60,
    fare: 215,
    gust: 1.2,
  },
  {
    id: 'ridge',
    name: 'High Notch',
    what: 'Mountain town',
    people: ['lodge', 'clinic'],
    map: [-20, 6],
    opens: 1987,
    was: 1983,
    setup: 0.8,
    dist: 520,
    strip: 900,
    surface: 'paved',
    high: 2400,
    climb: 10,
    grow: 1.35,
    want: 84,
    swing: -0.25,
    fare: 112,
    gust: 1.45,
  },
  {
    id: 'capital',
    name: 'Capital City',
    what: 'The big airport',
    people: ['town', 'mail'],
    map: [13.5, 19],
    opens: 1985,
    setup: 3,
    dist: 900,
    strip: 2600,
    surface: 'paved',
    slots: 8,
    gate: 30,
    grow: 0.8,
    want: 640,
    swing: 0.15,
    fare: 92,
    gust: 1.15,
  },
  {
    id: 'isle',
    name: 'Gull Island',
    what: 'Fishing island',
    people: ['clinic', 'lodge'],
    map: [-21, 21],
    opens: 1983,
    setup: 0.6,
    dist: 600,
    strip: 950,
    surface: 'paved',
    noFuel: true,
    salt: 0.09,
    grow: 1.1,
    want: 70,
    swing: 0.3,
    fare: 118,
    gust: 1.5,
  },
  {
    id: 'harbour',
    name: 'Old Harbour',
    what: 'City that hates noise',
    people: ['town'],
    map: [1.5, 23.5],
    opens: 1989,
    setup: 1.5,
    dist: 480,
    strip: 1150,
    surface: 'paved',
    quiet: 81,
    gate: 23,
    slots: 8,
    want: 170,
    swing: 0.15,
    fare: 80,
    gust: 1.15,
  },
  {
    id: 'commons',
    name: 'Twin Forks',
    what: 'Commuters, all day long',
    people: ['town'],
    map: [-9.5, 18],
    opens: 1993,
    was: 1991,
    setup: 0.8,
    dist: 180,
    strip: 850,
    surface: 'paved',
    often: 24,
    want: 230,
    fare: 56,
    gust: 0.95,
  },
  {
    id: 'money',
    name: 'Exchange',
    what: 'Bankers in a hurry',
    people: ['office'],
    map: [23.5, 27],
    opens: 1994,
    was: 1993,
    setup: 3,
    dist: 1300,
    strip: 1900,
    surface: 'paved',
    hurry: 1.4,
    often: 8,
    grow: 0.9,
    want: 130,
    fare: 112,
    gust: 1.15,
  },
  {
    id: 'sandbar',
    name: 'Sandbar',
    what: 'Beach holidays',
    people: ['lodge'],
    map: [7, 41],
    opens: 1997,
    was: 1995,
    setup: 5,
    dist: 2600,
    strip: 2300,
    surface: 'paved',
    salt: 0.05,
    grow: 0.5,
    want: 540,
    swing: -0.3,
    fare: 212,
    gust: 1.3,
  },
  {
    id: 'mesa',
    name: 'Copper Mesa',
    what: 'High, hot desert',
    people: ['mine', 'lodge'],
    map: [-12, 35],
    opens: 2010,
    was: 1998,
    setup: 4,
    dist: 1900,
    strip: 2100,
    surface: 'paved',
    high: 2100,
    noFuel: true,
    grow: 0.6,
    want: 260,
    swing: -0.2,
    fare: 222,
    gust: 1.45,
  },
  {
    id: 'shore',
    name: 'Far Shore',
    what: 'Across the ocean',
    people: ['town', 'office'],
    map: [40, 6],
    opens: 2004,
    was: 2001,
    setup: 9,
    dist: 5600,
    strip: 3000,
    surface: 'paved',
    grow: 0.4,
    want: 420,
    swing: 0.25,
    fare: 475,
    gust: 1.55,
  },
];
export const ROUTES = PLACES;
export const HOME = { id: 'home', name: 'Home', map: [-1.5, 10] };
export const place = (id) => PLACES.find((p) => p.id === id);
// The places this airline may fly to: their year has come, and the setup is paid (game.open holds the ids of those that cost something).
export const isOpen = (game, r) => ((r.setup && r.was) || r.opens) <= game.year && (!r.setup || (game.open || []).includes(r.id));
// Its first year for this airline. One from before the years were moved keeps whatever was already there.
export const opensIn = (game, r) => (r.was <= (game.early || 0) ? r.was : r.opens);
export const openPlaces = (game) => PLACES.filter((r) => isOpen(game, r));

// ---- the ground and the air there ----
// roll: how much the surface drags at the wheels. brake: how hard you can stop, only where that's the problem.
export const SURFACES = { paved: { roll: 0.03 }, gravel: { roll: 0.075 }, ice: { roll: 0.045, brake: 1.15 } };
export const surfaceOf = (r) => SURFACES[r.surface] || SURFACES[r.soft ? 'gravel' : 'paved'];
// How thick the air is, against sea level. Less of it means a faster lift-off and weaker engines.
export const airAt = (r) => Math.exp(-(r.high || 0) / 8500);

// ---- what a place does to a year's flying ----
export const openShare = (r, year = 1995) => Math.max(0.2, (r.season ?? 1) - (r.thaw || 0) * Math.max(0, year - 1995));
// How much of a place's flying falls in one half of the year, against an even split
export const flyingIn = (r, fall) => (r.season ? (fall ? 0 : 2) : 1);
// Is this its busy half (1), its quiet one (-1), or are both the same (0)?
export const busyIn = (r, fall) => (fall ? 1 : -1) * Math.sign(r.swing || 0);
// How many people want to go in that half, and what they pay, against the whole year. The dearer tickets make up for the people a busy plane leaves behind.
export const crowdIn = (r, fall) => 1 + busyIn(r, fall) * Math.abs(r.swing || 0);
export const fareIn = (r, fall) => 1 + Math.max(0, busyIn(r, fall)) * Math.abs(r.swing || 0) * 0.25;
// Round trips a day for each plane sent there: { kmh, turn } with turn in hours on the ground. Flying them harder (pace) adds trips, but an airport's limit is a limit.
export function trips(r, planes, pace = 1) {
  const each = planes.map((p) => (8 * pace) / (2 * (r.dist / p.kmh + (p.turn ?? 0.5)))),
    all = each.reduce((a, n) => a + n, 0),
    k = r.slots && all > r.slots ? r.slots / all : 1;
  return each.map((n) => n * k);
}
// How many of the people who'd fly will wait for you, when you go this many times a day
export const turnout = (r, daily) => (r.often ? 0.3 + 0.7 * Math.min(1, daily / r.often) : 1);
// What a seat is worth on a plane this fast, against the going fare. `usual` is how fast people expect to go by now.
export const speedPay = (r, kmh, usual = 450) =>
  r.hurry ? Math.min(2, Math.max(0.5, (kmh / usual) ** r.hurry)) : 0.85 + 0.15 * Math.min(1.3, kmh / usual);

// What to know before you design for it, hardest first. Short enough for a phone.
export function asks(r) {
  const n = (v) => Math.round(v).toLocaleString('en-CA'),
    out = [];
  const say = (id, text) => out.push({ id, text });
  if (r.ice) say('ice', `The ice holds ${r.ice} tonnes`);
  if (r.climb) say('climb', `Climb ${r.climb}° to clear the ridge`);
  if (r.quiet) say('noise', `Nothing louder than ${r.quiet} dB`);
  if (r.slots) say('slots', `Only ${r.slots} landings a day`);
  if (r.often) say('often', `People want ${r.often} flights a day`);
  if (r.hurry) say('hurry', 'They pay extra for speed');
  if (r.high) say('high', `Thin air at ${n(r.high)} m`);
  if (r.gate) say('gate', `Gates fit ${r.gate} m wings`);
  say(
    'runway',
    `${n(r.strip)} m of ${r.surface === 'ice' ? 'ice, and slow to stop' : r.soft ? 'soft gravel' : 'pavement'}`,
  );
  if (r.noFuel) say('range', `${n(r.dist)} km, and no fuel there`);
  else if (r.dist >= 1200) say('range', `${n(r.dist)} km away`);
  if (r.salt) say('salt', 'Salt air eats metal');
  if (r.season) say('season', 'Frozen half the year, shut the rest');
  if (r.gust >= 1.4) say('storm', 'Rough storms');
  return out;
}

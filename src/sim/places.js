// The places you can fly to. All of them are flown from home and back.
// Owned by the routes and airfields work.
//
//   id       never change it: saved games point at places by id
//   dist     km from home            strip   runway length in metres
//   want     people a day, each way  fare    dollars a seat
//   gust     how rough the storms are (1 is average)
//   soft     true for gravel         noFuel  true if you must carry fuel for the way back
//   map      [x, z] on the little map
export const ROUTES = [
  {
    id: 'gravel',
    name: 'Gravel Lake',
    what: 'Mining camp',
    dist: 450,
    strip: 800,
    soft: true,
    noFuel: true,
    want: 78,
    fare: 98,
    gust: 1.15,
    map: [-10, 0.8],
  },
  {
    id: 'river',
    name: 'Rivertown',
    what: 'Busy city hop',
    dist: 300,
    strip: 1500,
    want: 190,
    fare: 43,
    gust: 0.95,
    map: [10, 1.5],
  },
  {
    id: 'point',
    name: 'North Point',
    what: 'Far, few people',
    dist: 1400,
    strip: 1200,
    want: 44,
    fare: 168,
    gust: 1.6,
    map: [3.5, -16.5],
  },
];

export const HOME = { id: 'home', name: 'Home', map: [-1.5, 10] };

export const place = (id) => ROUTES.find((r) => r.id === id);

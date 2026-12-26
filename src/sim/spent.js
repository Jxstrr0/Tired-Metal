// What you spent on top of flying, so the Money screen can show where it went: game.spent is { a year: { what: money } }.
// It keeps this year and the last one. Imports nothing, so any rule can use it.
export const FIXING = 'Fixing planes',
  BUYING = 'New planes',
  DRAWING = 'Designing and testing',
  PARTS = 'New parts on old planes',
  NEW_TECH = 'New tech',
  GROUND = 'Hangars and new places',
  AFTER_SALE = 'Planes you sold that cracked';

// Write it down, for money that has already been taken
export function note(game, what, amount) {
  if (!(amount > 0)) return;
  const { year } = game,
    before = game.spent?.[year - 1];
  game.spent = { ...(before && { [year - 1]: before }), [year]: { ...game.spent?.[year] } };
  game.spent[year][what] = (game.spent[year][what] || 0) + amount;
}
// Take the money and write it down
export function spend(game, what, amount) {
  game.cash -= amount;
  note(game, what, amount);
}
// One year's list, the biggest first: [{ what, amount }]
export const spentIn = (game, year) =>
  Object.entries(game.spent?.[year] || {})
    .map(([what, amount]) => ({ what, amount }))
    .sort((a, b) => b.amount - a.amount);

// Only numbers from a save, or the list starts again
export const goodSpent = (spent) =>
  !!spent && typeof spent === 'object' && Object.values(spent).every((list) => !!list && typeof list === 'object' && Object.values(list).every(Number.isFinite));

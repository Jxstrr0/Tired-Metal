// The calendar: which years the game covers, and what each year does to fuel and crowds.
// Owned by the tech tree and eras work.
export const START_YEAR = 1988;
export const END_YEAR = 1994; // the last year you fly
export const START_CASH = 10; // all money in the game is in millions of dollars

export const fuelPrice = (year) => (year >= 1991 ? 1 : year >= 1990 ? 0.75 : 0.5);

// What the bank charges for a loan each year
export const loanRate = (_year) => 0.1;

// People a day who want to fly a route, each way. `name` is how much people trust the airline, 0 to 1.
export const demand = (r, year, name = 1) => r.want * 1.05 ** (year - START_YEAR) * name;

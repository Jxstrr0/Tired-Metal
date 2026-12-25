// The parts a design is made of besides its engine, and what each one does to it. Numbers only.
// Every trait is a multiplier and a missing one changes nothing: weight, price, drag, lift, strong, burn, trim (storm load).
// STAND-IN: the tech tree work replaces this file with the full catalogue. design.js reads the same names.
export { ENGINES, engineOf } from './engines.js';
export const WINGS = { straight: { name: 'Straight wing' } };
export const TIPS = { plain: { name: 'Plain tips' }, tank: { name: 'Tip tanks' } };
export const SKINS = { alu: { name: 'Riveted aluminum' } };
export const DECKS = { dials: { name: 'Dials' } };
// Fitted or not: [without, with]
export const FLAPS = [{}, { name: 'Big flaps' }];
export const RADAR = [{}, { name: 'Storm radar' }];
export const SENSORS = [{}, { name: 'Crack sensors' }];

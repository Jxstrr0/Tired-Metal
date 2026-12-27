// Hands the plane's own measurements (src/view/plane/shape.js) to Blender, so its parts always fit the game's.
//   node tools/planes/shapes.mjs > shapes.json
import { registerHooks } from 'node:module';
import path from 'node:path';
import { pathToFileURL } from 'node:url';

const root = path.resolve(import.meta.dirname, '../..');
const THREE = pathToFileURL(path.join(root, 'vendor/three.module.min.js')).href;
registerHooks({
  resolve: (name, context, next) =>
    name === 'three' ? { url: THREE, format: 'module', shortCircuit: true } : next(name, context),
});
const { measure } = await import('../../src/view/plane/shape.js');

// Each nose, in body radii: how long it is, and [middle, half height, half width] at even steps of the
// square root of the distance from the tip.
const noses = {};
for (const deck of ['dials', 'glass', 'wire', 'solo']) {
  const m = measure({ seats: 50, span: 28, hp: 2600, fuel: 3000, frame: 1, engine: 't80', deck }),
    n = 400;
  noses[deck] = {
    long: m.nl / m.r,
    rings: Array.from({ length: n + 1 }, (_, i) => m.section(m.L / 2 - (i / n) ** 2 * m.nl * 0.999999).map((v) => v / m.r)),
  };
}
console.log(JSON.stringify({ noses }));

// Writes down what the route map looks like, for map.py to bake: node tools/world/map.mjs <work folder>
import { registerHooks } from 'node:module';
import { mkdirSync, writeFileSync } from 'node:fs';

const three = new URL('../../vendor/three.module.min.js', import.meta.url).href;
registerHooks({ resolve: (name, from, next) => (name === 'three' ? { url: three, shortCircuit: true } : next(name, from)) });
const c = await import('../../src/view/world/country.js');
const { mark } = await import('../../src/view/world/plan.js');

const N = 2048,
  out = `${process.argv[2]}/map`;
mkdirSync(out, { recursive: true });
const save = (name, a) => writeFileSync(`${out}/${name}.f32`, Buffer.from(Float32Array.from(a).buffer));
const line = ([a, b]) => Float32Array.from({ length: N }, (_, i) => a + ((b - a) * (i + 0.5)) / N),
  xs = line(c.LAND.x),
  zs = line(c.LAND.z);
save('xs', xs);
save('zs', zs);
const layers = { high: (x, z) => c.height(x, z, 2), wood: c.woods, farm: c.farms, ice: c.ice, red: c.red };
for (const name in layers) {
  const a = new Float32Array(N * N);
  for (let j = 0, k = 0; j < N; j++) for (let i = 0; i < N; i++, k++) a[k] = name === 'wood' ? c.woods(xs[i], zs[j]) : layers[name](xs[i], zs[j]);
  save(name, a);
}
const { b, trees } = c.country();
save('walls', b.pos);
save('trees', trees);
writeFileSync(`${out}/look.json`, JSON.stringify({ id: 'map', len: 0, N, land: {}, sea: c.SEA }));
writeFileSync(`${out}/mark`, mark(c.asPlan({ b, trees })));
console.log('walls', b.pos.length / 9, 'trees', trees.length / 6);

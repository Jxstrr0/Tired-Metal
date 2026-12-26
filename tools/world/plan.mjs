// Writes down where everything is at a place, for ground.py to bake: node tools/world/plan.mjs <work folder> [ids]
// It runs the game's own layout code, so the pictures always match the land they lie on.
import { registerHooks } from 'node:module';
import { mkdirSync, writeFileSync } from 'node:fs';

const three = new URL('../../vendor/three.module.min.js', import.meta.url).href;
registerHooks({ resolve: (name, from, next) => (name === 'three' ? { url: three, shortCircuit: true } : next(name, from)) });

const [, , work, ids] = process.argv;
const { PLACES } = await import('../../src/sim/places.js');
const { LOOKS } = await import('../../src/view/world/places.js');
const { layOut, mark, woods } = await import('../../src/view/world/plan.js');
const N = 1024;
for (const id of ids ? ids.split(',') : Object.keys(LOOKS).filter((k) => LOOKS[k].pictures)) {
  const l = layOut(PLACES.find((p) => p.id === id)),
    { look, len, height, map } = l,
    out = `${work}/${id}`;
  mkdirSync(out, { recursive: true });
  const xs = Float32Array.from({ length: N }, (_, i) => map.toX((i + 0.5) / N)),
    zs = Float32Array.from({ length: N }, (_, i) => map.toZ((i + 0.5) / N)),
    high = new Float32Array(N * N),
    wood = new Float32Array(N * N);
  for (let j = 0, k = 0; j < N; j++)
    for (let i = 0; i < N; i++, k++) {
      high[k] = height(xs[i], zs[j], 2);
      wood[k] = woods(look, len, xs[i], zs[j]);
    }
  const save = (name, a) => writeFileSync(`${out}/${name}.f32`, Buffer.from(Float32Array.from(a).buffer));
  save('xs', xs);
  save('zs', zs);
  save('high', high);
  save('wood', wood);
  save('walls', l.b.pos);
  save('trees', l.trees);
  writeFileSync(`${out}/mark`, mark(l));
  const { build, paving, trees, ...plain } = look; // and land.shape: functions stay behind
  writeFileSync(`${out}/look.json`, JSON.stringify({ ...plain, id, len, N }));
  console.log(id, 'walls', l.b.pos.length / 9, 'trees', l.trees.length / 6);
}

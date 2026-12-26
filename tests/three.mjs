// The page finds three.js through its import map. This does the same for tests, so they can use files that import it.
import { registerHooks } from 'node:module';
registerHooks({
  resolve: (name, context, next) => (name === 'three' ? { url: new URL('../vendor/three.module.min.js', import.meta.url).href, shortCircuit: true } : next(name, context)),
});

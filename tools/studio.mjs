// Takes pictures of planes, for checking how they look. No game needed.
//   node tools/studio.mjs <shots.json> <folder for pictures>
// shots.json is a list. Each shot: { name, d (the design), cam: [angle, tilt, zoom] } and, if you like,
//   w, h      picture size                    mk, tired      which model, and how worn from 0 to 1
//   at        the id of a spot to look at     look           [x, y, z] to look at instead
//   air, gear, flaps, spin, bend, stress      how it's flying
//   steer     { pitch, roll, yaw }, -1 to 1   where the pilot holds the controls
//   snap, crash                               break a wing or the body
//   far       a simpler plane                 little         the tiny one on the map
//   marks     show every spot
import { createRequire } from 'module';
import fs from 'fs';
import http from 'http';
import path from 'path';
const { chromium } = createRequire(import.meta.url)('playwright'),
  root = path.resolve(path.dirname(process.argv[1]), '..'),
  [, , list, out] = process.argv;
const srv = http
  .createServer((q, r) => {
    const u = q.url.split('?')[0],
      f = u === '/' ? path.join(root, 'tools/studio.html') : path.join(root, u);
    if (!fs.existsSync(f)) {
      r.writeHead(404);
      return r.end();
    }
    r.writeHead(200, { 'content-type': f.endsWith('html') ? 'text/html' : 'text/javascript' });
    r.end(fs.readFileSync(f));
  })
  .listen(0);
const b = await chromium.launch({
    args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'],
  }),
  p = await b.newPage();
p.on('console', (m) => !/GPU stall|GL Driver/.test(m.text()) && console.log(m.type(), m.text().slice(0, 700)));
p.on('pageerror', (e) => console.log('ERR', e.message, e.stack?.slice(0, 500)));
await p.goto(`http://localhost:${srv.address().port}/`);
await p.waitForFunction(() => window.shoot, null, { timeout: 8000 });
fs.mkdirSync(out, { recursive: true });
for (const s of JSON.parse(fs.readFileSync(list))) {
  const r = await p.evaluate((s) => window.shoot(s), s);
  fs.writeFileSync(path.join(out, s.name + '.jpg'), Buffer.from(r.url.split(',')[1], 'base64'));
  console.log(s.name, r.info);
}
await b.close();
srv.close();

// Films a flight, for judging how a plane moves. Pictures can't show weight; a film can.
//   node tools/film.mjs <films.json> <folder>
// films.json is a list. Each film: { name, d (the design), place, do, seconds } and, if you like,
//   do       'fly' (default), 'pull' (hold for 3 seconds), 'snap' (hold until the wings go), 'land', 'engine' or 'storm'
//   from     seconds to skip first        fps     pictures a second, 30 to watch and 3 for a strip to look over
//   hit      how many g the storm reaches, and type: 'held', 'torn' or 'failed'
//   ui       true to show the panel and the words too
// Makes <name>.mp4, and <name>.jpg: a strip of stills with the numbers of the flight under each. Needs ffmpeg.
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import http from 'node:http';
import path from 'node:path';
import { createRequire } from 'node:module';

const { chromium } = createRequire(import.meta.url)('playwright'),
  root = path.resolve(import.meta.dirname, '..'),
  [, , list, out] = process.argv,
  TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css' };
const server = http
  .createServer((req, res) => {
    const file = path.join(root, req.url === '/' ? 'index.html' : req.url.split('?')[0]);
    if (!fs.existsSync(file) || fs.statSync(file).isDirectory()) return res.writeHead(404).end();
    res.writeHead(200, { 'content-type': TYPES[path.extname(file)] || 'application/octet-stream' }).end(fs.readFileSync(file));
  })
  .listen(0);
const browser = await chromium.launch({
  args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'],
});
fs.mkdirSync(out, { recursive: true });

for (const film of JSON.parse(fs.readFileSync(list))) {
  const { name, d, place = 'gravel', seconds = 10, from = 0, fps = 30, ui, w = 390, h = 760 } = film,
    page = await browser.newPage({ viewport: { width: w, height: h } });
  page.on('pageerror', (e) => console.log('ERROR', e.stack));
  await page.addInitScript(() => (window.requestAnimationFrame = () => 1)); // the clock only moves when we say
  await page.route(/cloudflareinsights/, (r) => r.fulfill({ contentType: 'text/javascript', body: '' }));
  await page.goto(`http://localhost:${server.address().port}/`);
  await page.waitForFunction(() => window.TM && !document.querySelector('#boot'), null, { polling: 100 });
  await page.evaluate(
    async ({ d, place, film }) => {
      const { takeoff } = await import('/src/play/flight.js'),
        { startStorm } = await import('/src/screens/year.js'),
        { strip } = await import('/src/play/stage.js'),
        { loadJets } = await import('/src/view/plane/models.js'),
        { app, sim } = TM;
      await loadJets();
      const plane = sim.completeDesign(d),
        r = sim.place(place),
        s = sim.stats(plane);
      document.querySelector('#on')?.click();
      app.route = place;
      Object.assign(app.design, plane);
      strip.set(r);
      if (film.do === 'storm') startStorm({ p: { d: plane, mk: 1, tired: 0 }, r, hit: film.hit || 2, limit: s.limit, type: film.type || 'held' });
      else takeoff(plane, r);
      // the player's thumb
      window.step = (dt) => {
        TM.frame(dt);
        const f = app.flight;
        if (app.mode !== 'pull') return;
        if (film.do === 'snap') f.hold = true;
        if (film.do === 'pull') f.hold = app.clock < 3;
        if (film.do === 'land') document.querySelector('#land')?.click();
        if (film.do === 'engine' && !f.cut) document.querySelector('#cut')?.click();
      };
      window.numbers = () => {
        const f = app.flight,
          n = (v) => (v || 0).toFixed(1);
        const nose = app.plane.plane.getWorldDirection(app.plane.root.position.clone().set(0, 0, 0)), // its right side
          [, up, , , , , , , , , , , x, y] = app.plane.plane.matrixWorld.elements;
        return `${app.mode} ${app.clock.toFixed(2)} s   g ${n(f.g)}   at ${n(x)}, ${n(y)}   nose ${n(Math.asin(up) * 57.3)}   lean ${n(-Math.asin(nose.y) * 57.3)}   ${n(f.vel?.length())} m/s`;
      };
    },
    { d, place, film },
  );
  // the pictures of the ground and the trees come in over the first seconds
  await page.waitForLoadState('networkidle').catch(() => {});
  await page.waitForTimeout(1500);
  const run = (n) =>
    page.evaluate((n) => {
      TM.skip = true;
      for (let i = 0; i < n - 1; i++) step(1 / 60);
      TM.skip = false;
      step(1 / 60);
      return [numbers(), document.querySelector('#c').toDataURL('image/jpeg', 0.9)];
    }, n);
  if (from) await run(Math.round(from * 60));
  const dir = fs.mkdtempSync(path.join(out, 'frames-')),
    said = [];
  for (let i = 0; i < seconds * fps; i++) {
    const [words, url] = await run(Math.round(60 / fps)),
      file = path.join(dir, String(i).padStart(4, '0') + '.jpg');
    said.push(words);
    if (ui) await page.screenshot({ path: file, type: 'jpeg', quality: 90 });
    else fs.writeFileSync(file, Buffer.from(url.split(',')[1], 'base64'));
  }
  await page.close();
  const ffmpeg = (...a) => execFileSync('ffmpeg', ['-v', 'error', '-y', '-framerate', `${fps}`, '-i', `${dir}/%04d.jpg`, ...a]);
  if (fps >= 15) ffmpeg('-pix_fmt', 'yuv420p', '-crf', '21', '-vf', 'crop=trunc(iw/2)*2:trunc(ih/2)*2', '-movflags', '+faststart', `${out}/${name}.mp4`);
  const every = Math.max(1, Math.round(said.length / 24)),
    rows = Math.ceil(said.length / every / 8);
  ffmpeg('-vf', `select='not(mod(n,${every}))',scale=240:-1,tile=8x${rows}`, '-frames:v', '1', '-fps_mode', 'vfr', `${out}/${name}.jpg`);
  console.log(`${name}\n  ${said.filter((_, i) => i % every === 0).join('\n  ')}`);
  fs.rmSync(dir, { recursive: true });
}
await browser.close();
server.close();

// TEMPORARY: pictures of the start page, and whether a storm hides a forced landing. Taken out before merging.
import fs from 'node:fs';
import http from 'node:http';
import path from 'node:path';
import { createRequire } from 'node:module';
import { play as simulate, STYLES } from './balance.mjs';
const root = path.resolve(import.meta.dirname, '..'), out = process.argv[2], tag = process.argv[3];
fs.mkdirSync(out, { recursive: true });
const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.woff2': 'font/woff2' };
const server = http.createServer((q, r) => { const f = path.join(root, q.url === '/' ? 'index.html' : q.url.split('?')[0]);
  if (!fs.existsSync(f) || fs.statSync(f).isDirectory()) return r.writeHead(404).end();
  r.writeHead(200, { 'content-type': TYPES[path.extname(f)] || 'application/octet-stream' }).end(fs.readFileSync(f)); }).listen(0);
const { chromium } = createRequire(import.meta.url)('playwright-core');
const browser = await chromium.launch({ channel: 'chrome', args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
const open = async (w, h, before, scale = 1) => { const p = await browser.newPage({ viewport: { width: w, height: h }, deviceScaleFactor: scale, hasTouch: true });
  p.setDefaultTimeout(120000); p.on('pageerror', (e) => console.log('PAGEERROR', e.message));
  await p.route(/cloudflareinsights/, (r) => r.abort()); if (before) await p.addInitScript(before);
  await p.goto(`http://localhost:${server.address().port}/`); return p; };
for (const [w, h] of [[375, 553], [390, 664], [390, 844], [440, 763], [360, 560], [844, 390], [1280, 800]]) {
  const p = await open(w, h); const t = Date.now();
  await p.waitForFunction(() => window.TM && !document.querySelector('#boot'), null, { polling: 100 });
  await p.waitForFunction(() => document.querySelector('#still').classList.contains('gone'), null, { polling: 100 }).catch(() => {});
  await p.waitForTimeout(1500);
  await p.screenshot({ path: `${out}/${tag}-start-${w}x${h}.jpg`, type: 'jpeg', quality: 80 });
  if (w === 390 && h === 664) { await p.evaluate(() => document.querySelector('#on').click()); await p.waitForTimeout(4000); await p.screenshot({ path: `${out}/${tag}-intro-${w}x${h}.jpg`, type: 'jpeg', quality: 80 }); }
  await p.close(); }
{ const p = await open(390, 664, () => { HTMLCanvasElement.prototype.getContext = () => null; }); await p.waitForFunction(() => document.querySelector('#bootmsg button')); await p.waitForTimeout(300);
  await p.screenshot({ path: `${out}/${tag}-no3d-390x664.jpg`, type: 'jpeg', quality: 80 }); await p.close(); }
if (tag === 'storms') {
  const { game } = simulate(STYLES.both, 101, false, 1995);
  for (const type of ['torn', 'held', 'failed', 'body'])
    for (const season of ['spring', 'fall'])
      for (const path_ of ['ok', 'version']) {
        if (path_ === 'version' && !['failed', 'body'].includes(type)) continue;
        const p = await open(390, 760, () => (window.requestAnimationFrame = () => 1));
        await p.waitForFunction(() => window.TM && !document.querySelector('#boot'), null, { polling: 100 });
        const said = await p.evaluate(async ({ game, type, season, path_ }) => {
          const y = await import('/src/screens/year.js'), { app, sim } = TM; TM.skip = true;
          Object.assign(app.game, structuredClone(game)); TM.home();
          if (season === 'fall' && !sim.isFall(app.game)) sim.fly(app.game);
          app.stormSeen = type !== 'held';
          const [a, b] = app.game.planes.filter((q) => q.route != null);
          // Start the flight, then swap in what happened: something breaks in a storm, and an engine brings another plane down
          app.view = 'x'; y.startFlight();
          const realRoll = null;
          app.report = sim.fly(app.game);
          const joint = type === 'body' ? Object.keys(sim.JOINTS).find((j) => !['wing', 'engine', 'tank'].includes(j)) : 'wing';
          const ev = { type: type === 'body' ? 'failed' : type, joint, p: a, r: sim.routeOf(a), hit: 2.4, limit: 2.6, bill: 0.9 };
          app.report.ev = type === 'held' ? [] : [ev];
          app.report.quits = [{ p: b, r: sim.routeOf(b), down: true, bill: 1.7 }];
          y.startStorm({ ...ev, type: type === 'body' ? 'failed' : type });
          const seen = [];
          const words = () => document.querySelector('#sheet').innerText.replace(/\s+/g, ' ');
          let tapped = false;
          for (let i = 0; i < 3000; i++) {
            TM.frame(1 / 30);
            const v = app.view;
            if (seen.at(-1)?.v !== v) seen.push({ v, words: words().slice(0, 1500) });
            if (v === 'stormdone' && !tapped) { tapped = true; const b = path_ === 'version' ? document.querySelector('[data-fix]') : document.querySelector('#ok'); if (!b) return ['no version button']; b.click(); }
            else if (v === 'quit') document.querySelector('#ok').click();
            else if (['air', 'bench', 'report', 'news'].includes(v) && tapped) { seen.push({ v, words: words() }); break; }
          }
          return seen;
        }, { game, type, season, path_ });
        const shown = said.some((s) => s.v === 'quit');
        const last = said.at(-1);
        console.log(`STORM ${type} ${season} ${path_}: screens ${said.map((s) => s.v || s).join(' > ')} | landing scene shown: ${shown} | told on last screen: ${/engine quit|Engine failures/i.test(last?.words || '')} | ${(last?.words || '').slice(0, 420)}`);
        await p.close();
      }
}
await browser.close(); server.close();

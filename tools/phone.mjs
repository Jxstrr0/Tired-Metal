// Checks the things that go wrong on a real phone: saves that get lost, a view that never rests, sound that doesn't
// come back. Each check opens the real page by itself.
//   node tools/phone.mjs [words from a check's name]
// Needs Playwright, or playwright-core and Chrome. It's Chrome pretending, so it can't prove how an iPhone behaves.
import fs from 'node:fs';
import http from 'node:http';
import path from 'node:path';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';

const root = path.resolve(import.meta.dirname, '..');
const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.woff2': 'font/woff2' };
const server = http
  .createServer((req, res) => {
    const file = path.join(root, req.url === '/' ? 'index.html' : req.url.split('?')[0]);
    if (!fs.existsSync(file) || fs.statSync(file).isDirectory()) return res.writeHead(404).end();
    res.writeHead(200, { 'content-type': TYPES[path.extname(file)] || 'application/octet-stream' });
    res.end(fs.readFileSync(file));
  })
  .listen(0);
const require = createRequire(import.meta.url);
const { chromium } = (() => {
  try {
    return require('playwright');
  } catch {
    return require('playwright-core');
  }
})();
const browser = await chromium.launch({
  channel: process.env.CHROME_CHANNEL,
  args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'],
});

// ---- saves to test with ----
const D = { seats: 24, span: 25.5, hp: 1050, fuel: 1300, frame: 1.3, fat: true };
const airline = (year, at) => ({
  at,
  game: { year, cash: 7, mk: 1, log: [], seen: { ['news' + year]: 1 }, planes: [{ mk: 1, built: 1988, route: 'gravel', d: D }] },
  design: D,
  tries: 3,
  stormSeen: true,
});
const inCloud = (year, at) => ({ save: { at, year, save: JSON.stringify(airline(year, at)) } });

// ---- the page, dressed up before it loads ----
// `local` fills localStorage. `cloud` pretends to be the claude.ai page, with these documents, answering after `delay`
// (or, with 'later', when window.answer() is called).
function dress({ local, cloud, delay = 50, noStorage, handClock, no3D }) {
  if (no3D) HTMLCanvasElement.prototype.getContext = () => null;
  if (handClock) window.requestAnimationFrame = (fn) => (window.next = fn); // the check calls next(time) itself
  if (noStorage) Storage.prototype.setItem = Storage.prototype.getItem = () => { throw Error('refused'); };
  else if (local && !localStorage.getItem('dressed'))
    for (const [k, v] of Object.entries({ ...local, dressed: 1 })) localStorage.setItem(k, typeof v === 'string' ? v : JSON.stringify(v));
  let hidden = false;
  Object.defineProperty(document, 'hidden', { get: () => hidden });
  window.hide = (v) => { hidden = v; document.dispatchEvent(new Event('visibilitychange')); };
  if (!cloud) return;
  window.docs = cloud;
  const doc = (p) => {
    const parts = p.split('/'), name = parts.pop();
    if (parts.join('/') !== 'data/users/me') throw Error('wrong folder: ' + p);
    const snap = () => ({ exists: name in docs, data: () => Object.freeze(docs[name]), metadata: { fromCache: false } });
    return {
      set: async (body) => { docs[name] = JSON.parse(JSON.stringify(body)); },
      onSnapshot(fn) {
        fn({ exists: false, data() {}, metadata: { fromCache: true } }); // an early answer that means nothing
        if (delay === 'later') window.answer = () => fn(snap());
        else setTimeout(() => fn(snap()), delay);
        return () => {};
      },
    };
  };
  window.claude = { use: async (name) => (name === 'db' ? { doc } : { id: async () => 'me' }) };
}

const KEY = 'tired-metal-1';
const saved = (p, key = KEY) => p.evaluate((key) => JSON.parse(localStorage.getItem(key)), key);
const at = (p) => p.evaluate(() => ({ view: TM.app.view, year: TM.app.game.year, planes: TM.app.game.planes.length }));
const until = (p, fn, arg) => p.waitForFunction(fn, arg, { polling: 50 });
const ready = async (p) => {
  await until(p, () => window.TM && !document.querySelector('#boot'));
  await p.evaluate(() => TM.app.view === 'start' && document.querySelector('#on').click()); // carry on with the saved airline
};
// Waits until what a file's own function says is `want`. (`until` takes a promise for a yes, so it can't import anything.)
const comesTo = async (p, file, name, want) => {
  let is;
  for (let i = 0; i < 400; i++) {
    is = await p.evaluate(async ([file, name]) => (await import(file))[name](), [file, name]);
    if (is === want) return;
    await new Promise((go) => setTimeout(go, 50));
  }
  throw Error(`${name} never came to ${want}: it's ${is}`);
};
const countFrames = (p, ms) =>
  p.evaluate(async (ms) => {
    const { renderer } = await import('/src/play/stage.js');
    const first = renderer.info.render.frame;
    await new Promise((done) => setTimeout(done, ms));
    return renderer.info.render.frame - first;
  }, ms);

// The names on the map right now, and whether any two cover each other
const names = (p) =>
  p.evaluate(() => {
    for (let i = 0; i < 90; i++) TM.frame(1 / 30);
    const up = [...document.querySelectorAll('.tag')].filter((t) => t.style.visibility !== 'hidden'),
      boxes = up.map((t) => t.getBoundingClientRect());
    const cover = boxes.some((a, i) => boxes.some((b, j) => j > i && a.left < b.right - 1 && b.left < a.right - 1 && a.top < b.bottom - 1 && b.top < a.bottom - 1));
    return { ids: up.map((t) => t.dataset.place).sort(), cover };
  });
// An airline that sold its last plane, with this much money
const planeless = (cash) => ({
  ...airline(1990),
  game: { ...airline(1990).game, cash, planes: [], hall: [{ mk: 1, d: D, from: 1988, to: 1989, people: 9000, route: 'gravel' }] },
  screen: 'air',
});

const CHECKS = {
  'sideways, the map names only the places you fly to, and one you tap': [
    { local: { [KEY]: airline(1990) } },
    async (p) => {
      const upright = await names(p);
      assert.ok(upright.ids.length > 2);
      await p.setViewportSize({ width: 740, height: 360 }); // turned while the map is up
      assert.deepEqual((await names(p)).ids, ['gravel', 'home']);
      const other = upright.ids.find((id) => id !== 'gravel' && id !== 'home');
      await p.evaluate((id) => document.querySelector(`button[data-place="${id}"]`).click(), other);
      assert.ok((await names(p)).ids.includes(other));
      await p.evaluate(() => document.querySelector('#back').click());
      assert.deepEqual((await names(p)).ids, ['gravel', 'home']);
      await p.setViewportSize({ width: 390, height: 760 });
      assert.deepEqual((await names(p)).ids, upright.ids);
      // with nothing flying yet, the places worth a try keep their names
      await p.setViewportSize({ width: 740, height: 360 });
      await p.evaluate(() => { TM.app.game.planes[0].route = null; TM.home(); });
      assert.ok((await names(p)).ids.length > 2);
      // flying everywhere on the smallest phone
      await p.setViewportSize({ width: 640, height: 360 });
      await p.evaluate(() => {
        const { game } = TM.app, [one] = game.planes;
        game.year = 2020;
        game.seen.news2020 = 1;
        game.planes = TM.sim.PLACES.map((r, i) => ({ ...structuredClone(one), id: i + 1, route: r.id, built: 2019 }));
        TM.home();
      });
      const full = await names(p);
      assert.equal(full.cover, false);
      assert.ok(full.ids.includes('home') && full.ids.length > 6, full.ids.join());
    },
  ],
  'with no planes, a payment that would end the airline asks first': [
    { local: { [KEY]: planeless(3) } },
    async (p) => {
      const go = (sel) => p.evaluate((sel) => document.querySelector(sel).click(), sel);
      await go('#fleet');
      await go('#hangar');
      assert.equal((await at(p)).view, 'ask');
      assert.equal(await p.evaluate(() => TM.app.game.cash), 3);
      await go('#keep');
      assert.equal((await at(p)).view, 'fleet');
      await go('#hangar');
      await go('#pay');
      assert.ok((await p.evaluate(() => TM.app.game.cash)) < 1);
      await go('#back');
      assert.equal((await at(p)).view, 'end');
      // and a loan paid back with the slider
      await p.evaluate(() => { Object.assign(TM.app.game, { cash: 3, loan: 2 }); TM.home(); });
      await go('#bank');
      const slide = (v) => p.evaluate((v) => { const s = document.querySelector('#loan'); s.value = v; s.oninput(); s.onchange(); }, v);
      await slide(1.9);
      assert.equal((await at(p)).view, 'bank');
      await slide(0);
      assert.equal((await at(p)).view, 'ask');
      const money = () => p.evaluate(() => [TM.app.game.cash, TM.app.game.loan].map((v) => +v.toFixed(3)));
      assert.deepEqual(await money(), [2.9, 1.9]);
      await go('#keep');
      assert.equal((await at(p)).view, 'bank');
      await slide(0);
      await go('#pay');
      assert.deepEqual([(await at(p)).view, ...(await money())], ['end', 1, 0]);
    },
  ],
  'a save from the first test still opens': [
    { local: { [KEY]: airline(1990) } },
    async (p) => assert.deepEqual(await at(p), { view: 'air', year: 1990, planes: 1 }),
  ],
  'a finished airline opens at its end screen': [
    { local: { [KEY]: airline(2099) } },
    async (p) => assert.equal((await at(p)).view, 'end'),
  ],
  'a broken save falls back to last year, and is kept': [
    { local: { [KEY]: '{"game":{"planes":[{', [KEY + '-before']: airline(1989) } },
    async (p) => {
      assert.equal((await at(p)).year, 1989);
      assert.match(await p.evaluate((k) => localStorage.getItem(k), KEY + '-broken'), /^\{"game"/);
    },
  ],
  'a save with a bent field falls back too, instead of never opening': [
    { local: { [KEY]: { ...airline(1990), game: { ...airline(1990).game, log: null } }, [KEY + '-before']: airline(1989) } },
    async (p) => assert.equal((await at(p)).year, 1989),
  ],
  'a plane sent to a place that is gone gets parked': [
    { local: { [KEY]: { ...airline(1990), game: { ...airline(1990).game, planes: [{ mk: 1, built: 1988, route: 'atlantis', d: D }] } } } },
    async (p) => assert.equal(await p.evaluate(() => TM.app.game.planes[0].route), null),
  ],
  'a half-made design survives leaving the page': [
    {},
    async (p) => {
      await p.evaluate(() => TM.set({ span: 20 }));
      await p.evaluate(() => { TM.app.design.span = 27; hide(true); });
      await p.reload();
      await ready(p);
      assert.equal((await at(p)).view, 'bench');
      assert.equal(await p.evaluate(() => TM.app.design.span), 27);
    },
  ],
  'the iPhone cleared the page: the account brings it back': [
    { cloud: inCloud(1992, 5) },
    async (p) => {
      assert.deepEqual(await at(p), { view: 'air', year: 1992, planes: 1 });
      assert.equal((await saved(p)).game.year, 1992);
    },
  ],
  'a newer save in the account wins if you have not touched anything': [
    { local: { [KEY]: { ...airline(1989, 1), game: { ...airline(1989).game, seen: {} } } }, cloud: inCloud(1992, 5), delay: 'later' },
    async (p) => {
      assert.equal((await at(p)).view, 'news'); // a year's news on the screen doesn't count as playing
      await p.evaluate(() => answer());
      await until(p, () => TM.app.game.year === 1992);
      assert.equal(await p.evaluate(() => docs.save.year), 1992);
    },
  ],
  'an older save in the account does not win, and gets replaced': [
    { local: { [KEY]: airline(1992, 9) }, cloud: inCloud(1989, 5) },
    async (p) => {
      await p.evaluate(() => { TM.app.game.cash = 6; TM.home(); });
      await until(p, () => docs.save.year === 1992);
      assert.equal((await at(p)).year, 1992);
    },
  ],
  'a late answer is offered, never forced, and nothing is written over': [
    { cloud: inCloud(1992, 5), delay: 'later' },
    async (p) => {
      await p.evaluate(() => TM.set({ span: 20 })); // you've started a new one
      await p.evaluate(() => answer());
      await until(p, () => document.querySelector('#notice'));
      await p.waitForTimeout(1800);
      assert.equal(await p.evaluate(() => docs.save.year), 1992);
      assert.equal((await at(p)).view, 'bench');
      await p.click('#notice button');
      assert.deepEqual(await at(p), { view: 'air', year: 1992, planes: 1 });
    },
  ],
  'starting over keeps the old airline in the account': [
    { local: { [KEY]: airline(1994, 9) }, cloud: inCloud(1994, 9) },
    async (p) => {
      await p.evaluate(() => { Object.assign(TM.app.game, TM.sim.newGame(), { seed: 5 }); TM.set({ span: 20 }); hide(true); });
      await until(p, () => docs.save.year < 1994 && docs.before);
      assert.equal(await p.evaluate(() => docs.before.year), 1994);
    },
  ],
  'a new airline puts the old one aside, and Saves brings it back': [
    { local: { [KEY]: airline(1990) } },
    async (p) => {
      const go = (sel) => p.evaluate((sel) => document.querySelector(sel).click(), sel);
      await go('#menu');
      await go('#fresh');
      await go('#new');
      assert.deepEqual(await at(p), { view: 'bench', year: 1980, planes: 0 });
      assert.equal((await saved(p, KEY + '-replaced')).game.year, 1990);
      await p.reload();
      await until(p, () => window.TM && TM.app.view === 'start');
      await go('#saves');
      await go('#old');
      await go('#use');
      assert.deepEqual(await at(p), { view: 'air', year: 1990, planes: 1 });
      assert.equal(await saved(p, KEY + '-replaced'), null); // the new one never flew, so there was nothing to keep
    },
  ],
  'settings are remembered': [
    { local: { [KEY]: airline(1990) } },
    async (p) => {
      const pick = (set, v) => p.evaluate(([set, v]) => document.querySelector(`[data-set="${set}"][data-v="${v}"]`).click(), [set, v]);
      const open = () => p.evaluate(() => { document.querySelector('#menu').click(); document.querySelector('#settings').click(); });
      await open();
      for (const [set, v] of [['sound', 'low'], ['music', 'off'], ['text', 'large'], ['graphics', 'saver'], ['motion', 'less'], ['counts', 'off']]) await pick(set, v);
      await p.reload();
      await ready(p);
      await open();
      assert.deepEqual(await p.evaluate(() => [...document.querySelectorAll('.set .on')].map((b) => b.dataset.v)), ['low', 'off', 'large', 'saver', 'less', 'off']);
      const size = () => p.evaluate(() => parseFloat(getComputedStyle(document.querySelector('.set small')).fontSize));
      const large = await size();
      await pick('text', 'normal');
      assert.ok((await size()) >= 13 && large > (await size()) * 1.1, `${large}px`);
      assert.equal(await p.evaluate(async () => (await import('/src/util.js')).calm), true);
    },
  ],
  'no storage at all: it plays, and says so': [
    { noStorage: true },
    async (p) => {
      await until(p, () => document.querySelector('#notice'));
      await p.evaluate(() => TM.set({ span: 20 }));
      assert.equal((await at(p)).view, 'bench');
    },
  ],
  'the start page never waits for the airstrip, and a tap while that is being built still works': [
    { stay: true },
    async (p) => {
      const found = await p.evaluate(async () => {
        while (!window.TM || !document.querySelector('#boot')?.matches('.gone')) await new Promise((go) => setTimeout(go, 1));
        const { strip } = await import('/src/play/stage.js');
        const early = strip.newAt; // 0 until it's dressed
        while (!strip.newAt) await new Promise((go) => setTimeout(go, 1));
        document.querySelector('#on').click(); // right in the middle
        await new Promise((go) => setTimeout(go, 2500));
        return { early, view: TM.app.view, onStrip: TM.app.plane.root.parent === strip.scene };
      });
      assert.deepEqual(found, { early: 0, view: 'intro', onStrip: true });
    },
  ],
  'the start page over the heaviest place stays inside the picture limit, and the storm sky comes back outdoors': [
    { local: { [KEY]: airline(1990) } },
    async (p) => {
      const got = await p.evaluate(async () => {
        const { allLoaded, pictureMemory } = await import('/src/load.js');
        const { goToStrip } = await import('/src/play/stage.js');
        const { menu } = await import('/src/ui/sheet.js');
        const storm = () => pictureMemory('textures/world/sky-storm.webp') > 0;
        TM.app.route = 'mesa';
        TM.app.mode = 'bench';
        goToStrip();
        menu.show();
        await new Promise((go) => setTimeout(go, 1500)); // the hall's pictures are asked for
        await allLoaded();
        const inside = { most: pictureMemory(), storm: storm() };
        document.querySelector('#on').click();
        await allLoaded();
        return { ...inside, after: storm() };
      });
      console.log(`      ${Math.round(got.most / 1024)} KB of pictures`);
      assert.ok(got.most / 1024 <= 90000 && got.most > 6e7, `${got.most} bytes`);
      assert.deepEqual([got.storm, got.after], [false, true]);
    },
  ],
  'the whole wreck shows over the panel before the view sleeps': [
    {},
    async (p) => {
      await p.mouse.move(195, 100); // a mouse where the panel comes up would count as a touch
      await p.evaluate(async () => {
        await (await import('/src/load.js')).allLoaded(); // a picture coming in late would wake the view
        window.allReady = (await import('/src/play/ready.js')).allReady;
      });
      await until(p, () => allReady());
      await p.tap('#go');
      await p.waitForTimeout(3200); // the thumb has been away long enough for the view to sleep
      // hurry to just before the panel comes up by itself, then let the page's own clock run
      await p.evaluate(() => {
        TM.skip = true;
        for (let i = 0; i < 1500 && !(TM.app.mode === 'over' && TM.app.clock > 1.4); i++) TM.frame(1 / 60);
        for (let i = 0; i < 1200; i++) (TM.app.clock = 1.4), TM.frame(1 / 60); // every last piece lies still by now
        TM.skip = false;
        // from here on, a phone that struggles: every picture takes 0.7 seconds by the clock
        const [now, next] = [performance.now.bind(performance), requestAnimationFrame];
        let late = 0;
        performance.now = () => now() + late;
        window.requestAnimationFrame = (fn) => next(() => ((late += 700), fn(performance.now())));
      });
      await until(p, () => TM.app.view === 'result');
      const seen = await p.evaluate(async () => {
        const { drawRate } = await import('/src/play/wake.js'),
          { camera } = await import('/src/play/stage.js'),
          { covers } = await import('/src/ui/sheet.js');
        while (drawRate()) await new Promise((done) => setTimeout(done, 100));
        const { root, L } = TM.app.plane;
        return [L / 2, -L / 2].map((x) => {
          const v = root.localToWorld(root.position.clone().set(x, 0, 0)).project(camera);
          return { across: (v.x + 1) / 2, down: ((1 - v.y) / 2) * innerHeight, free: innerHeight - covers() };
        });
      });
      for (const end of seen) assert.ok(end.across > 0 && end.across < 1 && end.down > 60 && end.down < end.free, 'the panel hides the wreck: ' + JSON.stringify(seen));
    },
  ],
  'a plane thrown away while its paint is still getting ready is no trouble': [
    { local: { [KEY]: airline(1990) } },
    async (p) =>
      p.evaluate(async () => {
        const { translate } = await import('/src/play/ready.js'),
          { buildLittlePlane } = await import('/src/view/plane/little.js'),
          { Mesh, MeshBasicMaterial, Scene } = await import('three'),
          scene = new Scene(),
          paint = new MeshBasicMaterial({ color: '#123456' }),
          plane = buildLittlePlane(TM.app.design);
        scene.add(plane.root, new Mesh(undefined, paint));
        const ready = translate(scene);
        plane.dispose();
        paint.dispose();
        await ready;
        await new Promise((go) => setTimeout(go, 100)); // an error in there would come a moment later, and fail the check
      }),
  ],
  'the view sleeps when nothing moves, and wakes to a touch': [
    { local: { [KEY]: airline(1990) } },
    async (p) => {
      await p.evaluate(async () => (await import('/src/load.js')).allLoaded()); // a picture coming in wakes it, as it should
      await p.evaluate(async () => (window.allReady = (await import('/src/play/ready.js')).allReady));
      await until(p, () => allReady()); // the jobs it saves for a quiet moment: these only start once the view is asleep
      await p.waitForTimeout(3500);
      assert.equal(await countFrames(p, 1000), 0, 'the map kept drawing');
      await p.mouse.move(100, 200);
      assert.ok((await countFrames(p, 3000)) > 0, 'a touch did not wake it'); // the first frame is slow without a graphics chip
    },
  ],
  'a slow phone gets fewer pixels while things move, and full sharpness at rest': [
    { local: { [KEY]: airline(1990) }, handClock: true, pixels: 3 },
    async (p) =>
      assert.deepEqual(
        await p.evaluate(async () => {
          const { renderer } = await import('/src/play/stage.js');
          TM.skip = true;
          let now = performance.now();
          const frames = (ms) => { for (let i = 0; i < 46; i++) next((now += ms)); return renderer.getPixelRatio(); };
          document.querySelector('#yr').click();
          const seen = [frames(40), frames(30)];
          TM.app.clock = 0; // the three batches together take as long as a flight, so keep this one in the air
          seen.push(frames(17));
          TM.app.mode = 'map';
          next((now += 9000));
          return [...seen, renderer.getPixelRatio()];
        }),
        [1.75, 1.5, 1.5, 2],
      ),
  ],
  'Low Power Mode, where fewer pixels change nothing, keeps its sharpness': [
    { local: { [KEY]: airline(1990) }, handClock: true, pixels: 3 },
    async (p) =>
      assert.equal(
        await p.evaluate(async () => {
          const { renderer } = await import('/src/play/stage.js');
          TM.skip = true;
          let now = performance.now();
          document.querySelector('#yr').click();
          for (let i = 0; i < 150; i++) next((now += 33.3));
          return renderer.getPixelRatio();
        }),
        2,
      ),
  ],
  'a map full of planes is still quick to draw': [
    { local: { [KEY]: airline(1990) }, handClock: true },
    async (p) => {
      const { planes, calls, triangles } = await p.evaluate(async () => {
        const { renderer } = await import('/src/play/stage.js'),
          { app, sim } = TM,
          game = Object.assign(app.game, { cash: 999, hangars: 3, planes: [] });
        [22, 24, 26].forEach((span, i) => sim.buy(game, { ...app.design, span }, 6, i + 1)); // three designs, three hangars
        game.planes.forEach((plane, i) => (plane.route = i % 2 ? 'river' : 'gravel'));
        app.mode = '';
        TM.home();
        renderer.info.autoReset = false; // so the shadows are counted too
        renderer.info.reset();
        TM.frame(0.001);
        return { planes: game.planes.length, ...renderer.info.render };
      });
      assert.equal(planes, 18);
      assert.ok(calls <= 150 && triangles <= 400000, `${calls} calls and ${triangles} triangles`);
      console.log(`      18 planes: ${calls} calls, ${triangles} triangles`);
      // Coming back to the map keeps the shapes it has: making them again is the slowest thing a tap can do
      const kept = await p.evaluate(async () => {
        const planes = await import('/src/play/fleet.js'), shapes = () => planes.fleet.map((f) => f.P.root.children[0].geometry), before = shapes();
        planes.goToMap();
        return shapes().every((g, i) => g === before[i]);
      });
      assert.ok(kept, 'every plane on the map was made again');
    },
  ],
  'the 3D picture comes back after the phone drops it': [
    { local: { [KEY]: airline(1990) }, handClock: true }, // so nothing moves between the two pictures
    async (p) => {
      const seen = await p.evaluate(async () => {
        const { renderer } = await import('/src/play/stage.js'), { stage } = await import('/src/state.js'), { allLoaded } = await import('/src/load.js');
        const gl = renderer.getContext(), lose = gl.getExtension('WEBGL_lose_context');
        const px = () => { TM.frame(0.001); const c = new Uint8Array(4); gl.readPixels(200, 700, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, c); return [...c]; };
        for (let i = 0; i < 60; i++) TM.frame(0.05); // let the camera arrive
        await allLoaded(); // a picture arriving in between would change what's there
        const first = px();
        lose.loseContext();
        // The page hears about it a moment later. A frame before then, with something new to draw, must not trip.
        stage.map.scene.traverse((o) => o.material && Object.assign(o.material, { defines: { FRESH: 1 }, needsUpdate: true }));
        next(performance.now() + 100);
        await new Promise((done) => setTimeout(done, 300));
        lose.restoreContext();
        await new Promise((done) => setTimeout(done, 1200));
        await allLoaded(); // the files go in again
        return [first, px()];
      });
      assert.ok(seen[0].some((v) => v > 0 && v < 255));
      seen[0].forEach((v, i) => assert.ok(Math.abs(v - seen[1][i]) < 12, JSON.stringify(seen)));
    },
  ],
  'sound starts with a tap, rests while you are away, and comes back': [
    {},
    async (p) => {
      const state = () => p.evaluate(async () => (await import('/src/audio.js')).audioState());
      const is = (s) => comesTo(p, '/src/audio.js', 'audioState', s);
      await p.mouse.click(200, 200);
      await is('running');
      await p.evaluate(() => hide(true));
      await is('suspended');
      await p.evaluate(() => hide(false));
      await is('running');
      await p.click('#mute');
      assert.equal(await state(), 'off');
      await p.reload();
      await ready(p);
      assert.equal(await state(), 'off', 'it forgot that sound was off');
    },
  ],
  'sound the iPhone will not give back is started fresh': [
    {},
    async (p) => {
      await p.mouse.click(200, 200);
      const fresh = await p.evaluate(async () => {
        const audio = await import('/src/audio.js'), old = audio.ac;
        await old.suspend();
        old.resume = () => Promise.reject(Error('interrupted'));
        const tap = () => dispatchEvent(new Event('pointerup'));
        tap();
        await new Promise((done) => setTimeout(done, 900));
        tap();
        await new Promise((done) => setTimeout(done, 400));
        return audio.ac !== old && audio.ac.state;
      });
      assert.equal(fresh, 'running');
    },
  ],
  'music waits for a tap, suits where you are, outlives a lost sound, and is never fetched when it is off': [
    { local: { [KEY]: airline(1999) }, stay: true },
    async (p) => {
      const asked = [];
      p.on('request', (r) => r.url().includes('/music/') && asked.push(r.url().split('/').pop()));
      const plays = (name) => comesTo(p, '/src/music.js', 'musicState', name);
      await until(p, () => window.TM && !document.querySelector('#boot'));
      await new Promise((go) => setTimeout(go, 1500));
      assert.deepEqual(asked, [], 'it was fetched before anyone touched the phone');
      await p.mouse.click(200, 60);
      await plays('hangar');
      await p.click('#on');
      await plays('map');
      await p.evaluate(() => (TM.app.game.year = 2000));
      await plays('late');
      assert.deepEqual(asked, ['hangar.mp3', 'map.mp3', 'late.mp3']);
      const carriesOn = await p.evaluate(async () => {
        const audio = await import('/src/audio.js'), { musicState } = await import('/src/music.js'), old = audio.ac;
        await old.suspend();
        old.resume = () => Promise.reject(Error('interrupted'));
        dispatchEvent(new Event('pointerup'));
        await new Promise((done) => setTimeout(done, 900));
        dispatchEvent(new Event('pointerup'));
        await new Promise((done) => setTimeout(done, 700));
        const ear = audio.ac.createAnalyser(), wave = new Float32Array(ear.fftSize);
        audio.out.connect(ear);
        await new Promise((done) => setTimeout(done, 1500));
        ear.getFloatTimeDomainData(wave);
        return audio.ac !== old && musicState() === 'late' && wave.some((v) => Math.abs(v) > 0.001);
      });
      assert.ok(carriesOn, 'the music was gone after the sound came back');
      assert.equal(asked.length, 3, 'it was fetched again');
      const setOn = (v) => p.evaluate(async (v) => (await import('/src/audio.js')).setOn(v), v);
      await setOn(false);
      await plays('none');
      await setOn(true);
      await plays('late');
      await p.evaluate(async () => (await import('/src/prefs.js')).setPref('music', 'off'));
      await plays('none');
      await p.reload();
      asked.length = 0;
      await ready(p);
      await p.mouse.click(200, 60);
      await comesTo(p, '/src/audio.js', 'audioState', 'running');
      await new Promise((go) => setTimeout(go, 2500));
      assert.deepEqual(asked, [], 'it was fetched with Music off');
    },
  ],
  'a picture from a file is a plain colour first, comes in between flights, and gives its memory back': [
    {},
    async (p) => {
      const file = Buffer.from(await p.evaluate(() => {
        const c = document.createElement('canvas');
        c.width = c.height = 64;
        c.getContext('2d').fillStyle = '#f00';
        c.getContext('2d').fillRect(0, 0, 64, 64);
        return c.toDataURL().split(',')[1];
      }), 'base64');
      await p.route('**/red.png*', (r) => r.fulfill({ contentType: 'image/png', body: file }));
      const seen = await p.evaluate(async () => {
        const { allLoaded, drop, host, picture, pictureMemory } = await import('/src/load.js'),
          T = await import('three'),
          { renderer } = await import('/src/play/stage.js');
        await allLoaded(); // the planes have pictures of their own
        // the game goes on fetching pictures for later while this runs, so weigh only this one
        const weight = () => pictureMemory('red.png');
        const target = new T.WebGLRenderTarget(1, 1), scene = new T.Scene(), eye = new T.OrthographicCamera(-1, 1, 1, -1, 0, 2);
        eye.position.z = 1;
        const look = (map) => {
          scene.clear();
          scene.add(new T.Mesh(new T.PlaneGeometry(2, 2), new T.MeshBasicMaterial({ map })));
          renderer.setRenderTarget(target);
          renderer.render(scene, eye);
          const px = new Uint8Array(4);
          renderer.readRenderTargetPixels(target, 0, 0, 1, 1, px);
          renderer.setRenderTarget(null);
          return px[0] ? 'red' : 'plain';
        };
        const really = host.busy, map = picture('red.png', { color: '#00ff00' }), all = [look(map)];
        host.busy = () => true;
        await new Promise((go) => setTimeout(go, 600));
        all.push(look(map));
        host.busy = really;
        await allLoaded();
        all.push(look(map), weight() > 16000);
        drop(map);
        return [...all, weight()];
      });
      assert.deepEqual(seen, ['plain', 'plain', 'red', true, 0]);
    },
  ],
  'the map is built ahead of time, while nobody is touching anything': [
    {},
    async (p) => {
      // Not waitForFunction: it takes a promise as a yes, so it would never wait here.
      const built = await p.evaluate(async () => {
        const { stage } = await import('/src/state.js');
        for (let n = 0; n < 100 && !stage.map; n++) await new Promise((go) => setTimeout(go, 300));
        return !!stage.map;
      });
      assert.ok(built);
      assert.notEqual(await p.evaluate(() => TM.app.mode), 'map');
    },
  ],
  'Battery saver draws fewer pixels half as often, and Auto goes back': [
    { pixels: 3 },
    async (p) => {
      const set = (q) => p.evaluate(async (q) => {
        const { setQuality } = await import('/src/play/pace.js'), { drawRate } = await import('/src/play/wake.js'),
          { renderer, strip } = await import('/src/play/stage.js');
        setQuality(q);
        return [renderer.getPixelRatio(), drawRate(), strip.light.sun.shadow.mapSize.x];
      }, q);
      assert.deepEqual(await set('saver'), [1.5, 30, 512]);
      assert.deepEqual(await set('auto'), [2, 60, 1024]);
    },
  ],
  'going to the map fades over instead of jumping, then leaves nothing behind': [
    {},
    async (p) => {
      const fading = () => p.evaluate(() => document.getAnimations().filter((a) => a.effect.target.tagName === 'CANVAS').length);
      await p.waitForFunction(() => !document.getAnimations().length); // the fade from the start page has to finish first
      await p.evaluate(() => TM.home());
      assert.equal(await fading(), 1);
      await p.waitForFunction(() => !document.getAnimations().length);
    },
  ],
  'a flick keeps the view gliding, a slow drag stops where you let go, and a pinch brings the plane closer': [
    {},
    async (p) => {
      const at = () => p.evaluate(async () => { const { lens } = await import('/src/state.js'); return [lens.orbit, lens.zoom]; });
      const thumb = (type, id, x, y = 250) =>
        p.evaluate(([type, pointerId, clientX, clientY]) =>
          document.querySelector('#c').dispatchEvent(new PointerEvent(type, { pointerId, clientX, clientY, bubbles: true })), [type, id, x, y]);
      await p.evaluate(() => { // 90 px in 160 ms by our own clock, so a busy computer can't slow the thumb down
        const c = document.querySelector('#c');
        const send = (type, clientX) => c.dispatchEvent(new PointerEvent(type, { pointerId: 1, clientX, clientY: 250, bubbles: true }));
        let now = performance.now();
        performance.now = () => now; // hides the real one until it's deleted below
        send('pointerdown', 100);
        for (let x = 110; x <= 200; x += 10) {
          now += 16;
          send('pointermove', x);
        }
        send('pointerup', 200); // straight after the last move
        delete performance.now;
      });
      const [thrown] = await at();
      let glided = thrown; // a busy computer may take a while to draw the next few frames
      for (let i = 0; i < 20 && glided <= thrown + 0.02; i++) {
        await p.waitForTimeout(250);
        [glided] = await at();
      }
      assert.ok(glided > thrown + 0.02, `it didn't glide: ${thrown} to ${glided}`);
      await thumb('pointerdown', 1, 100);
      await thumb('pointermove', 1, 130);
      await p.waitForTimeout(150);
      await thumb('pointerup', 1, 130);
      const [held] = await at();
      await p.waitForTimeout(300);
      assert.equal((await at())[0], held);
      await thumb('pointerdown', 1, 150);
      await thumb('pointerdown', 2, 250);
      await thumb('pointermove', 2, 290);
      const [, zoom] = await at();
      assert.ok(zoom < 0.75 && zoom > 0.5, `zoom is ${zoom}`);
    },
  ],
  'fingers never zoom the page, open a menu or highlight, but still tap, scroll and hold text to copy': [
    {},
    async (p) => {
      const touch = await p.context().newCDPSession(p);
      const send = (type, ...at) => touch.send('Input.dispatchTouchEvent', { type, touchPoints: at.map(([x, y], id) => ({ x, y, id })) });
      const middle = async (sel) => {
        const b = await p.locator(sel).boundingBox();
        return [b.x + b.width / 2, b.y + b.height / 2];
      };
      const stopped = (sel, type, init) => p.evaluate(([sel, type, init]) => {
        const e = new PointerEvent(type, { bubbles: true, cancelable: true, ...init });
        document.querySelector(sel).dispatchEvent(e);
        return e.defaultPrevented;
      }, [sel, type, init]);

      // two quick taps press a button twice, and the browser only hears of the first
      await p.evaluate(() => {
        document.querySelector('#sheet').innerHTML = '<button id="twice">Tap</button><textarea id="box">code</textarea><button id="hold">Hold</button><div style="height:2000px"></div>';
        window.taps = [];
        window.held = [];
        document.querySelector('#twice').onclick = (e) => window.taps.push(e.isTrusted);
        addEventListener('touchstart', (e) => window.held.push(e.defaultPrevented));
      });
      const button = await middle('#twice');
      const now = Date.now() / 1000; // times written down here, so a busy computer can't slow the taps
      for (const [type, later] of [['touchStart', 0], ['touchEnd', 0.05], ['touchStart', 0.2], ['touchEnd', 0.25]])
        await touch.send('Input.dispatchTouchEvent', {
          type,
          timestamp: now + later,
          touchPoints: type === 'touchEnd' ? [] : [{ x: button[0], y: button[1] }],
        });
      await p.waitForFunction(() => window.taps.length === 2);
      assert.deepEqual(await p.evaluate(() => window.taps), [true, false]);
      const hears = async (sel) => {
        await p.waitForTimeout(450);
        await p.evaluate(() => (window.held = []));
        await send('touchStart', typeof sel === 'string' ? await middle(sel) : sel);
        await send('touchEnd');
        return p.evaluate(() => !window.held[0]);
      };
      assert.equal(await hears('#hold'), false, 'holding the pull button reaches the browser');
      assert.equal(await hears([200, 150]), false, 'touching the 3D view reaches the browser');
      assert.equal(await hears('#box'), true, 'a text box lost its long press');

      // menus and page zoom
      assert.equal(await stopped('#twice', 'contextmenu', { pointerType: 'touch' }), true);
      assert.equal(await stopped('#twice', 'contextmenu', { pointerType: 'mouse' }), false);
      assert.equal(await stopped('#box', 'contextmenu', { pointerType: 'touch' }), false);
      assert.equal(await stopped('#twice', 'gesturestart'), true);
      const select = (sel) => p.evaluate((sel) => getComputedStyle(document.querySelector(sel)).userSelect, sel);
      assert.deepEqual([await select('#twice'), await select('#box')], ['none', 'text']);

      // a long sheet still scrolls under a thumb
      await send('touchStart', [195, 650]);
      for (let y = 630; y >= 450; y -= 20) await send('touchMove', [195, y]);
      await send('touchEnd');
      await p.waitForFunction(() => document.querySelector('#sheet').scrollTop > 80);
      assert.equal(await p.evaluate(() => visualViewport.scale), 1);
    },
  ],

  'a new player can read what the game is, on any phone': [
    { stay: true },
    async (p) => {
      await until(p, () => window.TM && !document.querySelector('#boot'));
      const box = (sel) => p.evaluate((sel) => document.querySelector(sel).getBoundingClientRect().toJSON(), sel);
      // iPhones between Safari's bars, from the smallest up
      for (const [width, height] of [[360, 560], [375, 553], [390, 664], [402, 678], [440, 763]]) {
        await p.setViewportSize({ width, height });
        const words = await box('.title p'),
          doors = await box('#doors');
        assert.ok(words.height > 0, `no line under the title at ${width} by ${height}`);
        assert.ok(words.bottom < doors.top, `the line under the title runs into the buttons at ${width} by ${height}`);
      }
      assert.match(await p.locator('#on').innerText(), /First flight/);
    },
  ],

  'a forced landing is shown, even when you picked a new version on the card before it': [
    { local: { [KEY]: airline(1994) }, handClock: true },
    async (p) => {
      for (const season of ['spring', 'fall']) {
        // A crack breaks one plane, and on the same flight an engine brings another one down
        await p.evaluate(async (season) => {
          const { startFlight, startStorm } = await import('/src/screens/year.js'),
            { app, sim } = TM,
            d = sim.completeDesign({ seats: 26, span: 25.5, hp: 1200, fuel: 1300, frame: 0.95 });
          TM.skip = true;
          Object.assign(app.game, { cash: 60, planes: [], spring: null, year: 1994 });
          sim.buy(app.game, d, 2, 1);
          app.game.planes.forEach((q) => (q.route = 'gravel'));
          if (season === 'fall') sim.fly(app.game);
          TM.home();
          const [a, b] = app.game.planes,
            r = sim.place('gravel');
          startFlight();
          app.report = sim.fly(app.game);
          app.report.ev = [{ type: 'failed', joint: 'wing', p: a, r, hit: 2.4, limit: 2.6, bill: 0.9 }];
          app.report.quits = [{ p: b, r, down: true, bill: 1.7 }];
          startStorm(app.report.ev[0]);
        }, season);
        // Move the clock on until one of these screens comes up
        const reach = (views) =>
          p.evaluate((views) => {
            for (let i = 0; i < 1500 && !views.includes(TM.app.view); i++) TM.frame(1 / 30);
            return TM.app.view;
          }, views);
        const tap = (sel) => p.evaluate((sel) => document.querySelector(sel).click(), sel);
        assert.equal(await reach(['stormdone']), 'stormdone');
        const picked = await p.evaluate(() => document.querySelector('[data-fix]').firstChild.textContent);
        await tap('[data-fix]');
        assert.equal(await reach(['quit', 'bench', 'report', 'air']), 'quit', `in ${season} the landing was never shown`);
        await tap('#ok');
        // and the version you picked is still waiting
        if (season === 'fall') {
          assert.equal(await reach(['report', 'bench', 'air']), 'report');
          assert.equal(await p.locator('#re').innerText(), picked);
          await tap('#re');
        }
        assert.equal(await reach(['bench', 'air']), 'bench');
        assert.ok((await p.locator('#sheet').innerText()).includes(picked), `in ${season} the picked version got lost`);
      }
    },
  ],

  "if 3D can't start, there's a button to try again that you can see": [
    { stay: true, no3D: true, expect: /webgl/i },
    async (p) => {
      await until(p, () => document.querySelector('#bootmsg button'));
      assert.doesNotMatch(await p.locator('#bootmsg').innerText(), /airline is safe/, "a new player has no airline yet");
      const [words, band] = await p.evaluate(() => ['#bootmsg button', '#boot .maroon'].map((sel, i) => getComputedStyle(document.querySelector(sel))[i ? 'backgroundColor' : 'color']));
      assert.notEqual(words, band);
    },
  ],
};

const only = process.argv.slice(2).join(' ');
const todo = Object.entries(CHECKS).filter(([name]) => name.includes(only));
let failed = 0;
async function worker() {
  for (let c; (c = todo.shift()); ) {
    const [name, [setup, check]] = c;
    const page = await browser.newPage({ viewport: { width: 390, height: 760 }, hasTouch: true, deviceScaleFactor: setup.pixels || 1 }),
      errors = [];
    page.setDefaultTimeout(150000); // GitHub's machine has no graphics chip and runs three of these at once. A page opened beside two busy ones can take over 90 seconds to load there
    page.on('pageerror', (e) => setup.expect?.test(e.message) || errors.push(e.stack || e.message));
    try {
      await page.route(/cloudflareinsights/, (r) => r.abort()); // a test isn't a visit
      await page.addInitScript(dress, setup);
      await page.goto(`http://localhost:${server.address().port}/`);
      if (!setup.stay) await ready(page);
      await check(page);
      assert.deepEqual(errors, []);
      console.log('ok    ' + name);
    } catch (e) {
      failed++;
      console.log(`FAIL  ${name}\n${e.message}\n${errors.join('\n')}`);
    }
    await page.close();
  }
}
await Promise.all([worker(), worker(), worker()]);
await browser.close();
server.close();
if (failed) process.exitCode = 1;

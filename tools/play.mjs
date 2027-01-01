// Plays the real game at iPhone size, start to finish, and saves pictures. Fails if the page reports an error.
//   node tools/play.mjs <folder for pictures> [width] [height]
// It steps the clock by hand, so a year of flying takes a moment. Needs Playwright, or playwright-core and Chrome.
import fs from 'node:fs';
import http from 'node:http';
import path from 'node:path';
import { createRequire } from 'node:module';
import { gzipSync } from 'node:zlib';
import { play as simulate, STYLES } from './balance.mjs';
import { END_YEAR } from '../src/sim/index.js';

const root = path.resolve(import.meta.dirname, '..');
const [, , out = '/tmp/tired-metal', width = 390, height = 760] = process.argv;
fs.mkdirSync(out, { recursive: true });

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
  channel: process.env.CHROME_CHANNEL, // CI uses the Chrome that's already on the machine
  args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'],
});
const COUNTER = 'https://static.cloudflareinsights.com/beacon.min.js'; // the one outside file the page may ask for
const errors = [];
let page;
async function openGame(before, pixels = 1) {
  await page?.context().close();
  page = await browser.newPage({ viewport: { width: +width, height: +height }, hasTouch: true, deviceScaleFactor: pixels });
  page.setDefaultTimeout(60000);
  page.on('pageerror', (e) => errors.push(e.stack || e.message));
  page.on('console', (m) => m.type() === 'error' && errors.push(`${m.text()} ${m.location().url}`));
  page.on('response', (r) => r.status() >= 400 && errors.push(`${r.status()} ${r.url()}`));
  page.on('request', (r) => {
    const ours = r.url().startsWith('http://localhost') || /^(blob|data):/.test(r.url()) || r.url() === COUNTER;
    if (!ours) errors.push('asked for an outside file: ' + r.url());
    const { pathname } = new URL(r.url());
    if (r.url().startsWith('http://localhost')) asked.add(path.join(root, pathname === '/' ? 'index.html' : pathname));
  });
  await page.route(COUNTER, (r) => r.fulfill({ contentType: 'text/javascript', body: '' })); // a test isn't a visit
  if (before) await page.addInitScript(before);
  await page.goto(`http://localhost:${server.address().port}/`);
  await ready();
}
const ready = async () => {
  await page.waitForFunction(() => window.TM && !document.querySelector('#boot'), null, { polling: 100 });
  if ((await view()) !== 'start') return;
  await page.evaluate(() => document.fonts.ready);
  await run(1);
  await picture('start');
  await cost('the start page');
  await tap('#on'); // the first flight, or carry on with the saved airline
};

// ---- the hands ----
const view = () => page.evaluate(() => TM.app.view);
const text = () => page.evaluate(() => document.querySelector('#sheet').innerText.replace(/\n+/g, ' | '));
const tap = (sel) =>
  page.evaluate((sel) => {
    const e = document.querySelector(sel);
    if (!e) throw Error(`nothing to tap: ${sel}, on the ${TM.app.view} screen`);
    e.click();
  }, sel);
const year = () => page.evaluate(() => TM.app.game.year);
// Tap the first of these that can be tapped, or the second choice if none can.
const tapFirst = async (sel, otherwise) =>
  tap(
    (await page.locator(sel).and(page.locator(':enabled')).count())
      ? sel
          .split(', ')
          .map((s) => s + ':enabled')
          .join(', ')
      : otherwise,
  );
// Move the clock on, up to `seconds`, stopping early once a mode or screen called `until` comes up.
const run = (seconds, until) =>
  page.evaluate(
    ([seconds, until]) => {
      TM.skip = true;
      for (let t = 0; t < seconds; t += 1 / 30) {
        TM.frame(1 / 30);
        if (until && (TM.app.mode === until || TM.app.view === until)) break;
      }
      TM.skip = false;
      TM.frame(0.001);
    },
    [seconds, until],
  );
let n = 0;
const picture = async (name) => {
  // the side-on pictures of planes come a moment after the screen
  await page.waitForFunction(() => !document.querySelector('[data-plane-picture]:not([style])'), null, { polling: 50 });
  // skip to the end of anything that fades or slides
  await page.evaluate(() => document.getAnimations().forEach((a) => Number.isFinite(a.effect.getComputedTiming().endTime) && a.finish()));
  await page.screenshot({ path: `${out}/${String(n++).padStart(2, '0')}-${name}.jpg`, type: 'jpeg', quality: 85 });
};
// What the phone has to draw for one frame. Lots of separate pieces (calls) slow a phone more than lots of triangles.
const BUDGET = { calls: 250, triangles: 400000 };
const cost = async (name) => {
  const c = await page.evaluate(async () => {
    const { renderer } = await import('/src/play/stage.js');
    const { pictureMemory } = await import('/src/load.js');
    const { info } = renderer;
    info.autoReset = false; // so the shadows are counted too
    info.reset();
    TM.frame(0.001);
    info.autoReset = true;
    return { calls: info.render.calls, triangles: info.render.triangles, pictures: info.memory.textures, chip: Math.round(pictureMemory() / 1024) };
  });
  console.log(`to draw ${name}: ${c.calls} calls, ${c.triangles} triangles, ${c.pictures} pictures in memory, ${c.chip} KB from files`);
  must(c.chip <= DOWNLOAD.chip, `${name} holds too many pictures: ${c.chip} KB, the most is ${DOWNLOAD.chip}`);
  for (const k in BUDGET)
    must(c[k] <= BUDGET[k], `${name} is too much for a phone: ${c[k]} ${k}, the most is ${BUDGET[k]}`);
};
// What a player has to download, in KB: before the first plane can fly, and for the whole game. Pictures come in later
// (src/load.js), so they only count toward the whole. `chip` is all the pictures from files on the graphics chip at once.
const DOWNLOAD = { first: 1500, whole: 12000, chip: 90000 };
const PICTURE = /\.(webp|jpe?g|png|avif)$/;
const sent = (file) => {
  const bytes = fs.readFileSync(file);
  return (/\.(js|css|html|svg|json)$/.test(file) ? gzipSync(bytes) : bytes).length / 1024; // GitHub Pages squeezes these
};
const asked = new Set(); // our own files the page has asked for
function downloads() {
  const files = (folder) =>
    fs.readdirSync(path.join(root, folder), { recursive: true, withFileTypes: true })
      .filter((f) => f.isFile())
      .map((f) => path.join(f.parentPath, f.name));
  const whole = ['src', 'css', 'fonts', 'vendor', 'models', 'textures', 'music'].filter((f) => fs.existsSync(path.join(root, f))).flatMap(files),
    total = (list) => Math.round(list.reduce((sum, f) => sum + sent(f), 0));
  const kb = { first: total([...asked].filter((f) => !PICTURE.test(f))), whole: total(whole) };
  console.log(`to download: ${kb.first} KB before the first plane, ${kb.whole} KB for the whole game`);
  for (const k in kb) must(kb[k] <= DOWNLOAD[k], `too much to download, ${k}: ${kb[k]} KB, the most is ${DOWNLOAD[k]}`);
}
const must = (ok, what) => {
  if (!ok) throw Error(what);
};

// ---- the game ----
async function play() {
  await openGame(() => (window.requestAnimationFrame = () => 1)); // the clock only moves when run() says
  await page.evaluate(() => document.fonts.ready);
  downloads();
  await run(0.3);
  await picture('intro');

  // the first plane hits the trees
  await tap('#go');
  await run(3);
  await picture('roll');
  await run(9, 'slide');
  await run(1.9);
  await picture('crash');
  await run(8, 'result');
  must((await view()) === 'result', 'the crash never finished');
  await picture('why');

  // bigger wings fix it; then pull until they snap
  await tap('#fix');
  await run(1);
  await picture('bench');
  await cost('the design screen');
  // see where the routes go, pick another one, and come back to the same drawing
  await tap('#map');
  await run(1);
  must((await view()) === 'pick', 'the Map button should open the map');
  await picture('map-before-first-route');
  await cost('the map, from the design screen');
  await tap('[data-r="river"]');
  await tap('#go');
  must((await view()) === 'bench' && (await page.evaluate(() => TM.app.route)) === 'river', 'picking a route on the map should design for it');
  await tap('[data-r="gravel"]');
  await run(1);
  await page.evaluate(() => TM.set({ span: 25.5 }));
  await tap('#test');
  await run(12, 'climb');
  await run(1.3);
  await picture('climb');
  await cost('the climb');
  await run(6, 'pull');
  await page.evaluate(() => (TM.app.flight.hold = true));
  await run(2);
  await picture('pull');
  await run(9, 'fall');
  await run(0.25);
  await picture('snap');
  await run(12, 'result');
  must((await view()) === 'result', 'the wings never snapped');
  console.log(await text());
  await tap('#fix');

  // build what we can afford, and fly on for a good while. lastYears() plays the end
  await run(0.5);
  await tap('#build');
  await picture('build');
  must(!(await page.locator('#tr').count()), 'with no planes there is nothing to trade in');
  await page.evaluate(() => [...document.querySelectorAll('[data-n]')].at(-1).click());
  await run(0.5);
  await picture('airline');
  await years('', 2004);

  // a phone shouldn't be able to scroll sideways
  must(
    (await page.evaluate(() => document.documentElement.scrollWidth - innerWidth)) <= 0,
    'the page is wider than the phone',
  );
}

// Fly year after year, taking the first choice on every card, until the ending comes up or it's the year `until`.
async function years(tag = '', until = Infinity) {
  const seen = new Set();
  let refitted = 0,
    looked = 0,
    shopping = false;
  for (let step = 0; step < 900; step++) {
    const v = await view();
    if (!seen.has(v)) {
      seen.add(v);
      await picture(tag + v);
      if (v === 'air') await cost('the map');
      console.log(`${v}: ${await text()}`);
    }
    if (v === 'end') break;
    if (v === 'air' && (await year()) >= until) return;
    if (v === 'air' && looked !== (await year()) && (await page.evaluate(() => TM.sim.newInShop(TM.app.game).length))) {
      looked = await year(); // something new in the shop: go in and look at one thing
      shopping = true;
      await tap('[data-side="factory"]');
    } else if (v === 'factory') {
      if (!seen.has('factory-cost')) await cost('the factory');
      seen.add('factory-cost');
      await tap(shopping ? '#tech' : '[data-side="air"]');
    } else if (v === 'tech' && shopping) {
      shopping = false;
      await tapFirst('[data-t]', '#back');
    } else if (v === 'air') {
      await tap('#yr');
      await run(4.5, 'storm');
      if ((await page.evaluate(() => TM.app.mode)) === 'storm') {
        await run(2.6);
        if (!seen.has('storm')) await picture(tag + 'storm');
        if (!seen.has('storm')) await cost('a storm');
        seen.add('storm');
        await run(8, 'stormdone');
      }
    } else if (v === 'out' || v === 'year')
      await run(25, 'quit'); // an engine quit on the way
    else if (v === 'quit' || v === 'stormdone') await tap('#ok');
    else if (v === 'report') await tap('#nx');
    else if (v === 'news') {
      must(!(await page.locator('#sheet .opt, #sheet .price').count()), 'the news should never sell anything');
      await tap('#a');
    }
    else if (v === 'item') await tapFirst('#buy', '#a');
    else if (v === 'made') await tapFirst('#fit', '#a');
    else if (v === 'haul' && refitted !== (await year())) {
      refitted = await year(); // one refit a year is plenty
      await tapFirst('[data-part]', '#back');
      if (v === (await view())) await tapFirst('#do', '#back');
    } else if (v === 'haul') await tap('#back');
    else if (v === 'refits') await tapFirst('[data-g]', '#back');
    else if (v === 'tech') await tap('#back');
    else await tap('#a, #sheet button'); // any other card: take the first choice
    await run(0.2);
  }
  must((await view()) === 'end', 'never reached the end of the game');
}

// Skip ahead from a quiet start: several seasons go by, it says why it stopped, and Stop works too.
async function skipAhead() {
  const { game } = simulate(STYLES.casual, 101, false, 2012);
  game.planes.splice(3); // a big airline has something to see to nearly every season
  await openGame(() => (window.requestAnimationFrame = () => 1));
  await page.evaluate((game) => {
    Object.assign(TM.app.game, game);
    TM.home();
  }, game);
  const settle = async () => {
    for (let i = 0; i < 40 && (await view()) !== 'air'; i++) {
      await tapFirst('#fly, #a, #ok', '#sheet button'); // the cards before a flight
      await run(0.2);
    }
  };
  // one run, past anything that breaks on the way
  const toTheEnd = async () => {
    for (let i = 0; i < 60 && (await view()) !== 'run'; i++) {
      await run(10, 'run');
      if (['stormdone', 'quit'].includes(await view())) await tap('#ok');
    }
    must((await view()) === 'run', `skipping ahead ended on ${await view()}`);
  };
  const skip = async () => {
    await tap('#skip');
    await toTheEnd();
  };
  await settle();
  let seasons = 0;
  for (let i = 0; i < 4; i++) {
    const before = await page.evaluate(() => TM.sim.when(TM.app.game));
    await skip();
    seasons += ((await page.evaluate(() => TM.sim.when(TM.app.game))) - before) * 2;
    if (!i) await picture('skipped');
    must((await text()).includes('Why it stopped'), 'it should say why it stopped');
    await tap('#nx');
    await run(0.2);
    await settle();
  }
  must(seasons > 4, 'skipping ahead stopped every single season');
  await tap('#skip');
  await run(0.5);
  await picture('skipping');
  await tap('#halt');
  const from = await page.evaluate(() => TM.sim.when(TM.app.game));
  await toTheEnd();
  must((await page.evaluate(() => TM.sim.when(TM.app.game))) - from <= 0.5, 'Stop should end it after the season');
  console.log(`skipped ${seasons} seasons in 4 goes`);
}

// The last years of an airline that went well, so the late planes and the good ending get looked at too.
async function lastYears() {
  const { game } = simulate(STYLES.both, 101, false, END_YEAR - 4);
  await openGame(() => (window.requestAnimationFrame = () => 1));
  await page.evaluate((game) => {
    Object.assign(TM.app.game, game);
    TM.home();
  }, game);
  await run(0.5);
  await years('late-');
  must((await year()) === END_YEAR + 1, 'a good airline should get to fly the last year');
  must((await page.locator('.sizes polyline').count()) === 4, 'the ending should have a line for each airline');
  await tap('.hall button');
  await run(0.5);
  await picture('late-first-plane');
  await tap('#on');
  for (let i = 0; i < 20 && (await view()) !== 'air'; i++) await tap('#sheet button'); // the new year's cards
  must((await view()) === 'air', 'keep playing should go back to the airline');
  await tap('#rank');
  await run(0.3);
  await picture('late-ranks');
  await page.evaluate(() => {
    TM.app.game.year = TM.sim.LAST_YEAR + 1;
    TM.home();
  });
  must((await view()) === 'end' && !(await page.locator('#on').count()), 'the last year should be the end for good');
  await tap('#again');
  must((await view()) === 'bench' && (await year()) === 1980, 'play again should start over');
}

// A good airline in 2006: a big job on the list, and one line for every plane that's wearing out.
async function laterYears() {
  const { game } = simulate(STYLES.both, 101, false, 2006);
  await openGame(() => (window.requestAnimationFrame = () => 1));
  await page.evaluate((game) => {
    const { sim, app } = TM;
    Object.assign(app.game, game, { cash: 90, offers: [], rivals: [] }); // no rival on the way, or it could push these off a list of three
    app.game.seen['news' + game.year] = 1;
    for (const p of app.game.planes) {
      p.tired = 0;
      Object.values(sim.metal(p)).forEach((g) => Object.assign(g, { crack: 0, worn: 0 }));
    }
    app.game.planes.slice(0, 5).forEach((p) => (sim.metal(p).wing.worn = p.tired = 0.97));
    app.game.made = [];
    for (let o; !app.game.offers.length;) if ((o = sim.makeBigOffer(app.game))) app.game.offers.push(o);
    TM.home();
  }, game);
  await run(0.3);
  await picture('later-airline');
  const open = async (screen, want = screen) => {
    const i = await page.evaluate((screen) => TM.sim.desk(TM.app.game).findIndex((n) => n.go[0] === screen), screen);
    await tap(`[data-need="${i}"]`);
    await run(0.3);
    must((await view()) === want, `the list should open ${want}, not ${await view()}`);
  };
  await open('upkeep');
  await picture('later-upkeep');
  await tap('#all');
  await run(0.3);
  must((await view()) === 'air', 'with everything brought in, there is nothing left to list');
  await open('deal');
  await picture('later-big-job');
  await tap('#des');
  await run(1);
  must((await view()) === 'bench', 'a big job should open the design screen');
  await picture('later-design');
}

// Running the airline: open every screen of it, and change something on each.
async function manage() {
  await openGame(() => (window.requestAnimationFrame = () => 1));
  await page.evaluate(() => {
    const { sim, app } = TM,
      game = Object.assign(app.game, {
        cash: 40,
        year: 1989,
        mk: 2,
        log: [{ year: 1988, net: 1 }],
        seen: { news1989: 1 },
      });
    const strong = sim.completeDesign({ seats: 26, span: 25.5, hp: 1200, fuel: 1300, frame: 0.95 });
    sim.buy(game, strong, 2, 1);
    sim.buy(game, sim.completeDesign({ seats: 34, span: 24, hp: 1500, fuel: 1700, frame: 1.1 }), 1, 2);
    ['gravel', 'river', null].forEach((r, i) => Object.assign(game.planes[i], { route: r, tired: 0.3 * i }));
    game.offers = [
      { id: 'x', kind: 'mine', place: 'gravel', key: 'daily', need: 70, pay: 0.8, fine: 1, years: 5, made: 1989 },
    ];
  });
  const see = async (sel, want) => {
    await tap(sel);
    await run(0.1);
    must((await view()) === want, `${sel} should open ${want}, not ${await view()}`);
  };
  await page.evaluate(() => TM.home());
  await run(0.1);
  await picture('manage');
  await see('#map', 'map');
  await see('[data-r="point"]', 'map');
  await run(1);
  await picture('map');
  await see('#back', 'air');
  await see('#sheet [data-place="river"]', 'place');
  await picture('place');
  const planned = () => page.evaluate(() => TM.sim.expected(TM.app.game));
  const before = await planned();
  await tap('[data-pace="flat"]');
  must((await planned()) !== before, 'flying flat out changed nothing');
  await see('[data-send]', 'place');
  await see('[data-plane]', 'plane');
  await picture('plane');
  await see('#rest', 'plane');
  await see('#all', 'fleet');
  await picture('fleet');
  const rows = () => page.locator('#sheet [data-plane]').count();
  for (const by of ['earns', 'costs', 'wear', 'route']) {
    await see(`[data-by="${by}"]`, 'fleet');
    must((await rows()) === 3, `lined up by ${by}, the list should still have every plane`);
  }
  await see('#sheet [data-plane]', 'plane');
  await see('#back', 'fleet');
  await see('#hangar', 'fleet');
  await see('#back', 'place'); // where the list was opened from
  await see('#back', 'air');
  await see('[data-need]', await page.evaluate(() => TM.sim.desk(TM.app.game)[0].go[0]));
  await see('#back', 'air');
  await page.evaluate(() => TM.deal('x'));
  await run(0.1);
  await picture('deal');
  await see('#sign', 'air');
  await oneTapHome();
  await see('[data-side="factory"]', 'factory');
  await run(1);
  await picture('factory');
  await see('#tech', 'tech');
  await tap('[data-b="deck"]');
  await see('[data-t="glass"]', 'item');
  const cash = () => page.evaluate(() => TM.app.game.cash);
  const rich = await cash();
  await see('#buy', 'item');
  const paid = rich - (await cash());
  must(paid > 0 && paid < 1, `starting work on the screens took $${paid}M`);
  await picture('work');
  await see('#a', 'tech');
  await see('[data-side="air"]', 'air');
  must(await page.locator('[data-work="glass"]').count(), "the airline screen doesn't show what's in the works");
  await picture('air-work');
  await page.evaluate(() => {
    const { game } = TM.app;
    Object.assign(game.works[0], { paid: game.works[0].of, done: game.works[0].of - 1 });
    TM.sim.doWorks(game);
  });
  await see('[data-side="factory"]', 'factory');
  await see('[data-side="air"]', 'made');
  await picture('made');
  await see('#fit', 'refits');
  await see('[data-g]:enabled', 'haul');
  const had = await cash();
  await tap('[data-part]');
  await picture('overhaul');
  must((await cash()) === had, 'picking a part should cost nothing yet');
  await see('#do', 'tech');
  must((await cash()) < had, 'the overhaul was free');
  await picture('shop');
  await see('#back', 'factory');
  await shelf(see, cash);
  await see('#bank', 'bank');
  await page.evaluate(() => {
    const s = document.querySelector('#loan');
    s.value = 2;
    s.oninput();
    s.onchange();
  });
  must((await page.evaluate(() => TM.app.game.loan)) === 2, 'the loan slider did not borrow');
  await picture('bank');
  await see('[data-cost="fuel"]', 'fleet');
  await picture('fuel-by-plane');
  await see('#sheet [data-plane]', 'plane');
  await see('#back', 'fleet');
  must((await text()).startsWith('Fuel'), 'a plane should lead back to the list it was picked from');
  await see('#back', 'bank');
  await see('#lock', 'bank');
  must(await page.evaluate(() => TM.app.game.lock?.until === 1992), 'the fuel deal was not signed');
  await picture('fuel-ahead');
  // a crack nobody has found: the crew complains, and you hunt for it
  await page.evaluate(() => {
    const p = TM.app.game.planes[0];
    p.route = 'gravel';
    Object.assign(TM.sim.metal(p).tail, { crack: 40, worn: 1, spot: 'tail' });
  });
  await see('#back', 'complaint');
  await picture('complaint');
  await see('#look', 'inspect');
  await run(2);
  await picture('inspect');
  // tap in the middle of the plane, then knock on whatever is there
  const thumb = async () => {
    const top = await page.evaluate(() => document.querySelector('#sheet').getBoundingClientRect().top);
    await page.touchscreen.tap(width / 2, top / 2); // the plane sits halfway up the space over the sheet
    await run(1.5);
  };
  await thumb();
  must((await view()) === 'lean', 'a tap on the plane should lean in');
  await picture('lean');
  await thumb();
  await see('#back', 'inspect');
  await tap('#crew');
  await run(2, 'crack');
  must((await view()) === 'crack', 'the mechanics should have found the crack');
  await run(2);
  await picture('found');
  await see('[data-how="rebuild"]', 'mended');
  await see('#ok', 'looked');
  await picture('looked');
  await see('#ok', 'air');
  await see('#bank', 'bank');
  // a crack somebody found: it's on the list of things to do, and the plane's own screen leads to it
  await page.evaluate(() => {
    const p = TM.app.game.planes[0];
    p.route = 'gravel';
    Object.assign(TM.sim.metal(p).wing, { crack: 60, found: true, told: 2 });
  });
  await see('#back', 'air');
  await picture('worry');
  const cracked = await page.evaluate(() => TM.sim.desk(TM.app.game).findIndex((n) => n.key.startsWith('metal')));
  await see(`[data-need="${cracked}"]`, 'plane');
  await picture('cracked-plane');
  await see('#crack', 'crack');
  await see('#bench', 'versions'); // versions of the plane that wouldn't crack there
  await picture('versions');
  await see('#back', 'crack');
  await picture('close-up');
  await see('[data-how="patch"]', 'mended');
  await see('#ok', 'plane');
  await see('#back', 'air');
  await see('#bank', 'bank');
  await rivals(see, cash);
  // out of money: it has to be sorted out before you can fly
  await page.evaluate(() => Object.assign(TM.app.game, { cash: -3, loan: TM.sim.loanLimit(TM.app.game) }));
  await see('#back', 'air');
  await picture('short');
  await see('#yr', 'bank');
  await picture('must-sell');
  // later on, with many places to choose from
  await page.evaluate(() => {
    const { app } = TM;
    Object.assign(app.game, {
      cash: 60,
      loan: 0,
      year: 1993,
      seen: { news1993: 1 },
      open: ['ice', 'ridge', 'capital', 'isle'],
    });
    TM.home();
  });
  await run(1);
  await picture('places');
  const setup = await page.evaluate(() => TM.sim.place(document.querySelector('#sheet .empty[data-place]:has(b + b:not(:empty))').dataset.place).setup);
  await see('#sheet .empty[data-place]:has(b + b:not(:empty))', 'place'); // the first one that costs something to open
  await run(1);
  await picture('to-open');
  await see('#open', 'place');
  must((await page.evaluate(() => TM.app.game.cash)) === 60 - setup, 'opening a place should cost its setup');
  await see('#des', 'bench');
  await picture('bench-many');
}

// From every screen you can stop at: the switch is there, in the same spot, with the right side lit, and one tap gets you home.
async function oneTapHome() {
  const WAYS = {
    air: [],
    map: ['#map'],
    place: ['#sheet [data-place]'],
    plane: ['#fleet', '#sheet [data-plane]'],
    haul: ['#fleet', '#sheet [data-plane]', '#haul'],
    fleet: ['#fleet'],
    bank: ['#bank'],
    ranks: ['#rank'],
    factory: ['[data-side="factory"]'],
    model: ['[data-side="factory"]', '[data-mk]'],
    build: ['[data-side="factory"]', '[data-mk]', '#again'],
    trade: ['[data-side="factory"]', '[data-mk]', '#again', '#tr'],
    tech: ['[data-side="factory"]', '#tech'],
    item: ['[data-side="factory"]', '#tech', '[data-t]:enabled'],
    bench: ['#sheet [data-place]', '#des'],
    pick: ['#sheet [data-place]', '#des', '#map'],
  };
  const spots = new Set();
  for (const [name, taps] of Object.entries(WAYS)) {
    for (const sel of taps) {
      await tap(sel);
      await run(0.1);
    }
    must((await view()) === name, `the way to ${name} led to ${await view()}`);
    const at = await page.evaluate(() => {
      document.querySelector('#panel').getAnimations().forEach((a) => a.finish()); // it may still be sliding up
      const [air, factory] = document.querySelectorAll('.sides button'),
        on = document.querySelector('.sides [aria-current]'),
        back = document.querySelector('#sheet #back')?.getBoundingClientRect();
      return { spot: air && Math.round(air.getBoundingClientRect().left), on: on === air ? 'air' : on === factory && 'factory', hidden: back && back.bottom > innerHeight };
    });
    must(at.spot, `${name} has no switch`);
    must(at.on === (Object.keys(WAYS).indexOf(name) < 8 ? 'air' : 'factory'), `${name} lights the wrong side`);
    must(!at.hidden, `on ${name} you'd have to scroll to find Back`);
    spots.add(at.spot);
    await tap('[data-side="air"]');
    await run(0.1);
    must((await view()) === 'air' && (await page.evaluate(() => TM.app.mode)) === 'map', `one tap from ${name} should be home`);
  }
  must(spots.size === 1, `the switch moved about: ${[...spots]}`);
}

// The shelf: every design is still there, and ordering more of one leaves the fleet alone.
async function shelf(see, cash) {
  const planes = () => page.evaluate(() => TM.app.game.planes.length),
    had = await planes(),
    money = await cash(),
    mk = await page.evaluate(() => TM.app.game.mk);
  await see('[data-mk]', 'model');
  await run(1);
  await picture('model');
  await cost('one design in the factory');
  await see('#next', 'bench');
  await see('[data-side="factory"]', 'factory');
  await see('[data-mk]', 'model');
  await see('#again', 'build');
  await picture('order-more');
  await see('[data-n="1"]', 'air');
  must((await planes()) === had + 1, 'one more plane should have been ordered');
  must((await cash()) < money, 'the new plane was free');
  must((await page.evaluate(() => TM.app.game.mk)) === mk, 'more of the same is not a new design');
  await page.evaluate(() => TM.app.game.planes.pop());
}

// Trading in only the planes you pick. Backing out forgets the pick, so a later "1 plane" can't sell the fleet.
async function tradeIn(see) {
  const planes = () => page.evaluate(() => TM.app.game.planes.map((p) => p.id)),
    had = await planes();
  await see('#build', 'build');
  await see('#tr', 'trade');
  await see(`[data-pick="${had[0]}"]`, 'trade');
  await picture('trade');
  await see('#ok', 'build');
  must((await text()).includes('Trading in'), 'the picked plane should be going in');
  await see('#back', 'bench');
  await see('#build', 'build');
  must(!(await text()).includes('Trading in'), 'backing out should forget the trade-in');
  must((await planes()).join() === had.join(), 'nothing should be sold before you build');
}

// Another airline turns up, buys one of our designs, and its metal gives out too soon.
async function rivals(see, cash) {
  await see('#back', 'air');
  await page.evaluate(() => {
    const { app, sim } = TM,
      { game } = app;
    game.planes.forEach((p, i) => (p.route = ['gravel', 'river', 'river'][i]));
    sim.arrive(game, 'sundog', 'river', 1989);
    sim.arrive(game, 'tamarack', 'gravel', 1990);
    game.orders = [
      {
        id: 'o',
        who: 'nickel',
        place: 'point',
        n: 4,
        asks: [
          { key: 'seats', min: 20 },
          { key: 'price', max: 9 },
        ],
        made: 1989,
        until: 1991,
      },
    ];
    app.mode = '';
    TM.home();
  });
  await run(1);
  await picture('rivals');
  await cost('the map with rivals');
  await see('#sheet [data-place="river"]', 'place');
  await picture('rival-here');
  await see('#rival', 'rival');
  await picture('rival');
  if (await page.locator('#flat').count()) await see('#flat', 'rival');
  // only there if something you own could beat its planes
  if (await page.locator('#fast').count()) {
    await see('#fast', 'bench');
    await picture('beat-them');
    await tradeIn(see);
  }
  await page.evaluate(() => TM.home());
  await run(0.1);
  await page.evaluate(() => TM.order('o'));
  await picture('order');
  await see('#des', 'bench');
  await picture('order-bench');
  // a drawing that isn't built yet waits on the board while you go and look at the airline
  await page.evaluate(() => {
    TM.sim.built(TM.app.game, TM.app.design);
    TM.set({ seats: 30 });
  });
  await page.evaluate(() => TM.home());
  await see('[data-side="factory"]', 'factory');
  await run(1);
  await picture('factory-order');
  await see('#des', 'bench');
  must((await page.evaluate(() => TM.app.design.seats)) === 30, 'the drawing should still be on the board');
  await page.evaluate(() => TM.home());
  await see('[data-side="factory"]', 'factory');
  await see('[data-order]', 'order');
  must(await page.locator('[data-p]').count(), 'none of our planes would do for the order');
  await see('[data-p]', 'promise');
  await picture('promise');
  const had = await cash();
  await see('[data-i="2"]', 'sold');
  must((await cash()) > had, 'the sale paid nothing');
  await run(1);
  await picture('sold');
  await page.evaluate(() => {
    const { game } = TM.app,
      [x] = game.sold;
    x.metal = TM.sim.metal(TM.sim.soldPlane(x));
    x.metal.wing.crack = 30;
    x.trouble = 'wing';
  });
  await see('#ok', 'factory');
  await see('[data-side="air"]', 'trouble');
  await run(1.5);
  await picture('trouble');
  await see('[data-how="all"]', 'air');
  await see('#bank', 'bank');
}

// Where something is on the screen, once the panel it's on has finished sliding up.
async function placeOf(sel) {
  await page.waitForFunction(() => !document.querySelector('#sheet').getAnimations({ subtree: true }).length);
  return page.locator(sel).boundingBox();
}

// Real clock, real thumb: the slider follows a drag, holding the button pulls harder, and a reload keeps the airline.
async function touch() {
  // Nothing is skipped here, so the test flight takes about 200 frames. GitHub's machines have no graphics chip and needed up
  // to a second for each, so draw a small picture: this is about thumbs. How heavy a frame may be is checked by cost().
  await openGame(null, 0.25);
  page.setDefaultTimeout(150000);
  const span = () => page.evaluate(() => TM.app.design.span);
  await page.evaluate(() => TM.set({}));
  const slider = await placeOf('#sl'),
    y = slider.y + slider.height / 2,
    first = await span();
  await page.mouse.move(slider.x + slider.width * 0.24, y);
  await page.mouse.down();
  await page.mouse.move(slider.x + slider.width * 0.57, y, { steps: 6 });
  await page.mouse.up();
  await page.waitForFunction((first) => TM.app.design.span > first + 3, first, { polling: 100 });

  await page.click('#test');
  await page.waitForFunction(() => TM.app.view === 'pull', null, { polling: 100 });
  const hold = await placeOf('#hold');
  await page.mouse.move(hold.x + 50, hold.y + 30);
  await page.mouse.down();
  await page.waitForFunction(() => TM.app.flight.max > 1.2, null, { polling: 50 });
  await page.mouse.up();
  await page.waitForFunction(() => !TM.app.flight.hold, null, { polling: 50 });
  await page.click('#land');
  await page.click('#fix');
  await page.click('#build');
  await page.click('[data-n="1"]');
  await page.waitForFunction(() => TM.app.game.planes.length === 1, null, { polling: 100 });
  await page.reload();
  await ready();
  must((await page.evaluate(() => TM.app.game.planes.length)) === 1, 'the airline was lost on reload');
}

try {
  await play();
  await lastYears();
  await laterYears();
  await skipAhead();
  await manage();
  await touch();
} catch (e) {
  errors.push(e.stack || String(e));
  await picture('failed').catch(() => {});
}
await browser.close();
server.close();
if (errors.length) {
  console.error('\nPROBLEMS\n' + [...new Set(errors)].join('\n'));
  process.exitCode = 1;
} else console.log(`\nPlayed to the end with no errors. Pictures are in ${out}`);

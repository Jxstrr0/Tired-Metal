// The online backup, with pretend phones that share one cloud code and a pretend saves service.
import assert from 'node:assert/strict';
import { beforeEach, test } from 'node:test';
import { fromCode, toCode } from '../src/site/backup.js';

const realTimeout = globalThis.setTimeout;
let copies, log, signal, lateNews, clock, landing; // the service: what it holds, what it was asked, and how the network is doing
let opened = 0;

globalThis.location = { hostname: 'tiredmetal.longlight.games' };
let next; // what the game would do after its pause. Nothing goes by itself here
globalThis.setTimeout = (fn) => ((next = fn), 0);
globalThis.fetch = async (url, { method = 'GET', body } = {}) => {
  const code = url.split('/').pop();
  if (!signal) throw TypeError('Failed to fetch');
  log.push(method);
  if (signal === 'broken') return { ok: false, status: 500 };
  if (method === 'PUT') {
    const first = landing;
    landing = null;
    await first?.(url, body); // something else reaches the service just before this copy
    const { over, ...save } = JSON.parse(body),
      had = copies.has(code) && JSON.parse(copies.get(code));
    if (had?.code !== save.code) {
      if (over !== undefined && over !== (had?.receivedAt ?? 0)) return { ok: false, status: 409 };
      copies.set(code, JSON.stringify({ ...save, receivedAt: ++clock }));
    }
    if (lateNews) throw TypeError('the answer got lost');
    return { ok: true, status: 200 };
  }
  return copies.has(code) ? { ok: true, status: 200, json: async () => JSON.parse(copies.get(code)) } : { ok: false, status: 404 };
};
beforeEach(() => {
  copies = new Map();
  log = [];
  signal = true;
  lateNews = false;
  clock = 1000;
  landing = null;
});

const airline = (year) => JSON.stringify({ game: { year }, at: year }); // online.js never looks inside
const onlineNow = async (code) => JSON.parse((await fromCode(JSON.parse(copies.get(code)).code)).text).game.year;
const settle = async () => {
  for (let i = 0; i < 20; i++) await new Promise((done) => realTimeout(done, 1));
};

// Opens the game in a tab. `kept` is that phone's storage, which outlives the tab.
async function open(kept = new Map()) {
  const storage = { getItem: (k) => kept.get(k) ?? null, setItem: (k, v) => kept.set(k, v) },
    heard = {},
    page = { hidden: false, addEventListener: (what, fn) => (heard[what] = fn) };
  const here = () => Object.assign(globalThis, { localStorage: storage, document: page, addEventListener: () => {} });
  here();
  const O = await import(`../src/site/online.js?${++opened}`),
    tab = { O, kept, here, asked: 0 };
  O.paused.ask = () => tab.asked++;
  tab.fly = (year) => (here(), O.copy(airline(year), 0));
  tab.turnOn = (year) => (here(), O.setOnline(true, airline(year)));
  tab.keepMine = (year) => (here(), O.keepMine(airline(year)));
  tab.open = async (year) => {
    here();
    next = () => {};
    await O.catchUp(() => airline(year));
    await next();
  };
  tab.restore = async (code) => {
    here();
    const found = await O.findOnline(code);
    O.carryOn(found.code, found.savedAt, found.letters);
  };
  tab.hide = async () => {
    here();
    page.hidden = true;
    heard.visibilitychange();
    await settle();
    page.hidden = false;
  };
  return tab;
}

// An old phone sends 1990. A new one restores it and flies on to 1995.
async function twoPhones() {
  const old = await open();
  await old.turnOn(1990);
  const code = old.O.online.code,
    fresh = await open();
  await fresh.restore(code);
  await fresh.fly(1995);
  assert.equal(await onlineNow(code), 1995);
  log = [];
  return { old, fresh, code };
}

test('a phone that is behind asks before it replaces a newer copy', async () => {
  const { old, code } = await twoPhones();
  await old.fly(1991);
  assert.equal(await onlineNow(code), 1995);
  assert.deepEqual(log, ['GET']);
  assert.equal(old.asked, 1);
  assert.equal(JSON.parse(old.O.online.other.text).game.year, 1995);
  await old.fly(1992);
  assert.equal(await onlineNow(code), 1995);
  assert.equal(old.asked, 1, 'asked once, not every year');
});

test('switching the backup off and on again asks too', async () => {
  const { old, code } = await twoPhones();
  old.O.setOnline(false);
  await old.turnOn(1990);
  assert.equal(await onlineNow(code), 1995);
  assert.ok(old.O.online.other);
});

test('the pause is still there after the page is closed, and says so without a new flight', async () => {
  const { old, code } = await twoPhones();
  await old.fly(1991);
  const again = await open(old.kept);
  await again.open(1991);
  assert.equal(await onlineNow(code), 1995);
  assert.equal(again.asked, 1);
});

test('keeping this one sends it, and the next year goes without a question', async () => {
  const { old, code } = await twoPhones();
  await old.fly(1991);
  await old.keepMine(1991);
  assert.equal(await onlineNow(code), 1991);
  assert.equal(old.O.online.other, null);
  await old.fly(1992);
  assert.equal(await onlineNow(code), 1992);
});

test('keeping this one asks again if the other phone has flown on since', async () => {
  const { old, fresh, code } = await twoPhones();
  await old.fly(1991);
  await fresh.fly(1996);
  await old.keepMine(1991);
  assert.equal(await onlineNow(code), 1996);
  assert.equal(JSON.parse(old.O.online.other.text).game.year, 1996);
});

test('taking the online one ends the pause, and now the other phone is the one asked', async () => {
  const { old, fresh, code } = await twoPhones();
  await old.fly(1991);
  await old.restore(code);
  assert.equal(old.O.online.other, null);
  await old.fly(1996);
  assert.equal(await onlineNow(code), 1996);
  await fresh.fly(1997);
  assert.equal(await onlineNow(code), 1996);
  assert.ok(fresh.O.online.other);
});

test("a look that fails sends nothing, and the copy isn't forgotten when the page closes", async () => {
  const { old, code } = await twoPhones();
  for (const bad of [false, 'broken']) {
    signal = bad;
    await old.fly(1991);
    assert.ok(old.O.online.failed);
    assert.ok(!log.includes('PUT'));
  }
  signal = true;
  const again = await open(old.kept);
  await again.open(1991);
  assert.ok(again.O.online.other);
  assert.equal(await onlineNow(code), 1995);
});

test('one phone by itself is never asked, even when an answer got lost', async () => {
  const phone = await open();
  await phone.turnOn(1990);
  lateNews = true;
  await phone.fly(1991);
  assert.ok(phone.O.online.failed);
  lateNews = false;
  const again = await open(phone.kept);
  await again.open(1991);
  await again.fly(1992);
  assert.equal(await onlineNow(phone.O.online.code), 1992);
  assert.equal(again.asked, 0);
  const third = await open(phone.kept);
  log = [];
  await third.open(1992);
  assert.deepEqual(log, [], 'opening the game sends nothing when nothing is owed');
});

test('one phone is still never asked after many copies and a reopen', async () => {
  const phone = await open();
  await phone.turnOn(1990);
  for (let year = 1991; year <= 1998; year++) await phone.fly(year);
  const again = await open(phone.kept);
  await again.fly(1999);
  assert.equal(await onlineNow(phone.O.online.code), 1999);
  assert.equal(again.asked, 0);
  await (await open(phone.kept)).fly(2000);
  assert.equal(await onlineNow(phone.O.online.code), 2000);
});

// the looks work, the sends don't: the copy that's online must stay one this phone knows
const failToSend = async (tab) => {
  for (let year = 1991; year <= 1996; year++) {
    landing = () => {
      throw TypeError('no way up');
    };
    await tab.fly(year);
    assert.ok(tab.O.online.failed);
  }
};

test('one phone is still never asked after six sends fail and a reopen', async () => {
  const phone = await open();
  await phone.turnOn(1990);
  await failToSend(phone);
  const again = await open(phone.kept);
  await again.fly(1997);
  assert.equal(again.asked, 0);
  assert.equal(await onlineNow(phone.O.online.code), 1997);
});

test("a second tab's copy is still known after six sends fail in the first", async () => {
  const one = await open();
  await one.turnOn(1990);
  await (await open(one.kept)).fly(1989); // letters the first tab never sent
  await failToSend(one);
  await one.fly(1997);
  assert.equal(one.asked, 0);
  assert.equal(await onlineNow(one.O.online.code), 1997);
});

test('putting the page away looks first too', async () => {
  const { old, fresh, code } = await twoPhones();
  signal = false; // so the copies are still on their way when the page goes
  await old.fly(1991);
  await fresh.fly(1996);
  signal = true;
  await old.hide();
  assert.equal(await onlineNow(code), 1995);
  assert.deepEqual(log, ['GET']);
  await fresh.hide();
  assert.equal(await onlineNow(code), 1996);
});

test("a phone coming from the last version, which kept no letters, knows its own copy and not another's", async () => {
  const { old, code } = await twoPhones(),
    before = (last) => new Map([['tired-metal-cloud', JSON.stringify({ code, on: true, last })]]);
  const mine = await open(before(JSON.parse(copies.get(code)).savedAt));
  await mine.fly(1996);
  assert.equal(await onlineNow(code), 1996);
  const theirs = await open(before(1));
  await theirs.fly(1991);
  assert.equal(await onlineNow(code), 1996);
  assert.ok(theirs.O.online.other);
});

test("a copy this version can't open is never replaced without asking", async () => {
  const { old, code } = await twoPhones();
  const odd = JSON.stringify({ savedAt: 5, code: await toCode('{"x":"<b>"}') });
  copies.set(code, odd);
  await old.fly(1991);
  assert.equal(copies.get(code), odd);
  assert.equal(old.O.online.other.text, undefined);
  await old.keepMine(1991);
  assert.equal(await onlineNow(code), 1991);
});

test('timed copies are 25 s apart or more, and leaving the page still sends at once', async () => {
  const phone = await open();
  await phone.turnOn(1990);
  const fake = globalThis.setTimeout;
  let pause;
  globalThis.setTimeout = (fn, ms) => ((pause = ms), 0);
  await phone.O.copy(airline(1991));
  globalThis.setTimeout = fake;
  assert.ok(pause > 24000 && pause <= 25000, `waits ${pause} ms`);
  await phone.hide();
  assert.equal(await onlineNow(phone.O.online.code), 1991);
  globalThis.document.hidden = true; // a save that's still being squeezed as the page goes
  await phone.O.copy(airline(1992));
  assert.equal(await onlineNow(phone.O.online.code), 1992);
});

// ---- another copy lands between the look and the send ----
// While one phone's copy is on its way up, `other` gets there first.
const meanwhile = (tab, other) =>
  (landing = async () => {
    await other();
    tab.here();
  });

test('two phones in the same second: the second is turned away, looks again and asks', async () => {
  const { old, fresh, code } = await twoPhones();
  await old.restore(code); // both have 1995 now
  log = [];
  meanwhile(old, () => fresh.fly(1996));
  await old.fly(1997);
  assert.equal(await onlineNow(code), 1996, "the first phone's copy is still there");
  assert.deepEqual(log, ['GET', 'PUT', 'GET', 'PUT', 'GET'], 'one more look, and no more sends');
  assert.equal(JSON.parse(old.O.online.other.text).game.year, 1996);
  assert.equal(old.asked, 1);
  assert.equal(fresh.asked, 0);
  await old.keepMine(1997);
  assert.equal(await onlineNow(code), 1997);
});

test('keeping this one replaces only the copy that was shown, even at the last moment', async () => {
  const { old, fresh, code } = await twoPhones();
  await old.fly(1991);
  meanwhile(old, () => fresh.fly(1996));
  await old.keepMine(1991);
  assert.equal(await onlineNow(code), 1996);
  assert.equal(JSON.parse(old.O.online.other.text).game.year, 1996);
});

test('a copy sent as the page closed can land late, and nobody is asked', async () => {
  const phone = await open();
  await phone.turnOn(1990);
  let late;
  landing = (...put) => {
    late = put;
    throw TypeError('the page has gone');
  };
  await phone.fly(1991);
  const again = await open(phone.kept);
  landing = () => fetch(late[0], { method: 'PUT', body: late[1] });
  await again.open(1992);
  assert.equal(await onlineNow(phone.O.online.code), 1992);
  assert.equal(again.asked, 0);
  assert.equal(again.O.online.failed, false);
});

test('turned away twice, it waits for its next turn', async () => {
  const phone = await open();
  await phone.turnOn(1990);
  const code = phone.O.online.code,
    bump = () => copies.set(code, JSON.stringify({ ...JSON.parse(copies.get(code)), receivedAt: ++clock }));
  landing = () => {
    bump();
    landing = bump;
  };
  log = [];
  await phone.fly(1991);
  assert.deepEqual(log, ['GET', 'PUT', 'GET', 'PUT']);
  assert.ok(phone.O.online.failed && phone.O.online.owed);
  await next();
  assert.equal(await onlineNow(code), 1991);
  assert.equal(phone.asked, 0);
});

test("a second tab is not another device, and the tab that's behind doesn't undo it", async () => {
  const one = await open();
  await one.turnOn(1990);
  const code = one.O.online.code;
  signal = false;
  await one.fly(1991); // still waiting to go
  signal = true;
  await settle();
  const two = await open(one.kept);
  await two.fly(1992);
  await one.hide();
  assert.equal(await onlineNow(code), 1992);
  assert.equal(one.asked, 0);
  // and the same with both on their way at once
  await settle();
  meanwhile(one, async () => {
    await new Promise((done) => realTimeout(done, 2)); // so it's plainly the later copy, not one made the same millisecond
    await two.fly(1993);
  });
  await one.fly(1994);
  assert.equal(await onlineNow(code), 1993);
  assert.equal(one.asked + two.asked, 0);
  await settle();
  await one.fly(1995); // it took over on purpose
  assert.equal(await onlineNow(code), 1995);
  await (await open(one.kept)).fly(1996);
  assert.equal(await onlineNow(code), 1996);
});

test("an answer that doesn't say when it arrived is replaced as before", async () => {
  const phone = await open();
  await phone.turnOn(1990);
  const code = phone.O.online.code,
    { receivedAt, ...bare } = JSON.parse(copies.get(code));
  copies.set(code, JSON.stringify(bare));
  let sent;
  landing = (_, body) => (sent = JSON.parse(body));
  await phone.fly(1991);
  assert.ok(receivedAt && !('over' in sent));
  assert.equal(await onlineNow(code), 1991);
});

test('switching the backup off while a copy is turned away ends it quietly', async () => {
  const { old, fresh, code } = await twoPhones();
  await old.restore(code);
  meanwhile(old, async () => {
    await fresh.fly(1996);
    old.here();
    old.O.setOnline(false);
  });
  await old.fly(1997);
  assert.equal(await onlineNow(code), 1996);
  assert.equal(old.asked, 0);
  assert.equal(old.O.online.other, null);
});

test('picking in one tab ends the pause in the other', async () => {
  const { old, code } = await twoPhones();
  await old.fly(1991);
  const two = await open(old.kept);
  await two.fly(1992);
  signal = false;
  await old.fly(1991);
  await settle();
  signal = true;
  await two.keepMine(1992);
  await old.hide();
  assert.equal(await onlineNow(code), 1992);
  assert.equal(old.O.online.other, null);
});

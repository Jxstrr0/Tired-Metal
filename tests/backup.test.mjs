import assert from 'node:assert/strict';
import { test } from 'node:test';
import { fromCode, toCode } from '../src/site/backup.js';
import { fly } from '../src/sim/index.js';
import { play, STYLES } from '../tools/balance.mjs';

const game = play(STYLES.casual, 5, false, 1990).game,
  text = JSON.stringify({ game, design: game.planes[0]?.d, at: 5 });

test('an airline survives being turned into a code and back', async () => {
  const code = await toCode(text);
  assert.match(code, /^TM1:z[\w-]+\.[0-9a-z]{7}$/);
  assert.equal((await fromCode(code)).text, text);
});

test('spaces and line breaks from a chat app do no harm', async () => {
  const code = await toCode(text);
  assert.equal((await fromCode(' ' + code.replace(/(.{40})/g, '$1\n') + ' ')).text, text);
});

test('a code that was cut short, changed or made by something else says so', async () => {
  const code = await toCode(text);
  assert.match((await fromCode(code.slice(0, -20))).problem, /missing/);
  assert.match((await fromCode(code.replace(/.\./, (m) => (m[0] === 'A' ? 'B.' : 'A.')))).problem, /missing/);
  assert.match((await fromCode('LC2:zabc.1234567')).problem, /isn't a Tired Metal/);
  assert.match((await fromCode('')).problem, /Paste/);
});

test('a code with page code hidden in it is turned away', async () => {
  for (const bad of [{ mk: '<img src=x>' }, { a: { b: ['x" onload="y'] } }, JSON.parse('{"__proto__":{"x":1}}'), { '<b>': 1 }, { deck: 'constructor' }])
    assert.ok((await fromCode(await toCode(JSON.stringify(bad)))).problem);
});

test('a code made between the spring and fall flights can be read back', async () => {
  globalThis.matchMedia ??= () => ({ matches: false, addEventListener() {} });
  const game = play(STYLES.casual, 5, false, 1986).game;
  fly(game);
  assert.ok(game.spring, 'the spring flight has been flown');
  const mid = JSON.stringify({ game, design: game.planes[0]?.d });
  assert.equal((await fromCode(await toCode(mid))).text, mid);
});

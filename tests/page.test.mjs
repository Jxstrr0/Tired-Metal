// The page itself: its policy still matches it, and the version is one the release robot can read.
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import fs from 'node:fs';
import { test } from 'node:test';
import { withList } from '../tools/preload.mjs';

const read = (f) => fs.readFileSync(new URL('../' + f, import.meta.url), 'utf8');

test('the page policy allows the import map as it is now', () => {
  const page = read('index.html'),
    map = page.match(/<script type="importmap">(.*?)<\/script>/s)[1],
    print = createHash('sha256').update(map).digest('base64');
  assert.ok(page.includes(`'sha256-${print}'`), `put 'sha256-${print}' in the page policy in index.html`);
});

test('no other script is written inside the page, because the policy would block it', () => {
  const inside = [...read('index.html').matchAll(/<script(?![^>]*\bsrc=)([^>]*)>/g)].map((m) => m[1].trim());
  assert.deepEqual(inside, ['type="importmap"']);
});

test('the version has four numbers', () => {
  assert.match(read('src/version.js'), /^export const VERSION = '\d+\.\d+\.\d+\.\d+';$/m);
});

test('the page lists every file of the game, so a phone fetches them all at once', () => {
  assert.equal(withList(read('index.html')), read('index.html'), 'run node tools/preload.mjs');
});

test('the still of the hangar is in front of the 3D view, and behind the title and the buttons', () => {
  const at = ['<canvas id="c"', '<div id="still"', '<main id="sheet"'].map((tag) => read('index.html').indexOf(tag));
  assert.ok(at[0] > 0 && at[0] < at[1] && at[1] < at[2]);
});

test('no file was saved with a merge half done', () => {
  const files = ['index.html', ...['src', 'css'].flatMap((dir) => fs.readdirSync(new URL(`../${dir}`, import.meta.url), { recursive: true }).map((f) => `${dir}/${f}`))],
    bad = files.filter((f) => /\.(js|css|html)$/.test(f) && /^(<{7}|>{7}) /m.test(read(f)));
  assert.deepEqual(bad, []);
});

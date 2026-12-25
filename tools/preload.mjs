// Writes the list of the game's own files into index.html, so a phone fetches them all at once instead of finding them
// one after the other. Run it after adding, moving or removing a file in src/. tests/page.test.mjs says when it's stale.
//   node tools/preload.mjs
import fs from 'node:fs';
import path from 'node:path';

const root = path.resolve(import.meta.dirname, '..');
const START = '<!-- every file of the game, written by tools/preload.mjs -->',
  END = '<!-- end of the files -->';

// Every file that main.js needs, and that those need, and so on.
export function modules(from = 'src/main.js', seen = new Set()) {
  if (seen.has(from)) return seen;
  seen.add(from);
  for (const [, named, plain] of fs.readFileSync(path.join(root, from), 'utf8').matchAll(/^(?:import|export|\})[^;]*?from '(\.[^']+)'|^import '(\.[^']+)'/gm))
    modules(path.posix.join(path.posix.dirname(from), named || plain), seen);
  return seen;
}

export function withList(page) {
  const list = [...modules()].sort().map((f) => `<link rel="modulepreload" href="${f}">`),
    [before, rest] = page.split(START),
    after = rest.split(END)[1];
  return [before + START, ...list, END + after].join('\n');
}

if (process.argv[1] === import.meta.filename) {
  const file = path.join(root, 'index.html'),
    page = fs.readFileSync(file, 'utf8');
  fs.writeFileSync(file, withList(page));
  console.log(`${modules().size} files listed in index.html`);
}

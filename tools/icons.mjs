// Draws the app icons from icons/icon.svg. Run it after changing that file:
//   node tools/icons.mjs
import fs from 'node:fs';
import { createRequire } from 'node:module';
const { chromium } = createRequire(import.meta.url)('playwright');

const folder = new URL('../icons/', import.meta.url),
  art = fs.readFileSync(new URL('icon.svg', folder), 'utf8');
// Android cuts this one into a circle or a rounded shape, so the picture sits smaller, inside the middle.
const smaller = art.replace('<g id="art">', '<g id="art" transform="translate(190 190) scale(0.74)">');

const browser = await chromium.launch(),
  page = await browser.newPage();
for (const [name, size, svg] of [
  ['icon-180', 180, art],
  ['icon-192', 192, art],
  ['icon-512', 512, art],
  ['icon-maskable-512', 512, smaller],
]) {
  await page.setViewportSize({ width: size, height: size });
  await page.setContent(`<style>body{margin:0}svg{display:block;width:${size}px;height:${size}px}</style>${svg}`);
  await page.screenshot({ path: new URL(name + '.png', folder).pathname });
}
await browser.close();

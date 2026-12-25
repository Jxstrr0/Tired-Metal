// Takes the picture behind the loading screen: the empty hangar, from the camera of the start page. Run it again after
// changing the hangar or homeView().
//   node tools/world/still.mjs
// It shows MORE of the height the start page shows, around the same middle, so the 3D scene can take over without a jump
// once the picture is drawn MORE times as tall as the screen.
import fs from 'node:fs';
import http from 'node:http';
import path from 'node:path';
import { createRequire } from 'node:module';
const { chromium } = createRequire(import.meta.url)('playwright');

const root = path.resolve(import.meta.dirname, '../..'),
  MORE = 1.3,
  WIDTH = 1400,
  HEIGHT = 1050;
const PAGE = `<script type="importmap">{"imports":{"three":"/vendor/three.module.min.js"}}</script><script type="module">
  import * as T from 'three';
  import { allLoaded, parts, startLoading } from '/src/load.js';
  import { setUpRenderer } from '/src/view/light.js';
  import { homeView, makeHangar } from '/src/view/hangar.js';
  const renderer = new T.WebGLRenderer({ antialias: true, preserveDrawingBuffer: true });
  renderer.setSize(${WIDTH}, ${HEIGHT});
  setUpRenderer(renderer);
  startLoading();
  const hall = makeHangar(20), v = homeView(20),
    tan = Math.tan((v.fov * Math.PI) / 360);
  const camera = new T.PerspectiveCamera((Math.atan(tan * ${MORE}) * 360) / Math.PI, ${WIDTH / HEIGHT}, 0.1, 400);
  camera.position.copy(v.eye);
  camera.lookAt(v.look);
  await parts('models/hangar.bin.gz');
  await allLoaded();
  hall.show(camera);
  renderer.render(hall.scene, camera);
  window.done = renderer.domElement.toDataURL('image/webp', 0.45);
</script>`;

const server = http
  .createServer((ask, answer) => {
    if (ask.url === '/') return answer.writeHead(200, { 'content-type': 'text/html' }).end(PAGE);
    const file = path.join(root, ask.url);
    if (!fs.existsSync(file)) return answer.writeHead(404).end();
    answer.writeHead(200, { 'content-type': file.endsWith('.js') ? 'text/javascript' : 'application/octet-stream' }).end(fs.readFileSync(file));
  })
  .listen(0);
const browser = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] }),
  page = await browser.newPage();
page.on('pageerror', (e) => console.error(e.message));
await page.goto(`http://localhost:${server.address().port}/`);
await page.waitForFunction(() => window.done, null, { polling: 100 });
const picture = Buffer.from((await page.evaluate(() => window.done)).split(',')[1], 'base64');
fs.writeFileSync(path.join(root, 'textures/world/hangar-still.webp'), picture);
console.log(`hangar-still.webp: ${Math.round(picture.length / 1024)} KB`);
await browser.close();
server.close();

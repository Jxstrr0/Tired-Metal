// Starts the game and runs its clock.
import { moveCamera } from './play/camera.js';
import { effectsTick, puff, worldPos } from './play/effects.js';
import { placeFleet } from './play/fleet.js';
import { flightTick, isFlying } from './play/flight.js';
import { dragHangar, hangar, hangarTick, tapHangar } from './play/hangar.js';
import { run } from './play/pace.js';
import { firstPicture, getReady } from './play/ready.js';
import { camera, fitScreen, renderer, setPlane, strip } from './play/stage.js';
import { watchPhone } from './phone.js';
import { load } from './save.js';
import { showAirline } from './screens/airline.js';
import { showBench } from './screens/bench.js';
import { showDeal } from './screens/deal.js';
import { showIntro } from './screens/intro.js';
import { resume, showStart } from './screens/menu.js';
import { showOrder } from './screens/order.js';
import { showPlace } from './screens/place.js';
import { showTestResult } from './screens/test-flight.js';
import { showQuitResult, showStormResult, yearTick } from './screens/year.js';
import * as sim from './sim/index.js';
import { track } from './site/analytics.js';
import { joinSite } from './site/index.js';
import * as sound from './sound.js';
import { app, lens, stage } from './state.js';
import { $, home, menu } from './ui/sheet.js';
import { calm, clamp } from './util.js';
import { loadModels } from './view/plane/models.js';

// Move the world on by dt seconds, then draw it.
function frame(dt) {
  if (app.mode === 'map') {
    app.clock += dt;
    placeFleet(dt, false);
  } else if (app.mode === 'year') yearTick(dt);
  else if (app.mode === 'over') overTick(dt);
  else if (isFlying(app.mode)) flightTick(dt);

  const f = app.flight;
  if (f.smoke && f.torn && (app.mode === 'storm' || app.mode === 'over') && !calm && app.plane.wings[0])
    puff(...worldPos(app.plane.wings[0].w).toArray(), 0.7, '#4b4f55');
  effectsTick(dt);
  if (app.mode === 'hangar') {
    hangarTick(dt);
    if (!TM.skip) renderer.render(hangar.scene, camera);
    return;
  }
  moveCamera(dt);
  const onMap = app.mode === 'map' || app.mode === 'year';
  if (!onMap) strip.tick(dt);
  if (!TM.skip) renderer.render(onMap ? stage.map.scene : strip.scene, camera);
}

// The flight is over: a moment to look at it, then the screen that says what happened.
function overTick(dt) {
  const f = app.flight,
    aloft = f.result === 'storm' || f.result === 'landed' || f.result === 'quit';
  app.clock += dt;
  sound.engine(aloft ? 0.4 : 0);
  if (aloft) {
    f.pos.x += Math.cos(f.head) * 6 * dt;
    app.plane.root.position.copy(f.pos);
    app.plane.root.rotation.x *= 1 - dt * 2;
    app.plane.spin(20, dt);
    app.plane.bend(app.design.span * 0.016);
  }
  if (['result', 'stormdone', 'quit'].includes(app.view)) return;
  if (f.result === 'storm') {
    if (app.clock > 0.3) showStormResult();
  } else if (f.result === 'quit') showQuitResult();
  else if (app.clock > 1.5) showTestResult();
}

// Drag to look around the plane.
let drag = null,
  tapped = null; // where the thumb came down
$('#c').onpointerdown = (e) => {
  drag = tapped = [e.clientX, e.clientY];
  lens.spinIdle = 0;
};
addEventListener('pointermove', (e) => {
  if (!drag) return;
  const dx = e.clientX - drag[0],
    dy = e.clientY - drag[1];
  if (app.mode === 'hangar') dragHangar(e.clientX, e.clientY, dx, dy);
  else {
    if (app.mode === 'map') stage.map.drag(dx, dy, innerHeight);
    lens.orbit += dx * 0.009;
    lens.tilt = clamp(lens.tilt + dy * 0.005, 0.04, 1.2);
  }
  drag = [e.clientX, e.clientY];
});
addEventListener('pointerup', (e) => {
  if (tapped && Math.hypot(e.clientX - tapped[0], e.clientY - tapped[1]) < 10)
    app.mode === 'hangar' ? tapHangar(...tapped) : tapMap(...tapped);
  drag = tapped = null;
});
addEventListener('pointercancel', () => (drag = tapped = null));

// Tap a place on the map to open it, on any screen about running the airline.
function tapMap(x, y) {
  if (app.mode !== 'map' || !['air', 'place', 'plane', 'fleet', 'bank', 'deal', 'rival', 'order'].includes(app.view)) return;
  const id = stage.map.pick(x, y, camera, innerWidth, innerHeight);
  if (sim.place(id)) showPlace(id);
}

// For tools/play.mjs, which plays the game by itself: it steps the clock and reads what's on.
const TM = (window.TM = {
  app,
  sim,
  frame,
  skip: false, // true to move the world without drawing it
  home: showAirline,
  deal: showDeal,
  order: showOrder,
  set(d) {
    Object.assign(app.design, d);
    showBench();
  },
});

// Go to the screen a saved game was on.
function goTo(screen) {
  app.mode = '';
  if (screen === 'air') {
    strip.set(sim.place(app.route));
    setPlane();
    showAirline();
  } else if (screen === 'bench') showBench();
  else showIntro();
}

// A saved game opens on the start screen, unless you're already playing or the page only restarted to get the 3D picture
// back (see play/pace.js).
function open(screen) {
  const opening = ['', 'start', 'intro'].includes(app.view);
  let restarted = 0;
  try {
    restarted = +sessionStorage.getItem('tired-metal-restart');
  } catch {}
  if (screen && opening && Date.now() - restarted > 60000) showStart(screen);
  else goTo(screen);
}

home.show = showAirline;
menu.show = showStart;
resume.go = goTo;
fitScreen();
joinSite();
const [screen] = await Promise.all([load(open), loadModels()]);
open(screen);
await firstPicture();
frame(0.016);
$('#boot').remove();
run(frame);
watchPhone();
getReady();
track('game_ready');

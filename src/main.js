// Starts the game and runs its clock.
import { washTick } from './play/wash.js';
import { moveCamera } from './play/camera.js';
import { effectsTick, puff, worldPos } from './play/effects.js';
import { placeFleet } from './play/fleet.js';
import { drift, flightTick, inFlight, isFlying } from './play/flight.js';
import { draw } from './play/cut.js';
import { hangar, hangarTick, leaveHangar, tapHangar } from './play/hangar.js';
import { run } from './play/pace.js';
import { firstPicture, getReady } from './play/ready.js';
import { smokeTick } from './play/smoke.js';
import { camera, fitScreen, setPlane, strip } from './play/stage.js';
import { leaveStart, start, startTick } from './play/start.js';
import { glide, watchThumbs } from './play/thumb.js';
import { watchPhone } from './phone.js';
import { load, save, savedText } from './save.js';
import { showAirline } from './screens/airline.js';
import { showBench } from './screens/bench.js';
import { showDeal } from './screens/deal.js';
import { showFactory } from './screens/factory.js';
import { showIntro } from './screens/intro.js';
import { openMap, showMap } from './screens/map.js';
import { resume, showStart } from './screens/menu.js';
import { showOrder } from './screens/order.js';
import { showPlace } from './screens/place.js';
import { showTestResult } from './screens/test-flight.js';
import { showQuitResult, showStormResult, yearTick } from './screens/year.js';
import * as sim from './sim/index.js';
import { track } from './site/analytics.js';
import { joinSite } from './site/index.js';
import { catchUp } from './site/online.js';
import * as sound from './sound.js';
import { app, stage } from './state.js';
import './ui/gestures.js';
import { $, home, hurry, map, menu } from './ui/sheet.js';
import { calm } from './util.js';
import { loadJets, loadLater, loadModels } from './view/plane/models.js';
import { ENGINE_LOOK, usesLater } from './view/plane/shape.js';

// Move the world on by dt seconds, then draw it.
function frame(dt) {
  glide(dt);
  const slowed = isFlying(app.mode) || app.mode === 'over' ? inFlight(dt) : dt; // slow motion, while something breaks
  if (app.mode === 'map') {
    app.clock += dt;
    placeFleet(dt, false);
  } else if (app.mode === 'year') yearTick(dt);
  else if (app.mode === 'over') overTick(slowed);
  else if (isFlying(app.mode)) flightTick(slowed);

  const f = app.flight;
  if (f.smoke && f.torn && (app.mode === 'storm' || app.mode === 'over') && !calm && app.plane.wings[0] && Math.random() < slowed * 24)
    puff(...worldPos(app.plane.wings[0].w).toArray(), 0.7, '#4b4f55');
  effectsTick(slowed);
  if (app.mode === 'start') {
    startTick(dt);
    if (!TM.skip) draw(start.scene);
    return;
  } else if (app.mode === 'hangar') {
    hangarTick(dt);
    if (!TM.skip) draw(hangar.scene);
    return;
  } else moveCamera(dt);
  const onMap = app.mode === 'map' || app.mode === 'year';
  if (onMap) stage.map.tick(dt, camera.position);
  else {
    washTick(slowed);
    smokeTick(slowed, camera);
    strip.tick(dt, camera);
  }
  if (!TM.skip) draw(onMap ? stage.map.scene : strip.scene);
}

// The flight is over: a moment to look at it, then the screen that says what happened.
function overTick(dt) {
  const f = app.flight;
  app.clock += dt;
  drift(dt);
  if (['result', 'stormdone', 'quit'].includes(app.view)) return;
  if (f.result === 'storm') {
    if (app.clock > 0.3) showStormResult();
  } else if (f.result === 'quit') showQuitResult();
  else if (app.clock > 1.7) showTestResult();
}

watchThumbs((x, y) => (app.mode === 'hangar' ? tapHangar(x, y) : tapMap(x, y)));

// Tap a place on the map to open it, on any screen about running the airline.
function tapMap(x, y) {
  if (app.mode === 'year' && !app.fast) return hurry(true); // tapping the view hurries the year along
  if (app.mode !== 'map' || !['map', 'pick', 'air', 'place', 'plane', 'haul', 'fleet', 'bank', 'deal', 'rival', 'order'].includes(app.view)) return;
  const id = stage.map.pick(x, y, camera, innerWidth, innerHeight);
  if (sim.place(id)) (['map', 'pick'].includes(app.view) ? showMap : showPlace)(id);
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
  leaveStart();
  leaveHangar();
  app.mode = '';
  if (screen === 'air') {
    strip.set(sim.place(app.route));
    setPlane();
    showAirline();
  } else if (screen === 'factory') showFactory();
  else if (screen === 'bench') showBench();
  else showIntro();
}

// The game opens on the start page, unless you're already playing or the page only restarted to get the 3D picture
// back (see play/pace.js).
function open(screen) {
  const opening = ['', 'start', 'intro'].includes(app.view);
  let restarted = 0;
  try {
    restarted = +sessionStorage.getItem('tired-metal-restart');
  } catch {}
  if (opening && Date.now() - restarted > 60000) showStart(screen);
  else goTo(screen);
}

Object.assign(home, { air: showAirline, factory: showFactory });
map.show = openMap;
menu.show = (from) => {
  if (from === 'bench') save(); // what's drawn is kept, even if the game is closed from the menu
  leaveHangar();
  showStart(from);
};
resume.go = goTo;
fitScreen();
joinSite();
const [screen] = await Promise.all([load(open), loadModels()]);
// Jet engines can wait (see getReady), unless somebody has one already.
const mine = [app.design, ...app.game.planes.map((p) => p.d)],
  needs = (test) => mine.some((d) => test(d, ENGINE_LOOK[d.engine] || {}));
await Promise.all([needs((d, look) => look.kind === 'jet') && loadJets(), needs(usesLater) && loadLater()]);
open(screen);
catchUp(savedText);
await firstPicture();
frame(0.016);
$('#boot').classList.add('gone'); // fades out over the start page
setTimeout(() => $('#boot').remove(), 500);
run(frame);
watchPhone();
getReady();
track('game_ready');

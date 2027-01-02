// The little planes on the route map.
import * as sim from '../sim/index.js';
import * as sound from '../sound.js';
import { cut } from './cut.js';
import { leaveHangar } from './hangar.js';
import { camera } from './stage.js';
import { app, stage } from '../state.js';
import * as THREE from 'three';
import { icon } from '../ui/icons.js';
import { $, climbs, covers, coversSide, say, tags } from '../ui/sheet.js';
import { beside, clamp, lerp, sideways } from '../util.js';
import { makeMap } from '../view/map.js';
import { buildLittlePlane } from '../view/plane/little.js';

export let fleet = [];
export const FLIGHT_TIME = 4; // seconds on the map for one flight, which is half a year

export function goToMap() {
  cut();
  leaveHangar();
  stage.map ??= makeMap();
  const before = fleet;
  say('');
  sound.engine(0);
  fleet = [...app.game.planes, ...rivalPlanes()].map((p, i) => {
    const q = buildLittlePlane(p.d, p.mk, p.tired, p.paint);
    q.root.scale.setScalar(0.15);
    q.root.traverse((o) => (o.frustumCulled = false));
    stage.map.scene.add(q.root);
    return { P: q, p, ph: i * 0.37 };
  });
  before.forEach((f) => f.P.dispose()); // only now: a plane that hasn't changed shares its shape with the one it replaces
  app.mode = 'map';
  app.clock = 0;
  tags.innerHTML = '';
  showPlaces();
}

// One plane for each rival at a place you fly to, or one that bought your design, in its own colours
function rivalPlanes() {
  const { game } = app;
  return game.rivals
    .filter((s) => s.from <= game.year && (s.sold || game.planes.some((p) => p.route === s.place)))
    .map((s) => ({
      d: game.sold.find((x) => x.id === s.sold)?.d || sim.completeDesign(s.kmh > 560 ? JET : PROP),
      ...{ mk: 1, tired: 0.3, route: s.place, paint: sim.paintOf(s.who), rival: true },
    }));
}
const PROP = { seats: 40, span: 25, hp: 1600 },
  JET = { seats: 80, span: 26, hp: 6000, engine: 'fan2', mount: 'tail', wing: 'swept', fat: false, deck: 'glass' };

// Put the places you fly to on the map, and the few worth a look. `look` is the id of one to bring into view.
// `all` is a list of places to show instead of those few, for the Map screen. Does nothing if they haven't changed.
export function showPlaces(look, all) {
  nameToo(...(all ? all.map((r) => r.id) : [look]));
  const game = app.game,
    flown = sim.PLACES.filter((r) => game.planes.some((p) => p.route === r.id)),
    others = (all || sim.prospects(game).map((t) => t.r)).filter((r) => !flown.includes(r));
  if (look && ![...flown, ...others].some((r) => r.id === look)) others.push(sim.place(look));
  const hurt = new Set(game.planes.filter((p) => p.route && sim.hasKnownCrack(p)).map((p) => p.route)); // these are in red, with a crack
  const ids = [...flown, ...others].map((r) => r.id),
    key = `${ids.join()}/${all ? 'all' : ''}/${flown.length}/${look || ''}/${game.rivals.map((s) => s.place + (s.from <= game.year)).join()}/${[...hurt].join()}/${game.planes.map((p) => p.id + (p.route || '')).join()}`;
  if (tags.innerHTML && tags.dataset.key === key) return;
  tags.dataset.key = key;
  stage.map.show(
    ids,
    flown.map((r) => r.id),
    look && [look],
  );
  tags.innerHTML = [...flown, ...others, sim.HOME]
    .map((r) => `<div class="tag ${r.id === 'home' ? 'home' : hurt.has(r.id) ? 'hurt' : ''}" data-place="${r.id}" ${flown.length && others.includes(r) ? 'data-other' : ''}>${dot(r)}${r.name}${hurt.has(r.id) ? icon('crack', 15) : ''}${here(r)}</div>`)
    .join('');
}

// On a phone held sideways only the places you fly to have their names up, or late in a career they'd cover each other (Kelbo,
// 26 December 2026). These are named as well: the one you tapped, and the ones the screen is about.
let named = [];
export const nameToo = (...ids) => (named = ids);

// Mark the one place the Map screen is telling you about, and bring it into view
export function pickOut(id) {
  stage.map.seek(id);
  for (const e of tags.children) e.classList.toggle('on', e.dataset.place === id);
}

// Which of your planes fly there, under the name of a place
function here(r) {
  const planes = app.game.planes.filter((p) => p.route === r.id);
  return planes.length ? `<small>${sim.mkNames(planes, 2)}</small>` : '';
}

// A spot of a rival's colour on the name of a place it flies to
function dot(r) {
  const s = sim.rivalAt(app.game, r.id);
  return s ? `<i style="background:${sim.rivalOf(s).colors[0]}"></i>` : '';
}

export function placeFleet(dt, going) {
  const parked = {}; // how many are standing at each place
  for (const f of fleet) {
    const home = going && !f.p.rival && f.p.route && !sim.flyingIn(sim.routeOf(f.p), app.flight.fall), // its strip has melted
      r = home ? null : sim.routeOf(f.p),
      o = f.P.root;
    if (going && r) {
      const a = sim.HOME.map,
        b = r.map,
        len = Math.hypot(a[0] - b[0], a[1] - b[1]),
        sp = (((sim.stats(f.p.d).kmh / 450) * 8.5) / len) * 0.5;
      f.ph += dt * sp * (sim.awayFor(f.p) > app.clock / FLIGHT_TIME ? 0.0 : 1);
      let k = f.ph % 2,
        back = k > 1;
      k = back ? 2 - k : k;
      const e = k * k * (3 - 2 * k),
        h = Math.sin(e * Math.PI) * len * 0.14,
        ang = Math.atan2(-(b[1] - a[1]), b[0] - a[0]) + (back ? Math.PI : 0);
      o.position.set(lerp(a[0], b[0], e), 0.45 + h, lerp(a[1], b[1], e) + (f.p.rival ? 1.4 : 0)); // rivals fly beside your line
      o.rotation.set(0, ang, Math.cos(e * Math.PI) * 0.3 * (back ? -1 : 1) * (h > 0.05 ? 1 : 0));
      f.P.flying(h >= 0.4);
      const tr = Math.floor(f.ph);
      if (tr !== f.tr) {
        if (f.tr != null && !f.p.rival) sound.coin();
        f.tr = tr;
      }
    } else {
      const at = r || sim.HOME,
        c = at.map,
        n = parked[at.id] || 0;
      parked[at.id] = n + 1;
      o.position.set(c[0] - 1.6 + n * 2.3, 0.4, c[1] + 1.5);
      o.rotation.set(0, 0.5, 0);
      f.P.flying(false);
    }
  }
  placeTags();
}

// Hang each name over its place, and leave out the ones a panel is covering. Where two would overlap, the later one steps aside, and stays there while it's clear.
// Home, or a place you don't fly to, is left out when there's no room. With the phone sideways there can be too little for even the ones you do, so any name can be, until you tap its place.
const ASIDE = [0, -26, -42, 42, 68, 94, -68];
const v = new THREE.Vector3();
function placeTags() {
  const button = $('#map'), // no name goes under it
    taken = button ? [{ x: button.getBoundingClientRect().left + button.offsetWidth / 2, y: button.getBoundingClientRect().bottom, half: button.offsetWidth / 2, tall: button.offsetHeight }] : [],
    side = coversSide(),
    few = sideways(),
    floor = beside() ? innerHeight : innerHeight - covers();
  const first = (e) => named.includes(e.dataset.place) * 4 + e.classList.contains('home') * 2 + e.classList.contains('hurt'); // the last ones to be left out
  const list = few ? [...tags.children].sort((a, b) => first(b) - first(a)) : tags.children;
  for (const e of list) {
    const c = (sim.place(e.dataset.place) || sim.HOME).map;
    v.set(c[0], 2.6, c[1] - 1.2).project(camera);
    e.half ??= e.offsetWidth / 2;
    const x = clamp(((v.x + 1) / 2) * innerWidth, side + e.half + 6, innerWidth - e.half - 6),
      top = 63 + (e.tall ??= e.offsetHeight), // clear of the money at the top
      y = Math.max(((1 - v.y) / 2) * innerHeight, top),
      hidden =
        (few && 'other' in e.dataset && !named.includes(e.dataset.place)) || Math.abs(v.x) > 1 || ((1 - v.y) / 2) * innerHeight < 58 || y > floor - climbs(x - e.half) - 6,
      clear = (dy) =>
        y + dy >= top && y + dy <= Math.max(y, floor - climbs(x - e.half) - 6) && !taken.some((t) => Math.abs(t.x - x) < t.half + e.half + 4 && t.y > y + dy - e.tall + 1 && y + dy > t.y - t.tall + 1);
    e.style.visibility = hidden ? 'hidden' : '';
    if (hidden) continue;
    if (e.aside == null || !clear(e.aside)) e.aside = ASIDE.find(clear) ?? (few || 'other' in e.dataset || e.dataset.place === 'home' ? null : 0);
    if (e.aside == null) {
      e.style.visibility = 'hidden';
      continue;
    }
    taken.push({ x, y: y + e.aside, half: e.half, tall: e.tall });
    e.style.left = x + 'px';
    e.style.top = y + e.aside + 'px';
  }
}

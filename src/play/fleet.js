// The little planes on the route map.
import * as sim from '../sim/index.js';
import * as sound from '../sound.js';
import { cut } from './cut.js';
import { leaveHangar } from './hangar.js';
import { camera } from './stage.js';
import { app, stage } from '../state.js';
import * as THREE from 'three';
import { climbs, covers, coversSide, say, tags } from '../ui/sheet.js';
import { beside, clamp, lerp } from '../util.js';
import { makeMap } from '../view/map.js';
import { buildLittlePlane } from '../view/plane/little.js';

export let fleet = [];
export const FLIGHT_TIME = 4; // seconds on the map for one flight, which is half a year

export function goToMap() {
  cut();
  leaveHangar();
  stage.map ??= makeMap();
  fleet.forEach((f) => f.P.dispose());
  say('');
  sound.engine(0);
  fleet = [...app.game.planes, ...rivalPlanes()].map((p, i) => {
    const q = buildLittlePlane(p.d, p.mk, p.tired, p.paint);
    q.root.scale.setScalar(0.15);
    q.root.traverse((o) => (o.frustumCulled = false));
    stage.map.scene.add(q.root);
    return { P: q, p, ph: i * 0.37 };
  });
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
// Does nothing if they haven't changed.
export function showPlaces(look) {
  const game = app.game,
    flown = sim.PLACES.filter((r) => game.planes.some((p) => p.route === r.id)),
    others = sim.prospects(game).map((t) => t.r);
  if (look && ![...flown, ...others].some((r) => r.id === look)) others.push(sim.place(look));
  const hurt = new Set(game.planes.filter((p) => p.route && sim.hasKnownCrack(p)).map((p) => p.route)); // these are in red
  const all = [...flown, ...others].map((r) => r.id).join(),
    key = `${all}/${flown.length}/${look || ''}/${game.rivals.map((s) => s.place + (s.from <= game.year)).join()}/${[...hurt].join()}`;
  if (tags.innerHTML && tags.dataset.key === key) return;
  tags.dataset.key = key;
  stage.map.show(
    [...flown, ...others].map((r) => r.id),
    flown.map((r) => r.id),
    look && [look],
  );
  tags.innerHTML = [...flown, ...others, sim.HOME]
    .map((r) => `<div class="tag ${r.id === 'home' ? 'home' : hurt.has(r.id) ? 'hurt' : ''}" data-place="${r.id}">${dot(r)}${r.name}</div>`)
    .join('');
}

// A spot of a rival's colour on the name of a place it flies to
function dot(r) {
  const s = sim.rivalAt(app.game, r.id);
  return s ? `<i style="background:${sim.rivalOf(s).colors[0]}"></i>` : '';
}

export function placeFleet(dt, going) {
  const parked = {}; // how many are standing at each place
  for (const f of fleet) {
    const r = sim.routeOf(f.p),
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
const ASIDE = [0, -26, 52, 78, -52];
const v = new THREE.Vector3();
function placeTags() {
  const taken = [],
    side = coversSide(),
    floor = beside() ? innerHeight : innerHeight - covers();
  for (const e of tags.children) {
    const c = (sim.place(e.dataset.place) || sim.HOME).map;
    v.set(c[0], 2.6, c[1] - 1.2).project(camera);
    e.half ??= e.offsetWidth / 2;
    const x = clamp(((v.x + 1) / 2) * innerWidth, side + e.half + 6, innerWidth - e.half - 6),
      y = Math.max(((1 - v.y) / 2) * innerHeight, 90),
      hidden = Math.abs(v.x) > 1 || ((1 - v.y) / 2) * innerHeight < 58 || y > floor - climbs(x - e.half) - 6,
      clear = (dy) =>
        y + dy >= 90 && !taken.some((t) => Math.abs(t.x - x) < t.half + e.half + 4 && Math.abs(t.y - y - dy) < 26);
    e.style.visibility = hidden ? 'hidden' : '';
    if (hidden) continue;
    if (e.aside == null || !clear(e.aside)) e.aside = ASIDE.find(clear) ?? 0;
    taken.push({ x, y: y + e.aside, half: e.half });
    e.style.left = x + 'px';
    e.style.top = y + e.aside + 'px';
  }
}

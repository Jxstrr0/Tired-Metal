// The little planes on the route map.
import * as sim from '../sim/index.js';
import * as sound from '../sound.js';
import { camera } from './stage.js';
import { app, stage } from '../state.js';
import * as THREE from 'three';
import { say, tags } from '../ui/sheet.js';
import { clamp, lerp } from '../util.js';
import { makeMap } from '../view/map.js';
import { buildPlane } from '../view/plane.js';

export let fleet = [];

export function goToMap() {
  stage.map ??= makeMap();
  fleet.forEach((f) => f.P.dispose());
  say('');
  sound.engine(0);
  fleet = app.game.planes.map((p, i) => {
    const q = buildPlane(p.d, p.mk, p.tired, { far: true });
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

// Put the places you fly to on the map, and the few worth a look. Does nothing if they haven't changed.
export function showPlaces() {
  const game = app.game,
    flown = sim.PLACES.filter((r) => game.planes.some((p) => p.route === r.id)),
    others = sim.prospects(game).map((t) => t.r),
    all = [...flown, ...others].map((r) => r.id).join(),
    key = `${all}/${flown.length}`;
  if (tags.innerHTML && tags.dataset.key === key) return;
  tags.dataset.key = key;
  stage.map.show(
    [...flown, ...others].map((r) => r.id),
    flown.map((r) => r.id),
  );
  tags.innerHTML = [...flown, ...others, sim.HOME]
    .map((r) => `<div class="tag ${r.id === 'home' ? 'home' : ''}" data-place="${r.id}">${r.name}</div>`)
    .join('');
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
      f.ph += dt * sp * ((f.p.out || 0) > app.clock / 6.5 ? 0.0 : 1);
      let k = f.ph % 2,
        back = k > 1;
      k = back ? 2 - k : k;
      const e = k * k * (3 - 2 * k),
        h = Math.sin(e * Math.PI) * len * 0.14,
        ang = Math.atan2(-(b[1] - a[1]), b[0] - a[0]) + (back ? Math.PI : 0);
      o.position.set(lerp(a[0], b[0], e), 0.4 + h + 0.05, lerp(a[1], b[1], e));
      o.rotation.set(0, ang, Math.cos(e * Math.PI) * 0.3 * (back ? -1 : 1) * (h > 0.05 ? 1 : 0));
      f.P.spin(20, dt);
      f.P.gearUp(h < 0.4 ? 1 : 0);
      const tr = Math.floor(f.ph);
      if (tr !== f.tr) {
        if (f.tr != null) sound.coin();
        f.tr = tr;
      }
    } else {
      const at = r || sim.HOME,
        c = at.map,
        n = parked[at.id] || 0;
      parked[at.id] = n + 1;
      o.position.set(c[0] - 1.6 + n * 2.3, 0.4, c[1] + 1.5);
      o.rotation.set(0, 0.5, 0);
      f.P.gearUp(1);
    }
  }
  const v = new THREE.Vector3(),
    H = innerHeight;
  [...tags.children].forEach((e) => {
    const c = (sim.place(e.dataset.place) || sim.HOME).map;
    v.set(c[0], 2.6, c[1] - 1.2).project(camera);
    const x = ((v.x + 1) / 2) * innerWidth,
      y = ((1 - v.y) / 2) * H;
    e.style.left = clamp(x, 48, innerWidth - 48) + 'px';
    e.style.top = Math.max(y, 90) + 'px';
  });
}

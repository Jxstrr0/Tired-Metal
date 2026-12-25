// The route map: the whole country your airline can grow into, home in the north and everything else a drag away.
import * as T from 'three';
import { HOME as home, PLACES } from '../sim/places.js';
import { Baker, TAU, between, pick, reseed, rnd } from './kit.js';

const HOME = home.map;
const FLOOR = 0.35; // how high the flat ground at a place sits
const EDGE = { x: [-22, 41], z: [-19, 42] }; // how far you can drag
const TILT = Math.atan2(27, 27.6),
  FOV = 40; // the camera always looks down at the same slant

// ---- the land ----
const smooth = (a, b, v) => {
  const k = Math.min(1, Math.max(0, (v - a) / (b - a)));
  return k * k * (3 - 2 * k);
};
const spots = [...PLACES.map((p) => p.map), HOME],
  at = (id) => PLACES.find((p) => p.id === id).map;
const near = (id, x, z, r) => {
  const [a, b] = at(id);
  return 1 - smooth(r * 0.5, r, Math.hypot(x - a, z - b));
};
// How far inland a point is. Below zero is sea.
function inland(x, z) {
  const west = -25.5 + 9.5 * smooth(11, 17, z) + 1.1 * Math.sin(z * 0.55) - 3 * smooth(26, 33, z),
    east = 28 + 1.6 * Math.sin(z * 0.4 + 1),
    south = 40.5 + 1.3 * Math.sin(x * 0.5) - 5 * smooth(13, 20, x);
  const [ix, iz] = at('isle'),
    [sx, sz] = at('shore'),
    [bx, bz] = at('sandbar');
  return Math.max(
    Math.min(x - west, east - x, south - z),
    3.3 - Math.hypot((x - ix) * 0.8, (z - iz) * 1.15),
    3 - Math.hypot((x - bx) * 0.55, (z - bz) * 1.1),
    9 + Math.sin(z * 0.6) - Math.hypot((x - sx - 4) * 0.95, (z - sz) * 0.5),
  );
}
function height(x, z) {
  let h =
    Math.sin(x * 0.42 + 1) * Math.cos(z * 0.37) * 0.8 +
    Math.sin(x * 0.93 + z * 0.71) * 0.4 +
    Math.sin(z * 0.21 - x * 0.13 + 2) * 0.7 +
    (z < -10 ? (-10 - z) * 0.06 : 0);
  h +=
    Math.exp(-(((x + 20.5) / 4.2) ** 2)) *
    smooth(-9, -2, z) *
    (1 - smooth(9, 14, z)) *
    (3.6 + 1.7 * Math.sin(x * 1.7 + z * 1.1) + 1.2 * Math.sin(z * 2.3 - x)); // the western mountains
  const dry = near('mesa', x, z, 12);
  if (dry)
    h =
      h * (1 - dry) +
      dry *
        (0.5 +
          (1.5 *
            Math.round(smooth(0.1, 0.5, Math.sin(x * 0.8 + 1) * Math.cos(z * 0.9) + 0.25 * Math.sin(x * 2.1)) * 2)) /
            2); // flat-topped hills
  let k = 1;
  for (const [a, b] of spots) k = Math.min(k, smooth(2.4, 4.8, Math.hypot((x - a) * 0.8, z - b)));
  h = h * k + FLOOR * (1 - k);
  const d = inland(x, z);
  return d > 1.6 ? h : -1.6 + (Math.max(h, 0.1) + 1.6) * smooth(-1.4, 1.6, d);
}
function ground(x, y, z) {
  if (near('ice', x, z, 6.4) > 0.35 && y < 0.5) return '#dcecf2';
  if (y < -0.1) return '#d3c08f';
  if (y > 2.9) return '#f3f7f8';
  if (y > 1.9 && x < -13 && z < 15) return y > 2.4 ? '#8d999e' : '#7f8f86';
  if (near('mesa', x, z, 13) > 0.3) return y > 1.6 ? '#b8683f' : y > 0.9 ? '#c97a4a' : '#d9a066';
  if (z < -13 - y) return '#eef3f2';
  if (z < -9) return '#a8b78f';
  if (inland(x, z) < 1.3 && z > 30) return '#ead7a2';
  return y > 1 ? '#6c9150' : z > 26 ? '#a3b35e' : z > 13 ? '#93ae5b' : '#83a859';
}

// ---- what stands at each place ----
const block = (b, x, z, n, wide, deep, tall, walls) => {
  for (let i = 0; i < n; i++)
    b.box(
      between(0.35, 0.65),
      between(0.35, tall),
      between(0.35, 0.65),
      pick(walls),
      x + (rnd() - 0.5) * wide,
      z - rnd() * deep,
      FLOOR,
    );
};
const homes = (b, x, z, n, roofs) => {
  for (let i = 0; i < n; i++) {
    const X = x + (i % 5) * 0.75,
      Z = z - Math.floor(i / 5) * 0.75;
    b.box(0.5, 0.34, 0.42, '#f1ece0', X, Z, FLOOR);
    b.box(0.56, 0.14, 0.48, pick(roofs), X, Z, FLOOR + 0.34);
  }
};
const MARKS = {
  gravel(b, x, z) {
    b.box(0.6, 1.7, 0.6, '#8d4a35', x - 0.8, z - 1.5, FLOOR);
    b.box(1.6, 0.6, 0.8, '#a9623f', x + 0.3, z - 1.5, FLOOR);
    b.add(new T.CylinderGeometry(1.5, 0.8, 0.5, 10), '#b08a63', x - 3.4, 0.3, z - 2);
  },
  river(b, x, z) {
    block(b, x + 0.4, z - 1.2, 26, 4, 2, 2.1, ['#d8d3c7', '#b7c4cd', '#c98f6b', '#f0eee6']);
  },
  point(b, x, z) {
    for (let i = 0; i < 5; i++)
      b.box(0.5, 0.4, 0.4, ['#d9352b', '#f2c14e', '#3a78a8'][i % 3], x - 1.6 + i * 0.8, z - 1.2, FLOOR);
  },
  ice(b, x, z) {
    b.box(1.7, 0.4, 0.5, '#a33a2c', x + 1.2, z - 2, FLOOR, 0.3);
    b.box(0.4, 0.5, 0.35, '#f1efe6', x + 0.8, z - 1.9, FLOOR + 0.4, 0.3);
    for (let i = 0; i < 4; i++)
      b.box(0.4, 0.35, 0.35, pick(['#d9352b', '#3a78a8', '#f2c14e']), x - 2.4 + i * 0.65, z - 1.4, FLOOR);
  },
  ridge(b, x, z) {
    homes(b, x - 0.6, z - 1.2, 6, ['#8a4b32', '#6f3c2a']);
    b.box(0.3, 1.1, 0.3, '#f1efe6', x - 1.4, z - 1.3, FLOOR);
    const g = new T.ConeGeometry(0.28, 0.7, 4);
    b.add(g, '#8a4b32', x - 1.4, FLOOR + 1.45, z - 1.3);
  },
  capital(b, x, z) {
    b.box(3.4, 0.45, 0.6, '#dfe4e6', x - 0.4, z - 1.2, FLOOR);
    b.box(0.25, 1.3, 0.25, '#eef0ee', x + 1.7, z - 1.2, FLOOR);
    b.box(0.5, 0.28, 0.5, '#294b66', x + 1.7, z - 1.2, FLOOR + 1.3);
    b.box(5, 0.04, 0.5, '#4b5058', x + 0.3, z + 1.1, FLOOR);
    block(b, x + 0.4, z - 2.3, 34, 5, 2.2, 3.4, ['#cfd6d9', '#b9c5cc', '#d8cdbb', '#a8b8c2']);
  },
  isle(b, x, z) {
    homes(b, x - 1.5, z - 1.1, 5, ['#d9352b', '#3a78a8', '#4b5058']);
    for (let i = 0; i < 4; i++)
      b.add(
        new T.CylinderGeometry(0.2 - i * 0.02, 0.22 - i * 0.02, 0.4, 8),
        i % 2 ? '#fff' : '#d9352b',
        x + 2.3,
        FLOOR + 0.2 + i * 0.4,
        z - 0.9,
      );
  },
  harbour(b, x, z) {
    block(b, x, z - 1.2, 30, 5, 2.2, 1.1, ['#c9785a', '#d8b48a', '#e2d6bf', '#b76049']);
    b.box(0.4, 1.9, 0.4, '#d8c8a6', x + 0.6, z - 1.7, FLOOR);
    b.add(new T.ConeGeometry(0.33, 0.9, 4), '#4f8d7c', x + 0.6, FLOOR + 2.3, z - 1.7);
  },
  commons(b, x, z) {
    homes(b, x - 2.8, z - 1.1, 15, ['#7b4334', '#5d6670', '#8a5a3a']);
    homes(b, x + 1.1, z - 1.1, 10, ['#7b4334', '#5d6670']);
  },
  money(b, x, z) {
    block(b, x, z - 1.2, 26, 4.2, 2, 3.6, ['#7fa9c4', '#5f8db0', '#c9a45c', '#a9c4d2']);
    b.box(0.6, 4.4, 0.6, '#c9a45c', x + 0.3, z - 1.9, FLOOR);
    b.box(0.1, 0.9, 0.1, '#e6cf95', x + 0.3, z - 1.9, FLOOR + 4.4);
  },
  sandbar(b, x, z) {
    for (let i = 0; i < 7; i++)
      b.box(
        0.55,
        between(0.6, 1.5),
        0.4,
        pick(['#fbfaf6', '#f6cdb8', '#f3e3b5', '#bfe0dc']),
        x - 2.4 + i * 0.8,
        z - 1.3,
        FLOOR,
      );
    for (let i = 0; i < 9; i++)
      b.add(
        new T.ConeGeometry(0.17, 0.14, 6),
        pick(['#d9352b', '#f2c14e', '#fff', '#22a6c9']),
        x - 2.4 + i * 0.6,
        FLOOR + 0.15,
        z + 1.2 + (i % 2) * 0.3,
      );
  },
  mesa(b, x, z) {
    b.box(1.4, 0.5, 0.7, '#8f9aa0', x - 0.6, z - 1.3, FLOOR);
    b.box(0.25, 1.7, 0.25, '#d9cdb8', x + 0.5, z - 1.3, FLOOR);
    for (let i = 0; i < 3; i++)
      b.add(
        new T.CylinderGeometry(1.7 - i * 0.45, 1.9 - i * 0.45, 0.16, 10),
        i % 2 ? '#a95d3a' : '#c98a58',
        x + 3.6,
        FLOOR + 0.08 + i * 0.16,
        z - 1.6,
      );
  },
  shore(b, x, z) {
    homes(b, x - 2, z - 1.1, 15, ['#8a4b32', '#5d6670', '#9a5a3c']);
    b.box(0.5, 1.1, 0.5, '#cfc3ac', x + 2.1, z - 1.5, FLOOR);
    b.add(new T.ConeGeometry(0.4, 1.5, 4), '#5d6670', x + 2.1, FLOOR + 1.85, z - 1.5);
  },
};

export function makeMap() {
  reseed(77);
  const scene = new T.Scene(),
    o = new T.Object3D(),
    C = new T.Color();
  scene.background = new T.Color('#4a9cc6');
  scene.fog = new T.Fog('#a5d0e0');
  const hemi = new T.HemisphereLight('#dcefff', '#6d7a55', 1.7),
    sun = new T.DirectionalLight('#fff0d2', 2.9);
  sun.castShadow = true;
  sun.shadow.mapSize.set(1024, 1024);
  sun.shadow.bias = -0.0006;
  sun.shadow.normalBias = 0.05;
  scene.add(hemi, sun, sun.target);
  // the land is one mesh, and each triangle picks its colour from where it is
  const wide = 100,
    deep = 92,
    mid = [7, 12],
    g = new T.PlaneGeometry(wide, deep, 116, 106);
  g.rotateX(-Math.PI / 2);
  const p = g.attributes.position;
  for (let i = 0; i < p.count; i++) {
    p.setX(i, p.getX(i) + mid[0]);
    p.setZ(i, p.getZ(i) + mid[1]);
    p.setY(i, height(p.getX(i), p.getZ(i)));
  }
  const b = new Baker();
  b.add(g, (x, y, z) => {
    C.set(ground(x, y, z)).offsetHSL(0, 0, (rnd() - 0.5) * 0.035);
    return C.getHex();
  });
  for (const r of PLACES) {
    const [x, z] = r.map,
      ice = r.surface === 'ice';
    b.box(r.strip > 1800 ? 6 : 5, 0.04, 0.75, r.soft ? '#c4a47b' : ice ? '#8fc3da' : '#4b5058', x, z, FLOOR);
    if (!r.soft && !ice) for (let k = -2; k < 3; k++) b.box(0.4, 0.02, 0.07, '#fff', x + k, z, FLOOR + 0.04);
    MARKS[r.id]?.(b, x, z);
  }
  const [hx, hz] = HOME;
  b.box(5, 0.04, 0.75, '#4b5058', hx, hz, FLOOR);
  for (let k = -2; k < 3; k++) b.box(0.4, 0.02, 0.07, '#fff', hx + k, hz, FLOOR + 0.04);
  b.box(1.5, 0.7, 1, '#d5dbde', hx - 1, hz - 1.4, FLOOR);
  b.box(1.5, 0.12, 1.05, '#d9352b', hx - 1, hz - 1.4, FLOOR + 0.7);
  b.box(0.35, 1.2, 0.35, '#f1efe6', hx + 0.5, hz - 1.3, FLOOR);
  b.box(0.5, 0.3, 0.5, '#294b66', hx + 0.5, hz - 1.3, FLOOR + 1.2);
  const land = b.mesh();
  land.castShadow = true;
  scene.add(land);
  const sea = new T.Mesh(new T.PlaneGeometry(500, 500), new T.MeshLambertMaterial({ color: '#4596bf' }));
  sea.rotation.x = -Math.PI / 2;
  sea.position.set(0, -0.3, 0);
  sea.receiveShadow = true;
  scene.add(sea);
  // trees, thinner where it's cold or dry
  const N = 1100,
    tg = new T.ConeGeometry(1, 1, 6);
  tg.translate(0, 0.5, 0);
  const trees = new T.InstancedMesh(tg, new T.MeshLambertMaterial({ flatShading: true }), N);
  let n = 0;
  for (let i = 0; n < N && i < 16000; i++) {
    const x = between(-26, 48),
      z = between(-22, 41),
      y = height(x, z);
    if (
      y < 0 ||
      y > 2 ||
      inland(x, z) < 1.4 ||
      Math.sin(x * 0.6) + Math.cos(z * 0.5 + 1) < -0.2 ||
      near('mesa', x, z, 15) ||
      near('ice', x, z, 8) ||
      spots.some(([a, c]) => Math.abs(x - a) < 4 && z - c < 1.6 && z - c > -4)
    )
      continue;
    const h = between(0.55, 1.15);
    o.position.set(x, y, z);
    o.scale.set(h * 0.32, h, h * 0.32);
    o.updateMatrix();
    trees.setMatrixAt(n, o.matrix);
    trees.setColorAt(
      n++,
      C.setHSL(z > 14 ? between(0.27, 0.34) : 0.38, 0.32, z < -11 ? between(0.36, 0.46) : between(0.22, 0.3)),
    );
  }
  trees.count = n;
  trees.castShadow = true;
  scene.add(trees);
  // the dotted lines out from home, and a ring under each place you could try
  const DOTS = 700,
    dots = new T.InstancedMesh(new T.BoxGeometry(0.36, 0.03, 0.09), new T.MeshBasicMaterial({ color: '#fff' }), DOTS),
    ringG = new T.RingGeometry(3.1, 3.4, 40);
  ringG.rotateX(-Math.PI / 2);
  dots.frustumCulled = false;
  dots.count = 0;
  scene.add(dots);
  const rings = new T.InstancedMesh(
    ringG,
    new T.MeshBasicMaterial({ color: '#f2c14e', polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -8 }),
    PLACES.length,
  );
  rings.frustumCulled = false;
  rings.count = 0;
  scene.add(rings);

  // ---- looking around ----
  let shown = ['gravel', 'river', 'point'],
    flown = shown,
    pull = [0, 0],
    view = null,
    goal = { x: 0, z: -2.6, far: 40 },
    asked = '';
  const v = new T.Vector3(),
    sin = Math.sin(TILT),
    cos = Math.cos(TILT);
  // Stand back far enough to see these places in the part of the screen no panel covers.
  function fit(ids, W, H, left, top, bottom) {
    const pts = [HOME, ...ids.map(at)],
      ky = Math.tan(((FOV / 2) * Math.PI) / 180),
      xs = pts.map((q) => q[0]),
      kx = (ky * (W - left - 96)) / H,
      tall = (ky * Math.max(56, H - top - bottom - 50)) / H; // room for the labels
    goal.x = (Math.min(...xs) + Math.max(...xs)) / 2;
    let lo = -30,
      hi = 60;
    // Slide the view north or south until there's as much above the middle as below it, standing just far enough back each time.
    for (let i = 0; i < 18; i++) {
      const z = (goal.z = (lo + hi) / 2),
        up = (c) => (z - c) * sin,
        along = (c) => (c - z) * cos;
      goal.far = 0;
      for (const [a, c] of pts)
        goal.far = Math.max(goal.far, along(c) + Math.abs(a - goal.x) / kx, along(c) + Math.abs(up(c)) / tall);
      const rise = pts.map(([, c]) => up(c) / (goal.far - along(c)));
      if (Math.max(...rise) + Math.min(...rise) > 0) hi = z;
      else lo = z;
    }
    goal.far = Math.max(30, goal.far);
    return goal.far < 140;
  }
  return {
    scene,
    // Which places to join to home. `served` get a white line, the others a faint one and a ring. The view takes in
    // `frame`, or all of them when there's room and only the served ones when there isn't.
    show(ids, served = ids, frame = null) {
      shown = frame || [...ids];
      flown = frame || (served.length ? [...served] : shown);
      asked = '';
      pull = [0, 0];
      let k = 0,
        m = 0;
      for (const id of ids) {
        const [x, z] = at(id),
          mine = served.includes(id),
          len = Math.hypot(x - HOME[0], z - HOME[1]),
          count = Math.floor(len / 0.8);
        for (let i = 0; i < count && k < DOTS; i++) {
          if (!mine && i % 2) continue;
          const t = (i + 0.5) / count;
          o.position.set(
            HOME[0] + (x - HOME[0]) * t,
            FLOOR + 0.35 + Math.sin(t * Math.PI) * len * 0.14,
            HOME[1] + (z - HOME[1]) * t,
          );
          o.rotation.set(0, Math.atan2(HOME[1] - z, x - HOME[0]), 0);
          o.scale.setScalar(1);
          o.updateMatrix();
          dots.setMatrixAt(k, o.matrix);
          dots.setColorAt(k++, C.set(mine ? '#ffffff' : '#f2c14e'));
        }
        if (!mine) {
          o.position.set(x, FLOOR + 0.06, z);
          o.rotation.set(0, 0, 0);
          o.scale.setScalar(1);
          o.updateMatrix();
          rings.setMatrixAt(m++, o.matrix);
        }
      }
      dots.count = k;
      rings.count = m;
      dots.instanceMatrix.needsUpdate = rings.instanceMatrix.needsUpdate = true;
      if (dots.instanceColor) dots.instanceColor.needsUpdate = true;
    },
    // Point the camera. left, top and bottom are the pixels that panels cover; dt eases it there, and 0 jumps.
    aim(cam, W, H, { left = 0, top = 64, bottom = 0 } = {}, dt = 0) {
      const now = [W, H, left, Math.round(bottom / 24)].join();
      if (now !== asked) {
        // Under a tall panel there isn't room for the whole map, so keep to the places you serve.
        if (!fit(shown, W, H, left, top, bottom)) fit(flown, W, H, left, top, bottom);
        goal.far = Math.min(140, goal.far);
        asked = now;
      }
      const x = Math.min(EDGE.x[1], Math.max(EDGE.x[0], goal.x + pull[0])),
        z = Math.min(EDGE.z[1], Math.max(EDGE.z[0], goal.z + pull[1]));
      pull = [x - goal.x, z - goal.z];
      const k = view && dt ? 1 - Math.exp(-dt * 7) : 1;
      view ??= { x, z, far: goal.far };
      view.x += (x - view.x) * k;
      view.z += (z - view.z) * k;
      view.far += (goal.far - view.far) * k;
      cam.fov = FOV;
      cam.aspect = W / H;
      cam.clearViewOffset();
      cam.setViewOffset(W, H, -left / 2, (bottom - top - 20) / 2, W, H);
      cam.updateProjectionMatrix();
      cam.position.set(view.x, view.far * sin, view.z + view.far * cos);
      cam.lookAt(view.x, 0, view.z);
      cam.updateMatrixWorld();
      scene.fog.near = view.far * 1.25;
      scene.fog.far = view.far * 3.2;
      const s = Math.min(46, view.far * 0.62),
        c = sun.shadow.camera;
      if (Math.abs(c.right - s) > 1) {
        Object.assign(c, { left: -s, right: s, top: s, bottom: -s, near: 1, far: 260 });
        c.updateProjectionMatrix();
      }
      sun.target.position.set(view.x, 0, view.z);
      sun.position.set(view.x - 40, 70, view.z + 45);
    },
    // A thumb dragged this many pixels
    drag(dx, dy, H) {
      if (!view) return;
      const k = (2 * view.far * Math.tan(((FOV / 2) * Math.PI) / 180)) / H;
      pull[0] -= dx * k;
      pull[1] -= (dy * k) / sin;
      view.x -= dx * k;
      view.z -= (dy * k) / sin;
    },
    // Which place is under a tap, or null. Any place counts, shown or not.
    pick(x, y, cam, W, H, within = 44) {
      let best = null,
        d = within;
      for (const r of PLACES) {
        v.set(r.map[0], FLOOR, r.map[1] - 0.6).project(cam);
        const k = Math.hypot(((v.x + 1) / 2) * W - x, ((1 - v.y) / 2) * H - y);
        if (k < d) {
          d = k;
          best = r.id;
        }
      }
      return best;
    },
  };
}

// Builds the 3D plane from a design. Every slider changes something you can see.
import * as T from 'three';
const PAINT = [
  ['#d9352b', '#f28a1e', '#7a1f3d'],
  ['#1c5fb8', '#22a6c9', '#12305e'],
  ['#e0483e', '#ffffff', '#222b3a'],
  ['#6a2c91', '#e5447a', '#2b1746'],
];
const std = (c, o) => new T.MeshStandardMaterial({ color: c, roughness: 0.55, metalness: 0.05, ...o });
const M = {
  metal: std('#aeb6bf', { metalness: 0.5, roughness: 0.4 }),
  dark: std('#23272e'),
  tire: std('#1a1a1c', { roughness: 0.95 }),
  disc: new T.MeshBasicMaterial({ color: '#dfe6ee', transparent: true, opacity: 0.16, side: 2, depthWrite: false }),
};
const mesh = (g, m, x = 0, y = 0, z = 0) => {
  const o = new T.Mesh(g, m);
  o.position.set(x, y, z);
  o.castShadow = true;
  return o;
};
function skin(d, p, tired) {
  const c = document.createElement('canvas'),
    W = (c.width = 1024),
    H = (c.height = 1024),
    g = c.getContext('2d');
  g.fillStyle = '#fbfaf6';
  g.fillRect(0, 0, W, H);
  g.fillStyle = '#b9c0c8';
  g.fillRect(W * 0.13, 0, W * 0.24, H);
  // 1980s stripes along each side, sweeping up at the tail. Canvas top is the nose; x runs around the body.
  for (const s of [1, -1])
    for (let i = 0; i < 3; i++) {
      const X = (k, y) => {
        const lift = y > 0.66 ? ((y - 0.66) / 0.34) ** 1.6 * 0.24 : 0,
          u = 0.5 + (0.022 - 0.021 * (i + k)) + lift;
        return ((s > 0 ? u : 1.5 - u) % 1) * W;
      };
      g.fillStyle = p[i];
      for (let y = 0.03; y < 1; y += 0.004) {
        const a = X(0, y),
          b = X(1, y);
        if (Math.abs(a - b) < W / 2) g.fillRect(Math.min(a, b), y * H, Math.abs(a - b) + 1, H * 0.005);
        else {
          g.fillRect(0, y * H, Math.min(a, b), H * 0.005);
          g.fillRect(Math.max(a, b), y * H, W, H * 0.005);
        }
      }
    }
  const rows = Math.max(3, Math.round(d.seats / 2.6)),
    y0 = 0.2,
    y1 = 0.68;
  g.fillStyle = '#27405c';
  for (const u of [0.55, 0.95])
    for (let i = 0; i < rows; i++) {
      const h = Math.min(0.022, ((y1 - y0) / rows) * 0.55);
      g.beginPath();
      g.roundRect(u * W - 15, (y0 + ((i + 0.5) * (y1 - y0)) / rows) * H - (h * H) / 2, 30, h * H, 8);
      g.fill();
    }
  g.strokeStyle = '#8c95a0';
  g.lineWidth = 3;
  g.strokeRect(0.455 * W, 0.155 * H, 0.13 * W, 0.034 * H);
  g.fillStyle = '#1d2f45';
  for (const [a, b] of [
    [0.585, 0.655],
    [0.665, 0.745],
    [0.755, 0.835],
    [0.845, 0.915],
  ]) {
    g.beginPath();
    g.roundRect(a * W, 0.072 * H, (b - a) * W, 0.032 * H, 10);
    g.fill();
  }
  // tired metal: grime streaks and rust along the panel lines
  let k = 9;
  const rnd = () => (k = (k * 16807) % 2147483647) / 2147483647;
  for (let i = 0; i < tired * 90; i++) {
    const y = 0.1 + rnd() * 0.85;
    g.fillStyle = i % 3 ? `rgba(70,58,46,${0.1 + rnd() * 0.16})` : `rgba(150,78,32,${0.2 + rnd() * 0.3})`;
    g.fillRect(
      (rnd() < 0.5 ? 0.42 : -0.03 + (rnd() < 0.5 ? 1 : 0)) * W + rnd() * 170,
      y * H,
      8 + rnd() * 60,
      2 + rnd() * 5,
    );
  }
  const t = new T.CanvasTexture(c);
  t.colorSpace = T.SRGBColorSpace;
  t.anisotropy = 4;
  t.wrapS = T.RepeatWrapping;
  return new T.MeshStandardMaterial({ map: t, roughness: 0.4 });
}
export function buildPlane(d, mk = 1, tired = 0) {
  tired = Math.min(1, tired);
  const six = d.engine === 'q90'; // six curved blades
  const root = new T.Group(),
    p = PAINT[(mk - 1) % PAINT.length],
    S = d.span ** 2 / 11,
    b = d.span / 2,
    r = 0.92 + d.seats * 0.0115,
    L = 8 + d.seats * 0.36;
  const wr = d.fat ? 0.62 : 0.34,
    H = r + 0.55 + wr; // body centre above the ground
  const plane = new T.Group();
  root.add(plane);
  plane.position.y = H;
  const accent = std(p[0]),
    white = std('#f5f4ef');
  // body
  const pts = [];
  for (let i = 0; i <= 44; i++) {
    const t = i / 44;
    let k = 1;
    if (t < 0.36) k = 0.13 + 0.87 * Math.sin(((t / 0.36) * Math.PI) / 2) ** 0.85;
    if (t > 0.84) k = Math.sqrt(Math.max(0, 1 - ((t - 0.84) / 0.16) ** 2)) ** 0.9;
    pts.push(new T.Vector2(Math.max(0.001, r * k), (t - 0.5) * L));
  }
  const bg = new T.LatheGeometry(pts, 28);
  bg.rotateZ(-Math.PI / 2);
  const q = bg.attributes.position;
  for (let i = 0; i < q.count; i++) {
    const t = q.getX(i) / L + 0.5;
    if (t < 0.36) q.setY(i, q.getY(i) + r * 0.62 * (1 - t / 0.36) ** 1.5);
    if (t > 0.84) q.setY(i, q.getY(i) - r * 0.22 * ((t - 0.84) / 0.16) ** 2);
  }
  bg.computeVertexNormals();
  const body = new T.Group();
  body.add(mesh(bg, skin(d, p, tired)));
  plane.add(body);
  // tail
  const tail = new T.Group(),
    th = 1.9 + S * 0.025 + r,
    tc = 1.5 + S * 0.022;
  tail.position.set(-L * 0.5 + tc * 0.75, r * 0.95, 0);
  body.add(tail);
  const slab = (pts, w, m) => {
    const s = new T.Shape(pts.map((a) => new T.Vector2(...a))),
      g = new T.ExtrudeGeometry(s, {
        depth: w,
        bevelEnabled: true,
        bevelSize: 0.05,
        bevelThickness: 0.05,
        bevelSegments: 1,
      });
    g.translate(0, 0, -w / 2);
    return mesh(g, m);
  };
  const f = (y) => [-tc * 0.75 - (y / th) * tc * 0.55, tc * 1.05 - (y / th) * tc * 1.15];
  const band = (a, c, m, w = 0.16) =>
    tail.add(
      slab(
        [
          [f(a)[0], a],
          [f(a)[1], a],
          [f(c)[1], c],
          [f(c)[0], c],
        ],
        w,
        m,
      ),
    );
  band(-0.5, th * 0.42, white);
  band(th * 0.42, th * 0.58, std(p[2]));
  band(th * 0.58, th * 0.74, std(p[1]));
  band(th * 0.74, th, accent);
  const stab = slab(
    [
      [-tc * 0.5, -b * 0.3],
      [tc * 0.1, -b * 0.3],
      [tc * 0.5, 0],
      [tc * 0.1, b * 0.3],
      [-tc * 0.5, b * 0.3],
      [-tc * 0.55, 0],
    ],
    0.14,
    white,
  );
  stab.rotation.x = Math.PI / 2;
  stab.position.set(-tc * 0.85, th, 0);
  tail.add(stab);
  // wings: strips along the span, so they can bend
  const root0 = (S / d.span) * 1.22,
    thick = 0.1 * (0.7 + 0.42 * d.frame),
    N = 12,
    prof = [
      [0.5, 0],
      [0.32, 0.75],
      [0.02, 1],
      [-0.5, 0.06],
      [-0.05, -0.32],
      [0.34, -0.35],
    ],
    P = prof.length;
  const wings = [],
    hub = [],
    props = [];
  for (const side of [1, -1]) {
    const w = new T.Group();
    w.position.set(L * 0.04, r * 0.93, 0);
    plane.add(w);
    const pos = [],
      col = [],
      idx = [],
      C = new T.Color();
    for (let i = 0; i <= N; i++) {
      const s = i / N,
        c = root0 * (1 - (0.42 * Math.max(0, s - 0.3)) / 0.7);
      C.set(s > 0.9 ? p[0] : s > 0.82 ? p[1] : '#eceae4');
      C.lerp(new T.Color('#7d4a2a'), tired * 0.75 * Math.max(0, 1 - s * 2.6));
      for (const [x, y] of prof) {
        pos.push(x * c - s * 0.1 * c, y * thick * c * 1.15 * (1 - 0.35 * s), side * s * b);
        col.push(C.r, C.g, C.b);
      }
    }
    for (let i = 0; i < N; i++)
      for (let j = 0; j < P; j++) {
        const a = i * P + j,
          e = i * P + ((j + 1) % P),
          A = a + P,
          E = e + P;
        side > 0 ? idx.push(a, e, A, e, E, A) : idx.push(a, A, e, e, A, E);
      }
    for (let j = 1; j < P - 1; j++) {
      const o = N * P;
      side > 0 ? idx.push(o, o + j, o + j + 1) : idx.push(o, o + j + 1, o + j);
    }
    const g = new T.BufferGeometry();
    g.setAttribute('position', new T.Float32BufferAttribute(pos, 3));
    g.setAttribute('color', new T.Float32BufferAttribute(col, 3));
    g.setIndex(idx);
    const flat = g.toNonIndexed();
    flat.computeVertexNormals();
    const wm = mesh(flat, std('#fff', { vertexColors: true, flatShading: true }));
    wm.frustumCulled = false;
    w.add(wm);
    const base = flat.attributes.position.array.slice();
    // engine, propeller
    const e = new T.Group(),
      es = 0.34,
      er = 0.3 + (d.hp / 2600) * 0.42,
      el = 1.7 + (d.hp / 2600) * 2;
    w.add(e);
    const ng = new T.CylinderGeometry(er * 0.72, er, el, 14);
    ng.rotateZ(-Math.PI / 2);
    e.add(mesh(ng, white));
    const tg = new T.ConeGeometry(er, el * 0.75, 14);
    tg.rotateZ(Math.PI / 2);
    e.add(mesh(tg, accent, -el * 0.86));
    const pr = new T.Group(),
      R = 1.05 + (d.hp / 2600) * 0.95,
      nb = six ? 6 : 4;
    pr.position.x = el / 2 + 0.1;
    e.add(pr);
    const cone = new T.ConeGeometry(er * 0.42, 0.6, 12);
    cone.rotateZ(-Math.PI / 2);
    pr.add(mesh(cone, accent, 0.2));
    for (let i = 0; i < nb; i++) {
      const h = new T.Group(),
        bl = mesh(new T.BoxGeometry(0.06, R, six ? 0.3 : 0.2), M.dark, 0, R / 2, 0);
      bl.rotation.y = 0.5;
      if (six) bl.rotation.x = 0.16;
      h.add(bl);
      h.rotation.x = (i / nb) * Math.PI * 2;
      pr.add(h);
    }
    const disc = mesh(new T.CircleGeometry(R, 28), M.disc, 0.05);
    disc.rotation.y = Math.PI / 2;
    disc.castShadow = false;
    disc.visible = false;
    pr.add(disc);
    props.push({ pr, disc });
    // fuel tank on the tip, bigger with more fuel
    const tr = 0.13 + Math.cbrt(d.fuel) * 0.021,
      tk = new T.Group();
    const cg = new T.CapsuleGeometry(tr, tr * 5, 6, 12);
    cg.rotateZ(Math.PI / 2);
    tk.add(mesh(cg, accent));
    w.add(tk);
    // struts only on strong frames
    let st;
    if (d.frame >= 1.2) {
      st = mesh(new T.CylinderGeometry(0.07 + d.frame * 0.025, 0.07 + d.frame * 0.025, 1, 6), white);
      w.add(st);
    }
    const o = {
      w,
      e,
      tk,
      side,
      st,
      bend: 0,
      set(B) {
        o.bend = B;
        const a = flat.attributes.position,
          Z = (z) => {
            const s = Math.abs(z) / b;
            return B * s * s * (1.25 - 0.25 * s);
          };
        for (let i = 0; i < a.count; i++) {
          a.array[i * 3 + 1] = base[i * 3 + 1] + Z(base[i * 3 + 2]);
        }
        a.needsUpdate = true;
        e.position.set(root0 * 0.5 + el * 0.12, -er * 0.55 + Z(es * b), side * es * b);
        tk.position.set(0, Z(b), side * (b + tr * 0.5));
        tk.rotation.x = ((-side * B) / b) * 1.3;
        if (st) {
          const A = new T.Vector3(0, -r * 1.35, side * r * 0.75),
            E = new T.Vector3(0, Z(b * 0.55) - 0.05, side * b * 0.55);
          st.position.copy(A).lerp(E, 0.5);
          st.scale.y = A.distanceTo(E);
          st.quaternion.setFromUnitVectors(new T.Vector3(0, 1, 0), E.sub(A).normalize());
        }
      },
    };
    o.set(-0.012 * b);
    wings.push(o);
  }
  // wheels
  const gear = new T.Group();
  plane.add(gear);
  const ww = d.fat ? 0.5 : 0.17;
  const wheel = (x, z, k = 1) => {
    const a = new T.Group(),
      g = new T.CylinderGeometry(wr * k, wr * k, ww * k, 18);
    g.rotateX(Math.PI / 2);
    const h = new T.CylinderGeometry(wr * k * 0.45, wr * k * 0.45, ww * k + 0.04, 10);
    h.rotateX(Math.PI / 2);
    const y = -H + wr * k;
    a.add(mesh(g, M.tire, 0, y), mesh(h, M.metal, 0, y));
    const len = -y - r * 0.55,
      l = mesh(new T.CylinderGeometry(0.08, 0.08, Math.max(0.3, len), 8), M.metal, 0, y + len / 2);
    l.position.z = -Math.sign(z) * 0.2;
    a.add(l);
    a.position.set(x, 0, z);
    gear.add(a);
    return a;
  };
  const wheels = [wheel(-L * 0.03, r * 1.12), wheel(-L * 0.03, -r * 1.12), wheel(L * 0.34, 0, 0.75)];
  for (const z of [1, -1]) {
    const s = mesh(new T.SphereGeometry(1, 12, 8), white, -L * 0.03, -r * 0.6, z * r * 0.8);
    s.scale.set(1.6, 0.5, 0.5);
    body.add(s);
  }
  let gearK = 1;
  return {
    root,
    plane,
    body,
    tail,
    wings,
    gear,
    wheels,
    props,
    H,
    L,
    r,
    span: d.span,
    bend(B) {
      wings.forEach((w) => w.set(B));
    },
    spin(v, dt) {
      props.forEach((o) => {
        o.pr.rotation.x += Math.min(v, 14) * dt * 3;
        o.disc.visible = v > 4;
      });
    },
    gearUp(k) {
      gearK = k;
      gear.scale.y = Math.max(0.01, k);
      gear.position.y = -r * 0.5 * (1 - k);
      gear.visible = k > 0.03;
    },
    // Width 0 frees the painted canvas now. Every slider step paints a new 4 MB one, and iPhones cap canvas memory.
    dispose() {
      root.traverse((o) => {
        if (o.geometry) o.geometry.dispose();
        if (o.material?.map) {
          o.material.map.dispose();
          o.material.map.image.width = 0;
        }
      });
      root.removeFromParent();
    },
  };
}

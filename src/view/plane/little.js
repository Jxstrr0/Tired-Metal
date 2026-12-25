// The little planes on the route map. Each is built once as a real plane, painted simply, and melted into one shape,
// so a sky full of them stays quick to draw. Planes of the same design share their shapes.
import * as T from 'three';
import { blurDisc } from './engine.js';
import { parts } from './paint.js';
import { buildPlane } from '../plane.js';

const BARE = new T.Color('#9aa0a8'), // metal
  WING = new T.Color('#c9cdd2'),
  GLASS = new T.Color('#1a222c'),
  GRIME = new T.Color('#5a4c3c');

const shelf = new Map(); // shapes in use now, by design. users: how many planes have them

export function buildLittlePlane(d, mk = 1, tired = 0, paint) {
  const worn = Math.round(Math.min(1, tired) * 3) / 3, // four steps of wear are enough at this size
    key = JSON.stringify([d, mk, worn, paint]);
  if (!shelf.has(key)) shelf.set(key, { ...melt(d, mk, worn, paint), users: 0 });
  const shapes = shelf.get(key),
    root = new T.Group(),
    plane = new T.Mesh(shapes.plane, parts()),
    ground = new T.Mesh(shapes.ground, parts()), // wheels, and propellers standing still
    blur = shapes.blur && new T.Mesh(shapes.blur, blurDisc());
  shapes.users++;
  plane.castShadow = true;
  root.add(plane, ground);
  if (blur) root.add(blur);
  const flying = (yes) => {
    ground.visible = !yes;
    if (blur) blur.visible = yes;
  };
  flying(false);
  return {
    root,
    flying,
    dispose() {
      root.removeFromParent();
      if (--shapes.users) return;
      shelf.delete(key);
      for (const shape of [shapes.plane, shapes.ground, shapes.blur]) shape?.dispose();
    },
  };
}

// Builds the plane, pours its pieces into two or three shapes, and throws the original away.
function melt(d, mk, worn, paint) {
  const big = buildPlane(d, mk, worn, { far: true, ...paint }),
    plane = pot(),
    ground = pot(),
    blur = pot();
  big.bend(0);
  big.root.updateMatrixWorld(true);
  const spinning = new Set(big.props.map((p) => p.blades)),
    discs = new Set(big.props.map((p) => p.disc));
  const wheels = new Set(big.wheels.flatMap((g) => g.children));
  big.root.traverse((o) => {
    if (!o.isMesh) return;
    if (discs.has(o)) pour(blur, o);
    else pour(spinning.has(o) || wheels.has(o) ? ground : plane, o, painter(o, big, worn));
  });
  big.dispose();
  return { plane: shape(plane), ground: shape(ground), blur: blur.position.length ? shape(blur) : null };
}

const pot = () => ({ position: [], normal: [], color: [], uv: [], aInk: [], index: [] });
const V = new T.Vector3(),
  N3 = new T.Matrix3();

// Adds one mesh to a pot, where it stands on the plane.
function pour(into, mesh, paint) {
  const g = mesh.geometry,
    { position, normal, uv, aInk } = g.attributes,
    start = into.position.length / 3;
  N3.getNormalMatrix(mesh.matrixWorld);
  for (let i = 0; i < position.count; i++) {
    if (paint) {
      const [c, metal, rough] = paint(i);
      into.color.push(c.r, c.g, c.b, 1);
      into.uv.push(metal, rough);
    } else {
      into.uv.push(uv.getX(i), uv.getY(i));
      into.aInk.push(aInk.getX(i), aInk.getY(i), aInk.getZ(i));
    }
    into.position.push(...V.fromBufferAttribute(position, i).applyMatrix4(mesh.matrixWorld));
    into.normal.push(...V.fromBufferAttribute(normal, i).applyMatrix3(N3).normalize());
  }
  for (const i of g.index.array) into.index.push(start + i);
}

function shape(from) {
  const g = new T.BufferGeometry();
  for (const [name, size] of Object.entries({ position: 3, normal: 3, color: 4, uv: 2, aInk: 3 }))
    if (from[name].length) g.setAttribute(name, new T.Float32BufferAttribute(from[name], size));
  g.setIndex(from.index);
  return g;
}

// A plain version of the livery in paint.js. Gives you a function from a point's number to its colour, metal and roughness.
function painter(mesh, { size: m }, worn) {
  const { position, uv, color } = mesh.geometry.attributes,
    kind = mesh.material.userData.kind,
    c = new T.Color();
  if (!kind) return (i) => [c.fromBufferAttribute(color, i), uv.getX(i), uv.getY(i)];
  const u = mesh.material.userData.u,
    white = u.uBase.value,
    [main, second, dark] = [u.uC0.value, u.uC1.value, u.uC2.value],
    style = u.uStyle.value;
  const body = (x, y) => {
    const tail = Math.max(0, 1 - (x + m.L / 2) / m.tl),
      h = y / m.r - 1.9 * tail ** 1.4;
    const front = (m.L / 2 - x) / m.nl;
    if (front > 0.25 && front < 0.72 && y > m.r * 0.32 && y < m.r * 0.78) return GLASS;
    if (style > 1.5) return x < -m.L * 0.3 ? main : white;
    if (h < (style ? -0.5 : -0.62)) return style ? main : BARE;
    return h < -0.05 ? main : white;
  };
  const wing = (s) => (s > 0.86 ? main : s > 0.78 && style < 0.5 ? second : WING);
  const fin = (h) =>
    style > 0.5 ? (style > 1.5 ? dark : main) : h > 0.72 ? main : h > 0.5 ? second : h > 0.3 ? dark : white;
  const pod = (y) => (m.jet ? (style > 0.5 ? (style > 1.5 ? dark : main) : white) : y < 0 ? main : white);
  const pick = {
    body: (i) => body(position.getX(i), position.getY(i)),
    wing: (i) => wing(Math.abs(position.getZ(i)) / m.b),
    tail: (i) => (u.uFin.value ? fin(uv.getY(i)) : white),
    pod: (i) => pod(position.getY(i)),
  }[kind];
  return (i) => [c.copy(pick(i)).lerp(GRIME, worn * 0.45), 0, 0.3 + worn * 0.4];
}

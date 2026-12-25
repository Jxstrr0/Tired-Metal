// The places metal cracks on the 3D plane. New plane models bring their own list as P.spots:
//   { id, name, obj (the part it's on), pos, normal, along (all in that part's space), size and view (metres) }
// For the first model, which has none, they're found here by pointing a ray at each place.
// This part can go once every plane model has its own list.
import * as THREE from 'three';
import { skins } from './cracks.js';

const vec = (x, y, z) => new THREE.Vector3(x, y, z);

export function spotsOf(P) {
  return (P.spots ??= findSpots(P));
}

function findSpots(P) {
  const { H, r, L } = P,
    b = P.span / 2,
    alongBody = vec(1, 0, 0),
    alongWing = vec(0, 0, 1),
    down = vec(0, -1, 0);
  P.root.updateWorldMatrix(true, true);
  const list = [];
  const add = (...a) => list.push(pointAt(...a));
  for (const [side, s] of [
    ['R', 1],
    ['L', -1],
  ]) {
    const { w, e, tk } = P.wings[s > 0 ? 0 : 1],
      inward = vec(0, 0, -s),
      x = L * 0.04; // where the wing sits along the body
    add('root' + side, 'wing root', w, vec(x, H + 6, s * r * 1.25), down, alongBody, 0.7);
    add('spar' + side, 'mid wing', w, vec(x, H + 6, s * b * 0.62), down, alongWing, 0.7);
    add(
      'mount' + side,
      'engine mount',
      e,
      vec(x + e.position.x - 0.3, H + r * 0.7, s * (b * 0.34 + 6)),
      inward,
      alongBody,
      0.55,
    );
    add('tank' + side, 'fuel joint', tk, vec(x, H + 6, s * (b + 0.18)), down, alongBody, 0.4);
    add('gear' + side, 'wheel leg', P.body, vec(-L * 0.03, H - r * 0.6, s * 8), inward, alongBody, 0.5);
    add('window' + side, 'window', P.body, vec(L * 0.02, H + r * 0.35, s * 8), inward, alongBody, 0.5);
  }
  const left = vec(0, 0, -8),
    right = vec(0, 0, 8);
  add('doorL', 'door', P.body, vec(L * 0.33, H, 0).add(right), vec(0, 0, -1), alongBody, 0.5);
  add('belly', 'belly', P.body, vec(-L * 0.12, H - 1, 0).add(left), vec(0, 0, 1), alongBody, 0.6);
  add('cockpit', 'cockpit', P.body, vec(L * 0.4, H + r * 0.3, 0).add(right), vec(0, 0, -1), alongBody, 0.4);
  add('tail', 'tail base', P.body, vec(-L * 0.42, H + r * 1.25, 0).add(right), vec(0, 0, -1), alongBody, 0.6);
  add('stab', 'tailplane', P.body, vec(-L * 0.47, H + 12, 0.9), down, alongWing, 0.5);
  return list.filter(Boolean);
}

// Where a ray from `from` first meets the part, in that part's own space, so the spot moves when the part does.
function pointAt(id, name, obj, from, direction, along, size) {
  const hit = new THREE.Raycaster(from, direction).intersectObjects(skins({ root: obj }), false)[0];
  if (!hit) return null;
  const normal = hit.face.normal.clone().transformDirection(hit.object.matrixWorld);
  if (normal.dot(direction) > 0) normal.negate();
  const inside = obj.matrixWorld.clone().invert();
  return {
    id,
    name,
    obj,
    pos: hit.point.clone().applyMatrix4(inside),
    normal: normal.transformDirection(inside),
    along: along.clone().transformDirection(inside),
    size,
    view: 2.6,
  };
}

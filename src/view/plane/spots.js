// The places metal cracks: where they are on this plane, which way they face, and where to look from.
import * as T from 'three';
import { hold } from './body.js';
import { part } from './models.js';
import { wingPoint } from './wing.js';

export function findSpots(m, { body, tail, stab, wings, wheels, win0, pitch, engines }) {
  const { L, r } = m,
    out = [],
    v = (x, y, z) => new T.Vector3(x, y, z);
  const add = (id, name, obj, pos, normal, along, size, view) =>
    out.push({
      id,
      name,
      obj,
      pos,
      normal: normal.normalize(),
      along: along.normalize(),
      size: size * m.size,
      view: view * m.size,
    });
  const onBody = (x, a) => {
    const p = v(...m.skinAt(x, a)),
      q = v(...m.skinAt(x, a + 0.01)).sub(p),
      f = v(...m.skinAt(x + 0.05, a)).sub(p);
    return [p, f.cross(q).multiplyScalar(-1).normalize()];
  };
  for (const w of wings) {
    const R = w.side > 0 ? 'R' : 'L',
      at = (id, name, s, c, o, along, size, view) => {
        const g = w.rib(s),
          p = wingPoint(m, s, c, o, w.side);
        add(id + R, name, g, v(p[0], p[1] - m.rise(s), 0), v(0, o, 0), along, size, view);
        out.at(-1).bends = true; // it rides on the wing
      };
    at('root', 'Where the wing meets the body', Math.min(0.3, (r * 1.12) / m.b), 0.34, 1, v(1, 0, 0.12), 0.5, 3);
    at('spar', 'Middle of the wing', 0.48, 0.32, 1, v(1, 0, 0.1), 0.42, 3);
    at('tank', 'Fuel tank seam', m.tip === 'tank' ? 0.985 : 0.7, 0.42, m.tip === 'tank' ? 1 : -1, v(1, 0, 0), 0.3, 2.4);
    if (m.mount === 'wing')
      at(
        'mount',
        'Engine mount',
        Math.min(0.97, m.es[0] + (m.er * 1.1 + (m.count > 2 ? 0.25 : 0)) / m.b),
        0.16,
        m.low ? -1 : 1,
        v(0, 0, 1),
        0.32,
        3,
      );
    else {
      const e = engines[w.side > 0 ? 0 : 1];
      add('mount' + R, 'Engine mount', e, v(0, m.er * 0.16, -w.side * (m.er * 1.28)), v(0, 1, 0), v(1, 0, 0), 0.32, 3);
    }
    const g = wheels[w.side > 0 ? 0 : 1];
    add('gear' + R, 'Top of the wheel leg', g, v(0.09 * m.size, -0.22 * m.size, 0), v(1, 0, 0), v(0, 0, 1), 0.16, 2.2);
  }
  const wa = Math.PI / 2 - 0.24; // the height of the windows, as an angle
  for (const s of [1, -1]) {
    const x = L / 2 - win0 - pitch - 0.13,
      [p, n] = onBody(x, s * (wa - 0.16));
    add('window' + (s > 0 ? 'R' : 'L'), 'Corner of a window', body, p, n, v(-1, 0.6, 0), 0.26, 2.2);
  }
  {
    const x = L / 2 - (win0 - pitch * 0.5 - 0.75) - 0.4,
      [p, n] = onBody(x, -(Math.PI / 2 - 0.15 - Math.min(0.93, r * 0.62) / r + 0.06));
    add('doorL', 'Corner of the door', body, p, n, v(-1, 0.8, 0), 0.32, 2.4);
  }
  {
    // on the post between the first two windows
    const [x, a] = part('nose_' + m.deck)?.about.post ?? [-(m.nl / r) * 0.5, 0.95],
      [p, n] = onBody(L / 2 + x * r, -a);
    add('cockpit', 'Cockpit window post', body, p, n, v(0.2, 1, 0), 0.16, 2.2);
  }
  // on the battery bay or the cold tank, if there is one
  const onHold = (u, a) => {
    const { at } = hold(m),
      p = v(...at(u, a)),
      q = v(...at(u, a + 0.01)).sub(p),
      f = v(...at(u - 0.01, a)).sub(p);
    return [p, f.cross(q).multiplyScalar(-1).normalize()];
  };
  {
    const [p, n] = m.store === 'cell' ? onHold(0.66, Math.PI * 0.72) : onBody(-L / 2 + m.tl * 1.15, Math.PI * 0.86);
    add('belly', m.store === 'cell' ? 'Edge of the battery bay' : 'Belly seam', body, p, n, v(1, 0, 0), 0.5, 3);
  }
  if (m.store === 'cold') {
    const [p, n] = onHold(0.52, 0.9);
    add('cold', 'Strap on the cold tank', body, p, n, v(0, 1, 0), 0.4, 3);
  }
  {
    const tk = m.finRoot * 0.105 * 0.5,
      up = m.th * (m.third?.front ? 0.2 : 0.12); // clear of an engine under the fin
    add(
      'tail',
      'Bottom of the fin',
      tail,
      v(m.finX - m.finRoot * 0.45 - up * m.finLean, m.finY + up, tk),
      v(0, 0, 1),
      v(1, 0.1, 0),
      0.4,
      3,
    );
  }
  add('stab', 'Tailplane hinge', stab, v(-m.sc * 0.05, m.sc * 0.05, m.sb * 0.16), v(0, 1, 0), v(0, 0, 1), 0.3, 2.6);
  return out;
}

// The thin white lines of vapour that spin off the wing tips when a wing works hard.
import * as T from 'three';

const LONG = 72, // points in each line
  STEP = 2.2, // metres between them
  LAST = 1.7; // seconds until a point has faded

export function makeTrail() {
  const at = new Float32Array(LONG * 2 * 3),
    along = new Float32Array(LONG * 2 * 3),
    look = new Float32Array(LONG * 2 * 3), // which side, how strong, how old
    index = [];
  for (let i = 0; i < LONG - 1; i++) index.push(i * 2, i * 2 + 1, i * 2 + 2, i * 2 + 1, i * 2 + 3, i * 2 + 2);
  const g = new T.BufferGeometry();
  g.setAttribute('position', new T.BufferAttribute(at, 3).setUsage(T.DynamicDrawUsage));
  g.setAttribute('aAlong', new T.BufferAttribute(along, 3).setUsage(T.DynamicDrawUsage));
  g.setAttribute('aLook', new T.BufferAttribute(look, 3).setUsage(T.DynamicDrawUsage));
  g.setIndex(index);
  const mesh = new T.Mesh(g, ink());
  mesh.frustumCulled = false;
  mesh.renderOrder = 6;
  mesh.visible = false;
  let points = []; // the newest first: { p, strong, age }

  return {
    mesh,
    clear() {
      points = [];
      mesh.visible = false;
    },
    // tip: where the wing tip is now, or null when it's gone. strong: 0 to 1
    tick(dt, tip, strong) {
      for (const q of points) q.age += dt;
      while (points.length && (points.at(-1).age > LAST || points.length >= LONG)) points.pop();
      if (tip) {
        const [head, next] = points;
        if (!next || head.p.distanceTo(next.p) > STEP) points.unshift({ p: tip.clone(), strong, age: 0 });
        else Object.assign(head, { strong, age: 0 }).p.copy(tip);
      }
      mesh.visible = points.length > 2 && points.some((q) => q.strong > 0.01);
      if (!mesh.visible) return;
      points.forEach((q, i) => {
        const a = points[Math.max(0, i - 1)].p,
          b = points[Math.min(points.length - 1, i + 1)].p;
        for (const side of [0, 1]) {
          const o = (i * 2 + side) * 3;
          q.p.toArray(at, o);
          along[o] = a.x - b.x;
          along[o + 1] = a.y - b.y;
          along[o + 2] = a.z - b.z;
          look[o] = side * 2 - 1;
          look[o + 1] = q.strong * Math.max(0, 1 - q.age / LAST) ** 1.3 * Math.min(1, i / 2);
          look[o + 2] = q.age;
        }
      });
      g.setDrawRange(0, (points.length - 1) * 6);
      for (const name of ['position', 'aAlong', 'aLook']) g.attributes[name].needsUpdate = true;
    },
  };
}

let shared;
const ink = () =>
  (shared ||= new T.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    side: T.DoubleSide,
    vertexShader: `attribute vec3 aAlong, aLook; varying vec2 vAt;
void main() {
  vec3 out_ = normalize(cross(aAlong + vec3(0., 1e-4, 0.), cameraPosition - position) + vec3(1e-5));
  vAt = aLook.xy;
  gl_Position = projectionMatrix * viewMatrix * vec4(position + out_ * aLook.x * (.06 + aLook.z * .24), 1.);
}`,
    fragmentShader: `varying vec2 vAt;
void main() {
  float a = 1. - vAt.x * vAt.x;
  gl_FragColor = vec4(vec3(1.), a * a * vAt.y * .5);
}`,
  }));

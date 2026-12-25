// Trees: photographs of trees on flat cards that turn to face you. Thousands of them are one thing to draw.
// The photos were taken in Blender (tools/world/trees.py) in even light; the sun is added here.
import * as T from 'three';

// Where each tree is in its sheet: [left edge, width, how wide for its height]. tools/world/pack.py prints these.
export const SHEETS = {
  north: [
    [0.0, 0.1992, 0.3984],
    [0.2012, 0.1387, 0.2773],
    [0.3418, 0.2939, 0.5879],
    [0.6377, 0.1797, 0.3594],
    [0.8193, 0.1475, 0.2949],
  ],
  leafy: [
    [0.0, 0.4287, 0.8574],
    [0.4307, 0.4629, 0.9258],
  ],
  palm: [
    [0.0, 0.3398, 0.6797],
    [0.3418, 0.3418, 0.6836],
  ],
  desert: [
    [0.0, 0.2129, 0.4258], // a saguaro
    [0.2148, 0.5, 1.0], // a bush
  ],
};

// list: numbers in a row for each tree: x, y, z, height, which card, shade (1 is as photographed)
export function treeCards(list, sheet, light, pictures) {
  const n = list.length / 6,
    where = new Float32Array(n * 4),
    card = new Float32Array(n * 4),
    spot = SHEETS[sheet];
  for (let i = 0; i < n; i++) {
    const [x, y, z, tall, k, shade] = list.slice(i * 6, i * 6 + 6),
      [left, wide, ratio] = spot[k];
    where.set([x, y, z, tall], i * 4);
    const flip = (i * 7) % 2; // half of them the other way around
    card.set([flip ? left + wide : left, flip ? -wide : wide, ratio, shade], i * 4);
  }
  const g = new T.InstancedBufferGeometry();
  g.setAttribute('position', new T.Float32BufferAttribute([-0.5, 0, 0, 0.5, 0, 0, 0.5, 1, 0, -0.5, 1, 0], 3));
  g.setIndex([0, 1, 2, 0, 2, 3]);
  g.setAttribute('aWhere', new T.InstancedBufferAttribute(where, 4));
  g.setAttribute('aCard', new T.InstancedBufferAttribute(card, 4));
  g.instanceCount = n;
  const m = new T.ShaderMaterial({
    fog: true,
    alphaToCoverage: true,
    uniforms: {
      ...T.UniformsUtils.clone(T.UniformsLib.fog),
      ...light.uniforms,
      tTree: { value: pictures.colour },
      tTurn: { value: pictures.turn },
      uTint: { value: new T.Color(1, 1, 1) },
    },
    vertexShader: `attribute vec4 aWhere, aCard;
varying vec2 vUv; varying vec3 vRight, vUp, vFront; varying float vShade, vHigh;
#include <fog_pars_vertex>
void main() {
  vec3 eye = vec3(viewMatrix[0][2], viewMatrix[1][2], viewMatrix[2][2]); // from the scene toward you
  vRight = normalize(vec3(eye.z, 0., -eye.x));
  vFront = normalize(vec3(eye.x, .0001, eye.z));
  vUp = normalize(vec3(0., 1., 0.) - eye * eye.y * .5); // lean back a bit when seen from above
  vUv = vec2(aCard.x + aCard.y * (position.x + .5), 1. - position.y); vHigh = position.y;
  if (aCard.y < 0.) vRight = -vRight;
  vec3 at = aWhere.xyz + (vRight * position.x * (aCard.y < 0. ? -1. : 1.) * aCard.z + vUp * position.y) * aWhere.w;
  vShade = aCard.w;
  vec4 mvPosition = viewMatrix * vec4(at, 1.);
  gl_Position = projectionMatrix * mvPosition;
  #include <fog_vertex>
}`,
    fragmentShader: `varying vec2 vUv; varying vec3 vRight, vUp, vFront; varying float vShade, vHigh;
uniform sampler2D tTree, tTurn; uniform vec3 uTint, uSun, uSky, uBounce, uSunFrom;
#include <fog_pars_fragment>
void main() {
  vec4 t = texture2D(tTree, vUv);
  // leaves get thinner in the small far-away copies of the picture, so ask for less there
  vec2 px = fwidth(vUv) * vec2(1024., 512.);
  float a = (t.a - .08) / .92 * (1. + .3 * max(0., log2(max(px.x, px.y))));
  a = (a - .42) / max(fwidth(a), .001) + .5;
  if (a < .05) discard;
  vec3 n = texture2D(tTurn, vUv).rgb * 2. - 1.;
  n = normalize(vRight * n.x + vUp * n.y + vFront * n.z);
  float s = dot(n, uSunFrom), sun = max(0., s) * .85 + .15 * max(0., .5 - .5 * s); // the last part shines through leaves
  float deep = mix(.7, 1.75, smoothstep(0., .75, vHigh)); // darker down among the others
  vec3 c = t.rgb * uTint * vShade * deep * (uSun * sun + mix(uBounce, uSky, n.y * .5 + .5)) * .31831;
  gl_FragColor = vec4(c, clamp(a, 0., 1.));
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
  #include <fog_fragment>
}`,
  });
  const mesh = new T.Mesh(g, m);
  mesh.frustumCulled = false;
  return mesh;
}

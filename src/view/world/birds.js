// Gulls, wheeling over the water. A whole flock is one thing to draw, and the graphics chip does the flying.
import * as T from 'three';

// flocks: [x, y, z, how wide they circle, how many] each
export function gulls(flocks, light) {
  const where = [],
    way = [];
  for (const [x, y, z, r, many] of flocks)
    for (let i = 0; i < many; i++) {
      const k = (i * 0.618) % 1, // spread out evenly, but not in a row
        q = (i * 0.755 + x * 0.01) % 1;
      where.push(x + (k - 0.5) * r, y + q * r * 0.25, z + (q - 0.5) * r, r * (0.25 + 0.5 * k));
      way.push(q * 6.28, (i % 3 ? 1 : -1) * (7 + 4 * k), 0.9 + 0.5 * q, k * 20);
    }
  const g = new T.InstancedBufferGeometry(),
    body = [0, 0, 0.42, -0.09, 0, 0, 0.09, 0, 0, -0.09, 0, 0, 0.09, 0, 0, 0, 0, -0.34],
    wing = (s) => [0, 0, 0.13, s * 0.42, 0, 0.17, 0, 0, -0.1, 0, 0, -0.1, s * 0.42, 0, 0.17, s * 0.42, 0, 0.02, s * 0.42, 0, 0.17, s * 0.95, 0, -0.1, s * 0.42, 0, 0.02];
  g.setAttribute('position', new T.Float32BufferAttribute([...body, ...wing(1), ...wing(-1)], 3));
  g.setAttribute('aWhere', new T.InstancedBufferAttribute(new Float32Array(where), 4));
  g.setAttribute('aWay', new T.InstancedBufferAttribute(new Float32Array(way), 4)); // where on the circle, metres a second, size, beat
  g.instanceCount = where.length / 4;
  const m = new T.ShaderMaterial({
    fog: true,
    side: T.DoubleSide,
    uniforms: { ...T.UniformsUtils.clone(T.UniformsLib.fog), ...light.uniforms, uTime: { value: 0 } },
    vertexShader: `attribute vec4 aWhere, aWay; uniform float uTime; varying float vTip;
#include <fog_pars_vertex>
void main() {
  float turn = aWay.x + uTime * aWay.y / aWhere.w, t = uTime * 1.3 + aWay.w, out1 = abs(position.x);
  // a few beats, then a long glide
  float beat = sin(uTime * 13. + aWay.w * 7.) * smoothstep(.1, .8, sin(t * .7));
  vec3 p = position;
  p.y += out1 * .16 + out1 * out1 * beat * .55 - max(0., out1 - .42) * .3;
  float s = sign(aWay.y), lean = .35;
  p.xy = vec2(p.x * cos(lean) - p.y * sin(lean), p.x * sin(lean) + p.y * cos(lean)); // into the turn
  p.xz *= -s;
  p *= aWay.z * 1.25;
  vec2 c = vec2(cos(turn), sin(turn));
  vec3 at = aWhere.xyz + vec3(c.x * aWhere.w, sin(t * .4) * 3., c.y * aWhere.w);
  at += vec3(c.x * p.x - c.y * p.z, p.y, c.y * p.x + c.x * p.z);
  vTip = out1;
  vec4 mvPosition = viewMatrix * vec4(at, 1.);
  gl_Position = projectionMatrix * mvPosition;
  #include <fog_vertex>
}`,
    fragmentShader: `varying float vTip; uniform vec3 uSun, uSky;
#include <fog_pars_fragment>
void main() {
  vec3 c = mix(mix(vec3(.82), vec3(.5, .53, .57), step(.12, vTip)), vec3(.06), step(.78, vTip));
  gl_FragColor = vec4(c * (uSun * .6 + uSky) * .31831, 1.);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
  #include <fog_fragment>
}`,
  });
  const mesh = new T.Mesh(g, m);
  mesh.frustumCulled = false;
  return mesh;
}

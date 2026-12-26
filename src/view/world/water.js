// Lakes and sea: small waves that mirror the sky, more so the flatter you look across them.
import * as T from 'three';
import { HERE } from '../../load.js';

// A sea over `land`, which knows how deep it is at each corner, so it can be paler over the shallows
export function seaOver(land, level) {
  const at = land.attributes.position,
    pos = new Float32Array(at.array),
    deep = new Float32Array(at.count), // only for where the picture below doesn't reach
    last = at.count - 241; // the outer ring goes on past the land, into the haze
  for (let i = 0; i < at.count; i++) {
    deep[i] = Math.max(0, level - at.getY(i));
    pos[i * 3 + 1] = 0;
    if (i >= last) (pos[i * 3] *= 1.4), (pos[i * 3 + 2] *= 1.4);
  }
  const g = new T.BufferGeometry();
  g.setAttribute('position', new T.BufferAttribute(pos, 3));
  g.setAttribute('aDeep', new T.BufferAttribute(deep, 1));
  g.setAttribute('uv', land.attributes.uv.clone());
  const corners = land.index.array,
    wet = []; // no need to draw it under dry land
  const near = (i) => deep[corners[i]] || at.getY(corners[i]) < level + 0.6;
  for (let i = 0; i < corners.length; i += 3) if (near(i) || near(i + 1) || near(i + 2)) wet.push(corners[i], corners[i + 1], corners[i + 2]);
  g.setIndex(wet);
  return g;
}

// waves: a tile of wave slopes. sky: { top, low } colours to mirror. shallow: its colour where you can see the bottom.
// above: the picture of the ground, with the sea's depth in its see-through channel (DEPTH in tools/world/ground.py).
export function waterMaterial(waves, light, { deep = '#12384a', shallow, top = '#5f93c4', low = '#cfe2ec', size = 26, above = null } = {}) {
  return new T.ShaderMaterial({
    fog: true,
    defines: shallow ? { SHALLOW: 1 } : {},
    transparent: !!shallow,
    uniforms: {
      ...T.UniformsUtils.clone(T.UniformsLib.fog),
      ...light.uniforms,
      tWaves: { value: waves },
      tAbove: { value: above },
      uDeep: { value: new T.Color(deep) },
      uShallow: { value: new T.Color(shallow) },
      uTop: { value: new T.Color(top) },
      uLow: { value: new T.Color(low) },
      uSize: { value: size },
      uTime: { value: 0 },
    },
    vertexShader: `varying vec3 vAt;
#ifdef SHALLOW
attribute float aDeep; varying float vDeep; varying vec2 vMap;
#endif
#include <fog_pars_vertex>
void main() {
  vec4 w = modelMatrix * vec4(position, 1.); vAt = w.xyz;
#ifdef SHALLOW
  vDeep = aDeep; vMap = uv;
#endif
  vec4 mvPosition = viewMatrix * w; gl_Position = projectionMatrix * mvPosition;
  #include <fog_vertex>
}`,
    fragmentShader: `varying vec3 vAt;
#ifdef SHALLOW
varying float vDeep; varying vec2 vMap; uniform sampler2D tAbove;
${HERE}
#endif
uniform sampler2D tWaves; uniform float uSize, uTime; uniform vec3 uDeep, uShallow, uTop, uLow, uSun, uSky, uBounce, uSunFrom;
#include <fog_pars_fragment>
void main() {
  vec3 look = normalize(vAt - cameraPosition);
  float far = length(vAt - cameraPosition);
  vec2 p = vAt.xz / uSize;
  vec2 w = texture2D(tWaves, p + uTime * vec2(.03, .017)).rg + texture2D(tWaves, p.yx * .37 - uTime * .011).rg - 1.
    + (texture2D(tWaves, p * .043 + uTime * .002).rg - .5) * .7;
  vec3 n = normalize(vec3(w.x, 4. + far * .025, w.y));
  float face = max(0., dot(-look, n)), shine = .03 + .97 * pow(1. - face, 5.);
  vec3 r = reflect(look, n);
  vec3 sky = mix(uLow, uTop, smoothstep(0., .5, abs(r.y))) * (uSky.b * .5);
  vec3 body = uDeep; float clear = 1.;
#ifdef SHALLOW
  float deep = vDeep, a = texture2D(tAbove, vMap).a;
  if (here(tAbove) > 0. && a < .97) deep = a * 10. - 5.5;
  // waves come in as lines that follow the shore, break up, and wash out on the sand
  float lace = texture2D(tWaves, vAt.xz * .11 + uTime * .01).r + texture2D(tWaves, vAt.zx * .031).g * 1.2 - 1.1;
  float lines = smoothstep(.55, 1., sin(deep * 5. + uTime * .6 + lace * 2.6)) * smoothstep(1.9, .5, deep) * smoothstep(-.25, .35, lace);
  float edge = smoothstep(.32, .08, deep + lace * .22);
  float foam = max(lines * .75, edge * .8);
  body = mix(mix(uShallow, uDeep, 1. - exp(-max(deep, 0.) * .24)), vec3(.92), foam);
  shine *= 1. - foam * .8;
  clear = smoothstep(-.02, .1, deep + lace * .1) * mix(.55, 1., max(foam, smoothstep(.05, 1.3, deep)));
#endif
  vec3 c = mix(body * (uSun * .75 + uSky) * .31831, sky, shine);
  c += uSun * pow(max(0., dot(r, uSunFrom)), 180.) * .8;
  gl_FragColor = vec4(c, clear);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
  #include <fog_fragment>
}`,
  });
}

// Lakes and sea: small waves that mirror the sky, more so the flatter you look across them.
import * as T from 'three';

// A sea over `land`, which knows how deep it is at each corner, so it can be paler over the shallows
export function seaOver(land, level) {
  const at = land.attributes.position,
    pos = new Float32Array(at.array),
    deep = new Float32Array(at.count),
    last = at.count - 241; // the outer ring goes on past the land, into the haze
  for (let i = 0; i < at.count; i++) {
    deep[i] = Math.max(0, level - at.getY(i));
    pos[i * 3 + 1] = 0;
    if (i >= last) (pos[i * 3] *= 1.4), (pos[i * 3 + 2] *= 1.4);
  }
  const g = new T.BufferGeometry();
  g.setAttribute('position', new T.BufferAttribute(pos, 3));
  g.setAttribute('aDeep', new T.BufferAttribute(deep, 1));
  const corners = land.index.array,
    wet = []; // no need to draw it under dry land
  for (let i = 0; i < corners.length; i += 3) if (deep[corners[i]] || deep[corners[i + 1]] || deep[corners[i + 2]]) wet.push(corners[i], corners[i + 1], corners[i + 2]);
  g.setIndex(wet);
  return g;
}

// waves: a tile of wave slopes. sky: { top, low } colours to mirror. shallow: its colour where you can see the bottom.
export function waterMaterial(waves, light, { deep = '#12384a', shallow, top = '#5f93c4', low = '#cfe2ec', size = 26 } = {}) {
  return new T.ShaderMaterial({
    fog: true,
    defines: shallow ? { SHALLOW: 1 } : {},
    uniforms: {
      ...T.UniformsUtils.clone(T.UniformsLib.fog),
      ...light.uniforms,
      tWaves: { value: waves },
      uDeep: { value: new T.Color(deep) },
      uShallow: { value: new T.Color(shallow) },
      uTop: { value: new T.Color(top) },
      uLow: { value: new T.Color(low) },
      uSize: { value: size },
      uTime: { value: 0 },
    },
    vertexShader: `varying vec3 vAt;
#ifdef SHALLOW
attribute float aDeep; varying float vDeep;
#endif
#include <fog_pars_vertex>
void main() {
  vec4 w = modelMatrix * vec4(position, 1.); vAt = w.xyz;
#ifdef SHALLOW
  vDeep = aDeep;
#endif
  vec4 mvPosition = viewMatrix * w; gl_Position = projectionMatrix * mvPosition;
  #include <fog_vertex>
}`,
    fragmentShader: `varying vec3 vAt;
#ifdef SHALLOW
varying float vDeep;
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
  vec3 body = uDeep;
#ifdef SHALLOW
  float foam = smoothstep(.3, .05, vDeep + w.x * .7);
  body = mix(mix(uShallow, uDeep, 1. - exp(-vDeep * .28)), vec3(.8), foam * .55);
#endif
  vec3 c = mix(body * (uSun * .75 + uSky) * .31831, sky, shine);
  c += uSun * pow(max(0., dot(r, uSunFrom)), 180.) * .8;
  gl_FragColor = vec4(c, 1.);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
  #include <fog_fragment>
}`,
  });
}

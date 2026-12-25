// Lakes and sea: small waves that mirror the sky, more so the flatter you look across them.
import * as T from 'three';

// waves: a tile of wave slopes. sky: { top, low } colours to mirror.
export function waterMaterial(waves, light, { deep = '#12384a', top = '#5f93c4', low = '#cfe2ec', size = 26 } = {}) {
  return new T.ShaderMaterial({
    fog: true,
    uniforms: {
      ...T.UniformsUtils.clone(T.UniformsLib.fog),
      ...light.uniforms,
      tWaves: { value: waves },
      uDeep: { value: new T.Color(deep) },
      uTop: { value: new T.Color(top) },
      uLow: { value: new T.Color(low) },
      uSize: { value: size },
      uTime: { value: 0 },
    },
    vertexShader: `varying vec3 vAt;
#include <fog_pars_vertex>
void main() {
  vec4 w = modelMatrix * vec4(position, 1.); vAt = w.xyz;
  vec4 mvPosition = viewMatrix * w; gl_Position = projectionMatrix * mvPosition;
  #include <fog_vertex>
}`,
    fragmentShader: `varying vec3 vAt;
uniform sampler2D tWaves; uniform float uSize, uTime; uniform vec3 uDeep, uTop, uLow, uSun, uSky, uBounce, uSunFrom;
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
  vec3 c = mix(uDeep * (uSun * .75 + uSky) * .31831, sky, shine);
  c += uSun * pow(max(0., dot(r, uSunFrom)), 180.) * .8;
  gl_FragColor = vec4(c, 1.);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
  #include <fog_fragment>
}`,
  });
}

// The sky: a photo wrapped around the world, turned so its sun is where the game's sun is. Before the photo arrives,
// and close to the horizon, it's plain colours that meet the haze on the hills.
import * as T from 'three';

export function makeSky() {
  const u = {
      tSky: { value: null },
      uReady: { value: 0 },
      uTop: { value: new T.Color() },
      uLow: { value: new T.Color() },
      uHaze: { value: 0.1 }, // how high the haze reaches
      uTint: { value: new T.Color('#fff') }, // over the photo
      uFlash: { value: new T.Vector4() }, // lightning: which way, and how bright
    },
    m = new T.ShaderMaterial({
      side: T.BackSide,
      depthWrite: false,
      fog: false,
      uniforms: u,
      vertexShader: `varying vec3 vWay;
void main() { vWay = position; gl_Position = projectionMatrix * mat4(mat3(modelViewMatrix)) * vec4(position, 1.); gl_Position.z = gl_Position.w; }`,
      fragmentShader: `varying vec3 vWay;
uniform sampler2D tSky; uniform float uReady, uHaze; uniform vec3 uTop, uLow, uTint; uniform vec4 uFlash;
void main() {
  vec3 w = normalize(vWay);
  float up = max(0., w.y), high = asin(up) / 1.5708;
  vec3 c = mix(uLow, uTop, smoothstep(0., .55, up));
  // the picture's rows: see skies() in tools/world/pack.py. Reading a fixed level hides the seam where it wraps.
  if (uReady > 0.) c = mix(c, textureLod(tSky, vec2(atan(w.z, w.x) / 6.28319 + 1., 1. - pow(high, .66667)), 0.).rgb * uTint, uReady);
  c = mix(uLow, c, smoothstep(0., uHaze, up));
  if (uFlash.w > 0.) c += c * vec3(.9, 1., 1.25) * uFlash.w * (.25 + 2.2 * pow(max(0., dot(w, uFlash.xyz)), 14.));
  gl_FragColor = vec4(c, 1.);
  #include <colorspace_fragment>
  gl_FragColor.rgb += (fract(sin(dot(gl_FragCoord.xy, vec2(12.9898, 78.233))) * 43758.5453) - .5) / 200.; // no bands
}`,
    }),
    dome = new T.Mesh(new T.SphereGeometry(100, 32, 16), m);
  dome.frustumCulled = false;
  dome.renderOrder = 5; // after everything solid, so only the sky you can see is worked out
  return {
    dome,
    set(top, low, haze = 0.1, tint = '#fff') {
      u.uTop.value.set(top);
      u.uLow.value.set(low);
      u.uHaze.value = haze;
      u.uTint.value.set(tint);
    },
    // Lightning that way, from 0 to 1
    flash(way, bright) {
      u.uFlash.value.set(way.x, way.y, way.z, bright);
    },
    // A picture that has arrived, or null for plain colours
    photo(t) {
      u.tSky.value = t;
      u.uReady.value = t ? 1 : 0;
    },
  };
}

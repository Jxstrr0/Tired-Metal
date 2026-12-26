// The sky: a photo wrapped around the world, turned so its sun is where the game's sun is. Before the photo arrives,
// and close to the horizon, it's plain colours that meet the haze on the hills.
import * as T from 'three';

// Billows for close up, made once: which way to push a cloud's edge (red and green) and how light it is there (blue).
// Heaps of round lumps, like the top of a cloud, that repeat without a seam.
let billows;
function fine() {
  if (billows) return billows;
  const N = 128,
    high = new Float32Array(N * N);
  let s = 3;
  const rnd = () => (s = (s * 16807) % 2147483647) / 2147483647;
  for (const [many, size, k] of [[26, 26, 1], [90, 13, 0.55], [340, 6.5, 0.3]])
    for (let i = 0; i < many; i++) {
      const x = rnd() * N,
        y = rnd() * N,
        r = size * (0.6 + 0.6 * rnd());
      for (let b = Math.ceil(y - r); b < y + r; b++)
        for (let a = Math.ceil(x - r); a < x + r; a++) {
          const lump = Math.sqrt(Math.max(0, 1 - ((a - x) ** 2 + (b - y) ** 2) / r ** 2)) * k,
            o = ((b + N) % N) * N + ((a + N) % N);
          high[o] = Math.max(high[o], lump * 0.6 + high[o] * 0.55);
        }
    }
  const at = (x, y) => high[((y + N) % N) * N + ((x + N) % N)],
    middle = high.reduce((a, b) => a + b) / high.length,
    px = new Uint8Array(N * N * 4),
    byte = (v) => Math.max(0, Math.min(255, Math.round(127.5 + v * 127.5)));
  for (let y = 0; y < N; y++)
    for (let x = 0; x < N; x++)
      px.set([byte((at(x + 2, y) - at(x - 2, y)) * 1.1), byte((at(x, y + 2) - at(x, y - 2)) * 1.1), byte((at(x, y) - middle) * 1.1), 255], (y * N + x) * 4);
  billows = new T.DataTexture(px, N, N);
  billows.wrapS = billows.wrapT = T.RepeatWrapping;
  billows.minFilter = billows.magFilter = T.LinearFilter;
  billows.needsUpdate = true;
  return billows;
}

export function makeSky() {
  const u = {
      tSky: { value: null },
      tFine: { value: fine() },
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
uniform sampler2D tSky, tFine; uniform float uReady, uHaze; uniform vec3 uTop, uLow, uTint; uniform vec4 uFlash;
void main() {
  vec3 w = normalize(vWay);
  float up = max(0., w.y), high = asin(up) / 1.5708;
  vec3 c = mix(uLow, uTop, smoothstep(0., .55, up));
  // the picture's rows: see skies() in tools/world/pack.py. Reading a fixed level hides the seam where it wraps.
  if (uReady > 0.) {
    vec2 at = vec2(atan(w.z, w.x) / 6.28319 + 1., high);
    // The photo is too small to fill a phone, so its clouds come out soft. Fine billows push its edges about and shade it.
    vec2 q = at * vec2(24., 6.);
    vec3 f = textureLod(tFine, q, 0.).rgb - .5, g = textureLod(tFine, q * 3.7 + .3, 0.).rgb - .5;
    at += (f.xy * vec2(.0075, .030) + g.xy * vec2(.0032, .0125)) * smoothstep(1., .75, high);
    c = textureLod(tSky, vec2(at.x, 1. - pow(max(at.y, 0.), .66667)), 0.).rgb;
    float cloud = smoothstep(.12, .55, min(c.r, c.g) / max(c.b, .01) - .35) * smoothstep(.25, .6, c.g);
    c *= 1. + cloud * (f.z * .42 + g.z * .34);
    c *= uTint;
  }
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

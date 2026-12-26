// The light for the whole game: sun, sky light, fog, tone mapping and what shiny things reflect.
// Every scene gets it from here, so a plane looks like the same plane on the strip, on the map and in the hangar.
import * as T from 'three';

// Where the sun is, from whatever it's shining on. The same everywhere outdoors: shadows are baked into the ground for it.
export const SUN_FROM = new T.Vector3(-40, 70, 45);

// Colours are what you see; sun and sky are how strong. bounce: light coming back up off the ground.
// reflect: how much of the surroundings shows in paint and metal.
const DAY = {
  sun: ['#ffecd0', 3.4],
  sky: ['#dce8f8', 1.6],
  bounce: '#75785a',
  fog: '#cfe2ec',
  reflect: 0.75,
};
const LIGHTS = {
  day: DAY,
  storm: { ...DAY, sun: ['#dfe6ee', 0.55], sky: ['#bccbdb', 1.15], bounce: '#4d5452', fog: '#6f7c87', reflect: 0.7 },
};

// Tone mapping keeps colours true and only softens the brightest highlights, so white paint in the sun still has a shape.
let renderer; // the game's own, which also draws what shiny things mirror
export function setUpRenderer(it) {
  renderer = it;
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = T.PCFSoftShadowMap;
  renderer.toneMapping = T.NeutralToneMapping;
  renderer.toneMappingExposure = 1;
}

// Daylight for a scene: { sun, set(name, ground), aim(point, half) }. own: true if its planes should mirror the place they're
// at (light.around). Without it they mirror a plain bit of country, which every such scene shares.
export function daylight(scene, { shadows = 1024, own = false } = {}) {
  const hemi = new T.HemisphereLight(),
    sun = new T.DirectionalLight();
  sun.castShadow = true;
  sun.shadow.mapSize.set(shadows, shadows);
  sun.shadow.bias = -0.0006;
  sun.shadow.normalBias = 0.05;
  sun.position.copy(SUN_FROM);
  scene.fog = new T.Fog('#fff', 350, 2300);
  const around = own ? surroundings(512) : anywhere();
  scene.environment = around.picture;
  scene.add(hemi, sun, sun.target);
  // The same light for materials with their own shaders
  const uniforms = {
    uSun: { value: new T.Color() },
    uSky: { value: new T.Color() },
    uBounce: { value: new T.Color() },
    uSunFrom: { value: SUN_FROM.clone().normalize() },
  };
  let calm = 1; // how bright the sky is between flashes
  const light = {
    sun,
    uniforms,
    around,
    // A name from LIGHTS. `own` is anything this place does differently, such as { bounce: '#dfe8ee' } on snow.
    set(name, own = {}) {
      const l = { ...LIGHTS[name], ...own };
      sun.color.set(l.sun[0]);
      sun.intensity = l.sun[1];
      hemi.color.set(l.sky[0]);
      hemi.intensity = calm = l.sky[1];
      hemi.groundColor.set(l.bounce);
      uniforms.uSun.value.copy(sun.color).multiplyScalar(sun.intensity);
      uniforms.uSky.value.copy(hemi.color).multiplyScalar(hemi.intensity);
      uniforms.uBounce.value.copy(hemi.groundColor).multiplyScalar(hemi.intensity);
      scene.fog.color.set(l.fog);
      scene.environmentIntensity = l.reflect;
    },
    // Lightning lights everything from above for a moment. 0 when it's over.
    flash(bright) {
      hemi.intensity = calm * (1 + 1.5 * bright);
      uniforms.uSky.value.copy(hemi.color).multiplyScalar(hemi.intensity);
    },
    // Follow something. Shadows are only drawn in a square around it, `half` metres each way.
    aim(point, half) {
      sun.position.copy(point).add(SUN_FROM);
      sun.target.position.copy(point);
      const c = sun.shadow.camera;
      if (!half || Math.abs(c.right - half) < 0.5) return;
      Object.assign(c, { left: -half, right: half, top: half, bottom: -half, near: 1, far: 400 });
      c.updateProjectionMatrix();
    },
  };
  light.set('day');
  return light;
}

// The hangar: warm lamps overhead, and the last of the day coming in through the doors behind the plane. The walls have their
// light baked in, so this is for the plane. The torch is the player's, so it's made in view/hangar.js.
export function lamplight(scene, size, bright = 1) {
  const lamp = new T.DirectionalLight('#ffd2a0', 2.5 * bright),
    dusk = new T.DirectionalLight('#8fb4ea', 1.5 * bright);
  lamp.position.set(size * 0.7, size * 1.5, size * 0.75);
  dusk.position.set(-size, size * 0.35, -size * 0.15);
  lamp.castShadow = true;
  lamp.shadow.mapSize.set(1024, 1024);
  lamp.shadow.bias = -0.0006;
  lamp.shadow.normalBias = 0.05;
  lamp.shadow.radius = 5;
  Object.assign(lamp.shadow.camera, { left: -size * 0.75, right: size * 0.75, top: size * 0.75, bottom: -size * 0.75, near: 1, far: size * 4 });
  scene.add(new T.HemisphereLight('#cfc3b4', '#6b5a48', 0.25 + 0.75 * bright), lamp, dusk);
  scene.environment = anywhere().picture; // until reflect() brings something better
  scene.environmentIntensity = 0.3 * bright;
  return {
    // Something better to mirror, once it's here
    reflect(picture) {
      picture.mapping = T.EquirectangularReflectionMapping;
      scene.environment = picture;
      scene.environmentIntensity = 0.5 + 2.2 * bright;
    },
    dispose: () => lamp.dispose(),
  };
}

// ---- what the shiny parts mirror ----
// Everything around the plane, drawn into one small picture: this place's sky, trees along the horizon, the ground and the
// strip. three.js blurs copies of it for rougher paint. It's only drawn again when the place or its weather changes.
const LAND = { top: '#4a86bf', low: '#cfdfe8', ground: '#5d6638', strip: '#6b655a', far: '#2a3626' };
let plain;
const anywhere = () => (plain ??= surroundings(256));
function surroundings(wide) {
  const film = new T.WebGLRenderTarget(wide, wide / 2, { type: T.HalfFloatType, depthBuffer: false, wrapS: T.RepeatWrapping });
  film.texture.mapping = T.EquirectangularReflectionMapping;
  const u = { tSky: { value: null }, uReady: { value: 0 }, uBright: { value: 1 } };
  for (const k in LAND) u[k] = { value: new T.Color(LAND[k]) };
  const wall = new T.Mesh(
      new T.PlaneGeometry(2, 2),
      new T.ShaderMaterial({ uniforms: u, vertexShader: 'varying vec2 vAt; void main() { vAt = uv; gl_Position = vec4(position.xy, 0., 1.); }', fragmentShader: AROUND, depthTest: false }),
    ),
    scene = new T.Scene(),
    eye = new T.Camera();
  wall.frustumCulled = false;
  scene.add(wall);
  const draw = () => {
    if (!renderer) return;
    const before = renderer.getRenderTarget();
    renderer.setRenderTarget(film);
    renderer.render(scene, eye);
    renderer.setRenderTarget(before);
    film.texture.needsPMREMUpdate = true;
  };
  draw();
  return {
    picture: film.texture,
    // The colours of a place, any of LAND, and how brightly the sun lights them
    set(colours, bright = 1) {
      for (const k in LAND) u[k].value.set(colours[k] || LAND[k]);
      u.uBright.value = bright;
      draw();
    },
    // The sky's own photo, once it's here. null for plain colours
    photo(t) {
      u.tSky.value = t;
      u.uReady.value = t ? 1 : 0;
      draw();
    },
  };
}
const AROUND = `varying vec2 vAt;
uniform sampler2D tSky; uniform float uReady, uBright; uniform vec3 top, low, ground, strip, far;
void main() {
  float az = (vAt.x - .5) * 6.28319, el = (vAt.y - .5) * 3.14159, up = sin(el);
  vec3 w = vec3(cos(az) * cos(el), up, sin(az) * cos(el)), c;
  float trees = .05 + .012 * sin(az * 5.) + .01 * sin(az * 17. + 1.) + .006 * sin(az * 61.);
  if (el > 0.) {
    c = mix(low, top, smoothstep(0., .55, up));
    // the same sums as the sky itself (world/sky.js)
    if (uReady > 0.) c = textureLod(tSky, vec2(az / 6.28319 + 1., 1. - pow(el / 1.5708, .66667)), 0.).rgb;
    c = mix(low, c, smoothstep(0., .16, up));
    c *= 1. + 1.1 * smoothstep(.55, 1., dot(c, vec3(.3, .5, .2))); // a photo can't be as bright as a real cloud
    c = mix(far * uBright, c, smoothstep(trees - .008, trees + .008, el));
  } else {
    vec2 at = w.xz / max(.01, -up) * 3.; // where you'd be looking, from 3 m up
    c = mix(ground, strip, 1. - smoothstep(13., 17., abs(at.y))) * uBright * (1. - .35 * exp(-dot(at, at) / 60.)); // in its own shade below
    c = mix(c, mix(far, ground, .5) * uBright, smoothstep(-.12, 0., up));
  }
  gl_FragColor = vec4(c, 1.);
}`;

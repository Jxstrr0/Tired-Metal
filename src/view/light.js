// The light for the whole game: sun, sky light, fog, tone mapping and what shiny things reflect.
// Every scene gets it from here, so a plane looks like the same plane on the strip, on the map and in the hangar.
import * as T from 'three';

// Where the sun is, from whatever it's shining on. The same everywhere outdoors: shadows are baked into the ground for it.
export const SUN_FROM = new T.Vector3(-40, 70, 45);

// Colours are what you see; sun and sky are how strong. bounce: light coming back up off the ground.
// reflect: how much of the surroundings shows in paint and metal.
const DAY = {
  sun: ['#ffeed6', 3.3],
  sky: ['#d3e6ff', 1.55],
  bounce: '#75785a',
  fog: '#cfe2ec',
  reflect: 0.55,
};
const LIGHTS = {
  day: DAY,
  storm: { ...DAY, sun: ['#dfe6ee', 0.55], sky: ['#bccbdb', 1.15], bounce: '#4d5452', fog: '#6f7c87', reflect: 0.45 },
};

// Tone mapping keeps colours true and only softens the brightest highlights, so white paint in the sun still has a shape.
export function setUpRenderer(renderer) {
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = T.PCFSoftShadowMap;
  renderer.toneMapping = T.NeutralToneMapping;
  renderer.toneMappingExposure = 1;
}

// Daylight for a scene: { sun, set(name, ground), aim(point, half) }
export function daylight(scene, { shadows = 1024 } = {}) {
  const hemi = new T.HemisphereLight(),
    sun = new T.DirectionalLight();
  sun.castShadow = true;
  sun.shadow.mapSize.set(shadows, shadows);
  sun.shadow.bias = -0.0006;
  sun.shadow.normalBias = 0.05;
  sun.position.copy(SUN_FROM);
  scene.fog = new T.Fog('#fff', 350, 2300);
  scene.environment = reflections();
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
  scene.environment = reflections();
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

// ---- what the shiny parts reflect: a small made-up sky ----
let sky;
function reflections() {
  if (sky) return sky;
  const W = 256,
    H = 128,
    px = new Uint16Array(W * H * 4),
    h = T.DataUtils.toHalfFloat;
  const mix = (a, b, t) => a.map((v, i) => v + (b[i] - v) * t);
  for (let y = 0; y < H; y++)
    for (let x = 0; x < W; x++) {
      const el = ((y + 0.5) / H) * 2 - 1,
        az = (x / W) * Math.PI * 2; // -1 straight down, 1 straight up
      const hills = 0.035 + 0.02 * Math.sin(az * 5) + 0.012 * Math.sin(az * 13 + 1);
      let c =
        el > hills
          ? mix([0.92, 0.98, 1.04], [0.13, 0.33, 0.72], Math.min(1, (el - hills) * 1.5) ** 0.6)
          : el > 0
            ? [0.1, 0.17, 0.13]
            : mix([0.26, 0.29, 0.15], [0.17, 0.16, 0.1], Math.min(1, -el * 1.4));
      const cloud = Math.sin(az * 4 + 2) * Math.sin(az * 7 + el * 9) * Math.max(0, 1 - Math.abs(el - 0.33) * 6);
      if (cloud > 0.15) c = mix(c, [1.25, 1.25, 1.25], Math.min(1, (cloud - 0.15) * 2.4));
      const sun = Math.exp(-((az - 3.9) ** 2 * 9 + (el - 0.62) ** 2 * 40)); // broad, so highlights stay soft
      c = c.map((v, i) => v + sun * [5, 4.4, 3.4][i]);
      const o = (y * W + x) * 4;
      px[o] = h(c[0]);
      px[o + 1] = h(c[1]);
      px[o + 2] = h(c[2]);
      px[o + 3] = h(1);
    }
  sky = new T.DataTexture(px, W, H, T.RGBAFormat, T.HalfFloatType);
  sky.mapping = T.EquirectangularReflectionMapping;
  sky.colorSpace = T.LinearSRGBColorSpace;
  sky.minFilter = sky.magFilter = T.LinearFilter;
  sky.wrapS = T.RepeatWrapping;
  sky.needsUpdate = true;
  return sky;
}

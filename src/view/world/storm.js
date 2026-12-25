// What fills the air in a storm: rain, snow or dust streaming past, scraps of low cloud, and lightning.
// It all moves with the camera, so three draws cover the whole sky.
import * as T from 'three';

// What a place's storms are like (`storm` in its look; rain if it doesn't say).
//   fall: how fast it falls and blows, metres a second   long: seconds of movement each streak shows   wide: metres
//   sky, fog: colours up high and in the distance   tint: over the sky's photo   far: where things start to fade and are gone
export const STORMS = {
  rain: { fall: [6, -11, 4], long: 0.02, wide: 0.014, colour: '#c9d8e4', thick: 0.5, sky: '#39434f', fog: '#6f7c87', tint: '#c3ccd6', far: [60, 1250], light: {} },
  snow: {
    fall: [12, -2.5, 7],
    long: 0.009,
    wide: 0.024,
    colour: '#ffffff',
    thick: 0.8,
    sky: '#6a7682',
    fog: '#a3afb9',
    tint: '#ffffff',
    far: [30, 820],
    light: { sky: ['#d3dfea', 1.5], bounce: '#8e989f', fog: '#a3afb9' },
  },
  dust: {
    fall: [22, -0.5, 9],
    long: 0.007,
    wide: 0.014,
    colour: '#f0c890',
    thick: 0.5,
    sky: '#6d5238',
    fog: '#a9845a',
    tint: '#e8b57c',
    far: [30, 900],
    light: { sun: ['#ffd29a', 1.2], sky: ['#e8c79c', 1.25], bounce: '#7a5a3a', fog: '#a9845a' },
  },
};

const DROPS = 3600,
  BOX = 64, // metres each way that the drops fill
  CLOUDS = 26,
  WIDE = 560; // metres each way for the clouds

export function makeStorm() {
  const group = new T.Group(),
    u = {
      uGone: { value: new T.Vector3() }, // how far the rain has fallen since it started
      uStreak: { value: new T.Vector3(0, -1, 0) }, // which way it seems to go, and how far while you look
      uColour: { value: new T.Color() },
      uCloud: { value: new T.Color() },
      uWide: { value: 0.01 },
      uThick: { value: 0.5 },
      uFlash: { value: 0 },
    };
  let kind = STORMS.rain,
    glow = 0, // how much of the last flash is left
    spark = 0; // seconds since it
  const last = new T.Vector3(),
    speed = new T.Vector3(),
    fall = new T.Vector3(),
    now = new T.Vector3();
  let seen = false;

  const many = (n, corners) => {
    const g = new T.InstancedBufferGeometry(),
      seeds = new Float32Array(n * 4).map((_, i) => (Math.sin(i * 127.1 + 3) * 43758.5453) % 1).map(Math.abs);
    g.setAttribute('position', new T.Float32BufferAttribute(corners, 3));
    g.setAttribute('aSeed', new T.InstancedBufferAttribute(seeds, 4));
    g.setIndex([0, 1, 2, 0, 2, 3]);
    return g;
  };
  const add = (geometry, order, options) => {
    const m = new T.Mesh(geometry, new T.ShaderMaterial({ uniforms: u, transparent: true, depthWrite: false, side: T.DoubleSide, ...options }));
    m.frustumCulled = false;
    m.renderOrder = order;
    group.add(m);
    return m;
  };
  const FOOT = `
  #include <tonemapping_fragment>
  #include <colorspace_fragment>`;

  // clouds first, then what falls in front of them
  add(many(CLOUDS, [-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0]), 6, {
    uniforms: { ...u, tPuff: { value: puffs() } },
    vertexShader: `attribute vec4 aSeed; varying vec2 vUv; varying float vThere;
uniform vec3 uGone;
void main() {
  vec3 box = vec3(${WIDE}., 130., ${WIDE}.);
  vec3 at = mod(aSeed.xyz * box + uGone * vec3(1., 0., 1.) - vec3(cameraPosition.x, 0., cameraPosition.z), box) - box * vec3(.5, 0., .5);
  at += vec3(cameraPosition.x, 80., cameraPosition.z);
  float far = distance(at, cameraPosition);
  // never between you and the plane, and gone before they'd pop
  vThere = smoothstep(45., 110., far) * (1. - smoothstep(200., 280., far));
  vec4 p = viewMatrix * vec4(at, 1.);
  p.xy += position.xy * vec2(80., 26.) * (.5 + aSeed.w * .8);
  vUv = position.xy * vec2(aSeed.w > .5 ? .5 : -.5, -.5) + .5;
  gl_Position = projectionMatrix * p;
}`,
    fragmentShader: `varying vec2 vUv; varying float vThere; uniform sampler2D tPuff; uniform vec3 uCloud; uniform float uFlash;
void main() {
  vec2 c = texture2D(tPuff, vUv).ra;
  gl_FragColor = vec4(uCloud * (.72 + .5 * c.x) * (1. + uFlash * 1.2), c.y * vThere * .8);${FOOT}
}`,
  });
  const drops = add(many(DROPS, [0, -1, 0, 1, -1, 0, 1, 1, 0, 0, 1, 0]), 7, {
    vertexShader: `attribute vec4 aSeed; varying float vThere; varying vec2 vAt;
uniform vec3 uGone, uStreak; uniform float uWide;
void main() {
  vec3 at = mod(aSeed.xyz * ${BOX}. + uGone - cameraPosition, ${BOX}.) - ${BOX / 2}. + cameraPosition;
  vec3 to = at - cameraPosition;
  float far = length(to);
  // at least about a pixel wide, and fainter instead of thinner
  float wide = max(uWide, far * .0014);
  at += uStreak * position.x * (.6 + aSeed.w * .8) + normalize(cross(uStreak, to)) * position.y * wide;
  vThere = smoothstep(2.5, 7., far) * (1. - smoothstep(${BOX * 0.32}, ${BOX / 2}., far)) * min(1., uWide / wide + .35);
  vAt = position.xy;
  gl_Position = projectionMatrix * viewMatrix * vec4(at, 1.);
}`,
    fragmentShader: `varying float vThere; varying vec2 vAt; uniform vec3 uColour; uniform float uThick, uFlash;
void main() {
  float a = smoothstep(0., .3, vAt.x) * smoothstep(1., .7, vAt.x) * (1. - vAt.y * vAt.y);
  gl_FragColor = vec4(uColour * (1. + uFlash), a * uThick * vThere);${FOOT}
}`,
  });
  const bolt = add(new T.BufferGeometry(), 6, {
    blending: T.AdditiveBlending,
    vertexShader: `attribute float aSide; varying float vSide; void main() { vSide = aSide; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }`,
    fragmentShader: `varying float vSide; uniform float uFlash;
void main() {
  float d = abs(vSide), core = smoothstep(.22, .08, d);
  gl_FragColor = vec4(mix(vec3(.5, .62, 1.), vec3(1.), core), (core + .28 * (1. - d) * (1. - d)) * min(1., uFlash * 1.6));
}`,
  });
  bolt.geometry = forked();
  bolt.visible = false;
  group.visible = false;

  return {
    group,
    glow: () => glow,
    // One of STORMS, or null when it clears up
    set(name) {
      group.visible = !!name;
      if (!name) return void ((glow = 0), (u.uFlash.value = 0), (bolt.visible = false));
      kind = STORMS[name];
      seen = false;
      fall.set(...kind.fall);
      u.uColour.value.set(kind.colour);
      u.uCloud.value.set(kind.fog).lerp(new T.Color('#fff'), 0.16);
      u.uWide.value = kind.wide;
      u.uThick.value = kind.thick;
      drops.geometry.instanceCount = DROPS;
    },
    // Lightning, somewhere the camera is looking. Returns which way it is.
    strike(camera) {
      const way = camera.getWorldDirection(new T.Vector3()).setY(0).normalize(),
        off = (Math.random() < 0.5 ? -1 : 1) * (0.06 + Math.random() * 0.14);
      way.applyAxisAngle(new T.Vector3(0, 1, 0), off);
      bolt.position.copy(camera.position).addScaledVector(way, 900).setY(0);
      bolt.rotation.y = Math.atan2(-way.x, -way.z);
      bolt.scale.x = Math.random() < 0.5 ? -1 : 1;
      bolt.visible = true;
      glow = 1;
      spark = 0;
      return way;
    },
    tick(dt, eye) {
      if (!group.visible || dt <= 0) return;
      // The rain streaks the way it moves past you, and you may be doing 300 km/h
      now.copy(eye).sub(last).divideScalar(dt);
      if (seen && now.length() < 260) speed.lerp(now, Math.min(1, dt * 6));
      last.copy(eye);
      seen = true;
      u.uGone.value.addScaledVector(fall, dt);
      u.uStreak.value.copy(fall).sub(speed).multiplyScalar(kind.long);
      if (glow) {
        spark += dt;
        glow = spark > 0.75 ? 0 : (1 - spark / 0.75) ** 2 * (spark > 0.09 && spark < 0.15 ? 0.25 : 1); // it flickers once
        if (spark > 0.32) bolt.visible = false;
      }
      u.uFlash.value = glow;
    },
  };
}

// A forked line from the clouds to the ground, facing z, 420 m tall
function forked() {
  const at = [],
    side = [],
    index = [];
  let n = 5;
  const chance = () => (n = (n * 16807) % 2147483647) / 2147483647;
  // [x, from, to, half its width, which way it leans]. A fork waits its turn, so its corners don't join up with another's.
  const lines = [[0, 420, 0, 6, 0]];
  for (const [x0, top, end, thick, lean] of lines)
    for (let x = x0, y = top, wide = thick; y > end; ) {
      const i = at.length / 3;
      at.push(x - wide, y, 0, x + wide, y, 0);
      side.push(-1, 1);
      if (y < top) index.push(i - 2, i - 1, i, i - 1, i + 1, i);
      if (wide > 4 && chance() < 0.24) lines.push([x, y, y - 60 - chance() * 90, wide * 0.45, chance() < 0.5 ? -14 : 14]);
      y -= 9 + chance() * 15;
      x += lean + (chance() - 0.5) * 26;
      wide *= 0.985;
    }
  const g = new T.BufferGeometry();
  g.setAttribute('position', new T.Float32BufferAttribute(at, 3));
  g.setAttribute('aSide', new T.Float32BufferAttribute(side, 1));
  g.setIndex(index);
  return g;
}

// A ragged scrap of cloud: how light it is, and how thick
function puffs() {
  const W = 128,
    H = 64,
    px = new Uint8Array(W * H * 4),
    wave = (x, y, s) => Math.sin(x * 3.1 * s + 1.7 * Math.sin(y * 4.3 * s + s)) * Math.cos(y * 2.7 * s + 1.3 * Math.sin(x * 3.7 * s + 2 * s));
  for (let j = 0; j < H; j++)
    for (let i = 0; i < W; i++) {
      const x = (i / (W - 1)) * 2 - 1,
        y = (j / (H - 1)) * 2 - 1,
        bumpy = 0.5 * wave(x, y, 1.3) + 0.3 * wave(x + 3, y, 2.9) + 0.2 * wave(x, y + 5, 6.1),
        round = 1 - Math.hypot(x, y),
        o = (j * W + i) * 4;
      px[o] = px[o + 1] = px[o + 2] = 255 * Math.min(1, Math.max(0, 0.5 - y * 0.35 + bumpy * 0.4));
      px[o + 3] = 255 * Math.min(1, Math.max(0, round * 1.5 + bumpy * 0.55 * Math.min(1, round * 4))) ** 1.3;
    }
  const t = new T.DataTexture(px, W, H);
  t.minFilter = t.magFilter = T.LinearFilter;
  t.needsUpdate = true;
  return t;
}

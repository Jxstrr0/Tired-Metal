// The lights on a plane, as you see them from outside: a small glow round each lamp. All of them are one thing to draw.
import * as T from 'three';

const MOST = 8;

export function makeGlints() {
  const g = new T.BufferGeometry(),
    list = (n) => new T.BufferAttribute(new Float32Array(MOST * n), n).setUsage(T.DynamicDrawUsage);
  g.setAttribute('position', list(3));
  g.setAttribute('aInk', list(3));
  g.setAttribute('aWide', list(1));
  const u = { uTall: { value: 800 } }, // the picture's height in pixels
    lights = new T.Points(
      g,
      new T.ShaderMaterial({
        uniforms: u,
        transparent: true,
        depthWrite: false,
        blending: T.AdditiveBlending,
        vertexShader: `attribute vec3 aInk; attribute float aWide; varying vec3 vInk; uniform float uTall;
void main() {
  vInk = aInk;
  vec4 p = viewMatrix * vec4(position, 1.);
  p.xyz *= 1. - min(.5, .9 / -p.z); // a little nearer you than the lamp, so the wing doesn't cut the glow in half
  gl_Position = projectionMatrix * p;
  gl_PointSize = clamp(aWide * uTall * projectionMatrix[1][1] * .5 / gl_Position.w, 3., 160.);
}`,
        fragmentShader: `varying vec3 vInk;
void main() {
  float r = length(gl_PointCoord * 2. - 1.), soft = max(0., 1. - r);
  float core = smoothstep(.2, .06, r);
  gl_FragColor = vec4(vInk * soft * soft * soft + vec3(core) * max(vInk.r, max(vInk.g, vInk.b)), 1.);
}`,
      }),
    );
  lights.frustumCulled = false;
  lights.renderOrder = 8;
  lights.visible = false;
  let n = 0;
  const c = new T.Color();
  return {
    lights,
    start: () => (n = 0),
    // p: where. bright: 0 to 1. wide: metres
    add(p, colour, bright, wide) {
      if (n >= MOST || bright <= 0) return;
      const { position, aInk, aWide } = g.attributes;
      c.set(colour).multiplyScalar(bright);
      position.setXYZ(n, p.x, p.y, p.z);
      aInk.setXYZ(n, c.r, c.g, c.b);
      aWide.setX(n++, wide);
    },
    show(tall) {
      u.uTall.value = tall;
      lights.visible = n > 0;
      g.setDrawRange(0, n);
      for (const name of ['position', 'aInk', 'aWide']) g.attributes[name].needsUpdate = true;
    },
  };
}

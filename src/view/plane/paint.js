// The plane's paint. Livery, windows, panel lines, rivets and dirt are all worked out by the
// graphics chip, straight from where each point sits on the plane, so it stays sharp however
// close you look and dragging a slider costs no memory. Only the marks of age come from pictures.
import * as T from 'three';
import { picture } from '../../load.js';
import { INKS } from './models.js';

// ---- the airline's name, drawn once and shared by every plane ----
let titles, titlesText;
export function lettering(name, reg) {
  if (titles && titlesText === name + reg) return titles;
  const c = document.createElement('canvas'),
    g = c.getContext('2d');
  c.width = 1024;
  c.height = 128;
  g.fillStyle = '#000';
  g.fillRect(0, 0, 1024, 128);
  g.fillStyle = '#fff';
  g.textBaseline = 'middle';
  const fit = (text, font, x, w, spacing) => {
    g.font = font;
    g.letterSpacing = spacing;
    const m = g.measureText(text).width;
    g.save();
    g.translate(x + w / 2, 68);
    g.scale(Math.min(1, w / m), 1);
    g.textAlign = 'center';
    g.fillText(text, 0, 0);
    g.restore();
  };
  fit(name, '700 italic 104px "Helvetica Neue", Arial, sans-serif', 8, 740, '4px');
  fit(reg, '700 84px "Helvetica Neue", Arial, sans-serif', 776, 240, '2px');
  if (titles) titles.dispose();
  titles = new T.CanvasTexture(c);
  titles.anisotropy = 4;
  titlesText = name + reg;
  return titles;
}

const COMMON = /* glsl */ `
varying vec3 vP; varying vec3 vN; varying vec2 vU; varying float vOpen;
uniform float uTired, uSkin, uR, uL, uSeed;
uniform vec3 uC0, uC1, uC2, uBase;
uniform sampler2D uWear, uDents;
uniform float uWet, uTime;
const float PAINT = .68; // even white paint soaks up about a third of the light, which leaves room for shape and shine
float pRough, pMetal, pHeight, pOpen;
float hash(vec2 p){ p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }
float noise(vec2 p){ vec2 i = floor(p), f = fract(p); f = f * f * (3. - 2. * f); return mix(mix(hash(i), hash(i + vec2(1, 0)), f.x), mix(hash(i + vec2(0, 1)), hash(i + vec2(1, 1)), f.x), f.y); }
// how much of this pixel lies inside a shape, given the distance to its edge
float inside(float d){ return clamp(.5 - d / max(fwidth(d), 1e-5), 0., 1.); }
float box(vec2 p, vec2 b, float r){ vec2 q = abs(p) - b + r; return length(max(q, 0.)) + min(max(q.x, q.y), 0.) - r; }
// a thin line that fades out instead of shimmering when it gets smaller than a pixel. f = size of a pixel
float seam(float d, float w, float f){ return (1. - smoothstep(w, w + f, abs(d))) * min(1., 2. * w / f); }
float every(float x, float step){ return abs(fract(x / step + .5) - .5) * step; }
float outline(float d, float w){ return seam(d, w, max(fwidth(d), 1e-5)); }
void lay(inout vec3 c, vec3 k, float a){ c = mix(c, k, a); }
// Age, the same way on every part. p: metres across and along the way dirt runs. edge: 1 on a seam, where water sits.
// low: 1 where dirt collects. thin: 1 for sheet metal, which dents and rusts; 0 for carbon.
void age(inout vec3 col, vec2 p, float edge, float low, float thin, float clean){
  float old = uTired; if (old <= 0.) return;
  vec3 w = texture2D(uWear, p / 3.).rgb, far = texture2D(uWear, p / 7.7 + .37).rgb;
  // paint goes chalky, in patches
  float grey = dot(col, vec3(.3, .55, .15)); col = mix(col, vec3(grey * .75 + .16), old * .34 * far.b * clean * (1. - pMetal)); pRough = mix(pRough, .62, old * (.35 + .4 * far.b) * clean);
  // runs of dirty water, from the seams down
  float dirt = smoothstep(.98 - old * .52, 1.5 - old * .45, w.r * .72 + far.r * .42 + edge * .30 + low * .28) * .80 * clean;
  lay(col, vec3(.120, .092, .064), dirt); pRough = mix(pRough, .8, dirt); pMetal *= 1. - dirt * .6;
  // paint lets go: first the green primer shows, then the metal under it
  float loose = w.g * .62 + far.g * .38 + edge * .20 + low * .06, cut = 1.22 - old * .37, chip = smoothstep(cut, cut + .02, loose) * clean, under = smoothstep(cut - .035, cut - .02, loose) * clean;
  lay(col, thin > .5 ? vec3(.30, .31, .18) : vec3(.20, .20, .21), under * .9); pMetal *= 1. - under; pRough = mix(pRough, .7, under);
  lay(col, thin > .5 ? vec3(.50, .51, .52) : vec3(.045, .046, .05), chip); pMetal = mix(pMetal, .55 * thin, chip); pRough = mix(pRough, .58, chip); pHeight -= under * .0006;
  // rust, deep in the bare patches and weeping from the seams
  float rust = thin * clean * old * clamp(smoothstep(cut + .07, cut + .19, loose) + edge * smoothstep(.62, .95, w.r * .55 + far.g * .55) * .8, 0., 1.);
  lay(col, mix(vec3(.30, .105, .030), vec3(.14, .055, .024), w.r), rust * .9); pRough = mix(pRough, .92, rust); pMetal *= 1. - rust;
  pHeight += thin * (texture2D(uDents, p / 4.3).r - .6) * .030 * old * old * clean;
}
// The healing skin: small cells with a pearly edge, each a drop of resin. They only show close up. Old cracks leave a shiny line.
void cells(inout vec3 col, vec2 p, float f){
  if (uSkin < 4.5) return;
  vec2 g = vec2(1., 1.732), a = mod(p / .11, g) - g * .5, b = mod(p / .11 + g * .5, g) - g * .5, q = abs(dot(a, a) < dot(b, b) ? a : b);
  float e = .5 - max(q.x, dot(q, vec2(.5, .866))), line = (1. - smoothstep(.03, .03 + f / .11, e)) * smoothstep(.03, .008, f);
  col = mix(col, mix(vec3(.66, .84, .86), vec3(.86, .76, .90), noise(p * .9)), .10 + .30 * line); pHeight -= line * .0006;
  float scar = seam(noise(p * 1.7 + 9.) - .5, .006, f * 2.) * smoothstep(.55, .75, noise(p * .6 + 3.)) * uTired; col = mix(col, vec3(.72, .90, .93), scar * .7); pRough = mix(pRough, .06, scar);
}
// rivets along a seam: d across it, t along it
float rivets(float d, float t, float f){ if (f > .022) return 0.; vec2 q = vec2(abs(abs(d) - .035), every(t, .065)); return (1. - smoothstep(.007, .007 + f, length(q))) * smoothstep(.022, .008, f); }
vec3 bumpy(vec3 N, float h){ h *= smoothstep(.05, .012, length(fwidth(vP))); vec3 P = -vViewPosition, dx = dFdx(P), dy = dFdy(P), a = cross(dy, N), b = cross(N, dx); float det = dot(dx, a); vec3 g = sign(det) * (dFdx(h) * a + dFdy(h) * b); return normalize(abs(det) * N - g); }
`;

// Skins: 0 aluminum, 1 bonded, 2 lithium, 3 carbon, 4 welded, 5 healing. From 3 on there are no rivets.
const BODY = /* glsl */ `
uniform float uPanes, uNose, uTail, uPitch, uWin0, uWin1, uDeck, uStyle, uOpen, uReg; uniform vec2 uName; uniform vec3 uWing, uStab;
uniform sampler2D uText;
void paint(inout vec3 col){
  float x = vP.x, a = uL * .5 - x, z = x + uL * .5, side = vP.z < 0. ? -1. : 1.;
  float h = uR * asin(clamp(vP.y / uR, -1., 1.));                       // height, measured round the skin
  float f = max(fwidth(vP.x) + fwidth(vP.y) + fwidth(vP.z), 1e-5) * .6;  // about one pixel, in metres
  float t = clamp(1. - z / uTail, 0., 1.), mid = step(uNose * .9, a) * step(uTail * .5, z);
  vec3 metal = vec3(.60, .62, .65);
  col = uBase; pRough = .15; pMetal = 0.;

  // ---- livery ----
  float belly = 0.;
  if (uStyle < .5) {                                                    // 1980s: bare belly and three stripes that sweep up the tail
    float lift = pow(max(t - .1, 0.) / .9, 1.5) * uR * 2.3, dip = pow(clamp(1. - a / uNose, 0., 1.), 2.) * uR * .12;
    float y = (vP.y - lift - dip) / uR, w = .15 * smoothstep(.02, .7, a / uNose);
    belly = inside((y + .52) * uR);
    col = mix(col, metal, belly);
    pRough = mix(pRough, uSkin > 1.5 ? .34 : .2, belly); pMetal = belly * (uSkin > 1.5 ? 0. : .92);
    if (uSkin > 1.5) col = mix(col, vec3(.44, .47, .51), belly);
    float s0 = inside(abs(y + .08) * uR - w * uR * .5), s1 = inside(abs(y + .08 + w * 1.12) * uR - w * uR * .5), s2 = inside(abs(y + .08 + w * 2.24) * uR - w * uR * .5);
    float on = max(s0, max(s1, s2)); lay(col, uC1, s0); lay(col, uC0, s1); lay(col, uC2, s2); pMetal *= 1. - on; pRough = mix(pRough, .15, on);
  } else if (uStyle < 1.5) {                                            // 1990s: a dark belly in one long curve, colour climbing the tail
    float y = vP.y / uR + .62 - 1.9 * pow(max(t - .02, 0.), 1.25) - .16 * pow(clamp(1. - a / uNose, 0., 1.), 2.);
    lay(col, uC1, inside((y - .10) * uR)); lay(col, uC0, inside(y * uR));
  } else {                                                              // 2010s: clean white, the tail wrapped in big curves
    float d = (a - uL * .5) / uL + vP.y / uR * .055;
    float c0 = d - .235, c1 = d - .285, c2 = d - .33;
    lay(col, uC1, inside(-c0 * uL)); lay(col, uC0, inside(-c1 * uL)); lay(col, uC2, inside(-c2 * uL));
    float y = vP.y / uR + .80; lay(col, uC0, inside(y * uR) * (1. - inside(-c0 * uL)));
  }

  // the bare plate a low tailplane slides over as it tilts
  if (uStab.z > .5) { float p = box(vec2(x - uStab.x, vP.y - uR * .1), vec2(uStab.y, uR * .30), uR * .28), on = inside(p); lay(col, vec3(.56, .58, .61), on); pMetal = mix(pMetal, .8, on); pRough = mix(pRough, .34, on); col *= 1. - outline(p, .006) * .4; }

  // ---- airline name and registration ----
  float len = uName.y, hh = len * 128. / 740. * .5;
  vec2 q = vec2((side > 0. ? uName.x + len - a : a - uName.x) / len, (h - uR * .80 + hh) / (2. * hh));
  if (uStyle > .5) q.y = (h - uR * .72 + hh) / (2. * hh);
  if (q.x > 0. && q.x < 1. && q.y > 0. && q.y < 1.) lay(col, uStyle < .5 ? uC2 : uC0, smoothstep(.35, .65, texture2D(uText, vec2(q.x * .73 + .004, q.y)).r));
  float rl = uR * 1.15, rh = rl * 128. / 240. * .5, rx = uReg;
  q = vec2((side > 0. ? z - rx : rx + rl - z) / rl, (vP.y - uR * (uStyle < .5 ? .62 : .5) + rh) / (2. * rh));
  if (q.x > 0. && q.x < 1. && q.y > 0. && q.y < 1.) lay(col, uStyle > 1.5 ? vec3(1.) : uC2, smoothstep(.35, .65, texture2D(uText, vec2(q.x * .234 + .758, q.y)).r));

  // ---- panels, rivets, the slight ripple of thin metal ----
  float frame = every(a - uNose * .62, uPitch * 2.), lap = 1e3;
  lap = min(abs(h - uR * .62), min(abs(h + uR * .30), abs(h + uR * 1.02)));
  float topLap = abs(vP.z) * step(0., vP.y); 
  float metalSkin = uSkin < 2.5 ? 1. : 0., few = uSkin > .5 && uSkin < 1.5 ? 0. : metalSkin;
  float line = max(seam(frame, .006, f), max(seam(lap, .006, f), 0.)) * step(uNose * .35, a) * step(uTail * .06, z);
  if (uSkin > 2.5) line = seam(every(a - uNose, uL * .24), .006, f) * mid;     // carbon comes as a few big barrels
  if (uSkin > 3.5) line *= .25;                                                // melted together, so only a faint line is left
  cells(col, vec2(a, h), f);
  float nail = max(rivets(frame, h, f), rivets(lap, a, f)) * few * step(uNose * .35, a);
  col *= 1. - line * .42 - nail * .22;
  pHeight = -line * .004 + nail * .0016;
  float px = sin(a * 3.14159 / uPitch * 2.), py = sin(h * 3.14159 / .34);
  pHeight += metalSkin * (uSkin > .5 && uSkin < 1.5 ? .35 : 1.) * .0011 * px * px * py * py * (1. + uTired) * smoothstep(.06, .01, f);

  // ---- cabin windows ----
  float wy = h - uR * .24, wk = every(a - uWin0, uPitch), id = floor((a - uWin0) / uPitch + .5);
  vec2 ws = vec2(min(.125, uPitch * .2), .175) * (uDeck > 1.5 ? 1.18 : 1.);
  float in0 = step(uWin0 - .2, a) * step(a, uWin1 + .2), wd = box(vec2(wk, wy), ws, ws.x * .85);
  float wf = max(f, 1e-5), glass = clamp(.5 - wd / wf, 0., 1.) * in0, rim = clamp(.5 - (wd - .035) / wf, 0., 1.) * in0 - glass;
  lay(col, vec3(.55, .57, .60), rim * .75); pMetal = mix(pMetal, .6, rim * .75);
  float shade = hash(vec2(id, side * 3. + uSeed)), blind = step(.62, shade) * step(ws.y * (1. - 2.2 * (shade - .55)), wy);
  vec3 pane = mix(vec3(.018, .026, .038), vec3(.09, .10, .11), clamp(.5 - wy / ws.y * .5, 0., 1.));
  pane = mix(pane, vec3(.62, .61, .57), blind * .8);
  lay(col, pane, glass); pRough = mix(pRough, mix(.06, .4, blind), glass); pMetal *= 1. - glass;
  col *= 1. - glass * .75 * smoothstep(.2, 1., wy / ws.y + abs(wk) / ws.x * .15); lay(col, vec3(.80, .81, .82), rim * smoothstep(-.6, -1.1, wy / ws.y) * .6);   // set into the wall: shade above, light on the sill

  // ---- doors ----
  float dx0 = a - (uWin0 - uPitch * .5 - .75), dx1 = a - (uWin1 + uPitch * .5 + .75), dh = min(.93, uR * .62), dy = h - uR * .05 - .1;
  float dd = min(box(vec2(dx0, dy), vec2(.42, dh), .13), box(vec2(dx1, dy), vec2(.42, dh), .13));
  float cargo = step(.5, side) * step(3.2, uR * 2.); float cd = box(vec2(a - uWin0 - uR * 1.4, h + uR * .82), vec2(.62, .40), .1);
  if (cargo > .5) dd = min(dd, cd);
  float dl = clamp(1. - (abs(dd) - .011) / f, 0., 1.) * min(1., .024 / f);
  col *= 1. - dl * .6; pHeight -= dl * .006;
  float pw = min(box(vec2(dx0, wy - .06), vec2(.09, .13), .07), box(vec2(dx1, wy - .06), vec2(.09, .13), .07)), pg = clamp(.5 - pw / wf, 0., 1.);
  lay(col, vec3(.02, .028, .04), pg); pRough = mix(pRough, .06, pg); pMetal *= 1. - pg;
  float hd = min(box(vec2(dx0 - .24, dy + .02), vec2(.09, .022), .02), box(vec2(dx1 - .24, dy + .02), vec2(.09, .022), .02));
  lay(col, vec3(.25), clamp(.5 - hd / wf, 0., 1.) * .8);
  if (uOpen > .5) {                                                       // built to be opened up: rows of hatches with latches
    vec2 hq = vec2(every(a - uNose, 1.5), h + uR * .66); float hz = box(hq, vec2(.5, .24), .06);
    float hl = clamp(1. - (abs(hz) - .009) / f, 0., 1.) * min(1., .02 / f) * mid; col *= 1. - hl * .55; pHeight -= hl * .004;
    float la = box(vec2(abs(hq.x) - .3, hq.y - .2), vec2(.05, .018), .01); lay(col, vec3(.32, .34, .37), clamp(.5 - la / f, 0., 1.) * mid);
  }

  // ---- cockpit glass ----
  float cx = uL * .5 - uNose * COCK_X, az = atan(abs(vP.z), x - cx), y = vP.y / uR;
  if (a < uNose * .95 && vP.y > 0.) {
    float lo = COCK_LO + .10 * smoothstep(.75, 1.6, az), hi = COCK_HI + .015 * sin(az * 2.);
    float edge = max((lo - y), (y - hi)) * uR;
    float rad = max(length(vec2(vP.z, x - cx)), .2), posts = min(abs(az), min(abs(az - POST_A), abs(az - POST_B))) * rad - .028 - .010 * uR;
    float back = (az - AZ_END - (y - lo) * .45) * rad;
    float gd = max(max(edge, -posts), back), corner = .05 * uR;
    // rounded corners: soften where two edges meet
    vec3 e3 = vec3(edge, -posts, back) + corner; gd = max(gd, length(max(e3, 0.)) - corner);
    float g0 = clamp(.5 - gd / f, 0., 1.), rim2 = clamp(.5 - (gd - .03) / f, 0., 1.) - g0;
    if (uStyle < .5) { float glare = inside((length(vec2(vP.z * 1.15, 0.)) - uR * (.30 + .10 * a / uNose))) * step(a, uNose * .5) * smoothstep(.10, .13, a / uNose) * step(y, lo); lay(col, vec3(.022, .024, .028), glare); pRough = mix(pRough, .75, glare); }
    if (uDeck > 1.5) { float mask = clamp(.5 - (gd - .085 * uR) / f, 0., 1.); lay(col, vec3(.012, .014, .018), mask); pRough = mix(pRough, .3, mask); pMetal *= 1. - mask; }
    else { lay(col, vec3(.30, .32, .35), rim2 * uPanes); pMetal = mix(pMetal, .7, rim2 * uPanes); }
    g0 *= uPanes; rim2 *= uPanes;
    lay(col, mix(vec3(.016, .024, .036), vec3(.05, .07, .09), clamp((y - lo) / (hi - lo), 0., 1.)), g0);
    pRough = mix(pRough, .04, g0); pMetal *= 1. - g0;
    glass = max(glass, g0);
  }
  float rad0 = seam(a - uNose * .13, .006, f); col *= 1. - rad0 * .4;           // the radar dome's joint

  // ---- age ----
  float clean = 1. - glass, under = smoothstep(uR * .4, -uR * 1.2, h);
  float drip = in0 * smoothstep(.0, .10, -(wy + ws.y)) * smoothstep(.75, .1, -(wy + ws.y)) * smoothstep(ws.x * 1.3, 0., wk);
  // both sides read the same marks, shifted by how far across they are: no join along the top, and no mirror image
  age(col, vec2(a + vP.z * .6, h), max(smoothstep(.13, .0, min(frame, lap)), drip * .9), under, metalSkin, clean);
  // less light gets in under the wing
  pOpen = 1. - .5 * smoothstep(uWing.y, uWing.y * .4, abs(x - uWing.x)) * smoothstep(uR * 1.1, 0., abs(vP.y - uWing.z)) * step(0., (uWing.z - vP.y) * sign(uWing.z));
}
`;

// Small parts that sit in a painted skin, each point with its own colour (bits.js).
const SMALL = /* glsl */ `
uniform vec4 uInk[INKS];
bool small(inout vec3 col){
  if (vU.x < 9.) return false;
  vec4 ink = uInk[int(vU.x - 9.5)]; float dirt = uTired * clamp(1.1 - vOpen, .15, .85);
  col = mix(ink.rgb, vec3(.07, .05, .035), dirt); pMetal = step(ink.w, 0.) * (1. - dirt) * .85; pRough = mix(abs(ink.w), .85, dirt); pOpen = 1.;
  return true;
}
`;

const WING = SMALL + /* glsl */ `
uniform float uStress, uB, uBoot, uFlapIn, uFlapOut, uWalk, uBrace, uStyle, uChord, uSpare, uOpen;
uniform float uReal, uJet; // uReal: 1 if the flaps are pieces of their own, so their gaps needn't be painted on
uniform vec4 uEz;
void paint(inout vec3 col){
  if (small(col)) return;
  float c = vU.x, z = vU.y, s = z / uB, top = step(0., vN.y), f = max(fwidth(vP.x) + fwidth(vP.z), 1e-5) * .7, ch = uChord * (1. - .5 * s);
  col = uSkin > 2.5 ? vec3(.80, .81, .82) : mix(vec3(.70, .72, .74), vec3(.80, .81, .82), top); pRough = .2; pMetal = 0.;
  // the box in the middle that takes the load: bare metal, or painted grey against the weather. The parts that move are white.
  { float box = step(.055, c) * inside((c - .66) * ch) * step(s, .93), bare = uSkin < 1.5 ? 1. : 0.;
    col = mix(col, mix(vec3(.40, .42, .45), vec3(.60, .62, .65), bare), box); pMetal = box * bare * .62; pRough = mix(pRough, mix(.42, .36, bare), box); }
  float fc = max(fwidth(c), 1e-5) * 1., cx = c * ch;
  // tip colours
  float tip = s - .93;
  if (uStyle < .5) { lay(col, uC1, inside((.80 - s) * uB) ); lay(col, uC0, inside((.88 - s) * uB)); pMetal *= 1. - inside((.80 - s) * uB); }
  else { lay(col, uC0, inside(-tip * uB)); pMetal *= 1. - inside(-tip * uB); }
  // ribs, spars, flaps, ailerons
  float rib = every(z, .82), sp = min(abs(c - .17), abs(c - .68)) * ch, line = max(seam(rib, .005, f), seam(sp, .005, f));
  if (uSkin > 2.5) line = seam(sp, .005, f) * (uSkin > 3.5 ? .3 : 1.);
  cells(col, vec2(z, cx), f);
  float metalSkin = uSkin < 2.5 ? 1. : 0., few = uSkin > .5 && uSkin < 1.5 ? 0. : metalSkin;
  float nail = max(rivets(rib, cx, f), rivets(sp, z, f)) * few;
  float mov = step(.68, c), cut = min(min(abs(s - uFlapIn), abs(s - uFlapOut)), min(abs(s - uFlapOut - .03), abs(s - .93))) * uB;
  line = max(line * (1. - mov * .8), max(seam((c - .72) * ch, .012, f), seam(cut, .012, f) * mov) * step(uFlapIn, s) * step(s, .935) * (1. - uReal));
  float spo = box(vec2((c - mix(.63, .75, uReal)) * ch, every(z - uFlapIn * uB, (uFlapOut - uFlapIn) * uB / 3.) - (uFlapOut - uFlapIn) * uB / 6.), vec2(mix(.05, .07, uReal) * ch, (uFlapOut - uFlapIn) * uB / 6. - .05), .02);
  line = max(line, clamp(1. - (abs(spo) - .006) / f, 0., 1.) * min(1., .014 / f) * top * step(uFlapIn, s) * step(s, uFlapOut));
  // jets have slats along the front; every wing has filler caps on top and rows of oval hatches below
  if (uJet > .5) line = max(line, max(seam((c - .125) * ch, .010, f) * top, seam(every(z - uFlapIn * uB, uB * .17), .010, f) * step(c, .125)) * step(uFlapIn, s) * step(s, .93));
  float hatch = top > .5 ? length(vec2(z - uB * .62, (c - .30) * ch)) - .09 : length(vec2(every(z + .41, .82) * 1.7, (c - .42) * ch)) - .20;
  line = max(line, outline(hatch, .006) * step(s, .92) * step(uR * 1.2, z));
  col *= 1. - line * .5 - nail * .2; pHeight = -line * .005 + nail * .0015;
  float qx = sin(z * 3.14159 / .82), qy = sin(cx * 3.14159 / .3); pHeight += metalSkin * .0013 * qx * qx * qy * qy * (1. + uTired) * smoothstep(.06, .01, f);
  // about to break: the thin skin buckles into slanting ripples, worst near the body, and the paint starts to crack along them
  if (uStress > 0.) { float w = sin((z * 1.0 + cx * .9) * 13.) , zone = smoothstep(.62, .05, s) * smoothstep(.14, .24, c) * smoothstep(.70, .58, c) * uStress; pHeight += w * .016 * zone * metalSkin * smoothstep(.09, .02, f); col *= 1. - .30 * zone * smoothstep(.55, 1., w) * metalSkin; }
  // the front edge: rubber ice boots on props, polished metal on jets
  float le = inside((c - mix(.045, .04, uBoot)) * ch);
  if (uBoot > .5) { lay(col, vec3(.045), le); pRough = mix(pRough, .62, le); pMetal *= 1. - le; float rr = seam(every(z, .16), .008, f) * le; pHeight -= rr * .004; col += .03 * le * smoothstep(.5, 1., abs(sin(cx * 80.))); }
  else { lay(col, vec3(.72, .73, .75), le); pMetal = mix(pMetal, 1., le); pRough = mix(pRough, .16, le); }
  // the landing light, behind glass in the front edge
  { vec2 q = vec2(z - uB * .7, (top * 2. - 1.) * sqrt(max(c, 0.)) * .19 * ch); float w = box(q, vec2(.21, .075), .05), glass = inside(w), bulb = length(vec2(abs(q.x) - .095, q.y)), lamp = inside(bulb - .06) * glass;
    lay(col, vec3(.42, .44, .47), inside(w - .015)); lay(col, vec3(.05, .055, .06), glass); lay(col, vec3(.62, .64, .66), lamp); lay(col, vec3(1.), inside(bulb - .025) * glass); pMetal *= 1. - glass; pRough = mix(pRough, .06, glass); }
  // where you may walk
  if (top > .5) { float w = max(seam((c - .20) * ch, .012, f), seam((c - .60) * ch, .012, f)) * step(s, uWalk); w = max(w, seam((s - uWalk) * uB, .012, f) * step(.20, c) * step(c, .60)); lay(col, vec3(.10, .11, .13), w * .8); }
  // a second spar shows as a row of heavy bolts; braces as plates over the root
  float root = z - uR * .62;
  if (uSpare > .5) { float b1 = min(abs(c - .33), abs(c - .47)) * ch; float bolt = (1. - smoothstep(.018, .018 + f, length(vec2(b1, every(z, .16))))); col *= 1. - bolt * .45; pHeight += bolt * .004; col *= 1. - seam(b1 - .05, .006, f) * .4; }
  if (uBrace > .5) { float p = box(vec2((c - .42) * ch, z - uR * .9), vec2(.23 * ch, uR * .42), .08); float in1 = clamp(.5 - p / f, 0., 1.); lay(col, vec3(.55, .57, .60), in1 * .9); pMetal = mix(pMetal, .8, in1); pRough = mix(pRough, .42, in1);
    float ed = seam(p, .008, f); col *= 1. - ed * .5; pHeight += in1 * .006; float bt = seam(p + .06, .012, f) * step(every(z + cx, .11), .02); col *= 1. - bt * .5; pHeight += bt * .003; }
  // soot behind the engines, grime along the seams, stains at the root
  float old = uTired, soot = 0.;
  for (int i = 0; i < 2; i++) if (uEz[i] > 0.) soot = max(soot, smoothstep(.55, .0, abs(z - uEz[i]) ) * smoothstep(.25, .8, c));
  soot *= (.12 + .6 * old) * uBoot * (.6 + .4 * texture2D(uWear, vec2(z, cx) / 2.).r);
  soot = clamp(soot, 0., .82); lay(col, vec3(.055, .048, .042), soot); pRough = mix(pRough, .8, soot); pMetal *= 1. - soot;
  age(col, vec2(z + top * 5., cx), max(smoothstep(.11, 0., min(rib, sp)), smoothstep(1.2, .1, root) * .5), smoothstep(.55, 1., c) * .6, metalSkin, 1. - le * .6);
  // less light gets in beside the body, and next to an engine
  pOpen = 1. - .45 * smoothstep(.55, 0., root) - .35 * (1. - top) * smoothstep(1.3, .3, uEz.x > 0. ? min(abs(z - uEz.x), uEz.y > 0. ? abs(z - uEz.y) : 9.) : 9.);
}
`;

// Fin and tailplane. vU.x runs front to back, vU.y is height (fin) or span (tailplane), both 0 to 1.
const TAIL = SMALL + /* glsl */ `
uniform float uStyle, uFin, uSpanM, uChord, uReal, uBoot;
void paint(inout vec3 col){
  if (small(col)) return;
  float c = vU.x, s = vU.y, f = max(fwidth(vP.x) + fwidth(vP.y) + fwidth(vP.z), 1e-5) * .6;
  col = uBase; pRough = .15; pMetal = 0.;
  if (uFin > .5) {
    if (uStyle < .5) { float y = s * uSpanM; lay(col, uC2, inside((.40 - s) * uSpanM)); lay(col, uC1, inside((.56 - s) * uSpanM)); lay(col, uC0, inside((.72 - s) * uSpanM)); }
    else if (uStyle < 1.5) { col = uC0; float d = (s - .28 - c * .55) * uSpanM; lay(col, uC1, inside(abs(d) - .10 * uSpanM)); lay(col, uBase, inside(abs(d - .17 * uSpanM) - .025 * uSpanM)); }
    else { col = uC2; float d = length(vec2((c - 1.25) * .9, s - .15)) ; lay(col, uC0, inside((d - .98) * uSpanM)); lay(col, uC1, inside((d - .66) * uSpanM)); lay(col, uBase, inside(abs(d - .68) * uSpanM - .022 * uSpanM)); }
  }
  float hinge = seam((c - .68) * uChord, .012, f) * (1. - uReal), rib = every(s * uSpanM, .7), line = max(hinge, seam(rib, .005, f) * (uSkin > 2.5 ? 0. : .8));
  // the trim tab, a small flap on the back of the moving part
  { float t = box(vec2((c - .97) * uChord, (s - .36) * uSpanM), vec2(.085 * uChord, .17 * uSpanM), .01); line = max(line, seam(t, .008, f)); }
  if (uFin > .5) line = max(line, seam((s - .62) * uSpanM, .01, f) * step(.68, c));
  float nail = rivets(rib, c * uChord, f) * (uSkin < .5 || (uSkin > 1.5 && uSkin < 2.5) ? 1. : 0.);
  col *= 1. - line * .5 - nail * .2; pHeight = -line * .005 + nail * .0015;
  float le = inside((c - .05) * uChord) * (uFin > .5 ? step(.29, s) : 1.); lay(col, mix(vec3(.70, .71, .73), vec3(.045), uBoot), le); pMetal = mix(pMetal, 1. - uBoot, le); pRough = mix(pRough, mix(.18, .55, uBoot), le);
  pHeight -= seam(every(s * uSpanM, .16), .008, f) * le * uBoot * .004;
  age(col, vec2(s * uSpanM + uFin * 4., c * uChord), smoothstep(.10, 0., min(rib, abs(c - .68) * uChord)), smoothstep(.2, 0., s) * uFin, uSkin < 2.5 ? 1. : 0., 1. - le * .6);
  pOpen = 1.;
}
`;

// Engine covers. vU.x runs 0 at the front lip to 1 at the back, vU.y round the cover.
const POD = /* glsl */ `
uniform float uStyle, uLen, uJet, uElec;
void paint(inout vec3 col){
  float x = vU.x, f = max(fwidth(vP.x) + fwidth(vP.y) + fwidth(vP.z), 1e-5) * .6, m = x * uLen, y = vP.y;
  col = uBase; pRough = .15; pMetal = 0.;
  float band = inside((x - .52) * uLen) * inside((.34 - x) * uLen);
  if (uJet > .5) { if (uStyle > 1.5) col = uC2; if (uStyle > .5 && uStyle < 1.5) col = uC0; if (uStyle < .5) { lay(col, uC1, inside((abs(x - .42) - .035) * uLen)); lay(col, uC0, inside((abs(x - .50) - .035) * uLen)); lay(col, uC2, inside((abs(x - .58) - .035) * uLen)); } }
  else { float w = .10; float yy = y / uR + (x - .2) * .5; lay(col, uC1, inside((abs(yy - .20) - w) * uR)); lay(col, uC0, inside((yy - .10 + 2. * w - .10) * uR)); if (uElec > .5) lay(col, vec3(.05, .55, .75), inside((abs(yy - .34) - .03) * uR)); }
  float cut = min(abs(x - .30), min(abs(x - .62), abs(x - .86))) * uLen, lat = uJet > .5 ? abs(vP.y + uR * .1) : min(abs(vP.y), abs(vP.y + uR * .55));
  float line = max(seam(cut, .007, f), seam(lat, .006, f) * step(.12, x) * step(x, .86)), nail = rivets(cut, vU.y * uR * 6., f);
  col *= 1. - line * .5 - nail * .2; pHeight = -line * .005 + nail * .0015;
  if (uJet > .5) {
    float lip = inside((x - .085) * uLen), hot = inside((.9 - x) * uLen);
    lay(col, vec3(.80, .81, .83), lip); pMetal = mix(pMetal, 1., lip); pRough = mix(pRough, .12, lip);
    lay(col, vec3(.42, .39, .36), hot); pMetal = mix(pMetal, .9, hot); pRough = mix(pRough, .38, hot);
  }
  float soot = (.10 + .5 * uTired) * smoothstep(.45, 1., x) * texture2D(uWear, vec2(vU.y * uR * 3., m) / 2.).r;
  lay(col, vec3(.06, .05, .042), soot); pRough = mix(pRough, .8, soot); pMetal *= 1. - soot;
  age(col, vec2(vU.y * uR * 6.28, m), smoothstep(.10, 0., min(cut, lat)), smoothstep(-.2, -1., y / uR) * .5, 1., 1.);
  float deep = smoothstep(.55, .12, vOpen); lay(col, vec3(.03), deep); pRough = mix(pRough, .8, deep); pMetal *= 1. - deep; pOpen = 1.;   // inside the intake
}
`;

const INK_COUNT = Object.keys(INKS).length;
const KINDS = { body: BODY, wing: WING, tail: TAIL, pod: POD };

// The bend and the flaps happen on the graphics chip too, so a flexing wing costs nothing extra.
const FLEX = /* glsl */ `
uniform float uBend, uBm, uFlap, uAileron, uFold; uniform vec2 uFoldAt; // where the tips fold: how far out, how high
attribute vec3 aHinge;                                                    // hinge x, hinge y, how much this point follows the flap, or below 0 on the aileron
vec3 flex(vec3 p, inout vec3 n){
  if (aHinge.z > 0.) { float a = -uFlap * aHinge.z, c = cos(a), s = sin(a); vec2 q = p.xy - aHinge.xy; p.xy = aHinge.xy + vec2(q.x * c + q.y * s, q.y * c - q.x * s) - vec2(uFlap * .28, uFlap * .05) * aHinge.z * max(.4, abs(q.x)); n.xy = vec2(n.x * c + n.y * s, n.y * c - n.x * s); }
  else if (aHinge.z < 0.) { float a = -uAileron * aHinge.z, c = cos(a), s = sin(a); vec2 q = p.xy - aHinge.xy; p.xy = aHinge.xy + vec2(q.x * c + q.y * s, q.y * c - q.x * s); n.xy = vec2(n.x * c + n.y * s, n.y * c - n.x * s); }
  float sd = p.z < 0. ? -1. : 1., out_ = p.z * sd - uFoldAt.x;
  if (uFold > 0. && out_ > 0.) { float c = cos(uFold), s = sin(uFold), h = p.y - uFoldAt.y; p.z = sd * (uFoldAt.x + out_ * c - h * s); p.y = uFoldAt.y + out_ * s + h * c; float nz = n.z * sd; n.z = sd * (nz * c - n.y * s); n.y = nz * s + n.y * c; }
  float t = min(abs(p.z) / uBm, 1.), up = uBend * t * t * (1.25 - .25 * t), k = uBend / uBm * (2.5 * t - .75 * t * t);
  p.z -= sd * k * p.y * .8 + sd * k * up * .3; p.y += up;
  n = normalize(vec3(n.x, n.y + 0., n.z) + vec3(0., 0., -sd * k * n.y) + vec3(0., sd * k * n.z, 0.));
  return p;
}
`;

// The rudder and the elevators swing on their hinges. Both turn the same way round: back edge up, or to the right.
const SWING = /* glsl */ `
uniform float uSwing, uFin;
attribute vec3 aHinge;                                                    // hinge x, hinge y, 1 if this point swings
vec3 flex(vec3 p, inout vec3 n){
  if (aHinge.z < .5) return p;
  float c = cos(uSwing), s = sin(uSwing);
  mat2 turn = mat2(c, -s, s, c);
  if (uFin > .5) { p.xz = turn * (p.xz - vec2(aHinge.x, 0.)) + vec2(aHinge.x, 0.); n.xz = turn * n.xz; }
  else { p.xy = turn * (p.xy - aHinge.xy) + aHinge.xy; n.xy = turn * n.xy; }
  return p;
}
`;

// Corners and crevices get less light from the sky, and reflect less of it.
// Paint and glass mirror more than three.js gives them, less so once they're chalky or dirty.
const SHINE = `#include <lights_physical_fragment>
material.specularColor = mix(vec3(mix(.085, .035, smoothstep(.2, .6, roughnessFactor))), diffuseColor.rgb, metalnessFactor);`;
const CORNERS = `float open = clamp(vOpen, 0., 1.) * pOpen; reflectedLight.indirectDiffuse *= open; reflectedLight.directDiffuse *= mix(1., open, .45);
reflectedLight.indirectSpecular *= smoothstep(.1, .9, open);`;

// The pictures of wear from tools/planes/wear.py, shared by every plane. Until they arrive they're plain: no marks at all.
let wear;
export function wearPictures() {
  const get = (name, color) => ({ value: picture(`textures/${name}.webp`, { color, repeat: true, data: true }) });
  return (wear ??= { uWear: get('plane-wear', '#807380'), uDents: get('plane-dents', '#999999') });
}

// Rain on the paint: wet is 0 or 1, and time makes the water run back along the plane. Every plane shares it.
export const rain = { uWet: { value: 0 }, uTime: { value: 0 } };
const WET = `if (uWet > 0.) { // water runs back in streaks, and what's under it looks darker and shinier
  float across = (vP.y + vP.z) * 7., run = noise(vec2((vP.x + uTime * 7.) * .8, across)) * noise(vec2((vP.x + uTime * 11.) * 2.3, across * 2.7));
  run = smoothstep(.2, .5, run);
  diffuseColor.rgb *= 1. - .22 * uWet;
  pRough = mix(pRough, .05 + .3 * run, uWet * .85);
  pHeight += run * .0016 * uWet;
}`;

const pools = {};
function build(kind) {
  const flexes = kind === 'wing',
    moves = flexes ? FLEX : kind === 'tail' ? SWING : '',
    U = {
      uTired: 0,
      uSkin: 0,
      uR: 1,
      uL: 10,
      uSeed: 0,
      uC0: new T.Color(),
      uC1: new T.Color(),
      uC2: new T.Color(),
      uBase: new T.Color(),
    };
  const m = new T.MeshStandardMaterial(),
    u = (m.userData.u = {});
  for (const k in U) u[k] = { value: U[k] };
  if (flexes) Object.assign(u, { uBend: { value: 0 }, uBm: { value: 1 }, uFlap: { value: 0 }, uAileron: { value: 0 }, uFold: { value: 0 }, uFoldAt: { value: new T.Vector2() } });
  m.onBeforeCompile = (sh) => {
    Object.assign(sh.uniforms, u, wearPictures(), rain);
    sh.vertexShader = sh.vertexShader
      .replace(
        '#include <common>',
        `#include <common>\nvarying vec3 vP; varying vec3 vN; varying vec2 vU; varying float vOpen; attribute float aShade;\n${moves}`,
      )
      .replace(
        '#include <beginnormal_vertex>',
        `#include <beginnormal_vertex>\nvN = normal; vU = uv; vP = position; vOpen = 1. - aShade;\n${moves ? 'vec3 flexed = flex(position, objectNormal);' : ''}`,
      )
      .replace('#include <begin_vertex>', moves ? 'vec3 transformed = flexed;' : '#include <begin_vertex>');
    sh.fragmentShader = sh.fragmentShader
      .replace('#include <common>', `#include <common>\n${COMMON}`)
      .replace(
        'void main() {',
        `${KINDS[kind].replace(/COCK_X|COCK_LO|COCK_HI|POST_A|POST_B|AZ_END/g, (k) => ({ COCK_X: '.60', COCK_LO: '.40', COCK_HI: '.72', POST_A: '.62', POST_B: '1.12', AZ_END: '1.62' })[k])}\nvoid main() {`,
      )
      .replace('uInk[INKS]', `uInk[${INK_COUNT}]`)
      .replace('#include <color_fragment>', 'paint(diffuseColor.rgb); diffuseColor.rgb *= mix(PAINT, 1., pMetal);\n' + WET)
      .replace('#include <roughnessmap_fragment>', 'float roughnessFactor = pRough;')
      .replace('#include <metalnessmap_fragment>', 'float metalnessFactor = pMetal;')
      .replace('#include <normal_fragment_maps>', 'normal = bumpy(normal, pHeight);')
      .replace('#include <lights_physical_fragment>', SHINE)
      .replace('#include <aomap_fragment>', CORNERS);
  };
  m.customProgramCacheKey = () => 'plane-' + kind;
  if (flexes) {
    // the shadow has to bend with the wing
    const s = (m.userData.shadow = new T.MeshDepthMaterial({ depthPacking: T.RGBADepthPacking }));
    s.onBeforeCompile = (sh) => {
      Object.assign(sh.uniforms, u);
      sh.vertexShader = sh.vertexShader
        .replace('#include <common>', `#include <common>\n${FLEX}`)
        .replace('#include <begin_vertex>', 'vec3 fn = vec3(0., 1., 0.); vec3 transformed = flex(position, fn);');
    };
    s.customProgramCacheKey = () => 'plane-wing-shadow';
  }
  return m;
}
// Paint is borrowed and given back, never thrown away: making a new one would make the phone
// prepare its shaders again, which shows as a stutter on every slider step.
export function take(kind, values) {
  const m = (pools[kind] ||= []).pop() || build(kind),
    u = m.userData.u;
  m.userData.kind = kind;
  for (const k in values) {
    const v = values[k];
    if (!u[k]) u[k] = { value: v };
    if (v?.isColor) u[k].value.copy(v);
    else u[k].value = v;
  }
  return m;
}
// A second copy of some paint, for a piece that has broken off and moves on its own.
export function copyOf(m) {
  const v = {},
    u = m.userData.u;
  for (const k in u) v[k] = u[k].value;
  return take(m.userData.kind, v);
}
export function give(m) {
  if (m.userData.kind) pools[m.userData.kind].push(m);
}

// Everything small: legs, wheels, blades, aerials. Colour, metalness and roughness come with each point.
export const parts = (() => {
  let m;
  return () => {
    if (m) return m;
    m = new T.MeshStandardMaterial({ vertexColors: true });
    m.onBeforeCompile = (sh) => {
      sh.vertexShader = sh.vertexShader
        .replace('#include <common>', '#include <common>\nvarying vec2 vMR;')
        .replace('#include <begin_vertex>', '#include <begin_vertex>\nvMR = uv;');
      sh.fragmentShader = sh.fragmentShader
        .replace('#include <common>', '#include <common>\nvarying vec2 vMR; float vOpen, pOpen = 1.;')
        .replace('#include <roughnessmap_fragment>', 'float roughnessFactor = vMR.y;')
        .replace('#include <metalnessmap_fragment>', 'float metalnessFactor = vMR.x;')
        .replace('#include <lights_physical_fragment>', SHINE)
        .replace('#include <aomap_fragment>', `vOpen = vColor.a; ${CORNERS}`)
        .replace('#include <color_fragment>', '#include <color_fragment>\ndiffuseColor.rgb *= mix(.7, 1., vMR.x);');
    };
    m.customProgramCacheKey = () => 'plane-parts';
    return m;
  };
})();

// Cockpit glass: you see in when you look straight at it, and the sky when you don't.
let pane;
export function glass() {
  if (pane) return pane;
  pane = new T.MeshStandardMaterial({
    color: '#0b0c0d',
    roughness: 0.04,
    transparent: true,
    opacity: 0.4,
  });
  pane.onBeforeCompile = (sh) => {
    sh.fragmentShader = sh.fragmentShader.replace(
      '#include <opaque_fragment>',
      `float slant = 1. - abs(dot(normal, normalize(vViewPosition))), shine = max(outgoingLight.r, max(outgoingLight.g, outgoingLight.b));
      diffuseColor.a = clamp(opacity + pow(slant, 3.) * .6 + shine * .5, 0., 1.);
      gl_FragColor = vec4(outgoingLight, diffuseColor.a);`,
    );
  };
  return pane;
}

// The soft dark patch where the plane meets the ground, which the sun's shadow alone doesn't give you. It fades out as the
// plane lifts off or tips over.
let patch;
export function underneath() {
  return (patch ||= new T.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    polygonOffset: true,
    polygonOffsetFactor: -6,
    polygonOffsetUnits: -24,
    vertexShader: `attribute float aDark; varying vec2 vQ; varying float vDark;
      void main(){ vQ = uv * 2. - 1.; vDark = aDark * (1. - smoothstep(.2, 2.5, modelMatrix[3].y)) * smoothstep(.9, .98, modelMatrix[1].y);
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }`,
    fragmentShader: `varying vec2 vQ; varying float vDark;
      void main(){ float k = max(0., 1. - dot(vQ, vQ)); gl_FragColor = vec4(.035, .03, .025, k * k * vDark); }`,
  }));
}

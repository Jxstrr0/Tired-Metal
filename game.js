// Play: the bench, the test flight, the storms and the airline.
import * as T from 'three';
import * as M from './sim.js';
import { buildPlane } from './plane.js';
import { makeStrip, makeMap, SITES, HOME } from './world.js';
import * as Snd from './sound.js';
const $ = s => document.querySelector(s), sheet = $('#sheet'), big = $('#big'), hud = $('#hud'), tags = $('#tags'), money = v => (v < 0 ? '−' : '') + '$' + Math.abs(v).toFixed(1) + 'M', n0 = v => Math.round(v).toLocaleString('en-CA'), clamp = (v, a, b) => Math.max(a, Math.min(b, v)), lerp = (a, b, t) => a + (b - a) * t, plural = (n, w) => `${n} ${w}${n === 1 ? '' : 's'}`;
const calm = matchMedia('(prefers-reduced-motion: reduce)').matches;
const R = new T.WebGLRenderer({ canvas: $('#c'), antialias: true, powerPreference: 'high-performance' }); R.setPixelRatio(Math.min(2, devicePixelRatio)); R.shadowMap.enabled = true; R.shadowMap.type = T.PCFSoftShadowMap; R.toneMapping = T.NoToneMapping;
const cam = new T.PerspectiveCamera(42, 1, .3, 6000), strip = makeStrip(); let map;
// ---- the game's state (saved in this browser) ----
const FIRST = { seats: 24, span: 18.5, hp: 1050, fuel: 1300, frame: .85, fat: true, eng: 0 }, KEY = 'airline-test-1';
let S = M.newGame(), D = { ...FIRST }, route = 0, part = 'span', known = null, tries = 0, view = '', trade = false, rep = null, stormSeen = false, brokeOne = false;
const save = () => { try { localStorage.setItem(KEY, JSON.stringify({ S: { ...S }, D, tries, stormSeen, brokeOne })); } catch { } };
// ---- 3D things ----
let P, mode = 'bench', t = 0, F = {}, bits = [], puffs = [], chutes = [], orbit = 2.35, tilt = .2, spinIdle = 0, shake = 0, look = new T.Vector3(), eye = new T.Vector3(-20, 8, 20), snapCam = true;
const cube = new T.BoxGeometry(1, 1, 1), puffG = new T.IcosahedronGeometry(1, 1);
function setPlane(d = D, mk = S.mk + 1, tired = 0) { P?.dispose(); P = buildPlane(d, mk, tired); strip.scene.add(P.root); P.root.position.set(0, 0, 0); }
function clearBits() { [...bits.map(b => b.o), ...puffs.map(b => b.o), ...chutes.map(c => c.o)].forEach(o => o.removeFromParent()); bits = []; puffs = []; chutes = []; }
function puff(x, y, z, s = 1.5, c = '#d8cbb4', n = 1) { for (let i = 0; i < n; i++) { if (puffs.length > 70) { puffs.shift().o.removeFromParent(); } const o = new T.Mesh(puffG, new T.MeshBasicMaterial({ color: c, transparent: true, opacity: .75 })); o.position.set(x + (Math.random() - .5) * s * 2, y + Math.random() * s, z + (Math.random() - .5) * s * 2); strip.scene.add(o); puffs.push({ o, s: s * (.6 + Math.random() * .8), a: 0, v: new T.Vector3((Math.random() - .5) * 4, 2 + Math.random() * 3, (Math.random() - .5) * 4) }); } }
function chips(p, v, n = 14, cols = ['#f5f4ef', '#d9352b', '#aeb6bf']) { for (let i = 0; i < n; i++) { const o = new T.Mesh(cube, new T.MeshStandardMaterial({ color: cols[i % cols.length] })); o.scale.set(.2 + Math.random() * 1.1, .06 + Math.random() * .1, .2 + Math.random() * .6); o.position.copy(p); strip.scene.add(o); bits.push({ o, v: new T.Vector3(v.x * (.5 + Math.random() * .6) + (Math.random() - .5) * 14, v.y + Math.random() * 11, v.z + (Math.random() - .5) * 16), w: new T.Vector3(Math.random() * 12 - 6, Math.random() * 12 - 6, Math.random() * 12 - 6), r: .15 }); } }
function throwPart(o, v, w, r = .8) { strip.scene.attach(o); bits.push({ o, v, w, r }); }
const wp = o => o.getWorldPosition(new T.Vector3());
// ---- flying ----
const ROLL = 5.6;
function takeoff(d, r, kind = 'test') {
  Snd.wake(); clearBits(); setPlane(d, kind === 'test' ? S.mk + 1 : F.mk || S.mk); strip.weather(false); const s = M.stats(d); F = { d, r, s, kind, need: s.need(r.soft), x: 0, v: 0, y: 0, g: 1, max: 1, head: 0, bank: 0, pitch: 0, pos: new T.Vector3() };
  F.acc = s.vl ** 2 / 2 / F.need; F.rate = Math.sqrt(2 * F.need / F.acc) / ROLL; mode = 'roll'; t = 0; sheet.innerHTML = ''; hint(''); say(`${n0(r.strip)} m`, 'of runway left'); paintHud();
}
const say = (b, s = '') => { big.innerHTML = b || s ? `<b>${b}</b><span>${s}</span>` : ''; }, hint = () => { };
function endFlight(result) { mode = 'over'; F.result = result; t = 0; }
function fly(dt) {
  const { d, r, s } = F; t += dt; const pl = P.root;
  if (mode === 'roll') {
    const h = dt * F.rate; F.v += F.acc * h; F.x += F.v * h; P.spin(20, dt); Snd.engine(1, F.x / r.strip * .5);
    P.plane.position.y = P.H + Math.sin(t * 31) * (r.soft ? .035 : .008) * Math.min(1, F.x / 80); P.bend(lerp(-.012 * d.span / 2, d.span * .012, (F.v / s.vl) ** 2));
    if (r.soft && Math.random() < dt * 40 && !calm) puff(F.x - P.L * .3, .4, (Math.random() < .5 ? 1 : -1) * 2, .7 + F.v * .02, '#d3bd99');
    say(`${n0(Math.max(0, r.strip - F.x))} m`, 'of runway left');
    if (r.soft && !d.fat && F.x > Math.min(260, F.need * .4)) { Snd.pop(); F.why = 'tires'; collapse(.7); return; }
    if (F.v >= s.vl && F.x <= r.strip + 8) { mode = 'climb'; t = 0; F.x0 = F.x; }
    else if (F.x > r.strip + 12) { F.why = 'runway'; collapse(1); return; }
    pl.position.set(F.x, 0, 0);
  } else if (mode === 'climb') {
    const v = Math.min(80, s.vl * 1.15) * 1.6; F.x += v * dt; F.y += Math.min(46, 13 + t * 15) * dt * (t < 1 ? t : 1); F.pitch = lerp(F.pitch, t < 3.1 ? .24 : .02, dt * 2.2); P.gearUp(clamp(1.7 - t, 0, 1)); P.spin(20, dt); P.bend(d.span * .016); Snd.engine(.85, .5);
    pl.position.set(F.x, F.y, 0); pl.rotation.set(0, 0, F.pitch); say(t < 1.8 ? 'She flies' : '', t < 1.8 ? `Off the ground in ${n0(F.need)} m` : '');
    if (t > 3.9) { mode = 'pull'; t = 0; F.pos.copy(pl.position); F.vfly = v; pullSheet(); }
  } else if (mode === 'pull' || mode === 'storm') {
    if (mode === 'pull') { F.g = F.hold ? F.g + dt * (.75 - .1 * Math.min(3, F.g - 1)) : lerp(F.g, 1, dt * 2.5); if (F.hold) F.max = Math.max(F.max, F.g); }
    else { const k = t / 5.2, env = Math.sin(clamp(k, 0, 1) * Math.PI) ** .7; F.g = 1 + (F.peak - 1) * Math.max(0, env) * (.72 + .28 * Math.sin(t * 7)); if (k > .42 && k < .6) F.g = lerp(F.g, F.peak, .8); if (Math.random() < dt * .7) { Snd.thunder(); R.domElement.style.filter = 'brightness(1.7)'; setTimeout(() => R.domElement.style.filter = '', 70); } }
    const g = Math.max(1, F.g), stress = g / F.limit, wob = mode === 'storm' ? Math.sin(t * 5.3) * .3 : 0; F.bank = lerp(F.bank, mode === 'storm' ? wob : Math.acos(clamp(1 / g, .2, 1)), dt * 5); F.head += (mode === 'storm' ? wob * .2 : 9.8 * Math.sqrt(g * g - 1) / F.vfly * 1.4) * dt;
    F.pos.x += Math.cos(F.head) * F.vfly * dt; F.pos.z += Math.sin(F.head) * F.vfly * dt; if (F.pos.y < 150) F.pos.y += 12 * dt; if (F.pos.length() > 1900) F.pos.multiplyScalar(.0 + 1 - dt * .02);
    pl.position.copy(F.pos); if (mode === 'storm') pl.position.y += Math.sin(t * 4.1) * 3; pl.rotation.order = 'YZX'; pl.rotation.set(F.bank, -F.head, .05); P.spin(20, dt);
    P.bend(d.span * (.015 + .16 * Math.max(0, g - 1) / Math.max(2, F.limit) + (stress > .85 ? Math.sin(t * 60) * .004 : 0))); shake = Math.max(shake, clamp(stress - .7, 0, .4) * 1.6); Snd.engine(.8, .3 + stress * .6);
    F.creak = (F.creak || 0) - dt; if (stress > .55 && F.creak < 0) { Snd.creak(clamp(stress, 0, 1)); F.creak = .5 - stress * .38; }
    if (mode === 'pull') { gauge(); if (F.g >= F.limit) { F.why = 'wings'; brokeOne = true; known = { exact: s.limit }; snapWing(); } }
    else { say(g.toFixed(1) + ' g', F.limit < F.peak ? '' : `Wings good for ${F.limit.toFixed(1)} g`); if (F.fail && g >= Math.min(F.limit, F.peak * .97)) { tearTip(); F.fail = false; F.torn = true; } if (t > 5.4) endFlight('storm'); }
  } else if (mode === 'fall') {
    F.vy -= 9.8 * dt * 1.6; F.pos.x += Math.cos(F.head) * F.vfly * .7 * dt; F.pos.z += Math.sin(F.head) * F.vfly * .7 * dt; F.pos.y += F.vy * dt; pl.position.copy(F.pos); pl.rotation.x += F.side * 5.2 * dt; pl.rotation.z -= .32 * dt; P.spin(9, dt); if (!calm) puff(F.pos.x, F.pos.y, F.pos.z, 1.1, '#5d636b'); Snd.engine(.5, 1);
    if (t > .7 && !chutes.length) for (let i = 0; i < 2; i++) chute(i); if (F.pos.y < 2) { F.pos.y = 0; Snd.crash(); shake = 1.4; puff(F.pos.x, 1, F.pos.z, 7, '#8d7f69', 14); puff(F.pos.x, 3, F.pos.z, 5, '#4b4f55', 9); const v = new T.Vector3(Math.cos(F.head) * 24, 12, Math.sin(F.head) * 24); chips(pl.position.clone().setY(2), v, 26); [...P.wings.map(w => w.w), P.tail, P.body].forEach(o => { if (o.parent && !bits.some(b => b.o === o)) throwPart(o, v.clone().multiplyScalar(.4 + Math.random() * .7).add(new T.Vector3((Math.random() - .5) * 14, Math.random() * 8, (Math.random() - .5) * 14)), new T.Vector3(Math.random() * 5 - 2, Math.random() * 4 - 2, Math.random() * 5 - 2), 1); }); endFlight('broke'); say('Snapped', `at ${s.limit.toFixed(1)} g`); }
  } else if (mode === 'slide') {
    F.v = Math.max(0, F.v - F.stop * dt); F.x += F.v * dt; F.slew += F.slewV * dt * (F.v / F.v0); pl.position.set(F.x, 0, F.why === 'tires' ? Math.sin(F.slew) * 7 : 0); pl.rotation.set(F.lean, F.slew, -.05); P.plane.position.y = lerp(P.plane.position.y, P.r * .95, dt * 7); P.spin(F.v > 12 ? 5 : 0, dt); Snd.engine(F.v / F.v0 * .5, F.v / F.v0); if (F.v > 6 && !calm && Math.random() < dt * 60) puff(F.x, .3, pl.position.z, 2.2, r.soft ? '#cbb48f' : '#a9a18d');
    if (F.why === 'runway' && F.x > r.strip + 78 - P.L / 2 && !F.hit) { F.hit = true; F.v *= .55; Snd.crash(); Snd.snap(); shake = 1.6; for (const w of P.wings) { throwPart(w.w, new T.Vector3(8, 7 + Math.random() * 5, w.side * 5), new T.Vector3(1 + Math.random(), w.side * -4, 2), .5); } const q = new T.Vector3(F.x + P.L / 2, 3, 0); chips(q, new T.Vector3(18, 5, 0), 20); chips(q, new T.Vector3(14, 8, 0), 26, ['#2f5a3c', '#3d6b45', '#6a4a30']); puff(q.x, 2, 0, 5, '#9aa583', 10); }
    if (F.v <= .01) endFlight('crash');
  }
}
function collapse(k) { mode = 'slide'; t = 0; F.v0 = F.v = F.v * .95; const run = F.why === 'runway' ? 105 : 75; F.stop = F.v0 ** 2 / 2 / run; F.slew = 0; F.slewV = F.why === 'tires' ? .5 : .06; F.lean = F.why === 'tires' ? .1 : 0; Snd.crash(); shake = 1; P.wheels.forEach((w, i) => throwPart(w, new T.Vector3(F.v0 * .8, 6 + i * 2, (i - 1) * 6), new T.Vector3(2, 1, -9), .4)); chips(new T.Vector3(F.x + 3, 1.5, 0), new T.Vector3(F.v0 * .6, 3, 0), 10, ['#23272e', '#aeb6bf']); puff(F.x, .5, 0, 3, '#cbb48f', 8); say(F.why === 'tires' ? 'Tires gone' : 'Out of runway', ''); }
function snapWing() {
  Snd.snap(); shake = 2; mode = 'fall'; t = 0; F.vy = 5; const w = P.wings[F.head % 2 > 1 ? 0 : 1]; F.side = -w.side; const dir = new T.Vector3(Math.cos(F.head), 0, Math.sin(F.head)).multiplyScalar(F.vfly * .55); chips(wp(w.e), dir, 22);
  throwPart(w.w, dir.clone().add(new T.Vector3(0, 16, 0)), new T.Vector3(3, 2, 4), .6); say('SNAP', `at ${F.s.limit.toFixed(1)} g`); sheet.innerHTML = ''; try { navigator.vibrate?.(80); } catch { }
}
function tearTip() { Snd.snap(); shake = 1.6; const w = P.wings[0], dir = new T.Vector3(Math.cos(F.head), 0, Math.sin(F.head)).multiplyScalar(F.vfly * .5); chips(wp(w.tk), dir, 18); throwPart(w.tk, dir.clone(), new T.Vector3(5, 3, 2), .4); throwPart(w.e, dir.clone().multiplyScalar(.9), new T.Vector3(3, 2, 6), .5); F.smoke = 1; }
function chute(i) { const o = new T.Group(), a = new T.Mesh(new T.SphereGeometry(3.4, 14, 6, 0, 6.283, 0, 1.35), new T.MeshStandardMaterial({ color: i ? '#f28a1e' : '#fff', side: 2 })); a.position.y = 5; const b = new T.Mesh(cube, new T.MeshStandardMaterial({ color: '#14243a' })); b.scale.set(.6, 1.5, .6); o.add(a, b); o.position.copy(F.pos).add(new T.Vector3(-12 - i * 13, 8 + i * 6, 6 - i * 12)); strip.scene.add(o); chutes.push({ o }); }
function loose(dt) {
  for (const b of bits) { if (b.still) continue; b.v.y -= 19 * dt; b.o.position.addScaledVector(b.v, dt); b.o.rotation.x += b.w.x * dt; b.o.rotation.y += b.w.y * dt; b.o.rotation.z += b.w.z * dt; if (b.o.position.y < b.r && b.v.y < 0) { b.o.position.y = b.r; b.v.y *= -.32; b.v.x *= .72; b.v.z *= .72; b.w.multiplyScalar(.6); if (b.v.length() < 1.5) b.still = true; } }
  for (let i = puffs.length; i--;) { const p = puffs[i]; p.a += dt; p.o.position.addScaledVector(p.v, dt); p.o.scale.setScalar(p.s * (.5 + p.a * 1.7)); p.o.material.opacity = .7 * (1 - p.a / 1.7); if (p.a > 1.7) { p.o.removeFromParent(); p.o.material.dispose(); puffs.splice(i, 1); } }
  for (const c of chutes) if (c.o.position.y > 1) { c.o.position.y -= 7 * dt; c.o.rotation.z = Math.sin(t * 2 + c.o.position.x) * .12; }
}
function camera(dt) {
  const W = innerWidth, H = innerHeight, wide = W >= 900, sh = sheet.offsetHeight, onMap = mode === 'map' || mode === 'year';
  cam.aspect = W / H; const px = wide && sh ? 460 : 0, py = wide ? 0 : sh; cam.fov = onMap ? 40 : W < H ? 50 : 40; cam.clearViewOffset(); cam.setViewOffset(W, H, -px / 2, py / 2 - (onMap ? 0 : 18), W, H); cam.updateProjectionMatrix();
  if (onMap) { const f = clamp(1.25 * (H / Math.max(260, H - py)) * Math.max(1, .62 / (W / Math.max(260, H - py))) * .68, .8, 2.3); cam.position.set(0 + Math.sin(t * .1) * .6, 27 * f, 25 * f); cam.lookAt(0, 0, -2.6); return; }
  let L = new T.Vector3(), E = new T.Vector3(), k = 1 - Math.exp(-dt * 5); const p = P.root.position;
  if (mode === 'bench') { orbit += spinIdle * dt; const vis = wide ? 1 : (H - py) / H, d = (wide ? 1.75 : 1.17) * Math.max(P.span, P.L) * (W < H ? 1.12 / Math.max(.42, W / H * 1.05) * .92 : .95) / Math.sqrt(Math.max(.5, vis * 1.35)); L.set(0, P.H + .4, 0); E.set(Math.cos(orbit) * d * Math.cos(tilt), P.H + Math.sin(tilt) * d + .5, Math.sin(orbit) * d * Math.cos(tilt)); k = 1 - Math.exp(-dt * 9); }
  else if (mode === 'roll') { L.copy(p).add({ x: 7, y: 4, z: 0 }); E.set(p.x - 30 + t * 1.6, 8, 24 - t); }
  else if (mode === 'climb') { L.copy(p).add({ x: 3, y: 2, z: 0 }); E.set(p.x - 36 + t * 3, p.y + 3, 26); k = 1 - Math.exp(-dt * 7); }
  else if (mode === 'pull' || mode === 'storm') { const a = F.head + 3.5 + (mode === 'storm' ? 2.2 : 0), d = Math.max(26, P.span * 1.55); L.copy(p); E.set(p.x + Math.cos(a) * d, p.y + 7, p.z + Math.sin(a) * d); k = 1 - Math.exp(-dt * 10); }
  else if (mode === 'fall') { L.copy(p); E.set(p.x - Math.cos(F.head) * 44, Math.max(9, p.y + 12), p.z - Math.sin(F.head) * 44); k = 1 - Math.exp(-dt * 4); }
  else if (mode === 'slide') { L.set(p.x + 6, 3, p.z); E.set(p.x - 26, 11, 27); }
  else { L.copy(F.result === 'storm' ? p : p).add({ x: 0, y: 2, z: 0 }); E.copy(eye); }
  if (snapCam) k = 1, snapCam = false; if (mode === 'pull' || mode === 'climb' || mode === 'roll' || mode === 'storm') { const v = p.clone().sub(F.last || p); eye.add(v); look.add(v); } F.last = p.clone();
  look.lerp(L, k); eye.lerp(E, k); eye.y = Math.max(1.6, eye.y); cam.position.copy(eye); if (shake > .02 && !calm) { cam.position.x += (Math.random() - .5) * shake; cam.position.y += (Math.random() - .5) * shake; } shake *= Math.exp(-dt * 4.5); cam.lookAt(look);
  strip.sun.position.copy(p).add({ x: -40, y: 70, z: 45 }); strip.sun.target.position.copy(p);
}
// ---- screens ----
function paintHud() {
  const air = view !== 'intro' && !['roll', 'climb', 'pull', 'fall', 'slide', 'storm'].includes(mode);
  hud.innerHTML = (view === 'intro' ? '<span class="pill num">Tired Metal</span>' : `<span class="pill">${S.year > M.YEARS[1] ? M.YEARS[1] : S.year}</span><span class="pill" id="cash">${money(S.cash)}</span>`) + `<button id="mute">${Snd.on ? 'Sound on' : 'Sound off'}</button>` + (air && S.planes.length && view === 'bench' ? '<button id="back">Airline</button>' : '');
  $('#mute').onclick = () => { Snd.wake(); Snd.setOn(!Snd.on); paintHud(); }; if ($('#back')) $('#back').onclick = airline;
}
function show(v, html, m) { view = v; if (m) mode = m; sheet.innerHTML = html; sheet.scrollTop = 0; paintHud(); }
const on = (sel, fn) => sheet.querySelectorAll(sel).forEach(b => b.onclick = e => { Snd.wake(); Snd.tick(); fn(b, e); });
function toStrip(d = D) { tags.innerHTML = ''; strip.weather(false); clearBits(); strip.set(M.ROUTES[route]); setPlane(d); P.bend(-.012 * d.span / 2); say(''); Snd.engine(0); snapCam = true; }
function intro() {
  mode = 'bench'; orbit = 2.2; toStrip(); show('intro', `<h1>This plane has 800 m of gravel to get off the ground</h1><p>Past that, it's trees. Think it'll make it?</p><button class="go" style="width:100%" id="go">Take off</button>`);
  on('#go', () => takeoff(D, M.ROUTES[0]));
}
const PARTS = { seats: ['Body', d => `${d.seats} seats`, 'More seats earn more, but every one adds weight.'], span: ['Wings', d => `${d.span} m wide`, 'Bigger wings lift off sooner. They bend more and fly slower.'], hp: ['Engines', d => `2 × ${n0(d.hp)} hp`, 'More power, shorter take-off. Costs more and drinks fuel.'], fuel: ['Fuel', d => `${n0(d.fuel)} kg`, 'Goes farther, weighs more.'], frame: ['Frame', d => d.frame < .9 ? 'Built light' : d.frame < 1.2 ? 'Built solid' : 'Room to grow', 'A stronger frame costs more now. It survives storms and takes new engines later.'], fat: ['Tires', d => d.fat ? 'Fat tires' : 'Skinny tires', 'Fat tires handle gravel. Skinny ones are faster and cheaper.'] };
const yrs = y => y > 20 ? '20+ years' : y < 1.5 ? 'about a year' : `about ${Math.round(y)} years`;
const status = (d, r) => { const f = M.fit(d, r); return !f.tires ? 'needs fat tires' : !f.runway ? 'too short' : !f.range ? 'too far' : 'can fly it'; };
function checks() {
  const r = M.ROUTES[route], s = M.stats(D), f = M.fit(D, r, s), k = known, st = f.storm;
  const wing = !k ? ['q', 'Not tested', `storms hit ${st.toFixed(1)} g`] : k.exact ? [k.exact < st ? 'bad' : '', `Snaps at ${k.exact.toFixed(1)} g`, k.exact < st ? `storms hit ${st.toFixed(1)} g` : `metal lasts ${yrs(M.lasts(D, r, s))}`] : [k.safe < st ? 'q' : '', `Held ${k.safe.toFixed(1)} g`, `storms hit ${st.toFixed(1)} g`];
  return `<div class="ck ${f.runway && f.tires ? '' : 'bad'}"><b>${f.tires ? n0(f.need) + ' m' : 'Fat tires'}</b>${f.tires ? `to lift off, of ${n0(r.strip)} m` : 'needed on gravel'}</div><div class="ck ${f.range ? '' : 'bad'}"><b>${n0(s.range)} km</b>range, needs ${n0(f.rn)}${r.noFuel ? ' (no fuel there)' : ''}</div><div class="ck ${wing[0]}"><b>${wing[1]}</b>${wing[2]}</div>`;
}
function bench(msg) {
  if (mode !== 'bench' || !P) { mode = 'bench'; toStrip(); }
  const lim = M.LIMITS[part];
  show('bench', `${msg ? `<p style="color:var(--ink);font-weight:600">${msg}</p>` : ''}<div class="tabs">${M.ROUTES.map((r, i) => `<button data-r="${i}" class="${i === route ? 'on' : ''}">${r.name}<i></i></button>`).join('')}</div><div class="checks"></div>
  <div class="parts">${Object.entries(PARTS).map(([k, v]) => `<button data-p="${k}" class="${k === part ? 'on' : ''}">${v[0]}</button>`).join('')}</div>
  <div class="dial"><b class="num" id="val"></b><span>${PARTS[part][2]}</span></div>
  ${part === 'fat' ? `<div class="row" style="margin:6px 0"><button class="${D.fat ? '' : 'alt'}" data-fat="1">Fat</button><button class="${D.fat ? 'alt' : ''}" data-fat="">Skinny</button></div>` : `<input type="range" id="sl" aria-label="${PARTS[part][0]}" min="${lim[0]}" max="${lim[1]}" step="${lim[2]}" value="${D[part]}">`}
  <div class="row" style="margin-top:4px"><button class="${known ? 'alt' : 'go'}" id="test">Test fly</button><button class="${known ? 'go' : 'alt'}" id="build"></button></div>`, 'bench');
  const re = () => { $('.checks').innerHTML = checks(); $('#val').textContent = PARTS[part][1](D); sheet.querySelectorAll('[data-r] i').forEach((i, j) => i.textContent = status(D, M.ROUTES[j])); $('#build').textContent = `Build, ${money(M.stats(D).price)}`; }; re();
  let last = D[part]; const change = v => { D[part] = v; known = null; re(); setPlane(); if (v !== last) { Snd.tick(); last = v; } $('#test').className = 'go'; $('#build').className = 'alt'; };
  if ($('#sl')) { let q; $('#sl').oninput = e => { Snd.wake(); const v = +e.target.value; q ??= requestAnimationFrame(() => { q = null; if (view === 'bench' && $('#sl')) change(+$('#sl').value); }); if (!isFinite(v)) return; }; }
  on('[data-fat]', b => { change(!!b.dataset.fat); bench(); }); on('[data-p]', b => { part = b.dataset.p; bench(); }); on('[data-r]', b => { route = +b.dataset.r; strip.set(M.ROUTES[route]); bench(); });
  on('#test', () => takeoff({ ...D }, M.ROUTES[route])); on('#build', build); save();
}
function pullSheet() { F.limit = F.s.limit; F.hold = false; const st = M.storm(F.s, F.r); F.st = st; show('pull', `<h2>Now find out how strong it is</h2><div id="gauge"><i></i><em style="left:${st / 6 * 100}%"><span>Storms at ${F.r.name}, ${st.toFixed(1)} g</span></em></div><button class="go" id="hold">Hold to pull harder</button><button class="alt" style="width:100%;margin-top:8px" id="land">That's enough, land it</button>`, 'pull');
  const h = $('#hold'); h.onpointerdown = e => { e.preventDefault(); try { h.setPointerCapture(e.pointerId); } catch { } Snd.wake(); F.hold = true; }; h.onpointerup = h.onpointercancel = h.onlostpointercapture = () => F.hold = false; h.oncontextmenu = e => e.preventDefault(); h.onkeydown = e => { if (e.key === ' ' || e.key === 'Enter') { e.preventDefault(); F.hold = true; } }; h.onkeyup = () => F.hold = false;
  on('#land', () => { known = known?.exact ? known : { safe: F.max }; Snd.good(); mode = 'over'; F.result = 'landed'; tested(); }); }
function gauge() { const i = $('#gauge i'); if (i) { i.style.width = clamp(F.g / 6 * 100, 2, 100) + '%'; const s = F.g / F.limit; i.style.background = s > .85 ? 'var(--red)' : s > .65 ? '#f28a1e' : ''; } say(F.g.toFixed(1) + ' g', F.max > F.st ? 'Stronger than the storms here' : F.hold ? '' : 'Bend it until you trust it, or until it breaks'); }
function tested() {
  const { r, s, why } = F; tries++; let h, p, go; say('');
  if (F.result === 'landed') { const okS = F.max >= F.st; h = okS ? 'It can take the weather' : `It held ${F.max.toFixed(1)} g`; p = okS ? `You pulled ${F.max.toFixed(1)} g and storms at ${r.name} reach about ${F.st.toFixed(1)}. Whatever it has past that is room to grow.` : `Storms at ${r.name} reach about ${F.st.toFixed(1)} g, so you don't know yet. Pull harder next time, or build it stronger.`; }
  else if (why === 'wings') { const m = s.limit - F.st; h = `The wings let go at ${s.limit.toFixed(1)} g`; p = m < 0 ? `Storms at ${r.name} reach ${F.st.toFixed(1)} g. In service, that would have been full of people. Shorter wings or a stronger frame would fix it.` : m < .35 ? `That's only just past the ${F.st.toFixed(1)} g storms at ${r.name}. Every flight will tire the metal, and it'll crack in ${yrs(M.lasts(F.d, r, s))}.` : `Storms at ${r.name} only reach ${F.st.toFixed(1)} g, so the metal should last ${yrs(M.lasts(F.d, r, s))} there. Both pilots landed safely.`; }
  else if (why === 'tires') { h = 'Skinny tires, soft gravel'; p = 'They dug in and tore the wheels off. Gravel needs fat tires.'; part = 'fat'; }
  else { h = `It needed ${n0(F.need)} m. You had ${n0(r.strip)}.`; p = tries === 1 ? 'Everyone walked away. Bigger wings would lift it sooner. So would stronger engines, or less weight.' : 'Bigger wings, more power or less weight. Pick one.'; part = 'span'; }
  if (S.planes.length + tries > 1 && F.result !== 'landed') { S.cash -= .2; p += ' A new test plane costs $0.2M.'; }
  show('result', `<h1>${h}</h1><p>${p}</p><button class="go" style="width:100%" id="fix">${F.result === 'landed' || (why === 'wings' && s.limit > F.st + .35) ? 'Back to the plane' : 'Fix the plane'}</button>`, 'over'); on('#fix', () => { mode = ''; bench(); }); save();
}
function build() {
  const s = M.stats(D), can = M.ROUTES.filter(r => M.fit(D, r).ok), old = S.planes.filter(p => p.mk && S.mk), gain = trade ? old.reduce((a, p) => a + M.resale(p, S.year), 0) : 0, max = Math.min(6 - (trade ? 0 : S.planes.length), Math.floor((S.cash + gain) / s.price + 1e-6));
  const why = !can.length ? "It can't fly any of your three routes yet. Check the red numbers." : max < 1 ? `One costs ${money(s.price)} and you have ${money(S.cash + gain)}. Make it cheaper, or fly another year first.` : '';
  show('build', `<h1>${why ? 'Not yet' : 'How many?'}</h1><p>${why || `Each one costs ${money(s.price)}. It can fly to ${can.map(r => r.name).join(', ').replace(/, ([^,]*)$/, ' and $1')}.${known ? '' : ' You never tested the wings.'}`}</p>${old.length ? `<button class="opt" id="tr">${trade ? '✓ Trading in' : 'Trade in'} the old ${old.length === 1 ? 'plane' : 'planes'}<small>Worth ${money(old.reduce((a, p) => a + M.resale(p, S.year), 0))} toward the new ones.</small></button>` : ''}${why ? '' : Array.from({ length: Math.min(max, 4) }, (_, i) => `<button class="opt" data-n="${i + 1}">${plural(i + 1, 'plane')}<small>${money(s.price * (i + 1))}, leaves ${money(S.cash + gain - s.price * (i + 1))}</small></button>`).join('')}<div class="row"><button class="alt" id="no">Back to the plane</button></div>`);
  on('#tr', () => { trade = !trade; build(); }); on('#no', () => bench()); on('[data-n]', b => { if (trade) { S.cash += gain; S.planes = []; } S.mk++; M.buy(S, D, +b.dataset.n, S.mk); trade = false; M.assign(S); Snd.good(); save(); airline(); });
}
// ---- the airline ----
let fleet = [];
function toMap() { map ??= makeMap(); fleet.forEach(f => f.P.dispose()); say(''); Snd.engine(0); fleet = S.planes.map((p, i) => { const q = buildPlane(p.d, p.mk, p.tired); q.root.scale.setScalar(.15); q.root.traverse(o => o.frustumCulled = false); map.scene.add(q.root); return { P: q, p, ph: i * .37 }; }); mode = 'map'; t = 0; tags.innerHTML = M.ROUTES.map(r => `<div class="tag">${r.name}</div>`).join('') + '<div class="tag" style="background:var(--red)">Home</div>'; }
function placeFleet(dt, going) {
  const parked = [0, 0, 0, 0]; for (const f of fleet) {
    const i = f.p.route, o = f.P.root; if (going && i != null) { const r = M.ROUTES[i], a = HOME, b = SITES[i], len = Math.hypot(a[0] - b[0], a[1] - b[1]), sp = M.stats(f.p.d).kmh / 450 * 8.5 / len * .5; f.ph += dt * sp * ((f.p.out || 0) > t / 6.5 ? .0 : 1); let k = f.ph % 2, back = k > 1; k = back ? 2 - k : k; const e = k * k * (3 - 2 * k), h = Math.sin(e * Math.PI) * len * .14, ang = Math.atan2(-(b[1] - a[1]), b[0] - a[0]) + (back ? Math.PI : 0);
      o.position.set(lerp(a[0], b[0], e), .4 + h + .05, lerp(a[1], b[1], e)); o.rotation.set(0, ang, Math.cos(e * Math.PI) * .3 * (back ? -1 : 1) * (h > .05 ? 1 : 0)); f.P.spin(20, dt); f.P.gearUp(h < .4 ? 1 : 0); const tr = Math.floor(f.ph); if (tr !== f.tr) { if (f.tr != null) Snd.coin(); f.tr = tr; } }
    else { const at = i == null ? 3 : i, c = at === 3 ? HOME : SITES[at], n = parked[at]++; o.position.set(c[0] - 1.6 + n * 2.3, .4, c[1] + 1.5); o.rotation.set(0, .5, 0); f.P.gearUp(1); } }
  const v = new T.Vector3(), H = innerHeight; [...tags.children].forEach((e, i) => { const c = i === 3 ? HOME : SITES[i]; v.set(c[0], 2.6, c[1] - 1.2).project(cam); const x = (v.x + 1) / 2 * innerWidth, y = (1 - v.y) / 2 * H; e.style.left = clamp(x, 48, innerWidth - 48) + 'px'; e.style.top = Math.max(y, 90) + 'px'; });
}
function airline() {
  if (S.cash < -3) return finish(true); if (S.year > M.YEARS[1]) return finish();
  if (mode !== 'map') toMap(); const cr = M.newlyCracked(S); if (cr.length) return cracks(cr); if (S.year === M.NEW_ENGINE && !S.engineSeen) return engineCard();
  const fc = M.forecast(S), sum = fc.reduce((a, x) => a + x.profit, 0) - .3, free = S.planes.filter(p => p.route == null);
  show('air', `${S.mk && !S.log.length ? '<p style="color:var(--ink);font-weight:600">Your planes are on the routes that suit them. Move them if you know better.</p>' : ''}${fc.map((x, i) => { const n = S.planes.filter(p => p.route === i).length, fits = S.planes.some(p => M.fit(p.d, x.r).ok), left = x.want - x.carried; return `<div class="rt"><h2>${x.r.name}</h2><div class="step"><button data-m="${i}" aria-label="One less at ${x.r.name}" ${n ? '' : 'disabled'}>−</button><span class="num">${n}</span><button data-a="${i}" aria-label="One more at ${x.r.name}" ${fits && free.some(p => M.fit(p.d, x.r).ok) ? '' : 'disabled'}>+</button></div><small>${n ? `${n0(x.carried)} of ${n0(x.want)} people a day${left > 12 ? `, <span class="bad">${n0(left)} left behind</span>` : ''}. ${x.profit < 0 ? 'Loses' : 'Makes'} about ${money(Math.abs(x.profit))} a year` : fits ? `${n0(x.want)} people a day are waiting` : `Your plane: ${status(S.planes[0]?.d || D, x.r)}`}${n ? wear(S.planes.filter(p => p.route === i)) : ''}</small></div>`; }).join('')}
  ${free.length ? `<p style="margin:8px 0 0"><b style="color:var(--red)">${plural(free.length, 'plane')} parked.</b> Tap + to send one out.</p>` : ''}<div class="row"><button class="alt" id="des">Design a plane</button><button class="go" id="yr">Fly ${S.year}</button></div>${S.planes.length && S.planes.length < 6 && S.cash >= M.stats(lastD()).price ? `<button class="alt" style="width:100%;margin-top:8px" id="more">Buy another like the last, ${money(M.stats(lastD()).price)}</button>` : ''}`);
  on('[data-m]', b => { S.planes.find(p => p.route === +b.dataset.m).route = null; airline(); }); on('[data-a]', b => { const r = +b.dataset.a; free.find(p => M.fit(p.d, M.ROUTES[r]).ok).route = r; airline(); });
  on('#des', () => redesign()); on('#more', () => { const l = S.planes.at(-1); M.buy(S, lastD(), 1, l.mk); M.assign(S); toMap(); airline(); }); on('#yr', year); save(); void sum;
}
const wear = ps => { const w = Math.max(...ps.map(p => p.tired || 0)); return `<span class="wear"><u><i style="width:${clamp(w * 100, 3, 100)}%"></i></u>${ps.some(p => p.cracked) ? '<span class="bad">Cracked, still flying</span>' : w < .05 ? 'Fresh metal' : `Metal ${Math.round(Math.min(1, w) * 100)}% worn`}</span>`; };
const lastD = () => S.planes.at(-1)?.d || D;
function redesign(msg) { D = { ...lastD(), eng: S.year >= M.NEW_ENGINE ? 1 : 0, brace: 0 }; for (const k in M.LIMITS) D[k] = clamp(D[k], M.LIMITS[k][0], M.LIMITS[k][1]); known = null; mode = ''; bench(msg); }
function year() { sheet.innerHTML = ''; mode = 'year'; view = 'year'; t = 0; rep = null; F.cash = S.cash; F.run = { ...M.forecast(S).reduce((a, x) => ({ p: a.p + x.profit }), { p: -.3 }) }; fleet.forEach(f => f.tr = null); paintHud(); hud.querySelector('.pill').textContent = S.year; }
function yearTick(dt) {
  t += dt; placeFleet(dt, true); const k = clamp(t / 6.5, 0, 1), c = $('#cash'); if (c) c.textContent = money(F.cash + F.run.p * k); const pill = hud.querySelector('.pill'); if (pill) pill.textContent = ['Winter', 'Spring', 'Summer', 'Fall'][Math.min(3, Math.floor(k * 4))] + ' ' + (S.year - (rep ? 1 : 0));
  if (k > .55 && !rep) { rep = M.flyYear(S); const bad = rep.ev[0], w = S.planes.filter(p => p.route != null && p.worst).sort((a, b) => b.worst / M.stats(b.d).limit - a.worst / M.stats(a.d).limit)[0]; if (bad || (!stormSeen && w)) { stormSeen = true; storm(bad || { p: w, r: M.ROUTES[w.route], hit: w.worst, limit: M.stats(w.d).limit, type: 'held' }); return; } }
  if (k >= 1) report();
}
function storm(e) { const d = { ...e.p.d }; if (e.type !== 'held') d.brace = 0; tags.innerHTML = ''; clearBits(); strip.set(e.r); setPlane(d, e.p.mk, e.type === 'held' ? e.p.tired : 1); strip.weather(true); P.gearUp(0); F = { ...F, d, r: e.r, s: M.stats(d), limit: e.limit, peak: e.hit, fail: e.type !== 'held', ev: e, head: .4, bank: 0, pos: new T.Vector3(-400, 160, -300), vfly: 80, g: 1, torn: false, last: null }; F.limitShown = e.limit; mode = 'storm'; view = 'storm'; t = 0; snapCam = true; Snd.thunder(); hud.innerHTML = ''; sheet.innerHTML = `<h2>Storm over ${e.r.name}</h2>`; }
function stormDone() {
  const e = F.ev, H = { held: [`It held ${e.hit.toFixed(1)} g`, `The wings are good for ${e.limit.toFixed(1)}. Everyone clapped when it landed.`], torn: [`The storm hit ${e.hit.toFixed(1)} g`, `The wings were only good for ${e.limit.toFixed(1)}. The crew got it down and everyone walked away. The repair costs ${money(e.bill || 0)}, with braces added.`], failed: ['The cracked wing gave out', `The crew got it down and everyone walked away. The repair costs ${money(e.bill || 0)}, and fewer people want to fly with you.`] }[e.type];
  say(''); show('stormdone', `<h1>${H[0]}</h1><p>${H[1]}</p><button class="go" style="width:100%" id="ok">Keep going</button>`, 'over'); on('#ok', () => { toMap(); report(); });
}
function report() {
  if (mode !== 'map') mode = 'map'; say(''); Snd.engine(0); const r = rep, y = r.year, tips = []; const left = r.routes.map(x => ({ r: x.r, n: x.want - x.carried, x })).filter(x => x.x.planes.length && x.n > 15).sort((a, b) => b.n - a.n)[0], empty = r.routes.flatMap(x => x.planes.map(([p, q]) => ({ x, f: q.carried / q.room }))).filter(a => a.f < .55).sort((a, b) => a.f - b.f)[0], un = r.routes.find(x => !x.planes.length), closest = S.planes.filter(p => p.route != null).map(p => ({ p, m: p.worst / M.stats(p.d).limit })).sort((a, b) => b.m - a.m)[0];
  if (r.ev.length) tips.push('A stronger frame or shorter wings would have ridden that storm out.');
  else if (closest && closest.m > .88) tips.push(`A storm used ${Math.round(closest.m * 100)}% of what your wings can take. Every one of those tires the metal.`);
  if (left) tips.push(`${n0(left.n)} people a day were left behind at ${left.r.name}. More seats or another plane would catch them.`); if (empty) tips.push(`You flew a lot of empty seats to ${empty.x.r.name}. A smaller plane would do.`); if (un && tips.length < 2) tips.push(`Nobody flies ${un.r.name} yet.`);
  show('report', `<h1>${y}: ${r.net >= 0 ? 'you made' : 'you lost'} ${money(Math.abs(r.net))}</h1><ul class="lines">${r.routes.filter(x => x.planes.length).map(x => `<li><span>${x.r.name}</span><b class="${x.profit < 0 ? 'neg' : ''}">${money(x.profit)}</b></li>`).join('')}${r.bills ? `<li><span>Storm repairs</span><b class="neg">${money(-r.bills)}</b></li>` : ''}</ul>${tips.slice(0, 2).map(x => `<p>${x}</p>`).join('')}<div class="row"><button class="alt" id="re">Redesign</button><button class="go" id="nx">${S.year > M.YEARS[1] ? 'See how you did' : 'On to ' + S.year}</button></div>`);
  if (S.year > M.YEARS[1]) $('#re').remove(); on('#nx', airline); on('#re', () => redesign()); save();
}
function cracks(ps) {
  const cost = ps.reduce((a, p) => a + M.fixCost(p), 0), sell = ps.reduce((a, p) => a + M.resale(p, S.year) * .7, 0), one = ps.length === 1;
  show('crack', `<h1>Tired metal</h1><p>${one ? `One of your planes has cracks` : `${ps.length} of your planes have the same cracks`}, right where the wings meet the body. ${ps.some(p => !p.d.brace) ? 'The design flies too close to its limit.' : 'The braces bought it a few more years, and now those are up.'}</p><button class="opt go" id="a">Ground ${one ? 'it' : 'them'} and fix ${one ? 'it' : 'them'}<small>${money(cost)}. ${one ? 'It misses' : 'They miss'} three months, then ${one ? 'comes' : 'come'} back stronger.</small></button><button class="opt" id="b">Keep flying<small>Free. Each plane has about a 1 in 2 chance of a wing giving out this year.</small></button><button class="opt" id="c">Scrap ${one ? 'it' : 'them'} and design a better one<small>You get ${money(sell)} back.</small></button>`);
  on('#a', () => { M.repair(S, ps); airline(); }); on('#b', airline); on('#c', () => { S.cash += sell; S.planes = S.planes.filter(p => !ps.includes(p)); const d = ps[0].d; S.planes.length || (D = { ...d }); redesign('Those cracks started at the wing root. A stronger frame, or shorter wings.'); });
}
function engineCard() {
  S.engineSeen = true; const ps = S.planes.filter(p => !p.d.eng); if (!ps.length) return redesign('The new engine is here. It pulls 20% harder and burns a third less.'); const os = ps.map(p => M.overhaul(p.d)), cost = os.reduce((a, o) => a + o.cost, 0), rm = os[0].room, sell = ps.reduce((a, p) => a + M.resale(p, S.year), 0);
  show('engine', `<h1>1991: a better engine</h1><p>It pulls 20% harder and burns a third less fuel. Fuel just got expensive, and your rivals are already ordering it.</p><button class="opt" id="a">Overhaul your ${plural(ps.length, 'plane')}<small>${money(cost)}. ${['Your light frame can only take a turned-down version, and the work takes most of the year.', 'It fits with extra bracing, slightly turned down. About five months in the shop.', 'You built in room to grow, so it bolts right on. Ten weeks in the shop.'][rm]}</small></button><button class="opt" id="b">Design a new plane around it<small>Trade in the old ${ps.length === 1 ? 'one' : 'ones'} for ${money(sell)}.</small></button><button class="opt" id="c">Fly them as they are<small>Free now. Fuel and repairs cost more every year, and seats get harder to sell.</small></button>`);
  on('#a', () => { M.doOverhaul(S, ps); toMap(); airline(); }); on('#b', () => { trade = true; redesign('The new engine is in. Size the plane around it.'); }); on('#c', airline);
}
function finish(broke) {
  if (mode !== 'map') toMap(); const w = M.worth(S); let best = 0; try { best = +localStorage.getItem(KEY + '-best') || 0; if (w > best) localStorage.setItem(KEY + '-best', w); } catch { }
  show('end', `<h1>${broke ? 'The bank took the keys' : `1994: your airline is worth ${money(w)}`}</h1><p>${broke ? 'You ran out of money. The next plane will know better.' : `You started with $10M. ${w > 28 ? "That's a serious airline." : w > 18 ? 'Solid. A better match of plane to route would push it higher.' : 'It survived. The plane was holding it back.'}`}${best > w && !broke ? ` Your best is ${money(best)}.` : ''}</p><p>${S.mk > 1 ? `It took you ${S.mk} designs.` : 'You did it all with one design.'} Next time, try ${S.planes.length > 2 ? 'one plane built to last' : 'three cheap ones'}.</p><button class="go" style="width:100%" id="again">Play again</button>`, 'map');
  on('#again', () => { S = M.newGame(); S.seed = 1 + Math.floor(Math.random() * 1e6); D = { ...FIRST }; route = 0; known = null; stormSeen = false; mode = ''; tries = 1; part = 'span'; save(); bench('A fresh $10M. This is the plane that hit the trees.'); });
}
// ---- touch and the loop ----
let drag = null; const cv = $('#c'); cv.onpointerdown = e => { drag = [e.clientX, e.clientY]; spinIdle = 0; }; addEventListener('pointermove', e => { if (!drag) return; orbit += (e.clientX - drag[0]) * .009; tilt = clamp(tilt + (e.clientY - drag[1]) * .005, .04, 1.2); drag = [e.clientX, e.clientY]; }); addEventListener('pointerup', () => drag = null); addEventListener('pointercancel', () => drag = null);
const size = () => { R.setSize(innerWidth, innerHeight, false); snapCam = true; }; addEventListener('resize', size); size();
function frame(dt) {
  if (mode === 'map') { t += dt; placeFleet(dt, false); } else if (mode === 'year') yearTick(dt); else if (['roll', 'climb', 'pull', 'fall', 'slide', 'storm'].includes(mode)) fly(dt); else if (mode === 'over') { t += dt; Snd.engine(F.result === 'storm' || F.result === 'landed' ? .4 : 0); if (F.result === 'storm' || F.result === 'landed') { F.pos.x += Math.cos(F.head) * 6 * dt; P.root.position.copy(F.pos); P.root.rotation.x *= 1 - dt * 2; P.spin(20, dt); P.bend(D.span * .016); } if (t > (F.result === 'storm' ? .3 : 1.5) && view !== 'result' && view !== 'stormdone') F.result === 'storm' ? stormDone() : tested(); }
  if (F.smoke && F.torn && (mode === 'storm' || mode === 'over') && !calm && P.wings[0]) puff(...wp(P.wings[0].w).toArray(), .7, '#4b4f55');
  loose(dt); if (mode === 'map' || mode === 'year') { camera(dt); if (!AIR.skip) R.render(map.scene, cam); } else { camera(dt); if (!AIR.skip) R.render(strip.scene, cam); }
}
let prev = 0; function loop(n) { requestAnimationFrame(loop); const dt = Math.min(.05, (n - prev) / 1000); prev = n; frame(dt); }
const AIR = window.AIR = { frame, get S() { return S; }, get D() { return D; }, get F() { return F; }, get mode() { return mode; }, get view() { return view; }, set(d) { Object.assign(D, d); known = null; bench(); }, skip: false };
let old; try { old = JSON.parse(localStorage.getItem(KEY)); } catch { }
if (old?.S?.planes?.length && old.S.year <= M.YEARS[1]) { S = old.S; ({ D, tries, stormSeen, brokeOne } = old); strip.set(M.ROUTES[0]); setPlane(); airline(); } else intro();
frame(.016); $('#boot').remove(); requestAnimationFrame(n => { prev = n; loop(n); });

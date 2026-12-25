// The airfields: where you look over a plane, test it and watch it meet the weather.
// One scene is kept and dressed again for each place. The parts it's made of are in view/world/.
import * as T from 'three';
import { drop, picture } from '../load.js';
import { daylight } from './light.js';
import { buildingMaterial } from './world/buildings.js';
import { LAKE, bumps, groundMaterial, landMesh } from './world/land.js';
import { LOOKS } from './world/places.js';
import { layOut } from './world/plan.js';
import { asphaltColour, blend, gravelColour, paintMesh, sheet } from './world/runway.js';
import { makeSky } from './world/sky.js';
import { STORMS, makeStorm } from './world/storm.js';
import { treeCards } from './world/trees.js';
import { waterMaterial } from './world/water.js';

const layer = (n) => ({ polygonOffset: true, polygonOffsetFactor: -n, polygonOffsetUnits: -n * 4 }); // flat things at one height
const GREY = '#bcbcbc'; // what a ground tile averages, so a stand-in for one changes nothing
// Stands in where a place has no picture of its own yet: full sun, open sky, no rock
const PLAIN = new T.DataTexture(new Uint8Array([255, 255, 0, 255]), 1, 1);
PLAIN.needsUpdate = true;
const STRIPS = { gravel: ['gravel', 2.3], ice: ['snow', 9], paved: ['asphalt', 7] }; // surface: [tile, metres each covers]

const SKY = { repeat: true, mipmaps: false, sharp: 1 };

export function makeStrip() {
  const scene = new T.Scene(),
    sky = makeSky(),
    dyn = new T.Group(),
    own = [], // pictures only this place uses
    light = daylight(scene),
    storm = makeStorm();
  scene.add(sky.dome, dyn, storm.group);
  picture('textures/world/sky-storm.webp', SKY); // storms don't wait
  let look = LOOKS.gravel,
    place = '',
    bad = false,
    water = null,
    shown = '', // the sky's picture
    day = null, // { name, texture }: the sky this place has when there's no storm
    flashed = null; // which way the last lightning was

  const file = (name, options) => picture(`textures/world/${name}.webp`, options);
  const tile = (name) => file('tile-' + name, { color: GREY, repeat: true });
  // Something flat at height 0, in front of anything with a lower level
  const flat = (light, kind, level) => {
    const [name, size] = STRIPS[kind] || [kind, 6];
    return groundMaterial({ tile: tile(name), size, light, ragged: true, options: layer(level) });
  };

  // What's in front is drawn first, so the phone never works out ground you can't see
  const add = (mesh, order) => (dyn.add(mesh), (mesh.renderOrder = order));

  function dress() {
    const kind = bad && (look.storm || 'rain'),
      s = STORMS[kind],
      top = s ? s.sky : look.sky[0],
      low = s ? s.fog : look.sky[1],
      fog = s ? s.fog : look.fog;
    sky.set(top, fog, s ? 0.1 : look.hazy || 0.1, s?.tint);
    storm.set(kind);
    light.set(s ? 'storm' : 'day', s ? s.light : { fog, ...look.light });
    if (flashed) sky.flash(flashed, 0);
    [scene.fog.near, scene.fog.far] = s ? s.far : look.haze;
    if (water) {
      water.uniforms.uTop.value.set(top);
      water.uniforms.uLow.value.set(low);
    }
    const name = (shown = 'sky-' + (bad ? 'storm' : look.photo || 'fair'));
    if (!bad && day?.name !== name) {
      if (day) drop(day.texture); // the last place's sky: it's 16 MB
      day = { name };
    }
    sky.photo(null);
    const photo = file(name, { ...SKY, then: (t) => shown === name && sky.photo(t) });
    if (!bad) day.texture = photo;
  }

  return {
    scene,
    light,
    len: 800,
    end: 'trees',
    newAt: 0, // when this place went up
    heightAt: () => 0, // the ground's height at (x, z)
    // Dress the scene for a route
    set(r) {
      if (place === r.id) return dress();
      dyn.traverse((m) => {
        m.geometry?.dispose();
        m.material?.dispose();
      });
      dyn.clear();
      own.splice(0).forEach(drop);
      place = r.id;
      this.newAt = performance.now();
      const l = shapes(r),
        { len, height, map } = l;
      look = l.look;
      this.len = len;
      this.end = look.end;
      this.sea = look.sea || 0;
      this.edge = look.edge;
      this.heightAt = look.land?.lakes || look.land?.rivers ? (x, z) => Math.max(LAKE, height(x, z)) : height;
      const kind = r.surface === 'ice' ? 'ice' : r.surface === 'gravel' || r.soft ? 'gravel' : 'paved',
        mine = (what, options) => own[own.push(file(`${r.id}-${what}`, options)) - 1],
        lit = look.pictures ? mine('light', { color: '#ff0', data: true, sharp: 1 }) : PLAIN;

      // the land
      let painted = () => {}; // once the ground's own picture is here
      if (!look.sea) {
        const m = groundMaterial({ tile: tile(look.tile || 'grass'), tile2: tile('rock'), size: 4.5, colour: PLAIN, light: lit });
        if (look.pictures)
          m.userData.u.tColour.value = mine('colour', {
            color: look.ground,
            sharp: 1,
            then: () => painted(),
          });
        add(wear(l.land, m), 4);
      }
      // the strip
      const side = flat(lit, look.tile || 'grass', 1),
        top = flat(lit, kind, 3),
        lines = flat(lit, kind, 4),
        main = look.strip || (kind === 'gravel' ? '#b39a78' : '#505458');
      const wide = [[-34, 0], [-29, 0.8], [-15, 1], [15, 1], [29, 0.8], [34, 0]];
      const mown = sheet(-75, len + 40, wide, () => look.shoulder, side, map, 60);
      painted = () => (mown.visible = false); // it's in the picture
      add(mown, 3);
      const cols = [[-16.6, 0], [-15.2, 0.75], [-13, 1], [-9, 1], [-6, 1], [-4.5, 1], [-3, 1], [-1.5, 1], [0, 1]],
        colour =
          kind === 'gravel'
            ? gravelColour(main, '#8d7657', '#cdb795')
            : kind === 'ice'
              ? (x, z) => blend(main, '#e4f1f6', 0.5 + 0.8 * bumps(x / 30, z / 7))
              : asphaltColour(main, len);
      add(sheet(-60, len, [...cols, ...cols.slice(0, -1).reverse().map(([z, a]) => [-z, a])], colour, top, map, 9), 2);
      const marks = linesFor(kind, len);
      add(paintMesh(marks, lines, map), 1);
      if (look.paving) {
        const slabs = [],
          m = flat(lit, 'slabs', 2);
        look.paving({ flat: (...a) => slabs.push(a) }, len);
        add(paintMesh(slabs, m, map), 2);
      }

      // buildings, trees, water
      const paint = file('sheet', { color: '#fff', repeat: true }),
        walls = buildingMaterial(paint, light, { top: look.sky[0], low: look.sky[1] });
      dyn.add(wear(l.walls, walls));
      if (l.trees.length) {
        const woods = treeCards(l.trees, 'north', light, {
          colour: file('trees-north', { color: '#000', then: () => (woods.visible = true) }),
          turn: file('trees-north-turn', { color: '#8080ff', data: true }),
        });
        woods.visible = false; // nothing to show until their photos come
        if (look.trees.tint) woods.material.uniforms.uTint.value.set(look.trees.tint);
        dyn.add(woods);
      }
      water = null;
      const lakes = look.land?.lakes || look.land?.rivers;
      if (lakes || look.sea || l.w.pos.length) {
        water = waterMaterial(file('tile-waves', { color: '#808080', data: true, repeat: true }), light, look.water);
        Object.assign(water, look.sea || lakes ? {} : layer(1));
        const g = lakes || look.sea ? new T.CircleGeometry(5200, 40).rotateX(-Math.PI / 2) : l.w.mesh(water).geometry,
          m = new T.Mesh(g, water);
        if (lakes || look.sea) m.position.set(len / 2, look.sea ? -look.sea : LAKE, 0);
        add(m, 4);
      }
      dress();
    },
    weather(stormy) {
      bad = stormy;
      dress();
    },
    // Lightning, in a storm, where `camera` can see it
    strike(camera) {
      if (bad) flashed = storm.strike(camera);
    },
    // Work out a place you may go to next, while nothing is moving. Half the wait is in here.
    ahead(r) {
      shapes(r);
    },
    tick(dt, eye) {
      if (water) water.uniforms.uTime.value += dt;
      if (!bad) return;
      storm.tick(dt, eye);
      if (!flashed) return;
      light.flash(storm.glow());
      sky.flash(flashed, storm.glow());
      if (!storm.glow()) flashed = null;
    },
  };
}

// A place's plan, with its land and buildings as meshes. They stay with the plan, so coming back is quick.
function shapes(r) {
  const l = layOut(r),
    { look } = l;
  if (!l.land && !look.sea) {
    const [shore, rock, snow, grass] = ['#8b8468', look.rock || '#85837a', '#eef3f6', look.ground].map((c) => new T.Color(c));
    l.land = landMesh(l.height, l.len, l.map, (x, y, z, steep) =>
      y < -0.8 ? shore : steep > 0.12 ? rock : look.snowAt && y > look.snowAt ? snow : grass,
    );
  }
  l.walls ??= l.b.mesh();
  return l;
}
const wear = (mesh, material) => ((mesh.material = material), mesh);

function linesFor(kind, len) {
  const out = [];
  const white = '#e9e9e2';
  if (kind === 'paved') {
    for (let x = 60; x < len - 60; x += 40) out.push([20, 0.9, white, x, 0]);
    for (const x of [10, len - 24]) for (let i = 0; i < 4; i++) for (const k of [-1, 1]) out.push([20, 1.6, white, x, k * (2.6 + i * 3)]);
    for (const k of [-1, 1]) out.push([len - 10, 0.5, white, len / 2, k * 14.2]);
  }
  // the end: red, then white, so you can see how much is left
  out.push([5, 29, '#c9301f', len - 3, 0], [5, 29, white, len - 9, 0]);
  return out;
}

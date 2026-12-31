'use strict';

/*
 * SANAA-003 muse2 model spec tests — plain Node, no dependencies.
 * Run from the repo root:  node SANAA-003/model-muse2/test/model-spec.test.mjs
 * (or from this folder:    node test/model-spec.test.mjs)
 *
 * Verifies total height/bounds, required parts, palette/material match
 * with the approved descriptor, and the part budget. When the descriptor
 * (SANAA-003/dev/js/sanaa-character.js) is present in the checkout it is
 * loaded and compared directly; otherwise the constants copied from
 * descriptor v0.1.0 below are used and the mode is printed.
 */

import assert from 'node:assert/strict';
import { existsSync } from 'node:fs';
import { createRequire } from 'node:module';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  PARTS, MATERIALS, PIVOTS, TOTAL_HEIGHT_UNITS, SHOULDER_WIDTH_UNITS,
  PART_BUDGET, computeBounds, partById, worldCenter
} from '../js/model-spec.js';

const here = dirname(fileURLToPath(import.meta.url));
let passed = 0;
function check(name, fn) {
  fn();
  passed++;
  console.log('ok - ' + name);
}
const near = (a, b, eps = 1e-9) => Math.abs(a - b) <= eps;

/* Descriptor palettes (v0.1.0) — replaced by the live file when present. */
let descriptor = null;
const descriptorPath = join(here, '..', '..', 'dev', 'js', 'sanaa-character.js');
if (existsSync(descriptorPath)) {
  descriptor = createRequire(import.meta.url)(descriptorPath).CHARACTER_DESCRIPTOR;
  console.log('descriptor: loaded live from ' + descriptorPath);
} else {
  console.log('descriptor: file not in checkout, using copied v0.1.0 constants');
}
const wardrobe = (id) => descriptor
  ? descriptor.wardrobe.find((w) => w.id === id)
  : {
      thobe: { palette: ['#f3ead8', '#e8dcc3', '#d9c9a8'], material: { roughness: 0.85, metalness: 0 } },
      'jambiya-belt': { palette: ['#5b3a24', '#8a5a33', '#c9a227'], material: { roughness: 0.6, metalness: 0.25 } },
      'head-covering': { palette: ['#efe6d4', '#b8a888', '#7a6a52'], material: { roughness: 0.9, metalness: 0 } },
      sandals: { palette: ['#6b4a2f', '#4e3421'], material: { roughness: 0.75, metalness: 0 } }
    }[id];
const skinPalette = descriptor
  ? descriptor.skinTonePalette
  : ['#c68863', '#a96f4c', '#8a5638'];

check('total height is exactly 1.75 units, feet on y=0', () => {
  const b = computeBounds();
  assert.ok(near(b.height, TOTAL_HEIGHT_UNITS), 'height ' + b.height);
  assert.ok(near(b.min[1], 0), 'minY ' + b.min[1]);
  assert.ok(near(b.max[1], 1.75), 'maxY ' + b.max[1]);
});

check('crown is the head covering, sole is the sandal', () => {
  const cap = partById('headwrap-cap');
  assert.ok(near(worldCenter(cap)[1] + cap.size[1] / 2, 1.75));
  for (const side of ['L', 'R']) {
    const sole = partById('sandal-sole-' + side);
    assert.ok(near(worldCenter(sole)[1] - sole.size[1] / 2, 0));
  }
});

check('overall bounds stay human-scale (width/depth)', () => {
  const b = computeBounds();
  assert.ok(b.width > 0.5 && b.width <= 0.72, 'width ' + b.width);
  assert.ok(b.depth > 0.25 && b.depth <= 0.45, 'depth ' + b.depth);
  const shoulders = partById('thobe-shoulders');
  assert.ok(near(shoulders.size[0], SHOULDER_WIDTH_UNITS));
  if (descriptor) {
    assert.ok(near(descriptor.proportions.heightUnits, TOTAL_HEIGHT_UNITS));
    assert.ok(near(descriptor.proportions.shoulderWidthUnits, SHOULDER_WIDTH_UNITS));
  }
});

check('required parts exist (thobe, sleeves, belt, jambiya, head, hands, sandals)', () => {
  const required = [
    'thobe-torso', 'thobe-skirt-upper', 'thobe-hem', 'thobe-collar',
    'sleeve-upper-L', 'sleeve-upper-R', 'sleeve-fore-L', 'sleeve-fore-R',
    'hand-palm-L', 'hand-palm-R', 'belt-band',
    'jambiya-scabbard', 'jambiya-hilt', 'jambiya-pommel',
    'head', 'nose', 'eye-L', 'eye-R', 'beard',
    'headwrap-cap', 'headwrap-band-low', 'headwrap-tail',
    'foot-L', 'foot-R', 'sandal-sole-L', 'sandal-sole-R',
    'sandal-strap-L', 'sandal-strap-R', 'neck'
  ];
  for (const id of required) assert.ok(partById(id), 'missing part ' + id);
  // Fingers: four per hand plus thumbs.
  for (const side of ['L', 'R']) {
    for (let f = 0; f < 4; f++) assert.ok(partById('hand-finger-' + side + f));
    assert.ok(partById('hand-thumb-' + side));
  }
});

check('jambiya sits at the front centre of the belt', () => {
  const scabbard = partById('jambiya-scabbard');
  const c = worldCenter(scabbard);
  assert.ok(Math.abs(c[0]) < 0.05, 'x ' + c[0]);
  assert.ok(c[2] > 0.14, 'front z ' + c[2]);
  assert.ok(c[1] > 0.9 && c[1] < 1.15, 'waist y ' + c[1]);
});

check('colours and materials match the descriptor palettes', () => {
  const groups = [
    ['thobe', ['thobe', 'thobeShade', 'thobeTrim']],
    ['jambiya-belt', ['belt', 'beltLight', 'gold']],
    ['head-covering', ['headCloth', 'headBand', 'headTail']],
    ['sandals', ['sandal', 'sandalDark']]
  ];
  for (const [wardrobeId, keys] of groups) {
    const item = wardrobe(wardrobeId);
    keys.forEach((key, i) => {
      assert.equal(MATERIALS[key].color, item.palette[i],
        key + ' colour vs ' + wardrobeId);
      assert.equal(MATERIALS[key].roughness, item.material.roughness, key);
      assert.equal(MATERIALS[key].metalness, item.material.metalness, key);
    });
  }
  assert.equal(MATERIALS.skin.color, skinPalette[0]);
  assert.equal(MATERIALS.skinShade.color, skinPalette[1]);
  assert.equal(MATERIALS.lip.color, skinPalette[2]);
});

check('every part uses a known material and pivot, ids unique', () => {
  const ids = new Set();
  for (const p of PARTS) {
    assert.ok(MATERIALS[p.material], p.id + ' material ' + p.material);
    assert.ok(PIVOTS[p.pivot], p.id + ' pivot ' + p.pivot);
    assert.ok(!ids.has(p.id), 'duplicate id ' + p.id);
    ids.add(p.id);
    assert.ok(p.size.every((v) => v > 0), p.id + ' size');
  }
});

check('part budget is respected', () => {
  assert.ok(PARTS.length <= PART_BUDGET,
    PARTS.length + ' parts > budget ' + PART_BUDGET);
  assert.ok(PARTS.length >= 40, 'suspiciously few parts: ' + PARTS.length);
});

check('no part floats above the crown or below the ground', () => {
  for (const p of PARTS) {
    const c = worldCenter(p);
    assert.ok(c[1] + p.size[1] / 2 <= 1.75 + 1e-9, p.id + ' above crown');
    assert.ok(c[1] - p.size[1] / 2 >= -1e-9, p.id + ' below ground');
  }
});

const b = computeBounds();
console.log('\n' + passed + ' checks passed');
console.log('parts: ' + PARTS.length + ' / budget ' + PART_BUDGET);
console.log('bounds: width ' + b.width.toFixed(3) +
  ' height ' + b.height.toFixed(3) + ' depth ' + b.depth.toFixed(3));

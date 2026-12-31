'use strict';

/*
 * SANAA-003 comparative player model "muse2" — pure part specification.
 *
 * Data only, no rendering and no I/O, so Node tests can verify the model
 * without a browser. build-character.js turns this spec into Three.js
 * meshes; preview.html places the result in a Sanaa street scene.
 *
 * Conventions (world units, 1 unit = 1 m for scale purposes):
 *   - Ground plane is y = 0; the character faces +Z.
 *   - Total height is exactly 1.75: sandal sole bottom at y = 0 and the
 *     top of the wrapped head covering at y = 1.75.
 *   - Every part declares its axis-aligned bounding `size` in the rest
 *     pose plus a `center` relative to its animation `pivot`. World
 *     center = PIVOTS[pivot] + center. Rest-pose rotations are small
 *     (sleeve drape, jambiya curve) and never raise a part above the
 *     declared bound that matters for total height.
 *
 * Colours and material values come from the approved descriptor
 * (SANAA-003/dev/js/sanaa-character.js, owner selected the realistic
 * model 1 in Pachat #906): thobe, jambiya belt, head covering, sandals
 * and skin palettes are copied verbatim; test/model-spec.test.mjs checks
 * them against the descriptor when it is present in the checkout.
 */

export const MODEL_ID = 'sanaa-003-model-muse2';
export const TOTAL_HEIGHT_UNITS = 1.75;
export const SHOULDER_WIDTH_UNITS = 0.46; // descriptor proportions
export const PART_BUDGET = 110; // max character meshes (draw calls)

/* Materials: key -> { color, roughness, metalness } (descriptor values). */
export const MATERIALS = Object.freeze({
  thobe:        { color: '#f3ead8', roughness: 0.85, metalness: 0 },
  thobeShade:   { color: '#e8dcc3', roughness: 0.85, metalness: 0 },
  thobeTrim:    { color: '#d9c9a8', roughness: 0.85, metalness: 0 },
  belt:         { color: '#5b3a24', roughness: 0.6,  metalness: 0.25 },
  beltLight:    { color: '#8a5a33', roughness: 0.6,  metalness: 0.25 },
  gold:         { color: '#c9a227', roughness: 0.6,  metalness: 0.25 },
  headCloth:    { color: '#efe6d4', roughness: 0.9,  metalness: 0 },
  headBand:     { color: '#b8a888', roughness: 0.9,  metalness: 0 },
  headTail:     { color: '#7a6a52', roughness: 0.9,  metalness: 0 },
  sandal:       { color: '#6b4a2f', roughness: 0.75, metalness: 0 },
  sandalDark:   { color: '#4e3421', roughness: 0.75, metalness: 0 },
  skin:         { color: '#c68863', roughness: 0.65, metalness: 0 },
  skinShade:    { color: '#a96f4c', roughness: 0.65, metalness: 0 },
  hair:         { color: '#2e2119', roughness: 0.9,  metalness: 0 },
  eyeDark:      { color: '#1c1410', roughness: 0.35, metalness: 0 },
  lip:          { color: '#8a5638', roughness: 0.7,  metalness: 0 }
});

/* Animation pivots in world space (rest pose). */
export const PIVOTS = Object.freeze({
  root:  [0, 0, 0],
  torso: [0, 0.95, 0],       // breathing / lean
  hem:   [0, 0.48, 0],       // lower thobe skirt sway
  head:  [0, 1.50, 0],       // neck base
  armL:  [-0.235, 1.405, 0], // shoulder joints (width 0.47 incl. sleeve)
  armR:  [0.235, 1.405, 0],
  legL:  [-0.095, 0.92, 0],  // hip joints, mostly hidden by the thobe
  legR:  [0.095, 0.92, 0]
});

const parts = [];
function part(id, pivot, geometry, center, size, material, rotation) {
  parts.push(Object.freeze({
    id, pivot, geometry: Object.freeze(geometry),
    center: Object.freeze(center), size: Object.freeze(size),
    material, rotation: Object.freeze(rotation || [0, 0, 0])
  }));
}
const cyl = (rTop, rBottom, h, seg = 24) => ({ type: 'cylinder', rTop, rBottom, h, seg });
const sph = (r, sx = 1, sy = 1, sz = 1) => ({ type: 'sphere', r, scale: [sx, sy, sz] });
const box = (w, h, d) => ({ type: 'box', w, h, d });
const tor = (r, tube, arc = Math.PI * 2) => ({ type: 'torus', r, tube, arc });
const cap = (r, len) => ({ type: 'capsule', r, len });
const cone = (r, h) => ({ type: 'cone', r, h });

/* ---- thobe: tapered skirt (hem segment separate for walk sway) ---- */
// Upper skirt, waist to mid-shin; elliptical cross-section via scale.
part('thobe-skirt-upper', 'root', cyl(0.185, 0.225, 0.52), [0, 0.72, 0],
  [0.45, 0.52, 0.34], 'thobe');
// Lower hem segment pivots at y=0.48 so it can sway against the legs.
part('thobe-hem', 'hem', cyl(0.222, 0.245, 0.36), [0, -0.18, 0],
  [0.49, 0.36, 0.37], 'thobeShade');
// Hem edge trim ring.
part('thobe-hem-trim', 'hem', tor(0.238, 0.012), [0, -0.355, 0],
  [0.50, 0.024, 0.38], 'thobeTrim', [Math.PI / 2, 0, 0]);
// Torso: chest slightly broader than waist, flattened front-to-back.
part('thobe-torso', 'torso', cyl(0.205, 0.185, 0.50), [0, 0.25, 0],
  [0.41, 0.50, 0.30], 'thobe');
// Shoulder mass spanning the descriptor shoulder width 0.46.
part('thobe-shoulders', 'torso', sph(0.5, 0.46, 0.17, 0.23), [0, 0.455, 0],
  [0.46, 0.17, 0.23], 'thobe');
// Collar ring and front placket with buttons.
part('thobe-collar', 'torso', tor(0.078, 0.02), [0, 0.515, 0.005],
  [0.196, 0.04, 0.196], 'thobeTrim', [Math.PI / 2, 0, 0]);
part('thobe-placket', 'torso', box(0.045, 0.34, 0.014), [0, 0.32, 0.142],
  [0.045, 0.34, 0.014], 'thobeShade');
for (let i = 0; i < 4; i++) {
  part('thobe-button-' + i, 'torso', sph(0.011), [0, 0.45 - i * 0.085, 0.152],
    [0.022, 0.022, 0.022], 'thobeTrim');
}
// Chest pocket outline (flat panel on the wearer's left chest).
part('thobe-pocket', 'torso', box(0.085, 0.10, 0.01), [-0.095, 0.36, 0.128],
  [0.085, 0.10, 0.01], 'thobeShade', [0, -0.18, 0]);

/* ---- wide embroidered belt + front jambiya ---- */
part('belt-band', 'root', cyl(0.202, 0.208, 0.13, 28), [0, 1.035, 0],
  [0.416, 0.13, 0.32], 'belt');
part('belt-trim-top', 'root', tor(0.20, 0.011), [0, 1.098, 0],
  [0.422, 0.022, 0.33], 'gold', [Math.PI / 2, 0, 0]);
part('belt-trim-bottom', 'root', tor(0.206, 0.011), [0, 0.972, 0],
  [0.434, 0.022, 0.34], 'gold', [Math.PI / 2, 0, 0]);
// Embroidered diamond studs across the front of the belt.
for (let i = -4; i <= 4; i++) {
  const a = i * 0.24; // radians around the waist, front arc only
  part('belt-stud-' + (i + 4), 'root', box(0.026, 0.026, 0.012),
    [Math.sin(a) * 0.207, 1.035, Math.cos(a) * 0.162],
    [0.037, 0.037, 0.012], i % 2 ? 'gold' : 'beltLight', [0, a, Math.PI / 4]);
}
// Jambiya: curved scabbard (torus arc) worn at the front centre,
// hilt rising above the belt. Cultural dress item, not a usable weapon.
part('jambiya-scabbard', 'root', tor(0.105, 0.027, 2.0), [0.01, 1.02, 0.175],
  [0.16, 0.24, 0.055], 'beltLight', [0, 0, 2.45]);
part('jambiya-scabbard-band', 'root', tor(0.105, 0.030, 0.5), [0.01, 1.02, 0.175],
  [0.10, 0.10, 0.06], 'gold', [0, 0, 3.6]);
part('jambiya-tip', 'root', cone(0.024, 0.07), [-0.055, 0.905, 0.175],
  [0.048, 0.07, 0.048], 'gold', [0, 0, 2.75]);
part('jambiya-guard', 'root', box(0.085, 0.018, 0.03), [0.035, 1.125, 0.175],
  [0.085, 0.018, 0.03], 'gold', [0, 0, -0.35]);
part('jambiya-hilt', 'root', cyl(0.020, 0.024, 0.11, 14), [0.055, 1.175, 0.175],
  [0.055, 0.115, 0.048], 'belt', [0, 0, -0.35]);
part('jambiya-pommel', 'root', sph(0.030, 1, 0.8, 1), [0.075, 1.235, 0.175],
  [0.06, 0.048, 0.06], 'gold');

/* ---- arms: tapered sleeves, cuffs, hands with fingers ---- */
for (const side of ['L', 'R']) {
  const s = side === 'L' ? -1 : 1;
  const pivot = 'arm' + side;
  // Upper-arm sleeve hangs from the shoulder, slight outward drape.
  part('sleeve-upper-' + side, pivot, cyl(0.068, 0.058, 0.30),
    [s * 0.022, -0.15, 0], [0.15, 0.31, 0.136], 'thobe', [0, 0, s * 0.10]);
  // Forearm sleeve, narrower, ending at the wrist (y ~0.86 world).
  part('sleeve-fore-' + side, pivot, cyl(0.054, 0.046, 0.26),
    [s * 0.045, -0.415, 0.005], [0.12, 0.27, 0.108], 'thobeShade',
    [0, 0, s * 0.06]);
  part('sleeve-cuff-' + side, pivot, tor(0.048, 0.012),
    [s * 0.052, -0.54, 0.006], [0.12, 0.024, 0.12], 'thobeTrim',
    [Math.PI / 2, 0, 0]);
  // Hand: palm, four fingers, thumb. Fingertips reach y ~0.70 world.
  part('hand-palm-' + side, pivot, sph(0.5, 0.075, 0.095, 0.034),
    [s * 0.055, -0.60, 0.008], [0.075, 0.095, 0.034], 'skin');
  for (let f = 0; f < 4; f++) {
    const len = [0.052, 0.062, 0.058, 0.044][f];
    part('hand-finger-' + side + f, pivot, cap(0.0085, len),
      [s * 0.055 + (f - 1.5) * 0.017, -0.665 - len / 2, 0.010],
      [0.017, len + 0.017, 0.017], 'skin');
  }
  part('hand-thumb-' + side, pivot, cap(0.0095, 0.045),
    [s * 0.018, -0.615, 0.022], [0.04, 0.06, 0.019], 'skinShade',
    [0.3, 0, s * 0.7]);
}

/* ---- legs under the thobe + sandals (visible below the hem) ---- */
for (const side of ['L', 'R']) {
  const pivot = 'leg' + side;
  part('leg-thigh-' + side, pivot, cyl(0.075, 0.06, 0.42), [0, -0.21, 0],
    [0.15, 0.42, 0.15], 'thobeShade'); // cloth-covered, hidden by skirt
  part('leg-shin-' + side, pivot, cyl(0.052, 0.040, 0.40), [0, -0.60, 0],
    [0.104, 0.40, 0.104], 'skin');
  // Foot and sandal: sole bottom is exactly y = 0 in the rest pose.
  part('foot-' + side, pivot, sph(0.5, 0.088, 0.055, 0.24), [0, -0.885, 0.035],
    [0.088, 0.055, 0.24], 'skin');
  part('sandal-sole-' + side, pivot, box(0.098, 0.022, 0.27), [0, -0.909, 0.04],
    [0.098, 0.022, 0.27], 'sandalDark');
  part('sandal-strap-' + side, pivot, box(0.09, 0.014, 0.035), [0, -0.852, 0.105],
    [0.09, 0.014, 0.035], 'sandal', [-0.35, 0, 0]);
  part('sandal-toepost-' + side, pivot, cyl(0.008, 0.008, 0.045, 8),
    [0, -0.875, 0.14], [0.016, 0.045, 0.016], 'sandal');
  part('sandal-heelstrap-' + side, pivot, tor(0.042, 0.009, Math.PI),
    [0, -0.865, -0.055], [0.102, 0.05, 0.03], 'sandal', [0, Math.PI / 2, 0]);
}

/* ---- neck, head, simplified realistic features, beard ---- */
part('neck', 'head', cyl(0.052, 0.060, 0.12, 16), [0, 0.0, 0],
  [0.12, 0.12, 0.12], 'skinShade');
// Skull/face mass: centre y 1.615 world, crown 1.74 (under the wrap).
part('head', 'head', sph(0.5, 0.205, 0.25, 0.215), [0, 0.115, 0],
  [0.205, 0.25, 0.215], 'skin');
// Jaw / chin mass.
part('jaw', 'head', sph(0.5, 0.16, 0.13, 0.17), [0, 0.045, 0.018],
  [0.16, 0.13, 0.17], 'skin');
// Beard framing the jaw, moustache above the lip line.
part('beard', 'head', sph(0.5, 0.175, 0.15, 0.185), [0, 0.028, 0.030],
  [0.175, 0.15, 0.185], 'hair');
part('moustache', 'head', box(0.062, 0.016, 0.02), [0, 0.072, 0.104],
  [0.062, 0.016, 0.02], 'hair');
part('mouth', 'head', box(0.038, 0.008, 0.012), [0, 0.055, 0.106],
  [0.038, 0.008, 0.012], 'lip');
// Nose: small tapered bridge + tip.
part('nose', 'head', cone(0.020, 0.055), [0, 0.105, 0.108],
  [0.04, 0.055, 0.045], 'skinShade', [1.9, 0, 0]);
for (const side of ['L', 'R']) {
  const s = side === 'L' ? -1 : 1;
  part('eye-' + side, 'head', sph(0.0135, 1, 0.82, 0.6),
    [s * 0.040, 0.148, 0.098], [0.027, 0.022, 0.016], 'eyeDark');
  part('brow-' + side, 'head', box(0.042, 0.009, 0.012),
    [s * 0.042, 0.172, 0.100], [0.042, 0.009, 0.012], 'hair', [0, s * 0.15, s * -0.08]);
  part('ear-' + side, 'head', sph(0.5, 0.028, 0.055, 0.04),
    [s * 0.104, 0.115, 0], [0.028, 0.055, 0.04], 'skinShade');
  // Cheek shading planes keep the face from reading as a plain sphere.
  part('cheek-' + side, 'head', sph(0.5, 0.07, 0.06, 0.05),
    [s * 0.062, 0.095, 0.072], [0.07, 0.06, 0.05], 'skinShade');
}

/* ---- wrapped head covering; its crown is the 1.75 top ---- */
// Cap mass: centre y 1.66 world + 0.09 half-height = 1.75 exactly.
part('headwrap-cap', 'head', sph(0.5, 0.235, 0.18, 0.245), [0, 0.16, -0.004],
  [0.235, 0.18, 0.245], 'headCloth');
// Two wrap bands around the cap, tilted like wound cloth.
part('headwrap-band-low', 'head', tor(0.112, 0.027), [0, 0.175, -0.002],
  [0.278, 0.054, 0.29], 'headBand', [Math.PI / 2 - 0.10, 0, 0.06]);
part('headwrap-band-high', 'head', tor(0.096, 0.023), [0, 0.215, -0.004],
  [0.238, 0.046, 0.25], 'headCloth', [Math.PI / 2 + 0.14, 0, -0.10]);
// Front fold where the wrap crosses the forehead.
part('headwrap-fold', 'head', box(0.13, 0.045, 0.03), [0.01, 0.185, 0.105],
  [0.13, 0.045, 0.03], 'headBand', [-0.25, 0, 0.18]);
// Cloth tail hanging at the back-right to shoulder level.
part('headwrap-tail', 'head', box(0.085, 0.30, 0.018), [0.095, -0.02, -0.085],
  [0.085, 0.30, 0.018], 'headTail', [0.06, -0.25, 0.05]);

export const PARTS = Object.freeze(parts);

/* Elliptical cross-sections applied by the builder to round parts. */
export const ELLIPSE = Object.freeze({
  'thobe-skirt-upper': [1, 1, 0.76],
  'thobe-hem': [1, 1, 0.76],
  'thobe-hem-trim': [1, 1, 0.76],
  'thobe-torso': [1, 1, 0.73],
  'belt-band': [1, 1, 0.77],
  'belt-trim-top': [1, 1, 0.78],
  'belt-trim-bottom': [1, 1, 0.78]
});

export function worldCenter(p) {
  const pivot = PIVOTS[p.pivot];
  return [pivot[0] + p.center[0], pivot[1] + p.center[1], pivot[2] + p.center[2]];
}

export function computeBounds(list = PARTS) {
  const min = [Infinity, Infinity, Infinity];
  const max = [-Infinity, -Infinity, -Infinity];
  for (const p of list) {
    const c = worldCenter(p);
    for (let i = 0; i < 3; i++) {
      min[i] = Math.min(min[i], c[i] - p.size[i] / 2);
      max[i] = Math.max(max[i], c[i] + p.size[i] / 2);
    }
  }
  return {
    min, max,
    width: max[0] - min[0],
    height: max[1] - min[1],
    depth: max[2] - min[2]
  };
}

export function partById(id) {
  return PARTS.find((p) => p.id === id) || null;
}

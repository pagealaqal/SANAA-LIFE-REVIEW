'use strict';

/*
 * SANAA-003 muse2 comparative model — Three.js builder + in-place
 * idle/walk posing. Consumes the pure spec in model-spec.js; the page
 * supplies the THREE namespace (import map -> repo-root three.module.js)
 * so this module never bundles its own engine copy.
 *
 * No root motion: the character group stays at its origin; walk is an
 * in-place cycle (arm swing, leg swing under the thobe, hem sway).
 */

import { PARTS, PIVOTS, MATERIALS, ELLIPSE } from './model-spec.js';

function geometryFor(THREE, g) {
  switch (g.type) {
    case 'box': return new THREE.BoxGeometry(g.w, g.h, g.d);
    case 'cylinder':
      return new THREE.CylinderGeometry(g.rTop, g.rBottom, g.h, g.seg || 24);
    case 'sphere': {
      const geo = new THREE.SphereGeometry(g.r, 28, 20);
      if (g.r === 0.5) {
        geo.scale(g.scale[0] / (g.r * 2), g.scale[1] / (g.r * 2),
          g.scale[2] / (g.r * 2));
      }
      // spec stores full diameters in scale for r=0.5 spheres; for small
      // spheres scale is a plain multiplier. Normalise: final radius on
      // each axis must equal (declared size / 2) — handled by caller via
      // mesh.scale when r !== 0.5. Here r=0.5 => scale == diameter.
      return geo;
    }
    case 'torus':
      return new THREE.TorusGeometry(g.r, g.tube, 12, 36, g.arc);
    case 'capsule':
      return new THREE.CapsuleGeometry(g.r, g.len, 4, 10);
    case 'cone': return new THREE.ConeGeometry(g.r, g.h, 16);
    default: throw new Error('unknown geometry type: ' + g.type);
  }
}

export function buildCharacter(THREE) {
  const group = new THREE.Group();
  group.name = 'sanaa-003-model-muse2';

  const materialCache = new Map();
  const materialFor = (key) => {
    if (!materialCache.has(key)) {
      const m = MATERIALS[key];
      materialCache.set(key, new THREE.MeshStandardMaterial({
        color: new THREE.Color(m.color),
        roughness: m.roughness,
        metalness: m.metalness
      }));
    }
    return materialCache.get(key);
  };

  const pivots = {};
  for (const [name, pos] of Object.entries(PIVOTS)) {
    const g = new THREE.Group();
    g.name = 'pivot-' + name;
    g.position.set(pos[0], pos[1], pos[2]);
    pivots[name] = g;
    if (name !== 'root') group.add(g);
  }
  // Torso and hem ride on root; head/arms/legs are siblings so walk
  // posing stays simple and independent.
  const meshes = [];
  for (const p of PARTS) {
    const mesh = new THREE.Mesh(geometryFor(THREE, p.geometry),
      materialFor(p.material));
    mesh.name = p.id;
    mesh.position.set(p.center[0], p.center[1], p.center[2]);
    mesh.rotation.set(p.rotation[0], p.rotation[1], p.rotation[2]);
    if (p.geometry.type === 'sphere' && p.geometry.r !== 0.5) {
      mesh.scale.set(p.geometry.scale[0], p.geometry.scale[1],
        p.geometry.scale[2]);
    }
    const ellipse = ELLIPSE[p.id];
    if (ellipse) mesh.scale.set(ellipse[0], ellipse[1], ellipse[2]);
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    (p.pivot === 'root' ? group : pivots[p.pivot]).add(mesh);
    meshes.push(mesh);
  }

  return { group, pivots, meshes, partCount: meshes.length };
}

/*
 * Pose the character for `state` ('idle' | 'walk') at time t seconds.
 * Pure transform writes on the pivot groups; no root translation.
 * Durations follow the descriptor: idle loop 2.4 s, walk loop 0.9 s.
 */
export function applyAnimation(built, state, t) {
  const { pivots, group } = built;
  const TAU = Math.PI * 2;
  if (state === 'walk') {
    const phase = (t / 0.9) * TAU;
    const swing = Math.sin(phase);
    pivots.armL.rotation.x = swing * 0.55;
    pivots.armR.rotation.x = -swing * 0.55;
    pivots.armL.rotation.z = 0.05;
    pivots.armR.rotation.z = -0.05;
    pivots.legL.rotation.x = -swing * 0.62;
    pivots.legR.rotation.x = swing * 0.62;
    // Thobe hem trails the legs: sideways sway + slight forward lag.
    pivots.hem.rotation.z = Math.sin(phase) * 0.055;
    pivots.hem.rotation.x = Math.cos(phase * 2) * 0.03 + 0.02;
    pivots.torso.rotation.x = 0.045; // slight forward lean
    pivots.torso.rotation.y = swing * 0.06;
    pivots.head.rotation.y = -swing * 0.04;
    pivots.head.rotation.x = 0.02;
    group.position.y = Math.abs(Math.cos(phase)) * 0.018; // in-place bob
  } else {
    const phase = (t / 2.4) * TAU;
    const breath = Math.sin(phase);
    pivots.armL.rotation.x = breath * 0.03;
    pivots.armR.rotation.x = breath * 0.03;
    pivots.armL.rotation.z = 0.03 + breath * 0.012;
    pivots.armR.rotation.z = -0.03 - breath * 0.012;
    pivots.legL.rotation.x = 0;
    pivots.legR.rotation.x = 0;
    pivots.hem.rotation.z = Math.sin(phase * 0.5) * 0.008;
    pivots.hem.rotation.x = 0;
    pivots.torso.rotation.x = breath * 0.012;
    pivots.torso.rotation.y = Math.sin(phase * 0.5) * 0.02;
    pivots.torso.scale.y = 1 + breath * 0.008; // breathing
    pivots.head.rotation.y = Math.sin(phase * 0.5) * 0.07;
    pivots.head.rotation.x = Math.sin(phase + 0.6) * 0.015;
    group.position.y = 0;
  }
  if (state === 'walk') pivots.torso.scale.y = 1;
}

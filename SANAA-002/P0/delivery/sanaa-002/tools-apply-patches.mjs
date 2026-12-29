// Rebuild dev/index.html from the verified backup. All patches are pure insertions.
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { fileURLToPath } from 'node:url';

const root = path.dirname(fileURLToPath(import.meta.url));
const expected = 'e660fe706a63dae22daafb607279f802387a1a5a540a5a8e32a5492716409f58';
const buf = fs.readFileSync(path.join(root, 'backup/old-sanaa-original.html'));
const sha = crypto.createHash('sha256').update(buf).digest('hex');
if (sha !== expected) throw new Error('Backup hash mismatch: ' + sha);
const original = buf.toString('utf8').split('\n');

// "before" = original 1-based line before which the new lines are inserted.
const patches = [
  { id: 0, before: 1001, anchor: '<script>', title: 'Load external bridge script', lines: [
    '  <script src="js/sanaa-bridge.js"><\/script><!-- [SANAA-PATCH 0] -->'
  ]},
  { id: 1, before: 8412, anchor: '// Compute Camera matrices', title: 'Update hook before camera matrices', lines: [
    "        try { if (__sanaaHooks) __sanaaHooks.update(dt, now); } catch (e) { console.error('[SANAA] update failed', e); } // [SANAA-PATCH 1]"
  ]},
  { id: 2, before: 8464, anchor: 'gl.bindFramebuffer(gl.FRAMEBUFFER, null);', title: 'Shadow hook at end of shadow pass', lines: [
    "          try { if (__sanaaHooks) __sanaaHooks.shadow(drawSh, lightVP, now, dt); } catch (e) { console.error('[SANAA] shadow failed', e); } // [SANAA-PATCH 2]"
  ]},
  { id: 3, before: 8597, anchor: '// ---- Project Floating Landmark Pins', title: 'Draw hook after traffic and main scene', lines: [
    "        try { if (__sanaaHooks) __sanaaHooks.draw(vp, camPos, now, dt); } catch (e) { console.error('[SANAA] draw failed', e); } // [SANAA-PATCH 3]"
  ]},
  { id: 4, before: 8619, anchor: '// First frame ready', title: 'Install bridge before first frame', lines: [
    '      // [SANAA-PATCH 4] bridge install (additive)',
    '      let __sanaaHooks = null; // [SANAA-PATCH 4]',
    '      if (window.SanaaBridgeFactory) { // [SANAA-PATCH 4]',
    '        try { // [SANAA-PATCH 4]',
    '          __sanaaHooks = window.SanaaBridgeFactory({ apiLevel: 1, gl, canvas, state, vehicles, vehMeshes, // [SANAA-PATCH 4]',
    '            peds, pedParts, pedArchetypes, meshes, stats, drawMesh, sampleLoopAt, flyTo, Mat4, MeshBuilder, // [SANAA-PATCH 4]',
    '            mainProg, shadowProg, texCityDiff, texCityEmis, // [SANAA-PATCH 4]',
    '            geo: { pointInPoly, distToWall, distToRoad, bridgeDeckY, WALL_LOOP, BASTION_CIRCLES, ROAD_PTS, // [SANAA-PATCH 4]',
    '              OVERPASS_BRIDGES, SAILA_BRIDGE_ZS, SAILA_X, SAILA_HALF_W, SAILA_DEPTH, SAILA_Z_MIN, SAILA_Z_MAX, // [SANAA-PATCH 4]',
    '              ROUNDABOUTS, LANDMARKS, CAM_PRESETS } }); // [SANAA-PATCH 4]',
    "        } catch (e) { __sanaaHooks = null; console.error('[SANAA] bridge disabled', e); } // [SANAA-PATCH 4]",
    '      } // [SANAA-PATCH 4]'
  ]}
];

const out = [];
for (let i = 0; i < original.length; i++) {
  for (const p of patches.filter(p => p.before === i + 1)) {
    if (!original[i].trim().startsWith(p.anchor)) throw new Error('Unexpected anchor at ' + p.before + ': ' + original[i]);
    p.devStart = out.length + 1;
    out.push(...p.lines);
    p.devEnd = out.length;
  }
  out.push(original[i]);
}
fs.writeFileSync(path.join(root, 'dev/index.html'), out.join('\n'));
fs.writeFileSync(path.join(root, 'tools-patches.json'), JSON.stringify(patches, null, 2) + '\n');
console.log('Wrote dev/index.html:', patches.reduce((n, p) => n + p.lines.length, 0), 'added lines in', patches.length, 'locations');

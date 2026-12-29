# SANAA Bridge v1 — API

**Version:** 1.0.0 · **apiLevel:** 1  
**Files:** dev/index.html and dev/js/sanaa-bridge.js

SANAA Bridge is a narrow, versioned interface between the existing WebGL2 city engine and future game systems. The external script is a classic synchronous script, loaded before the engine. When the engine is ready, it publishes a frozen object at window.SANAA. Subscribe to the DOM event sanaa:ready from another script loaded after the engine, or to SANAA.on('ready', ...).

The public API does not expose the WebGL context, shader programs, textures, state, or internal arrays. World data is returned as deeply frozen copies. The legacy window.__SANAA_API remains unchanged for compatibility and testing.

Coordinates: X and Z are horizontal, Y is vertical; distances are in engine meters and angles are in radians.

## Compatibility

| API | Description |
|---|---|
| SANAA.version | "1.0.0" |
| SANAA.apiLevel | 1 |
| SANAA.has(capability) | Checks a capability name |
| SANAA.getCapabilities() | Frozen list of capability names |

## Hooks

~~~js
const unsubscribe = SANAA.on('update', (dt, now) => {
  // dt: seconds (engine-clamped to 0.05); now: milliseconds
}, { priority: 0 });

SANAA.off('update', callback); // removes matching function
unsubscribe();               // or use the returned unsubscribe function
~~~

| Hook | Callback arguments |
|---|---|
| update | (dt, now), after traffic/pedestrian simulation and before camera matrices |
| shadow | Context { lightVP, now, dt, frame, castShadow, castShadowPerson }; only when shadows are enabled |
| draw | Context { vp, camPos, now, dt, frame, render }; after the city and traffic are drawn |

Aliases: onUpdate(fn, options), onDraw(fn, options), onShadow(fn, options).

Hooks run in ascending numeric priority (default 0); equal priorities preserve registration order. Each callback is isolated by try/catch. After three errors, that callback is removed and an error is logged. If no hooks are registered, the bridge performs no drawing or state changes.

## Events

- SANAA.on(eventName, fn) returns an unsubscribe function.
- SANAA.off(eventName, fn)
- SANAA.emit(eventName, data) sends a frozen copy of data.
- SANAA.events also provides on, off, emit for events only.

Built-in events:
- ready — { version }, emitted asynchronously after installation. A later subscriber to ready receives it once asynchronously.
- mode and mode:changed — { mode, previous }.
- frame — { dt, now, frame }, emitted at the end of the draw phase only if subscribed.
- input — captured keyboard or pointer data in play mode.
- Custom event names are supported.

The DOM equivalent is:
~~~js
window.addEventListener('sanaa:ready', () => console.log(window.SANAA.version));
~~~
If a script may run after readiness, also check whether window.SANAA already exists.

## World — read-only

| Method | Returns |
|---|---|
| world.getStats() | City statistics |
| world.getLandmarks(), world.getLandmark(id) | 22 landmarks, including id, title, pos and cam |
| world.getRoadPoints() | Points [x, z] of the perimeter boulevard ROAD_PTS |
| world.getTrafficRoutes() | Traffic loops { id, totalLen, points: [x,y,z] } |
| world.getWallLoop() | Old-city wall polygon [x,z] |
| world.getBastions() | 17 circles { id, x, z, r } |
| world.getRoundabouts() | 13 roundabouts |
| world.getBridges() | 4 overpasses and 7 Al-Saila bridges |
| world.getSaila() | Channel position, width, depth and extent |
| world.getCameraPresets() | Existing camera presets |
| world.getSunHour() | Current lighting hour |
| world.isInsideOldCity(x,z) | Boolean |
| world.pointInPoly(x,z,polygon?) | Boolean; defaults to the old-city wall |
| world.distToWall(x,z) | Distance to wall |
| world.distToRoad(x,z) | Distance to the perimeter boulevard, using the original engine function |
| world.groundHeightAt(x,z,refY?) | Ground or channel height; if refY is given, selects the nearest ground/overpass layer |

## Camera

- camera.get() returns { yaw, pitch, dist, target, position, mode, autoOrbit }.
- camera.getMode() returns explore or play.
- camera.setMode('explore' | 'play') switches modes.
  - explore is the default and preserves original behavior.
  - play saves the current camera, stops auto-orbit, hides landmark pins, and captures game keyboard and canvas pointer input.
  - Returning to explore restores the saved camera, auto-orbit and pin settings.
- camera.set({ yaw?, pitch?, dist?, target? }) works only in play mode. Pitch is clamped to 0.08–1.48 and distance to 3.5–3150.
- camera.flyToLandmark(id) works only in play mode.

P0 does not bind Tab or add a UI button. A future game module can call setMode itself.

## Collision

Built lazily on the first collision query, then retained.

- collision.prepare() builds the grid and returns build time and size information.
- collision.getInfo() returns current information without forcing a build.
- collision.isBlocked(x,z,y?) checks a standing body; y is the feet height and defaults to ground height.
- collision.queryCircle(x,z,r,y?) returns { hit, nx, nz, depth }, with r from 0 to 20 m.
- collision.raycast2D(x0,z0,x1,z1,y?) returns { hit, x, z, distance, t }.

The grid uses 0.5 m cells around the old city and 1 m cells elsewhere in the play area. Each cell stores the minimum and maximum height of nearly vertical geometry. Outer city and mountain meshes are excluded.

## Traffic and pedestrians

- traffic.listNear(x,z,r) returns snapshots sorted by distance: { id, type, x, y, z, yaw, halfLen, halfW, vel }.
- traffic.count()
- traffic.detach(id): play mode only; removes a supported vehicle from simulation and returns an opaque handle, or null.
- traffic.attach(handle, {x,z,yaw}?) returns the vehicle to its loop near the given position, checking spacing. The returned vehicle follows the loop direction. Returns false if no space is available.
- peds.listNear(x,z,r), peds.count()
- peds.detach(id): play mode only.
- peds.attach(handle): restores the pedestrian.

Detached entities are not drawn automatically; the caller must draw them during a draw hook.

## Assets and rendering

- assets.listPersonArchetypes(), assets.listVehicleTypes()
- assets.getPersonParts(archetype = 'hero_youth_thobe_shawl')
- assets.getVehicleSpec(type)

Assets return cached opaque handles.

- render.buildMesh(fn): creates new geometry through a restricted builder with addBox, addTri, addQuad, addCylinder, addSphere and addDome. Returns an opaque mesh handle.
- render.disposeMesh(handle): frees a custom mesh.
- render.drawMesh(mesh, matrix): draw hook only.
- render.drawPerson(person, jointMatrices): requires all ten joints: torso, head, armLUpper, armLFore, armRUpper, armRFore, legLUpper, legLLower, legRUpper, legRLower.
- render.drawVehicle(vehicle, matrix, wheelMatrices?, legMatrices?, braking?): optional wheel/leg matrices are generated if omitted.
- render.castShadow(meshOrVehicle, matrix): shadow hook only.
- render.castShadowPerson(person, jointMatrices): shadow hook only.

## Math and UI

- math.Mat4: identity, mul, trs, trsPitchRoll, mulLocalJointXYZ, mulLocalSpinX. Matrices are column-major Float32Array values.
- ui.setPins(boolean)
- ui.setTrafficVisible(boolean)

## Example

~~~js
SANAA.camera.setMode('play');
const stop = SANAA.on('update', dt => {
  SANAA.camera.set({ yaw: 0.3, pitch: 0.3, dist: 8, target: [0, 1.6, 30] });
});

// Later:
stop();
SANAA.camera.setMode('explore');
~~~

## Compatibility policy

Extensions within apiLevel 1 should preserve existing v1 behavior. Breaking changes require a new API level.

## Performance monitoring

Monitoring is disabled by default.

- SANAA.perf.enable() starts counting draw calls and measuring frame intervals.
- SANAA.perf.disable() removes the instrumentation.
- SANAA.perf.reset() clears accumulated timing samples.
- SANAA.perf.get() returns a frozen snapshot: FPS, frame-time mean/p50/p95/p99 over the latest 120 intervals, draw calls, drawElements, drawArrays, triangles, shadow/main draw calls, canvas size, and JavaScript memory when the browser exposes it.

Draw calls include shadow, main-scene and contact-shadow passes.

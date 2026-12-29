import test from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';

// Run from the implementation checkout root, or set SANAA_PLAYER_MODULE to an
// absolute path. This acceptance suite is intentionally kept outside the game
// repository until the implementation branch is authorized and ready to test.
const require = createRequire(import.meta.url);
const playerModulePath = resolve(
  process.cwd(),
  process.env.SANAA_PLAYER_MODULE ?? 'dev/js/sanaa-player.js',
);
const p1TestPath = resolve(
  process.cwd(),
  process.env.P1_1_TEST_FILE ?? 'tests/p1.1-player-test.mjs',
);
const playerSource = readFileSync(playerModulePath, 'utf8');
const { createPlayerSystem } = require(playerModulePath);

const WALK_SPEED = 1.6;
const RUN_SPEED = 4.5;
const MAX_DT = 0.05;
const MAX_STEP_DISP = 0.5;
const GROUND_Y = 0.06;
const EXPECTED_P1_1_TEST_SHA256 =
  '25e15b2d97a97026a8fb4664585e1fa1ce8d6a9926d01000323e935a1404fbf2';
const EPS = 1e-10;

function makeReadyPlayer() {
  const player = createPlayerSystem();
  player.setBridgeStatus('ready');
  const enabled = player.setState('idle', 'p1.2-acceptance');
  assert.equal(enabled.ok, true, 'test setup must enter idle');
  return player;
}

function applyMove(player, { x = 0, y = 0, run = false } = {}) {
  return player.applyMobileInput({ action: 'move', x, y, run, mode: 'foot' });
}

function readKinematics(player) {
  const kinematics = player.getKinematics();
  assert.ok(kinematics && typeof kinematics === 'object');
  assert.ok(kinematics.position && kinematics.velocity);
  return kinematics;
}

function assertFiniteVector(vector, label) {
  for (const axis of ['x', 'y', 'z']) {
    assert.equal(typeof vector[axis], 'number', `${label}.${axis} is numeric`);
    assert.ok(Number.isFinite(vector[axis]), `${label}.${axis} is finite`);
  }
}

function distance(a, b) {
  return Math.hypot(a.x - b.x, a.y - b.y, a.z - b.z);
}

function close(actual, expected, message) {
  assert.ok(Math.abs(actual - expected) <= EPS, `${message}: expected ${expected}, got ${actual}`);
}

test('P1.2 exposes the required deterministic kinematics API', () => {
  const player = makeReadyPlayer();
  assert.equal(typeof player.update, 'function');
  assert.equal(typeof player.getKinematics, 'function');
  assert.equal(typeof player.resetKinematics, 'function');
  const k = readKinematics(player);
  assertFiniteVector(k.position, 'position');
  assertFiniteVector(k.velocity, 'velocity');
  assert.equal(k.grounded, true);
  close(k.position.y, GROUND_Y, 'initial ground height');
});

test('the same initial state, intent and dt produce identical results', () => {
  const a = makeReadyPlayer();
  const b = makeReadyPlayer();
  applyMove(a, { x: 0.6, y: 0.8, run: true });
  applyMove(b, { x: 0.6, y: 0.8, run: true });
  a.update(0.04);
  b.update(0.04);
  assert.deepEqual(a.getKinematics(), b.getKinematics());
  assert.deepEqual(a.getIntent(), b.getIntent());
});

test('walk/run speed and axes are correct; y remains at the ground plane', () => {
  const walk = makeReadyPlayer();
  const walkStart = structuredClone(readKinematics(walk));
  applyMove(walk, { y: 1 }); // W / moveY maps to +Z.
  walk.update(MAX_DT);
  const wk = readKinematics(walk);
  close(wk.velocity.x, 0, 'walk velocity.x');
  close(wk.velocity.y, 0, 'walk velocity.y');
  close(wk.velocity.z, WALK_SPEED, 'walk velocity.z');
  close(wk.position.z - walkStart.position.z, WALK_SPEED * MAX_DT, 'walk z displacement');
  close(wk.position.y, GROUND_Y, 'walk y position');
  assert.equal(wk.grounded, true);

  const run = makeReadyPlayer();
  const runStart = structuredClone(readKinematics(run));
  applyMove(run, { x: 1, run: true }); // D / moveX maps to +X.
  run.update(MAX_DT);
  const rk = readKinematics(run);
  close(rk.velocity.x, RUN_SPEED, 'run velocity.x');
  close(rk.velocity.y, 0, 'run velocity.y');
  close(rk.velocity.z, 0, 'run velocity.z');
  close(rk.position.x - runStart.position.x, RUN_SPEED * MAX_DT, 'run x displacement');
  close(rk.position.y, GROUND_Y, 'run y position');
});

test('diagonal running is normalized and stays within both displacement limits', () => {
  const player = makeReadyPlayer();
  const start = structuredClone(readKinematics(player));
  applyMove(player, { x: 1, y: 1, run: true });
  player.update(MAX_DT);
  const k = readKinematics(player);
  close(Math.hypot(k.velocity.x, k.velocity.z), RUN_SPEED, 'diagonal speed magnitude');
  const step = distance(k.position, start.position);
  close(step, RUN_SPEED * MAX_DT, 'diagonal step displacement');
  assert.ok(step <= MAX_STEP_DISP, `step ${step} exceeds MAX_STEP_DISP`);
  assert.ok(k.position.x > start.position.x && k.position.z > start.position.z);
  close(k.position.y, GROUND_Y, 'diagonal y position');
});

test('dt is clamped to MAX_DT, and invalid dt returns invalid_dt without mutation', () => {
  const short = makeReadyPlayer();
  const long = makeReadyPlayer();
  applyMove(short, { y: 1, run: true });
  applyMove(long, { y: 1, run: true });
  short.update(MAX_DT);
  long.update(2);
  assert.deepEqual(long.getKinematics(), short.getKinematics());

  for (const badDt of [0, -0.001, NaN, Infinity, -Infinity, '0.05', undefined]) {
    const player = makeReadyPlayer();
    applyMove(player, { y: 1, run: true });
    player.update(0.02);
    const beforeKinematics = player.getKinematics();
    const beforeIntent = player.getIntent();
    const beforeSnapshot = player.getSnapshot();
    const beforeJson = JSON.stringify(beforeKinematics);
    const result = player.update(badDt);
    assert.deepEqual(result, { ok: false, reason: 'invalid_dt' }, `invalid dt: ${String(badDt)}`);
    assert.equal(player.getKinematics(), beforeKinematics, 'invalid dt must not rebuild/mutate kinematics');
    assert.equal(player.getIntent(), beforeIntent, 'invalid dt must preserve intent');
    assert.equal(player.getSnapshot(), beforeSnapshot, 'invalid dt must preserve snapshot');
    assert.equal(JSON.stringify(player.getKinematics()), beforeJson, 'invalid dt must preserve values');
  }
});

test('zero intent clears velocity and does not move the player', () => {
  const player = makeReadyPlayer();
  applyMove(player, { y: 1, run: true });
  player.update(MAX_DT);
  applyMove(player, { x: 0, y: 0, run: false });
  const stoppedAt = structuredClone(readKinematics(player).position);
  player.update(MAX_DT);
  const k = readKinematics(player);
  assert.deepEqual(k.velocity, { x: 0, y: 0, z: 0 });
  assert.deepEqual(k.position, stoppedAt);
  assert.equal(player.getIntent().moveX, 0);
  assert.equal(player.getIntent().moveY, 0);
  assert.equal(player.getIntent().run, false);
});

test('paused, disabled and error states zero velocity and freeze movement', () => {
  for (const state of ['paused', 'disabled', 'error']) {
    const player = makeReadyPlayer();
    applyMove(player, { y: 1, run: true });
    player.update(MAX_DT);
    const transition = player.setState(state, `acceptance-${state}`);
    assert.equal(transition.ok, true, `must enter ${state}`);
    const stoppedAt = structuredClone(readKinematics(player).position);
    const frozen = readKinematics(player);
    assert.deepEqual(frozen.velocity, { x: 0, y: 0, z: 0 }, `${state} must zero velocity`);
    assert.equal(player.getIntent().moveX, 0, `${state} must zero moveX`);
    assert.equal(player.getIntent().moveY, 0, `${state} must zero moveY`);
    assert.equal(player.getIntent().run, false, `${state} must zero run`);
    player.update(MAX_DT);
    assert.deepEqual(readKinematics(player).position, stoppedAt, `${state} must freeze position`);
    if (state === 'paused') {
      assert.equal(player.resume('acceptance-resume', false).ok, true);
      player.update(MAX_DT);
      assert.deepEqual(readKinematics(player).position, stoppedAt, 'resume must not revive stale intent');
      assert.deepEqual(readKinematics(player).velocity, { x: 0, y: 0, z: 0 });
    }
  }
});

test('kinematics and snapshot getters return frozen cached objects', () => {
  const player = makeReadyPlayer();
  const k = player.getKinematics();
  const snapshot = player.getSnapshot();
  const intent = player.getIntent();
  assert.ok(Object.isFrozen(k));
  assert.ok(Object.isFrozen(k.position));
  assert.ok(Object.isFrozen(k.velocity));
  assert.ok(Object.isFrozen(snapshot));
  assert.ok(Object.isFrozen(intent));
  assert.equal(player.getKinematics(), k, 'unchanged kinematics should reuse its cached reference');
  assert.equal(player.getSnapshot(), snapshot, 'unchanged snapshot should reuse its cached reference');
  assert.equal(player.getIntent(), intent, 'unchanged intent should reuse its cached reference');
});

test('resetKinematics restores the documented grounded initial state', () => {
  const player = makeReadyPlayer();
  const initial = structuredClone(readKinematics(player));
  applyMove(player, { x: 1, y: 1, run: true });
  player.update(MAX_DT);
  player.resetKinematics();
  assert.deepEqual(readKinematics(player), initial);
});

test('the previously approved P1.1 test file remains byte-for-byte unchanged', () => {
  const actual = createHash('sha256').update(readFileSync(p1TestPath)).digest('hex');
  assert.equal(actual, EXPECTED_P1_1_TEST_SHA256);
});

test('P1.2 does not add a frame loop, timer, network or input-event interception', () => {
  const forbidden = [
    /requestAnimationFrame\s*\(/,
    /setInterval\s*\(/,
    /setTimeout\s*\(/,
    /\bfetch\s*\(/,
    /preventDefault\s*\(/,
    /stopPropagation\s*\(/,
    /pointerdown|pointermove|pointerup|wheel/i,
  ];
  for (const pattern of forbidden) {
    assert.doesNotMatch(playerSource, pattern, `forbidden scope marker: ${pattern}`);
  }
});

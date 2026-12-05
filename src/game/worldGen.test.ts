import test from 'node:test';
import assert from 'node:assert/strict';
import { generateChunk, getBiomeAt, getCaveEntrances, isNearAnySinkhole, SINKHOLE_CLEAR_RADIUS } from './worldGen';
import { generateCavernChunk, resolveCavernWallPush, sampleCavernField } from './cavern';
import {
  generateSkyChunk,
  getHighAltitudeZone,
  isUnderSkyOverhang,
  sampleSkySupportAt,
  sampleSkyUpdraftAt,
} from './sky';
import { CHUNK_SIZE, SPAWN_SAFE_RADIUS } from './rules';

test('generateChunk is deterministic for the same seed and coordinates', () => {
  let idA = 1;
  let idB = 1;
  const chunkA = generateChunk(2, -1, 424242, () => idA++);
  const chunkB = generateChunk(2, -1, 424242, () => idB++);

  assert.equal(chunkA.props.length, chunkB.props.length);
  assert.equal(chunkA.pickups.length, chunkB.pickups.length);
  assert.deepEqual(
    chunkA.props.map((p) => [p.kind, p.x, p.y]),
    chunkB.props.map((p) => [p.kind, p.x, p.y])
  );
});

test('spawn chunk leaves safe open clearing around origin', () => {
  let id = 1;
  const originChunk = generateChunk(0, 0, 1337, () => id++);
  for (const prop of originChunk.props) {
    if (prop.solid) {
      const dist = Math.hypot(prop.x, prop.y);
      assert.ok(
        dist >= SPAWN_SAFE_RADIUS + prop.radius,
        `Solid prop ${prop.kind} at (${prop.x},${prop.y}) violated spawn safe radius`
      );
    }
  }
  assert.ok(originChunk.pickups.length >= 2, 'spawn chunk provides nearby forage items');
});

test('getBiomeAt returns canopy near origin and transitions further out including glacier', () => {
  assert.equal(getBiomeAt(0, 0, 999), 'canopy');
  const seen = new Set<string>();
  for (let x = -4500; x <= 4500; x += 400) {
    for (let y = -4500; y <= 4500; y += 400) {
      seen.add(getBiomeAt(x, y, 999));
    }
  }
  assert.ok(seen.size >= 4, 'world spawns multiple biomes');
  assert.ok(seen.has('glacier'), 'world transitions into frozen glacier pockets');
});

test('procedural jungle trees spawn destructible with individual HP and solid trunks', () => {
  let id = 1;
  const chunk = generateChunk(1, 0, 482917, () => id++);
  const trees = chunk.props.filter((p) => p.kind === 'tree');
  assert.ok(trees.length > 0, 'chunk generates jungle trees');
  for (const tree of trees) {
    assert.equal(tree.destructible, true);
    assert.equal(tree.solid, true);
    assert.equal(tree.hp, 65);
    assert.equal(tree.maxHp, 65);
  }
});

test('sinkhole entrances are deterministic, clear surface trees, and carve open cavern exits', () => {
  const seed = 482917;
  const entrancesA = getCaveEntrances(seed);
  const entrancesB = getCaveEntrances(seed);
  assert.equal(entrancesA.length, 4);
  assert.deepEqual(entrancesA, entrancesB);

  for (const ent of entrancesA) {
    assert.ok(isNearAnySinkhole(ent.surfaceX, ent.surfaceY, entrancesA, 10));
    const field = sampleCavernField(ent.cavernX, ent.cavernY, seed, entrancesA);
    assert.ok(field.openness > 0.2, `expected open cavern chamber at sinkhole ${ent.name}, got ${field.openness}`);
    const wallCheck = resolveCavernWallPush(ent.cavernX, ent.cavernY, 20, seed, entrancesA);
    assert.equal(wallCheck.collided, false);

    // Surface props near sinkhole mouth must be cleared
    const cx = Math.floor(ent.surfaceX / CHUNK_SIZE);
    const cy = Math.floor(ent.surfaceY / CHUNK_SIZE);
    let id = 1;
    const chunk = generateChunk(cx, cy, seed, () => id++);
    for (const prop of chunk.props) {
      if (prop.solid) {
        const d = Math.hypot(prop.x - ent.surfaceX, prop.y - ent.surfaceY);
        assert.ok(d >= SINKHOLE_CLEAR_RADIUS * 0.75, `Prop ${prop.kind} spawned inside sinkhole clearing`);
      }
    }
  }
});

test('generateCavernChunk deterministically populates cavern resources and thermal vents', () => {
  const seed = 482917;
  const entrances = getCaveEntrances(seed);
  let idA = 1;
  let idB = 1;
  const cA = generateCavernChunk(0, 0, seed, () => idA++, entrances);
  const cB = generateCavernChunk(0, 0, seed, () => idB++, entrances);
  assert.equal(cA.props.length, cB.props.length);
  assert.equal(cA.pickups.length, cB.pickups.length);

  // Scan nearby cavern chunks for high-value cavern pickups and crystal/vent props
  const pickupKinds = new Set<string>();
  const propKinds = new Set<string>();
  for (let cx = -1; cx <= 1; cx++) {
    for (let cy = -1; cy <= 1; cy++) {
      const ch = generateCavernChunk(cx, cy, seed, () => idA++, entrances);
      for (const pk of ch.pickups) pickupKinds.add(pk.kind);
      for (const pr of ch.props) propKinds.add(pr.kind);
    }
  }
  assert.ok(
    pickupKinds.has('grub') || pickupKinds.has('root_bulb') || pickupKinds.has('crystal_shard'),
    'cavern spawns subterranean forage resources'
  );
  assert.ok(
    propKinds.has('crystal_cluster') || propKinds.has('geothermal_vent') || propKinds.has('fungal_cluster'),
    'cavern spawns subterranean landmarks'
  );
});

test('generateSkyChunk deterministically creates walkable plateaus, ramps, updrafts, and overhangs', () => {
  let idA = 1;
  let idB = 1;
  const sA = generateSkyChunk(0, 0, 482917, () => idA++);
  const sB = generateSkyChunk(0, 0, 482917, () => idB++);
  assert.equal(sA.platforms.length, sB.platforms.length);
  assert.equal(sA.bridges.length, sB.bridges.length);
  assert.equal(sA.updrafts.length, sB.updrafts.length);
  assert.ok(sA.platforms.some((p) => p.kind === 'canopy_plateau'));
  assert.ok(sA.platforms.some((p) => p.kind === 'sky_ledge'));
  assert.ok(sA.bridges.some((b) => b.kind === 'root_ramp'));
  assert.ok(sA.updrafts.length >= 2);

  const plat = sA.platforms.find((p) => p.kind === 'canopy_plateau')!;
  const support = sampleSkySupportAt(plat.x, plat.y, plat.deckZ2D + 8, [sA]);
  assert.equal(support.supported, true);
  assert.equal(support.kind, 'canopy_plateau');
  assert.ok(support.deckZ2D >= plat.deckZ2D);

  const updraft = sA.updrafts[0];
  const hitUpdraft = sampleSkyUpdraftAt(updraft.x, updraft.y, updraft.baseZ2D + 20, [sA]);
  assert.ok(hitUpdraft !== null && hitUpdraft.strength > 0);

  const overhang = sA.props.find((pr) => pr.kind === 'sky_overhang')!;
  assert.equal(isUnderSkyOverhang(overhang.x, overhang.y, overhang.altZ2D ?? 0, [sA]), true);
  assert.equal(isUnderSkyOverhang(overhang.x + 300, overhang.y + 300, overhang.altZ2D ?? 0, [sA]), false);

  assert.equal(getHighAltitudeZone(20), 'surface');
  assert.equal(getHighAltitudeZone(160), 'high_canopy');
  assert.equal(getHighAltitudeZone(320), 'sky_ledges');
});

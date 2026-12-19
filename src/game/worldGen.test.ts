import test from 'node:test';
import assert from 'node:assert/strict';
import {
  generateChunk,
  getBiomeAt,
  getCampLocation,
  getCaveEntrances,
  getPerimeterLocation,
  getSiteLocation,
  isNearAnySinkhole,
  SINKHOLE_CLEAR_RADIUS,
} from './worldGen';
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

// --- Backstory layer: Site-501 and the perimeter post ---

const SITE_ARCHIVE_IDS = ['mandate', 'specimen', 'trial', 'breach', 'prime'];
const PERIMETER_ARCHIVE_IDS = ['clutch', 'recovery'];
const ALL_ARCHIVE_IDS = [...PERIMETER_ARCHIVE_IDS, ...SITE_ARCHIVE_IDS];

function makeNextId(): () => number {
  let id = 1;
  return () => id++;
}

test('getSiteLocation is deterministic, lands in the ruins biome and stays out of the spawn ring', () => {
  const seeds = [482917, 123456, 999999, 777777, 100000];
  const sites = seeds.map((seed) => getSiteLocation(seed));

  for (let i = 0; i < seeds.length; i++) {
    const seed = seeds[i];
    const site = sites[i];
    assert.deepEqual(getSiteLocation(seed), site, `site for seed ${seed} is deterministic`);
    assert.equal(getBiomeAt(site.x, site.y, seed), 'ruins', `site for seed ${seed} is in the ruins biome`);
    assert.ok(site.dist >= 1050, `site for seed ${seed} lies on the ruins ring (dist ${site.dist})`);
    assert.ok(
      Math.hypot(site.x, site.y) >= 1000,
      `site for seed ${seed} is not within 1000 of the spawn origin`
    );
  }

  const distinctSites = new Set(sites.map((site) => `${site.x},${site.y}`));
  assert.ok(distinctSites.size >= 3, 'different seeds place the site in different ruins spots');
});

test('getPerimeterLocation is deterministic and sits in the outer ring beyond the spawn safe radius', () => {
  for (const seed of [482917, 123456, 999999, 777777, 100000]) {
    const post = getPerimeterLocation(seed);
    assert.deepEqual(getPerimeterLocation(seed), post, `perimeter for seed ${seed} is deterministic`);

    const dist = Math.hypot(post.x, post.y);
    assert.ok(dist >= 540 && dist <= 640, `perimeter for seed ${seed} is ~560-620 from origin (got ${dist})`);
    assert.ok(dist > SPAWN_SAFE_RADIUS, `perimeter for seed ${seed} is outside the spawn safe radius`);
  }
});

test('Site-501 landmarks appear around the site with all five site archive logs', () => {
  const seed = 482917;
  const site = getSiteLocation(seed);
  const siteCx = Math.floor(site.x / CHUNK_SIZE);
  const siteCy = Math.floor(site.y / CHUNK_SIZE);
  const nextId = makeNextId();

  // The site's own chunk holds the shattered tube and the tank door.
  const siteChunk = generateChunk(siteCx, siteCy, seed, nextId);
  assert.ok(siteChunk.props.some((p) => p.kind === 'lab_tube'), 'lab_tube is in the site chunk');
  assert.ok(siteChunk.props.some((p) => p.kind === 'lab_tank'), 'lab_tank is in the site chunk');

  // Console offsets can straddle chunk borders, so gather the 3x3 chunks around the site.
  const siteProps = [...siteChunk.props];
  for (let dx = -1; dx <= 1; dx++) {
    for (let dy = -1; dy <= 1; dy++) {
      if (dx === 0 && dy === 0) continue;
      siteProps.push(...generateChunk(siteCx + dx, siteCy + dy, seed, nextId).props);
    }
  }

  const consoleLogIds = siteProps
    .filter((p) => p.kind === 'lab_console' && p.logId !== undefined)
    .map((p) => p.logId as string);
  assert.deepEqual(
    [...new Set(consoleLogIds)].sort(),
    [...SITE_ARCHIVE_IDS].sort(),
    'site consoles carry exactly the five site archive log ids'
  );
  for (const expected of SITE_ARCHIVE_IDS) {
    assert.ok(consoleLogIds.includes(expected), `site neighbourhood contains the ${expected} console`);
  }
  for (const prop of siteProps) {
    if (prop.kind === 'lab_console') {
      assert.ok(prop.logId !== undefined, 'every site lab_console carries a logId');
    }
  }
});

test('perimeter landmarks appear in the chunk containing the perimeter with both perimeter archive logs', () => {
  const seed = 482917;
  const post = getPerimeterLocation(seed);
  const postCx = Math.floor(post.x / CHUNK_SIZE);
  const postCy = Math.floor(post.y / CHUNK_SIZE);
  const chunk = generateChunk(postCx, postCy, seed, makeNextId());

  const logIds = chunk.props.filter((p) => p.kind === 'lab_console').map((p) => p.logId);
  for (const expected of PERIMETER_ARCHIVE_IDS) {
    assert.ok(logIds.includes(expected), `perimeter chunk contains the ${expected} console`);
  }
  assert.equal(new Set(logIds).size, logIds.length, 'perimeter consoles carry distinct logs');
  assert.ok(chunk.props.some((p) => p.kind === 'outpost'), 'perimeter chunk contains an outpost');
});

test('all seven archive logs are placed exactly once across the world', () => {
  const seed = 482917;
  const anchors = [getSiteLocation(seed), getPerimeterLocation(seed)];

  // A one-chunk margin around both landmark neighbourhoods (site chunk and perimeter chunk +/- 1),
  // deduped by chunk key so overlapping neighbourhoods are only generated once.
  const chunkKeys = new Set<string>();
  for (const anchor of anchors) {
    const bx = Math.floor(anchor.x / CHUNK_SIZE);
    const by = Math.floor(anchor.y / CHUNK_SIZE);
    for (let dx = -1; dx <= 1; dx++) {
      for (let dy = -1; dy <= 1; dy++) {
        chunkKeys.add(`${bx + dx},${by + dy}`);
      }
    }
  }

  const nextId = makeNextId();
  const seenPropIds = new Map<number, string>();
  const placements: Array<{ propId: number; logId: string; chunk: string }> = [];

  for (const key of chunkKeys) {
    const [cx, cy] = key.split(',').map(Number);
    const chunk = generateChunk(cx, cy, seed, nextId);
    for (const prop of chunk.props) {
      if (prop.kind !== 'lab_console' || prop.logId === undefined) continue;
      assert.ok(
        !seenPropIds.has(prop.id),
        `prop id ${prop.id} (${prop.logId}) was collected from more than one chunk`
      );
      seenPropIds.set(prop.id, prop.logId);
      placements.push({ propId: prop.id, logId: prop.logId, chunk: key });
    }
  }

  assert.equal(
    new Set(seenPropIds.values()).size,
    seenPropIds.size,
    'no archive log id appears on two different props'
  );
  assert.equal(placements.length, ALL_ARCHIVE_IDS.length, 'exactly seven archive consoles exist');
  assert.deepEqual(
    placements.map((placement) => placement.logId).sort(),
    [...ALL_ARCHIVE_IDS].sort(),
    'the world contains every archive log id exactly once'
  );
});

test('getCampLocation is deterministic, lands in the canopy or fernglade and is clear of the other landmarks', () => {
  const seeds = [482917, 123456, 999999, 777777, 100000, 1337, 424242];
  const camps = seeds.map((seed) => getCampLocation(seed));
  for (let i = 0; i < seeds.length; i++) {
    const seed = seeds[i];
    const camp = camps[i];
    assert.deepEqual(getCampLocation(seed), camp, `camp for seed ${seed} is deterministic`);
    const biome = getBiomeAt(camp.x, camp.y, seed);
    assert.ok(
      biome === 'canopy' || biome === 'fernglade',
      `camp for seed ${seed} lands in canopy or fernglade (got ${biome})`
    );
    const dist = Math.hypot(camp.x, camp.y);
    assert.ok(dist >= 680 && dist <= 940, `camp for seed ${seed} sits on the camp ring (dist ${dist})`);
    assert.ok(dist > SPAWN_SAFE_RADIUS + 300, `camp for seed ${seed} is well outside the spawn safe radius`);
    assert.ok(
      !isNearAnySinkhole(camp.x, camp.y, getCaveEntrances(seed), 150),
      `camp for seed ${seed} is clear of sinkholes`
    );
    const site = getSiteLocation(seed);
    const perimeter = getPerimeterLocation(seed);
    assert.ok(Math.hypot(camp.x - site.x, camp.y - site.y) >= 300, `camp for seed ${seed} is away from Site-501`);
    assert.ok(
      Math.hypot(camp.x - perimeter.x, camp.y - perimeter.y) >= 240,
      `camp for seed ${seed} is away from the perimeter post`
    );
  }
  const distinct = new Set(camps.map((camp) => `${camp.x},${camp.y}`));
  assert.ok(distinct.size >= 4, 'different seeds place the camp in different spots');
});

test('camp landmarks appear around the camp: two tents, a campfire, a camera tripod and supply crates', () => {
  const seed = 482917;
  const camp = getCampLocation(seed);
  const cx = Math.floor(camp.x / CHUNK_SIZE);
  const cy = Math.floor(camp.y / CHUNK_SIZE);
  const nextId = makeNextId();
  const props: Array<{ kind: string; x: number; y: number; id: number }> = [];
  for (let dx = -1; dx <= 1; dx++) {
    for (let dy = -1; dy <= 1; dy++) {
      props.push(...generateChunk(cx + dx, cy + dy, seed, nextId).props);
    }
  }
  const nearCamp = props.filter((p) => Math.hypot(p.x - camp.x, p.y - camp.y) <= 200);
  const kinds = (kind: string) => nearCamp.filter((p) => p.kind === kind);
  assert.equal(kinds('tent').length, 2, 'two canvas tents stand at the camp');
  assert.equal(kinds('campfire').length, 1, 'one campfire burns at the camp');
  assert.equal(kinds('camera_tripod').length, 1, 'one livestream camera tripod is set up');
  assert.ok(kinds('crate').length >= 2, 'at least two supply crates sit around the camp');
  const ids = nearCamp.map((p) => p.id);
  assert.equal(new Set(ids).size, ids.length, 'camp props carry unique ids');
  for (const prop of nearCamp) {
    assert.ok(Math.hypot(prop.x, prop.y) > SPAWN_SAFE_RADIUS, 'camp props are outside the spawn safe zone');
  }
});

test('landmark props never spawn inside the spawn safe zone', () => {
  let landmarksSeen = 0;
  for (const seed of [1337, 482917, 123456, 999999, 777777, 100000]) {
    const originChunk = generateChunk(0, 0, seed, makeNextId());
    for (const prop of originChunk.props) {
      if (prop.kind !== 'lab_console' && prop.kind !== 'lab_tube' && prop.kind !== 'lab_tank') continue;
      landmarksSeen++;
      const dist = Math.hypot(prop.x, prop.y);
      assert.ok(
        dist >= SPAWN_SAFE_RADIUS,
        `landmark ${prop.kind} for seed ${seed} spawned ${dist.toFixed(1)} from origin inside the safe zone`
      );
    }
  }
  assert.ok(landmarksSeen > 0, 'the spawn chunk scan covered at least one landmark prop');
});

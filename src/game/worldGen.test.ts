import test from 'node:test';
import assert from 'node:assert/strict';
import { generateChunk, getBiomeAt } from './worldGen';
import { SPAWN_SAFE_RADIUS } from './rules';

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

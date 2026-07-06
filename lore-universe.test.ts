import assert from 'node:assert/strict';
import test from 'node:test';
import {
  extractLoreUniverseSelection,
  filterLoreEntriesByUniverse,
  filterSharedLoreEntries,
  getLorePathScope,
  getLoreUniverseIds,
  resolveLoreUniverseId,
  stripLoreUniverseMarker,
} from './lore-universe.ts';
import type { LoreEntry } from './types.ts';

function loreEntry(relativePath: string): LoreEntry {
  const scope = getLorePathScope(relativePath);

  return {
    id: relativePath,
    fileName: relativePath.split('/').pop() || relativePath,
    relativePath,
    universeId: scope.universeId,
    categoryPath: scope.categoryPath,
    category: scope.category,
    primaryName: relativePath.split('/').pop()?.replace(/\.md$/i, ''),
    aliases: [],
    content: relativePath,
    headings: [],
  };
}

const entries = [
  loreEntry('shared-rules.md'),
  loreEntry('ASOIAF/Characters/Stannis.md'),
  loreEntry('ASOIAF/Locations/Dragonstone.md'),
  loreEntry('Runeterra/Champions/Lux.md'),
];

test('derives universe and category scope from nested lore paths', () => {
  assert.deepEqual(getLorePathScope('ASOIAF/Characters/Stannis.md'), {
    universeId: 'ASOIAF',
    categoryPath: ['Characters'],
    category: 'character',
  });
  assert.deepEqual(getLorePathScope('shared-rules.md'), {
    universeId: undefined,
    categoryPath: [],
    category: 'shared',
  });
});

test('lists and resolves installed universes deterministically', () => {
  assert.deepEqual(getLoreUniverseIds(entries), ['ASOIAF', 'Runeterra']);
  assert.equal(
    resolveLoreUniverseId('asoiaf', getLoreUniverseIds(entries)),
    'ASOIAF'
  );
  assert.equal(
    resolveLoreUniverseId('unknown', getLoreUniverseIds(entries)),
    undefined
  );
});

test('filters a named universe while preserving shared root lore', () => {
  assert.deepEqual(
    filterLoreEntriesByUniverse(entries, 'ASOIAF')
      .map(entry => entry.relativePath),
    [
      'shared-rules.md',
      'ASOIAF/Characters/Stannis.md',
      'ASOIAF/Locations/Dragonstone.md',
    ]
  );
  assert.deepEqual(
    filterSharedLoreEntries(entries).map(entry => entry.relativePath),
    ['shared-rules.md']
  );
});

test('parses confirmed universe, custom, missing, and invalid markers', () => {
  const universeIds = getLoreUniverseIds(entries);

  assert.deepEqual(
    extractLoreUniverseSelection('[LORE_UNIVERSE: asoiaf]', universeIds),
    { found: true, valid: true, universeId: 'ASOIAF' }
  );
  assert.deepEqual(
    extractLoreUniverseSelection('[LORE_UNIVERSE: NONE]', universeIds),
    { found: true, valid: true }
  );
  assert.deepEqual(
    extractLoreUniverseSelection('No marker', universeIds),
    { found: false, valid: false }
  );
  assert.deepEqual(
    extractLoreUniverseSelection('[LORE_UNIVERSE: Unknown]', universeIds),
    { found: true, valid: false, universeId: undefined }
  );
});

test('removes universe control markers from visible setup text', () => {
  assert.equal(
    stripLoreUniverseMarker(
      'Welcome to Westeros.\n[LORE_UNIVERSE: ASOIAF]\n[SETUP_COMPLETE]'
    ),
    'Welcome to Westeros.\n[SETUP_COMPLETE]'
  );
});

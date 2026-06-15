import assert from 'node:assert/strict';
import test from 'node:test';
import { extractSearchKeywords, rankLoreEntries } from './lore-retrieval.ts';
import { getLorePathScope } from './lore-universe.ts';
import type { LoreEntry } from './types.ts';

function loreEntry(
  relativePath: string,
  headings: readonly string[]
): LoreEntry {
  const scope = getLorePathScope(relativePath);

  return {
    id: relativePath,
    fileName: relativePath.split('/').pop() || relativePath,
    relativePath,
    universeId: scope.universeId,
    categoryPath: scope.categoryPath,
    content: `# ${headings[0] || relativePath}`,
    headings,
  };
}

test('extracts unique case-insensitive whole-word keywords', () => {
  assert.deepEqual(
    extractSearchKeywords('Tell me ABOUT High-Aster, high!'),
    ['high', 'aster']
  );
});

test('ranks heading matches above filename matches', () => {
  const entries = [
    loreEntry('locations/high-aster.md', ['Capital City']),
    loreEntry('regions/silver-march.md', ['High Aster']),
  ];

  const matches = rankLoreEntries(entries, 'HIGH ASTER', 5);

  assert.deepEqual(
    matches.map(match => ({
      path: match.entry.relativePath,
      score: match.score,
      keywords: match.matchedKeywords,
    })),
    [
      {
        path: 'regions/silver-march.md',
        score: 4,
        keywords: ['high', 'aster'],
      },
      {
        path: 'locations/high-aster.md',
        score: 2,
        keywords: ['high', 'aster'],
      },
    ]
  );
});

test('returns no entries when no exact keyword matches exist', () => {
  const entries = [
    loreEntry('objects/shelf.md', ['Ancient Shelves']),
  ];

  assert.deepEqual(rankLoreEntries(entries, 'elf', 3), []);
  assert.deepEqual(rankLoreEntries(entries, 'the and of', 3), []);
});

test('resolves equal scores deterministically by relative path', () => {
  const entries = [
    loreEntry('regions/zeta.md', ['Lanternwake']),
    loreEntry('regions/alpha.md', ['Lanternwake']),
  ];

  const matches = rankLoreEntries(entries, 'lanternwake', 5);

  assert.deepEqual(
    matches.map(match => match.entry.relativePath),
    ['regions/alpha.md', 'regions/zeta.md']
  );
  assert.deepEqual(matches.map(match => match.score), [2, 2]);
});

test('limits results to the requested top N entries', () => {
  const entries = [
    loreEntry('c.md', ['Lanternwake']),
    loreEntry('a.md', ['Lanternwake']),
    loreEntry('b.md', ['Lanternwake']),
  ];

  assert.deepEqual(
    rankLoreEntries(entries, 'lanternwake', 2)
      .map(match => match.entry.relativePath),
    ['a.md', 'b.md']
  );
  assert.deepEqual(rankLoreEntries(entries, 'lanternwake', 0), []);
});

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
    category: scope.category,
    primaryName: undefined,
    aliases: [],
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

test('filters meta conversation words from search keywords', () => {
  assert.deepEqual(
    extractSearchKeywords('In Character, it would be wise to wait with you.'),
    ['wise', 'wait']
  );
});

test('splits CamelCase and apostrophes into stable keywords', () => {
  assert.deepEqual(
    extractSearchKeywords("Crofter'sVillage FaithOfR'hllor BattleOfTheBlackwater"),
    ['crofter', 'village', 'faith', 'hllor', 'battle', 'blackwater']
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
        score: 13,
        keywords: ['high', 'aster'],
      },
      {
        path: 'locations/high-aster.md',
        score: 7,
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
  assert.deepEqual(matches.map(match => match.score), [12, 12]);
});

test('uses the intent boost without letting non-matching files win', () => {
  const entries = [
    loreEntry('objects/shelf.md', ['Ancient Shelves']),
    loreEntry('ASOIAF/Locations/CroftersVillage.md', ['Crofter\'s Village']),
  ];

  const matches = rankLoreEntries(entries, 'head to Crofter\'s Village', 5);
  assert.equal(matches[0]?.entry.relativePath, 'ASOIAF/Locations/CroftersVillage.md');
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

test('prefers location files for movement-focused prompts', () => {
  const entries = [
    loreEntry('ASOIAF/Characters/Stannis.md', ['Stannis Baratheon']),
    loreEntry('ASOIAF/Locations/CroftersVillage.md', ['Crofter\'s Village']),
  ];

  const matches = rankLoreEntries(entries, 'head to Crofter\'s Village', 5);

  assert.deepEqual(
    matches.map(match => match.entry.relativePath),
    ['ASOIAF/Locations/CroftersVillage.md']
  );
});

test('boosts faction and religion lore for faith-focused prompts', () => {
  const entries = [
    loreEntry('ASOIAF/Characters/Stannis.md', ['Stannis Baratheon']),
    loreEntry('ASOIAF/FaithOfTheSeven.md', ['Faith of the Seven']),
  ];

  const matches = rankLoreEntries(entries, 'what does the Faith of the Seven say here?', 5);

  assert.equal(matches[0]?.entry.relativePath, 'ASOIAF/FaithOfTheSeven.md');
});

test('does not reward boilerplate character phrases by themselves', () => {
  const entries = [
    loreEntry('ASOIAF/Characters/Stannis.md', ['Stannis Baratheon']),
    loreEntry('ASOIAF/Characters/Sansa.md', ['Sansa Stark']),
  ];

  assert.deepEqual(rankLoreEntries(entries, 'In Character:', 5), []);
});

test('ignores unrelated fallback titles when no alias matches exist', () => {
  const entries = [
    loreEntry('ASOIAF/Religion/Beacon.md', ['Beacon of Hope']),
  ];

  assert.deepEqual(rankLoreEntries(entries, 'head to light', 5), []);
});

test('ranks real Stannis, location, and faith files across a mixed prompt', () => {
  const entries = [
    loreEntry('ASOIAF/Characters/Stannis.md', ['Stannis Baratheon']),
    loreEntry('ASOIAF/Locations/CroftersVillage.md', ['Crofter\'s Village']),
    loreEntry('ASOIAF/Religion/FaithOfR\'hllor.md', ['Faith of R\'hllor']),
  ];

  const matches = rankLoreEntries(
    entries,
    'Tell me about Stannis at Crofter\'s Village and the Faith of R\'hllor',
    5
  );

  const paths = matches.map(match => match.entry.relativePath);

  assert.equal(paths.length, 3);
  assert.ok(paths.includes('ASOIAF/Characters/Stannis.md'));
  assert.ok(paths.includes('ASOIAF/Locations/CroftersVillage.md'));
  assert.ok(paths.includes('ASOIAF/Religion/FaithOfR\'hllor.md'));
});

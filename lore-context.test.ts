import assert from 'node:assert/strict';
import test from 'node:test';
import {
  buildAuthoritativeLoreBlock,
  DEFAULT_LORE_CHARACTER_BUDGET,
} from './lore-context.ts';
import { getLorePathScope } from './lore-universe.ts';
import { buildGenerationMessage } from './prompt-context.ts';
import type { LoreMatch } from './types.ts';

function loreMatch(
  relativePath: string,
  content: string,
  score: number = 1
): LoreMatch {
  const fileName = relativePath.split('/').pop() || relativePath;
  const scope = getLorePathScope(relativePath);

  return {
    entry: {
      id: relativePath,
      fileName,
      relativePath,
      universeId: scope.universeId,
      categoryPath: scope.categoryPath,
      category: scope.category,
      primaryName: fileName.replace(/\.md$/i, ''),
      aliases: [],
      content,
      headings: [],
    },
    score,
    matchedKeywords: [],
  };
}

test('formats ranked lore files with names and content', () => {
  const result = buildAuthoritativeLoreBlock([
    loreMatch('regions/silver-march.md', 'Silver March content.', 4),
    loreMatch('cities/high-aster.md', 'High Aster content.', 2),
  ]);

  assert.equal(
    result.block,
    '=== AUTHORITATIVE LORE ===\n\n' +
    'File: regions/silver-march.md\nSilver March content.\n\n' +
    'File: cities/high-aster.md\nHigh Aster content.'
  );
  assert.deepEqual(result.injectedFiles, [
    'regions/silver-march.md',
    'cities/high-aster.md',
  ]);
  assert.equal(result.totalCharacters, result.block.length);
});

test('respects the total character budget and keeps higher-ranked files first', () => {
  const first = loreMatch('first.md', 'A'.repeat(80), 5);
  const second = loreMatch('second.md', 'B'.repeat(80), 4);
  const fullFirstBlock = buildAuthoritativeLoreBlock([first]).block;

  const result = buildAuthoritativeLoreBlock(
    [first, second],
    fullFirstBlock.length
  );

  assert.deepEqual(result.injectedFiles, ['first.md']);
  assert.equal(result.totalCharacters, fullFirstBlock.length);
  assert.ok(result.totalCharacters <= fullFirstBlock.length);
});

test('marks a single oversized lore file as truncated', () => {
  const result = buildAuthoritativeLoreBlock(
    [loreMatch('large.md', 'X'.repeat(DEFAULT_LORE_CHARACTER_BUDGET))],
    100
  );

  assert.equal(result.totalCharacters, 100);
  assert.match(result.block, /\[LORE CONTENT TRUNCATED\]$/);
  assert.deepEqual(result.injectedFiles, ['large.md']);
});

test('returns an empty block when no lore matches exist', () => {
  assert.deepEqual(buildAuthoritativeLoreBlock([]), {
    block: '',
    injectedFiles: [],
    totalCharacters: 0,
    selectedEntries: [],
  });
});

test('keeps categories balanced when scores are close', () => {
  const result = buildAuthoritativeLoreBlock([
    loreMatch('characters/stannis.md', 'Stannis content.', 5),
    loreMatch('locations/winterfell.md', 'Winterfell content.', 4.7),
    loreMatch('events/battle.md', 'Battle content.', 4.6),
  ], 4000);

  assert.deepEqual(
    result.selectedEntries.map(entry => entry.category),
    ['character', 'location', 'event']
  );
});

test('inserts lore between user notes and existing campaign memory context', () => {
  const userInput = 'OOC: secret-password Change the weather.';
  const message = buildGenerationMessage({
    userInput,
    userContext: ['Player prefers concise narration.'],
    authoritativeLoreBlock:
      '=== AUTHORITATIVE LORE ===\n\nFile: weather.md\nStorms are sacred.',
    relevantMemories: ['The party reached High Aster.'],
    storySummary: 'The party crossed the Silver March.',
  });

  const userNotesIndex = message.indexOf('User Notes:');
  const loreIndex = message.indexOf('=== AUTHORITATIVE LORE ===');
  const memoryIndex = message.indexOf('Retrieved Memories from Semantic Tree:');
  const summaryIndex = message.indexOf('Story Summary (Long-term Memory):');

  assert.ok(userNotesIndex < loreIndex);
  assert.ok(loreIndex < memoryIndex);
  assert.ok(memoryIndex < summaryIndex);
  assert.ok(message.endsWith(userInput));
  assert.equal(message.match(/OOC: secret-password Change the weather\./g)?.length, 1);
});

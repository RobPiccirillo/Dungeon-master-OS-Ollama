import type { LoreEntry, LoreMatch } from './types.ts';

const FILE_NAME_MATCH_SCORE = 1;
const HEADING_MATCH_SCORE = 2;

const STOP_WORDS = new Set([
  'a',
  'an',
  'and',
  'are',
  'about',
  'for',
  'from',
  'in',
  'is',
  'me',
  'of',
  'on',
  'please',
  'tell',
  'the',
  'to',
  'what',
  'who',
]);

export function extractSearchKeywords(value: string): readonly string[] {
  const tokens = value.toLowerCase()
    .match(/[\p{L}\p{N}]+/gu) || [];

  return Object.freeze(
    [...new Set(tokens.filter(token => !STOP_WORDS.has(token)))]
  );
}

function getFileNameKeywords(fileName: string): ReadonlySet<string> {
  const nameWithoutExtension = fileName.replace(/\.md$/i, '');
  return new Set(extractSearchKeywords(nameWithoutExtension));
}

function getHeadingKeywords(headings: readonly string[]): ReadonlySet<string> {
  return new Set(headings.flatMap(heading => extractSearchKeywords(heading)));
}

export function rankLoreEntries(
  entries: readonly LoreEntry[],
  query: string,
  topN: number = 3
): readonly LoreMatch[] {
  const resultLimit = Math.max(0, Math.floor(topN));
  const queryKeywords = extractSearchKeywords(query);

  if (resultLimit === 0 || queryKeywords.length === 0) return [];

  const matches = entries
    .map(entry => {
      const fileNameKeywords = getFileNameKeywords(entry.fileName);
      const headingKeywords = getHeadingKeywords(entry.headings);
      const matchedKeywords: string[] = [];
      let score = 0;

      for (const keyword of queryKeywords) {
        let keywordMatched = false;

        if (fileNameKeywords.has(keyword)) {
          score += FILE_NAME_MATCH_SCORE;
          keywordMatched = true;
        }

        if (headingKeywords.has(keyword)) {
          score += HEADING_MATCH_SCORE;
          keywordMatched = true;
        }

        if (keywordMatched) matchedKeywords.push(keyword);
      }

      if (score === 0) return null;

      return Object.freeze({
        entry,
        score,
        matchedKeywords: Object.freeze(matchedKeywords),
      });
    })
    .filter((match): match is LoreMatch => match !== null)
    .sort((a, b) =>
      b.score - a.score ||
      (a.entry.relativePath < b.entry.relativePath ? -1 :
        a.entry.relativePath > b.entry.relativePath ? 1 : 0)
    )
    .slice(0, resultLimit);

  return Object.freeze(matches);
}

import type { LoreCategory, LoreEntry, LoreMatch, QueryIntent } from './types.ts';

const PRIMARY_LABEL_BASE_SCORE = 100;
const FALLBACK_LABEL_BASE_SCORE = 10;
const FALLBACK_FILE_NAME_BASE_SCORE = 5;
const CATEGORY_MATCH_BONUS = 3;
const SHARED_GENERAL_BONUS = 1;
const MISMATCH_PENALTY = 1;

type RankedLoreMatch = {
  entry: LoreEntry;
  score: number;
  matchedKeywords: readonly string[];
  intent: QueryIntent;
  source: 'primary' | 'fallback';
};

const STOP_WORDS = new Set([
  'a',
  'an',
  'and',
  'about',
  'are',
  'as',
  'at',
  'be',
  'been',
  'being',
  'but',
  'by',
  'can',
  'could',
  'did',
  'do',
  'does',
  'for',
  'from',
  'had',
  'has',
  'have',
  'he',
  'her',
  'here',
  'him',
  'his',
  'i',
  'if',
  'in',
  'into',
  'is',
  'it',
  'its',
  'me',
  'my',
  'not',
  'of',
  'on',
  'or',
  'our',
  'out',
  'please',
  'she',
  'should',
  'tell',
  'that',
  'the',
  'their',
  'them',
  'then',
  'there',
  'these',
  'they',
  'this',
  'those',
  'to',
  'too',
  'up',
  'us',
  'was',
  'we',
  'were',
  'what',
  'when',
  'where',
  'which',
  'who',
  'why',
  'will',
  'with',
  'would',
  'you',
  'your',
  'yours',
  'yourself',
  'yourselves',
  'character',
  'characters',
  'event',
  'events',
  'guide',
  'knowledge',
  'lore',
  'memory',
  'narration',
  'notes',
  'npc',
  'npcs',
  'profile',
  'question',
  'questions',
  'setting',
  'story',
  'system',
]);

function normalizeSearchText(value: string): string {
  return value
    .replace(/[\u2018\u2019]/g, "'")
    .replace(/([a-z0-9])([A-Z])/g, '$1 $2')
    .replace(/'s\b/gi, ' ')
    .replace(/'/g, ' ')
    .replace(/[_-]+/g, ' ');
}

function tokenizeSearchText(value: string): readonly string[] {
  const tokens = normalizeSearchText(value).toLowerCase()
    .match(/[\p{L}\p{N}]+/gu) || [];

  return Object.freeze(tokens.filter(token => token.length > 1));
}

export function extractSearchKeywords(value: string): readonly string[] {
  return Object.freeze(
    [...new Set(tokenizeSearchText(value).filter(token => !STOP_WORDS.has(token)))]
  );
}

function matchesContiguousSequence(haystack: readonly string[], needle: readonly string[]): boolean {
  if (needle.length === 0 || needle.length > haystack.length) return false;

  outer: for (let start = 0; start <= haystack.length - needle.length; start++) {
    for (let offset = 0; offset < needle.length; offset++) {
      if (haystack[start + offset] !== needle[offset]) continue outer;
    }
    return true;
  }

  return false;
}

function getEntryCategory(entry: LoreEntry): LoreCategory {
  return entry.category || 'shared';
}

function getCategoryBoost(intent: QueryIntent, category: LoreCategory): number {
  if (intent === 'general') {
    return category === 'shared' || category === 'faction_or_shared' ? SHARED_GENERAL_BONUS : 0;
  }

  const intentCategoryMap: Record<Exclude<QueryIntent, 'general'>, LoreCategory[]> = {
    character: ['character'],
    location: ['location'],
    event: ['event'],
    faction_or_religion: ['faction_or_shared', 'shared'],
  };

  if (intentCategoryMap[intent].includes(category)) return CATEGORY_MATCH_BONUS;

  if (category === 'shared') return 0.5;
  if (category === 'faction_or_shared' && intent === 'character') return 0.5;

  return -MISMATCH_PENALTY;
}

function inferQueryIntent(query: string): QueryIntent {
  const q = query.toLowerCase();
  const counts: Record<Exclude<QueryIntent, 'general'>, number> = {
    character: 0,
    location: 0,
    event: 0,
    faction_or_religion: 0,
  };

  const addIf = (intent: Exclude<QueryIntent, 'general'>, regex: RegExp, weight = 1) => {
    if (regex.test(q)) counts[intent] += weight;
  };

  addIf('location', /\b(go to|travel to|head to|arrive at|arrive in|move to|journey to|where is|where are|at the|in the|toward|towards|visit)\b/, 2);
  addIf('location', /\b(location|place|city|castle|fortress|town|village|road|roadway|keep|hall|gate|harbor|harbour)\b/, 1);

  addIf('character', /\b(who is|tell me about|talk to|speak with|speak to|ask|meet|interact with|what does .* think|how does .* feel)\b/, 2);
  addIf('character', /\b(character|npc|person|lord|lady|ser|queen|king|prince|princess|maester|septon|ranger)\b/, 1);

  addIf('event', /\b(battle|war|siege|raid|attack|history|timeline|when did|what happened|after|before|during)\b/, 2);
  addIf('event', /\b(event|incident|past|occurred|happened)\b/, 1);

  addIf('faction_or_religion', /\b(house|faction|faith|religion|sept|septon|septa|order|brotherhood|guild|church|priest|priestess|lord of light|r'hllor|seven)\b/, 2);
  addIf('faction_or_religion', /\b(politics|alliance|banner|council|court|support|loyal|oath)\b/, 1);

  const ranked = Object.entries(counts)
    .sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]));

  const [bestIntent, bestScore] = ranked[0] as [Exclude<QueryIntent, 'general'>, number];
  const secondScore = ranked[1]?.[1] ?? 0;
  if (bestScore === 0) return 'general';
  if (bestScore === secondScore) return 'general';
  return bestIntent as QueryIntent;
}

function scoreLabels(
  queryTokens: readonly string[],
  labels: readonly string[],
  baseScore: number
): { readonly score: number; readonly matchedKeywords: readonly string[] } | null {
  let bestScore = 0;
  let bestMatchedKeywords: readonly string[] = [];
  const seenLabels = new Set<string>();

  for (const label of labels) {
    const normalizedLabel = label.trim();
    if (!normalizedLabel) continue;

    const dedupeKey = normalizedLabel.toLowerCase();
    if (seenLabels.has(dedupeKey)) continue;
    seenLabels.add(dedupeKey);

    const labelTokens = extractSearchKeywords(normalizedLabel);
    if (labelTokens.length === 0) continue;
    if (!matchesContiguousSequence(queryTokens as string[], labelTokens)) continue;

    const score = baseScore + labelTokens.length;
    if (score > bestScore) {
      bestScore = score;
      bestMatchedKeywords = labelTokens;
    }
  }

  return bestScore > 0
    ? Object.freeze({
        score: bestScore,
        matchedKeywords: Object.freeze(bestMatchedKeywords),
      })
    : null;
}

function scoreFallbackEntry(
  entry: LoreEntry,
  queryTokens: readonly string[],
  intent: QueryIntent
): { readonly score: number; readonly matchedKeywords: readonly string[] } | null {
  const headingMatch = scoreLabels(queryTokens, entry.headings, FALLBACK_LABEL_BASE_SCORE);
  const fileNameMatch = scoreLabels(
    queryTokens,
    [entry.fileName.replace(/\.md$/i, '')],
    FALLBACK_FILE_NAME_BASE_SCORE
  );

  if (!headingMatch && !fileNameMatch) return null;

  const matchedKeywords = new Set<string>([
    ...(headingMatch?.matchedKeywords || []),
    ...(fileNameMatch?.matchedKeywords || []),
  ]);

  const score =
    (headingMatch?.score || 0) +
    (fileNameMatch?.score || 0) +
    getCategoryBoost(intent, getEntryCategory(entry));

  if (score <= 0) return null;

  return Object.freeze({
    score,
    matchedKeywords: Object.freeze([...matchedKeywords]),
  });
}

function getPrimaryLabels(entry: LoreEntry): readonly string[] {
  return Object.freeze(
    [
      entry.primaryName,
      ...entry.aliases,
    ].filter((label): label is string => Boolean(label && label.trim()))
  );
}

function getFallbackLabels(entry: LoreEntry): readonly string[] {
  return Object.freeze(
    [
      ...entry.headings,
      entry.fileName.replace(/\.md$/i, ''),
    ].filter((label): label is string => Boolean(label && label.trim()))
  );
}

function rankEntriesByLabels(
  entries: readonly LoreEntry[],
  queryTokens: readonly string[],
  labelsForEntry: (entry: LoreEntry) => readonly string[],
  baseScore: number,
  intent: QueryIntent
): readonly RankedLoreMatch[] {
  const matches = entries
    .map<RankedLoreMatch | null>(entry => {
      const labelMatch = scoreLabels(queryTokens, labelsForEntry(entry), baseScore);
      if (!labelMatch) return null;

      const category = getEntryCategory(entry);
      const score = labelMatch.score + getCategoryBoost(intent, category);
      if (score <= 0) return null;

      return Object.freeze({
        entry,
        score,
        matchedKeywords: labelMatch.matchedKeywords,
        intent,
        source: baseScore >= PRIMARY_LABEL_BASE_SCORE ? 'primary' : 'fallback',
      }) as RankedLoreMatch;
    })
    .filter((match): match is RankedLoreMatch => match !== null)
    .sort((a, b) =>
      b.score - a.score ||
      (a.entry.relativePath < b.entry.relativePath ? -1 :
        a.entry.relativePath > b.entry.relativePath ? 1 : 0)
    );

  return Object.freeze(matches);
}

export function rankLoreEntries(
  entries: readonly LoreEntry[],
  query: string,
  topN: number = 3
): readonly LoreMatch[] {
  const resultLimit = Math.max(0, Math.floor(topN));
  if (resultLimit === 0) return [];

  const queryTokens = extractSearchKeywords(query);
  if (queryTokens.length === 0) return [];

  const intent = inferQueryIntent(query);
  const primaryMatches = rankEntriesByLabels(
    entries,
    queryTokens,
    getPrimaryLabels,
    PRIMARY_LABEL_BASE_SCORE,
    intent
  );

  if (primaryMatches.length > 0) {
    return Object.freeze(primaryMatches.slice(0, resultLimit));
  }

  const fallbackMatches = entries
    .map<RankedLoreMatch | null>(entry => {
      const fallbackMatch = scoreFallbackEntry(entry, queryTokens, intent);
      if (!fallbackMatch) return null;

      return Object.freeze({
        entry,
        score: fallbackMatch.score,
        matchedKeywords: fallbackMatch.matchedKeywords,
        intent,
        source: 'fallback' as const,
      }) as RankedLoreMatch;
    })
    .filter((match): match is RankedLoreMatch => match !== null)
    .sort((a, b) =>
      b.score - a.score ||
      (a.entry.relativePath < b.entry.relativePath ? -1 :
        a.entry.relativePath > b.entry.relativePath ? 1 : 0)
    );

  return Object.freeze(fallbackMatches.slice(0, resultLimit));
}

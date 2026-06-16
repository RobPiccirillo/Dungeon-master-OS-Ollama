import type { LoreCategory, LoreEntry, LoreMatch, QueryIntent } from './types.ts';

const FILE_NAME_MATCH_SCORE = 1;
const HEADING_MATCH_SCORE = 2;
const CATEGORY_MATCH_BONUS = 3;
const SHARED_GENERAL_BONUS = 1;
const MISMATCH_PENALTY = 1;

type RankedLoreMatch = {
  entry: LoreEntry;
  score: number;
  matchedKeywords: readonly string[];
  intent: QueryIntent;
};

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

function normalizeSearchText(value: string): string {
  return value
    .replace(/[\u2018\u2019]/g, "'")
    .replace(/([a-z0-9])([A-Z])/g, '$1 $2')
    .replace(/'s\b/gi, ' ')
    .replace(/'/g, ' ')
    .replace(/[_-]+/g, ' ');
}

export function extractSearchKeywords(value: string): readonly string[] {
  const tokens = normalizeSearchText(value).toLowerCase()
    .match(/[\p{L}\p{N}]+/gu) || [];

  return Object.freeze(
    [...new Set(tokens.filter(token => token.length > 1 && !STOP_WORDS.has(token)))]
  );
}

function getFileNameKeywords(fileName: string): ReadonlySet<string> {
  const nameWithoutExtension = fileName.replace(/\.md$/i, '');
  return new Set(extractSearchKeywords(nameWithoutExtension));
}

function getHeadingKeywords(headings: readonly string[]): ReadonlySet<string> {
  return new Set(headings.flatMap(heading => extractSearchKeywords(heading)));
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

function getEntryCategory(entry: LoreEntry): LoreCategory {
  return entry.category || (entry.categoryPath[0]
    ? 'shared'
    : 'shared');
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

export function rankLoreEntries(
  entries: readonly LoreEntry[],
  query: string,
  topN: number = 3
): readonly LoreMatch[] {
  const resultLimit = Math.max(0, Math.floor(topN));
  const queryKeywords = extractSearchKeywords(query);
  const intent = inferQueryIntent(query);

  if (resultLimit === 0 || queryKeywords.length === 0) return [];

  const matches = entries
    .map<RankedLoreMatch | null>(entry => {
      const fileNameKeywords = getFileNameKeywords(entry.fileName);
      const headingKeywords = getHeadingKeywords(entry.headings);
      const matchedKeywords: string[] = [];
      let score = 0;
      const category = getEntryCategory(entry);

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

      score += getCategoryBoost(intent, category);

      return Object.freeze({
        entry,
        score,
        matchedKeywords: Object.freeze(matchedKeywords),
        intent,
      }) as RankedLoreMatch;
    })
    .filter((match): match is RankedLoreMatch => match !== null)
    .sort((a, b) =>
      b.score - a.score ||
      (a.entry.relativePath < b.entry.relativePath ? -1 :
        a.entry.relativePath > b.entry.relativePath ? 1 : 0)
    )
    .slice(0, resultLimit);

  return Object.freeze(matches);
}

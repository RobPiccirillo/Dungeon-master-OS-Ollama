import type { LoreCategory, LoreMatch } from './types.ts';

export const DEFAULT_LORE_RESULT_LIMIT = 5;
export const DEFAULT_LORE_CHARACTER_BUDGET = 40000;

export interface LoreContextResult {
  readonly block: string;
  readonly injectedFiles: readonly string[];
  readonly totalCharacters: number;
  readonly selectedEntries: readonly LoreInjection[];
}

export interface LoreInjection {
  readonly path: string;
  readonly category: LoreCategory;
  readonly score: number;
  readonly injectedCharacters: number;
  readonly truncated: boolean;
}

const PER_FILE_CHARACTER_BUDGET = 10000;
const DIVERSITY_SCORE_WINDOW = 2;

function formatLoreEntry(
  match: LoreMatch,
  maxSectionCharacters: number
): { text: string; injectedCharacters: number; truncated: boolean } | null {
  const content = match.entry.content.trim();
  const prefix = `File: ${match.entry.relativePath}\n`;
  const truncationMarker = '\n[LORE CONTENT TRUNCATED]';
  const maxContentCharacters = Math.max(0, maxSectionCharacters - prefix.length);

  for (let contentLimit = Math.min(PER_FILE_CHARACTER_BUDGET, content.length); contentLimit >= 0; contentLimit--) {
    const truncated = contentLimit < content.length;
    const body = truncated
      ? `${content.slice(0, contentLimit)}${truncationMarker}`
      : content.slice(0, contentLimit);
    const text = `${prefix}${body}`;
    if (text.length <= maxSectionCharacters) {
      return {
        text,
        injectedCharacters: text.length,
        truncated,
      };
    }
    if (contentLimit > maxContentCharacters) {
      contentLimit = maxContentCharacters + 1;
    }
  }

  return null;
}

function selectDiverseMatches(matches: readonly LoreMatch[], limit: number): readonly LoreMatch[] {
  const remaining = [...matches];
  const selected: LoreMatch[] = [];

  while (remaining.length > 0 && selected.length < limit) {
    remaining.sort((a, b) =>
      b.score - a.score ||
      a.entry.relativePath.localeCompare(b.entry.relativePath)
    );

    const best = remaining[0];
    const bestCategory = best.entry.category || 'shared';
    const hasDiversity = selected.length > 0;
    const selectedCategories = new Set(selected.map(m => m.entry.category || 'shared'));

    let choiceIndex = 0;
    if (hasDiversity && selectedCategories.has(bestCategory)) {
      const candidate = remaining.find((match) =>
        !selectedCategories.has(match.entry.category || 'shared') &&
        match.score >= best.score - DIVERSITY_SCORE_WINDOW
      );
      if (candidate) {
        choiceIndex = remaining.indexOf(candidate);
      }
    }

    const [chosen] = remaining.splice(choiceIndex, 1);
    selected.push(chosen);
  }

  return Object.freeze(selected);
}

export function buildAuthoritativeLoreBlock(
  matches: readonly LoreMatch[],
  characterBudget: number = DEFAULT_LORE_CHARACTER_BUDGET
): LoreContextResult {
  const budget = Math.max(0, Math.floor(characterBudget));
  const header = '=== AUTHORITATIVE LORE ===';

  if (matches.length === 0 || budget < header.length) {
    return Object.freeze({
      block: '',
      injectedFiles: Object.freeze([]),
      totalCharacters: 0,
      selectedEntries: Object.freeze([]),
    });
  }

  const selectedMatches = selectDiverseMatches(matches, Math.min(matches.length, 5));
  const sections: string[] = [];
  const injectedFiles: string[] = [];
  const selectedEntries: LoreInjection[] = [];
  let block = header;

  for (const match of selectedMatches) {
    const remainingBudget = budget - block.length - 2;
    if (remainingBudget <= 0) break;

    const sectionResult = formatLoreEntry(match, remainingBudget);
    if (!sectionResult) continue;

    const candidate = `${block}\n\n${sectionResult.text}`;
    if (candidate.length > budget) continue;

    sections.push(sectionResult.text);
    injectedFiles.push(match.entry.relativePath);
    selectedEntries.push({
      path: match.entry.relativePath,
      category: match.entry.category || 'shared',
      score: match.score,
      injectedCharacters: sectionResult.injectedCharacters,
      truncated: sectionResult.truncated,
    });
    block = `${header}\n\n${sections.join('\n\n')}`;
  }

  if (injectedFiles.length === 0) {
    return Object.freeze({
      block: '',
      injectedFiles: Object.freeze([]),
      totalCharacters: 0,
      selectedEntries: Object.freeze([]),
    });
  }

  return Object.freeze({
    block,
    injectedFiles: Object.freeze(injectedFiles),
    totalCharacters: block.length,
    selectedEntries: Object.freeze(selectedEntries),
  });
}

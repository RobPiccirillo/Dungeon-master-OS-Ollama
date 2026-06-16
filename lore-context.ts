import type { LoreMatch } from './types.ts';

export const DEFAULT_LORE_RESULT_LIMIT = 5;
export const DEFAULT_LORE_CHARACTER_BUDGET = 12_000;

export interface LoreContextResult {
  readonly block: string;
  readonly injectedFiles: readonly string[];
  readonly totalCharacters: number;
}

function formatLoreEntry(match: LoreMatch): string {
  return `File: ${match.entry.relativePath}\n${match.entry.content}`;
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
    });
  }

  const sections: string[] = [];
  const injectedFiles: string[] = [];
  let block = header;

  for (const match of matches) {
    const section = formatLoreEntry(match);
    const candidate = `${block}\n\n${section}`;

    if (candidate.length <= budget) {
      sections.push(section);
      injectedFiles.push(match.entry.relativePath);
      block = `${header}\n\n${sections.join('\n\n')}`;
      continue;
    }

    if (sections.length > 0) break;

    const prefix = `${header}\n\nFile: ${match.entry.relativePath}\n`;
    const truncationMarker = '\n[LORE CONTENT TRUNCATED]';
    const availableContentCharacters =
      budget - prefix.length - truncationMarker.length;

    if (availableContentCharacters <= 0) break;

    block = `${prefix}${match.entry.content.slice(0, availableContentCharacters)}${truncationMarker}`;
    injectedFiles.push(match.entry.relativePath);
    break;
  }

  if (injectedFiles.length === 0) {
    return Object.freeze({
      block: '',
      injectedFiles: Object.freeze([]),
      totalCharacters: 0,
    });
  }

  return Object.freeze({
    block,
    injectedFiles: Object.freeze(injectedFiles),
    totalCharacters: block.length,
  });
}

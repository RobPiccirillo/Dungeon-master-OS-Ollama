import type { LoreCategory, LoreEntry } from './types.ts';

export interface LoreUniverseSelection {
  readonly found: boolean;
  readonly valid: boolean;
  readonly universeId?: string;
}

export function getLorePathScope(relativePath: string): {
  readonly universeId?: string;
  readonly categoryPath: readonly string[];
  readonly category: LoreCategory;
} {
  const pathParts = relativePath.split('/').filter(Boolean);
  const fileName = pathParts[pathParts.length - 1] || relativePath;
  const lowerPath = relativePath.toLowerCase();

  const inferCategory = (): LoreCategory => {
    const firstFolder = pathParts[1]?.toLowerCase() || '';
    const target = `${firstFolder} ${fileName.toLowerCase()} ${lowerPath}`;

    if (/characters?|people|npcs?/.test(target)) return 'character';
    if (/locations?|places?/.test(target)) return 'location';
    if (/events?|chronicle|timeline|history|battle|war|siege|raid/.test(target)) return 'event';
    if (/houses?|factions?|religion|faith|faiths|order|orders|church|sept|guild|brotherhood/.test(target)) {
      return 'faction_or_shared';
    }

    if (pathParts.length <= 1) {
      if (/faith|r'hllor|rhlor|seven|house|order|sept|brotherhood|guild/.test(target)) {
        return 'faction_or_shared';
      }
      return 'shared';
    }

    return 'shared';
  };

  if (pathParts.length <= 1) {
    return Object.freeze({
      universeId: undefined,
      categoryPath: Object.freeze([]),
      category: inferCategory(),
    });
  }

  return Object.freeze({
    universeId: pathParts[0],
    categoryPath: Object.freeze(pathParts.slice(1, -1)),
    category: inferCategory(),
  });
}

export function getLoreUniverseIds(
  entries: readonly LoreEntry[]
): readonly string[] {
  const universeIds = new Set(
    entries
      .map(entry => entry.universeId)
      .filter((universeId): universeId is string => Boolean(universeId))
  );

  return Object.freeze(
    [...universeIds].sort((a, b) =>
      a < b ? -1 :
      a > b ? 1 : 0
    )
  );
}

export function resolveLoreUniverseId(
  candidate: string | undefined,
  availableUniverseIds: readonly string[]
): string | undefined {
  if (!candidate) return undefined;

  const normalizedCandidate = candidate.trim().toLowerCase();
  return availableUniverseIds.find(
    universeId => universeId.toLowerCase() === normalizedCandidate
  );
}

export function extractLoreUniverseSelection(
  text: string,
  availableUniverseIds: readonly string[]
): LoreUniverseSelection {
  const markerMatch = text.match(/\[LORE_UNIVERSE:\s*([^\]]+)\]/i);
  if (!markerMatch) {
    return Object.freeze({ found: false, valid: false });
  }

  const candidate = markerMatch[1].trim();
  if (/^(none|custom|unscoped)$/i.test(candidate)) {
    return Object.freeze({ found: true, valid: true });
  }

  const universeId = resolveLoreUniverseId(candidate, availableUniverseIds);
  return Object.freeze({
    found: true,
    valid: Boolean(universeId),
    universeId,
  });
}

export function stripLoreUniverseMarker(text: string): string {
  return text.replace(/\[LORE_UNIVERSE:\s*[^\]]+\]\s*/gi, '').trim();
}

export function filterLoreEntriesByUniverse(
  entries: readonly LoreEntry[],
  universeId: string | undefined
): readonly LoreEntry[] {
  if (!universeId) return entries;

  return Object.freeze(
    entries.filter(entry =>
      entry.universeId === undefined ||
      entry.universeId === universeId
    )
  );
}

export function filterSharedLoreEntries(
  entries: readonly LoreEntry[]
): readonly LoreEntry[] {
  return Object.freeze(
    entries.filter(entry => entry.universeId === undefined)
  );
}

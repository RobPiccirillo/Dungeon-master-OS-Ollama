import type { LoreEntry } from './types.ts';

export interface LoreUniverseSelection {
  readonly found: boolean;
  readonly valid: boolean;
  readonly universeId?: string;
}

export function getLorePathScope(relativePath: string): {
  readonly universeId?: string;
  readonly categoryPath: readonly string[];
} {
  const pathParts = relativePath.split('/').filter(Boolean);

  if (pathParts.length <= 1) {
    return Object.freeze({
      universeId: undefined,
      categoryPath: Object.freeze([]),
    });
  }

  return Object.freeze({
    universeId: pathParts[0],
    categoryPath: Object.freeze(pathParts.slice(1, -1)),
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

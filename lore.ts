import type { LoreEntry, LoreMatch } from './types';
import { rankLoreEntries } from './lore-retrieval';

const loreModules = import.meta.glob([
  './lore/**/*.md',
  '!./lore/README.md',
], {
  eager: true,
  import: 'default',
  query: '?raw',
}) as Record<string, string>;

let loadedLoreEntries: readonly LoreEntry[] | null = null;

function normalizeLorePath(modulePath: string): string {
  return modulePath
    .replace(/\\/g, '/')
    .replace(/^\.\/lore\//, '');
}

function extractHeadings(content: string): readonly string[] {
  const headings: string[] = [];
  const headingPattern = /^#{1,6}\s+(.+?)\s*#*\s*$/gm;

  for (const match of content.matchAll(headingPattern)) {
    const heading = match[1].trim();
    if (heading) headings.push(heading);
  }

  return Object.freeze(headings);
}

function createLoreEntry(modulePath: string, rawContent: string): LoreEntry | null {
  const relativePath = normalizeLorePath(modulePath);
  const content = rawContent.trim();

  if (!content) {
    console.warn(`[LORE] Skipping empty lore file: ${relativePath}`);
    return null;
  }

  const fileName = relativePath.split('/').pop() || relativePath;

  return Object.freeze({
    id: relativePath,
    fileName,
    relativePath,
    content,
    headings: extractHeadings(content),
  });
}

export function loadLoreEntries(): readonly LoreEntry[] {
  if (loadedLoreEntries) return loadedLoreEntries;

  const entries = Object.entries(loreModules)
    .map(([modulePath, content]) => createLoreEntry(modulePath, content))
    .filter((entry): entry is LoreEntry => entry !== null)
    .sort((a, b) =>
      a.relativePath < b.relativePath ? -1 :
      a.relativePath > b.relativePath ? 1 : 0
    );

  loadedLoreEntries = Object.freeze(entries);
  return loadedLoreEntries;
}

export function getLoreEntries(): readonly LoreEntry[] {
  return loadedLoreEntries || loadLoreEntries();
}

export function retrieveRelevantLore(
  query: string,
  topN: number = 3
): readonly LoreMatch[] {
  return rankLoreEntries(getLoreEntries(), query, topN);
}
